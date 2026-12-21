'use server'
/**
 * Todo lo que cambia datos. Cada función comprueba primero que quien llama es el administrador:
 * aunque alguien encontrara cómo invocarlas, sin la cookie de sesión no hacen nada.
 */
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import sharp from 'sharp'
import { assertAdmin, login, logout } from '@/lib/auth'
import { db } from '@/lib/db'
import { readCoupon } from '@/lib/couponForm'
import { isDate, madridNow, onStepOrNull, validHours, type Week } from '@/lib/schedule'
import { setSetting } from '@/lib/settings'
import { giveBack } from '@/lib/stock'
import { linkChat, notify, unlinkChat } from '@/lib/telegram'

export type FormState = { error?: string; ok?: string }

const text = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? '').trim().slice(0, max)
const refresh = () => revalidatePath('/', 'layout')

/* ── Sesión ── */

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const r = await login(String(fd.get('password') ?? ''))
  if (r.error) return r
  redirect('/admin')
}

export async function logoutAction() {
  await logout()
  redirect('/admin')
}

/* ── Sabores ── */

function parsePrice(raw: string) {
  const n = Number(raw.replace(/\s|€/g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 && n < 10000 ? Math.round(n * 100) : null
}

function optionalNumber(raw: string) {
  if (!raw) return null
  const n = Number(raw.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : NaN
}

const parseStock = (raw: unknown) => Math.max(0, Math.min(99999, Math.floor(Number(raw) || 0)))

export async function saveProduct(_: FormState, fd: FormData): Promise<FormState> {
  await assertAdmin()
  const id = Number(fd.get('id')) || null
  const name = text(fd, 'name', 80)
  const brand = text(fd, 'brand', 40)
  const stock = parseStock(fd.get('stock'))
  // Se guarda la diferencia con lo que se veía: si entra un pedido mientras editas, no se pierde.
  const stockDelta = stock - parseStock(fd.get('stockSeen'))
  const description = text(fd, 'description', 600)
  const price = parsePrice(text(fd, 'price', 20))
  const puffs = optionalNumber(text(fd, 'puffs', 20))
  const visible = fd.get('visible') === 'on'
  if (!name) return { error: 'Falta el sabor.' }
  if (!brand) return { error: 'Falta la marca.' }
  if (price === null) return { error: 'El precio no es válido. Ejemplo: 12 o 12,50' }
  if (Number.isNaN(puffs)) return { error: 'Las caladas tienen que ser un número.' }

  let image: Buffer | null = null
  const file = fd.get('photo')
  if (file instanceof File && file.size > 0) {
    if (file.size > 4 * 1024 * 1024) return { error: 'La foto pesa demasiado (máximo 4 MB).' }
    try {
      image = await sharp(Buffer.from(await file.arrayBuffer()))
        .rotate()
        .resize(1000, 1000, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer()
    } catch {
      return { error: 'Ese archivo no es una imagen válida.' }
    }
  }
  const removePhoto = fd.get('removePhoto') === 'on'

  const d = await db()
  if (id) {
    await d.query(
      `UPDATE products SET name=$2, description=$3, puffs=$4, price_cents=$5, visible=$6,
         image = CASE WHEN $7::bytea IS NOT NULL THEN $7::bytea WHEN $8 THEN NULL ELSE image END,
         image_v = image_v + CASE WHEN $7::bytea IS NOT NULL OR $8 THEN 1 ELSE 0 END,
         brand=$9, stock=GREATEST(0, stock + $10)
       WHERE id=$1`,
      [id, name, description, puffs, price, visible, image, removePhoto, brand, stockDelta],
    )
  } else {
    await d.query(
      `INSERT INTO products (name, description, puffs, price_cents, visible, image, brand, stock, position)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8, COALESCE((SELECT max(position)+1 FROM products), 0))`,
      [name, description, puffs, price, visible, image, brand, stock],
    )
  }
  if (fd.get('priceAll') === 'on') await d.query('UPDATE products SET price_cents = $2 WHERE brand = $1', [brand, price])
  refresh()
  redirect('/admin?ok=' + encodeURIComponent(name))
}

export async function deleteProduct(fd: FormData) {
  await assertAdmin()
  await (await db()).query('DELETE FROM products WHERE id = $1', [Number(fd.get('id'))])
  refresh()
}

export async function toggleProduct(fd: FormData) {
  await assertAdmin()
  await (await db()).query('UPDATE products SET visible = NOT visible WHERE id = $1', [Number(fd.get('id'))])
  refresh()
}

/** Stock desde la propia lista. Con `show`, además lo pone a la venta. `seen` es lo que se veía al cambiarlo. */
export async function setStock(id: number, seen: number, stock: number, show = false) {
  await assertAdmin()
  await (await db()).query('UPDATE products SET stock = GREATEST(0, stock + $2), visible = visible OR $3 WHERE id = $1', [
    Number(id), parseStock(stock) - parseStock(seen), show === true,
  ])
  refresh()
}

async function move(table: 'products' | 'pickup_points', id: number, dir: number) {
  const d = await db()
  // Los sabores se mueven solo entre los de su grupo (en la tienda o guardados), que es lo que se ve en el panel.
  const group = table === 'products' ? 'visible' : 'true'
  const { rows } = await d.query<{ id: number; g: boolean }>(`SELECT id, ${group} AS g FROM ${table} ORDER BY position, id`)
  const ids = rows.map((r) => r.id)
  const i = ids.indexOf(id)
  if (i < 0 || (dir !== 1 && dir !== -1)) return
  let j = i + dir
  while (rows[j] && rows[j].g !== rows[i].g) j += dir
  if (!rows[j]) return
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  for (const [pos, x] of ids.entries()) await d.query(`UPDATE ${table} SET position = $2 WHERE id = $1`, [x, pos])
}

export async function moveProduct(fd: FormData) {
  await assertAdmin()
  await move('products', Number(fd.get('id')), Number(fd.get('dir')))
  refresh()
}

/* ── Pedidos ── */

export async function confirmOrder(fd: FormData) {
  await assertAdmin()
  const id = Number(fd.get('id'))
  const short: string[] = []
  await (await db()).tx(async (q) => {
    const o = await q<{ status: string }>('SELECT status FROM orders WHERE id = $1 FOR UPDATE', [id])
    if (!['pendiente', 'caducado'].includes(o.rows[0]?.status)) return
    // Lo normal es que ya esté todo apartado. Si el pedido había caducado, se vuelve a coger lo que quede.
    const items = await q<{ id: number; product_id: number | null; flavor_name: string; qty: number; taken: number }>(
      'SELECT id, product_id, flavor_name, qty, taken FROM order_items WHERE order_id = $1 AND taken < qty ORDER BY product_id',
      [id],
    )
    for (const it of items.rows) {
      if (!it.product_id) continue
      const p = await q<{ stock: number }>('SELECT stock FROM products WHERE id = $1 FOR UPDATE', [it.product_id])
      const have = p.rows[0]?.stock ?? 0
      const need = it.qty - it.taken
      const take = Math.min(have, need)
      if (take < need) short.push(`${it.flavor_name} (faltan ${need - take})`)
      await q('UPDATE products SET stock = stock - $2 WHERE id = $1', [it.product_id, take])
      await q('UPDATE order_items SET taken = taken + $2 WHERE id = $1', [it.id, take])
    }
    await q("UPDATE orders SET status = 'confirmado' WHERE id = $1", [id])
  })
  refresh()
  if (short.length) redirect('/admin/pedidos?aviso=' + encodeURIComponent('Confirmado, pero no había stock suficiente de: ' + short.join(', ')))
}

export async function cancelOrder(fd: FormData) {
  await assertAdmin()
  const id = Number(fd.get('id'))
  await (await db()).tx(async (q) => {
    const o = await q<{ status: string }>('SELECT status FROM orders WHERE id = $1 FOR UPDATE', [id])
    const status = o.rows[0]?.status
    if (!status || status === 'cancelado') return
    await giveBack(q, id)
    await q("UPDATE orders SET status = 'cancelado' WHERE id = $1", [id])
  })
  refresh()
}

export async function deleteOrder(fd: FormData) {
  await assertAdmin()
  await (await db()).query("DELETE FROM orders WHERE id = $1 AND status IN ('cancelado', 'caducado')", [Number(fd.get('id'))])
  refresh()
}

/* ── Cupones ── */

export async function saveCoupon(_: FormState, fd: FormData): Promise<FormState> {
  await assertAdmin()
  const id = Number(fd.get('id')) || null
  const c = readCoupon(fd)
  if ('error' in c) return c
  const d = await db()
  const taken = await d.query('SELECT 1 FROM coupons WHERE code = $1 AND id <> $2', [c.code, id ?? 0])
  if (taken.rows.length) return { error: `Ya tienes un cupón ${c.code}.` }
  const values = [c.code, c.kind, c.value, c.buy, c.pay, c.minCents, c.maxUses, c.until]
  if (id) await d.query('UPDATE coupons SET code=$1, kind=$2, value=$3, buy=$4, pay=$5, min_cents=$6, max_uses=$7, until=$8 WHERE id=$9', [...values, id])
  else await d.query('INSERT INTO coupons (code, kind, value, buy, pay, min_cents, max_uses, until) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', values)
  refresh()
  return { ok: id ? 'Guardado.' : `Cupón ${c.code} creado.` }
}

export async function toggleCoupon(fd: FormData) {
  await assertAdmin()
  await (await db()).query('UPDATE coupons SET active = NOT active WHERE id = $1', [Number(fd.get('id'))])
  refresh()
}

export async function deleteCoupon(fd: FormData) {
  await assertAdmin()
  await (await db()).query('DELETE FROM coupons WHERE id = $1', [Number(fd.get('id'))])
  refresh()
}

/* ── Lugares de recogida ── */

export async function savePoint(_: FormState, fd: FormData): Promise<FormState> {
  await assertAdmin()
  const id = Number(fd.get('id')) || null
  const name = text(fd, 'name', 80)
  const address = text(fd, 'address', 200)
  if (!name) return { error: 'Falta el nombre del lugar.' }
  const d = await db()
  if (id) await d.query('UPDATE pickup_points SET name=$2, address=$3 WHERE id=$1', [id, name, address])
  else
    await d.query(
      'INSERT INTO pickup_points (name, address, position) VALUES ($1,$2, COALESCE((SELECT max(position)+1 FROM pickup_points), 0))',
      [name, address],
    )
  refresh()
  return { ok: id ? 'Guardado.' : 'Lugar añadido.' }
}

export async function deletePoint(fd: FormData) {
  await assertAdmin()
  await (await db()).query('DELETE FROM pickup_points WHERE id = $1', [Number(fd.get('id'))])
  refresh()
}

export async function togglePoint(fd: FormData) {
  await assertAdmin()
  await (await db()).query('UPDATE pickup_points SET active = NOT active WHERE id = $1', [Number(fd.get('id'))])
  refresh()
}

export async function movePoint(fd: FormData) {
  await assertAdmin()
  await move('pickup_points', Number(fd.get('id')), Number(fd.get('dir')))
  refresh()
}

/* ── Ajustes ── */

export async function saveSettings(_: FormState, fd: FormData): Promise<FormState> {
  await assertAdmin()
  const digits = text(fd, 'whatsapp', 30).replace(/\D/g, '')
  const phone = digits.length === 9 ? '34' + digits : digits
  if (phone.length < 10 || phone.length > 15) return { error: 'Escribe el móvil con 9 cifras, o con prefijo de país.' }
  await setSetting('whatsapp', phone)
  refresh()
  return { ok: 'Guardado. Los pedidos llegarán a +' + phone }
}

export async function saveHold(_: FormState, fd: FormData): Promise<FormState> {
  await assertAdmin()
  const n = Number(fd.get('hours'))
  if (!Number.isInteger(n) || n < 0 || n > 168) return { error: 'Elige un plazo de la lista.' }
  await setSetting('reserva_horas', String(n))
  refresh()
  return { ok: 'Guardado.' }
}

export async function connectTelegram(): Promise<FormState> {
  await assertAdmin()
  const r = await linkChat()
  refresh()
  return r.error ? r : { ok: 'Conectado. Mira tu Telegram.' }
}

export async function testTelegram(): Promise<FormState> {
  await assertAdmin()
  const ok = await notify('👋 Esto es una prueba. Los avisos de Costa Vapers funcionan.')
  refresh()
  return ok ? { ok: 'Enviado. Mira tu Telegram.' } : { error: 'No ha llegado. Desconecta y vuelve a conectar el bot.' }
}

export async function disconnectTelegram() {
  await assertAdmin()
  await unlinkChat()
  refresh()
}

/* ── Horario ── */

export async function saveWeek(week: Week): Promise<FormState> {
  await assertAdmin()
  if (!Array.isArray(week) || week.length !== 7) return { error: 'No se ha podido leer el horario.' }
  if (!week.every(validHours)) return { error: 'La primera hora tiene que ir antes que la última.' }
  if (!week.some((d) => d.open)) return { error: 'Deja abierto al menos un día. Para cerrar unos días, usa los cierres de abajo.' }
  await setSetting('horario', JSON.stringify(week.map(({ open, from, to }) => ({ open: !!open, from, to }))))
  refresh()
  return { ok: 'Horario guardado.' }
}

export async function addClosure(_: FormState, fd: FormData): Promise<FormState> {
  await assertAdmin()
  const from = text(fd, 'from', 10)
  const to = text(fd, 'to', 10) || from
  if (!isDate(from) || !isDate(to)) return { error: 'Elige el día.' }
  if (to < from) return { error: 'El último día no puede ir antes que el primero.' }
  if (to < madridNow().iso) return { error: 'Ese día ya ha pasado.' }
  const partial = fd.get('partial') === 'on'
  const start = partial ? Number(fd.get('start')) : null
  const end = partial ? Number(fd.get('end')) : null
  if (partial && (!onStepOrNull(start) || !onStepOrNull(end) || start! >= end!)) return { error: 'La hora de volver a abrir tiene que ir después.' }
  await (await db()).query('INSERT INTO closures (from_day, to_day, start_min, end_min, note) VALUES ($1,$2,$3,$4,$5)', [from, to, start, end, text(fd, 'note', 80)])
  refresh()
  return { ok: 'Cierre añadido.' }
}

export async function closeToday() {
  await assertAdmin()
  const { iso } = madridNow()
  await (await db()).query("INSERT INTO closures (from_day, to_day, note) VALUES ($1, $1, 'Cerrado desde el panel')", [iso])
  refresh()
}

export async function deleteClosure(fd: FormData) {
  await assertAdmin()
  await (await db()).query('DELETE FROM closures WHERE id = $1', [Number(fd.get('id'))])
  refresh()
}
