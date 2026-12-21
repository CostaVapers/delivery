/**
 * Pedidos del público. Son dos pasos para que WhatsApp pueda abrirse con el propio toque del cliente, sin esperas:
 *  1. Al revisar el pedido se comprueba todo y se le da un número (sin guardar nada).
 *  2. Al tocar «Enviar por WhatsApp» se guarda con ese número, mientras se abre la aplicación.
 * Queda «pendiente» en el panel y sus unidades apartadas, para que nadie más las pida (ver stock.ts).
 * Precios y existencias salen siempre de la base de datos, nunca de lo que mande el navegador.
 */
import crypto from 'node:crypto'
import { clientIp, tooMany } from './auth'
import { findCoupon, normalizeCode } from './coupons'
import { getWeek, listClosures } from './agenda'
import { db } from './db'
import { applyCoupon } from './discount'
import { hhmm, isDate, longDay, pickupDays } from './schedule'
import { holdHours, releaseExpired } from './stock'

export type OrderInput = { name: string; pointId: number; date: string; time: string; items: { p: number; q: number }[]; notes?: string; coupon?: string; code?: string }
export type OrderResult = { code?: string; totalCents?: number; error?: string; badCoupon?: boolean }

/** Corta la operación y deshace lo que se hubiera guardado a medias. */
class Stop extends Error {
  constructor(message: string, readonly badCoupon = false) {
    super(message)
  }
}

export const MAX_NOTES = 400

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const newCode = () => Array.from(crypto.randomBytes(5), (b) => ALPHABET[b % ALPHABET.length]).join('')

export async function placeOrder(input: OrderInput): Promise<OrderResult & { notice?: string }> {
  const name = String(input?.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80)
  const date = String(input?.date ?? '')
  const time = String(input?.time ?? '')
  const notes = String(input?.notes ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_NOTES)
  const coupon = input?.coupon ? normalizeCode(input.coupon) : null
  const code = input?.code === undefined ? null : String(input.code)
  const items = Array.isArray(input?.items) ? input.items.slice(0, 60) : []
  if (name.length < 2) return { error: 'Escribe tu nombre.' }
  if (!isDate(date) || !/^\d\d:\d\d$/.test(time)) return { error: 'Elige el día y la hora.' }
  if (!items.length) return { error: 'La cesta está vacía.' }
  if (code !== null && !/^[A-Z2-9]{5}$/.test(code)) return { error: 'El número de pedido no es válido.' }

  const ip = await clientIp()
  if (await tooMany((code ? 'pedido:' : 'revisar:') + ip, code ? 10 : 60, 30)) return { error: 'Has hecho muchos pedidos seguidos. Espera un rato.' }

  const d = await db()
  if (code) {
    // Reintento de un pedido que ya se guardó: se responde lo mismo, sin volver a apartar nada.
    const { rows } = await d.query<{ total_cents: number }>('SELECT total_cents FROM orders WHERE code = $1', [code])
    if (rows[0]) return { code, totalCents: rows[0].total_cents }
  }
  const pt = await d.query<{ name: string; address: string }>('SELECT name, address FROM pickup_points WHERE id = $1 AND active', [Math.floor(Number(input.pointId)) || 0])
  if (!pt.rows[0]) return { error: 'Ese lugar de recogida ya no está disponible.' }

  const [week, closures] = await Promise.all([getWeek(), listClosures()])
  const slots = pickupDays(week, closures).find((x) => x.iso === date)?.slots ?? []
  if (!slots.some((m) => hhmm(m) === time)) return { error: 'Esa hora de recogida ya no está disponible. Elige otra.' }
  const day = longDay(date)

  // Junta las líneas repetidas.
  const wanted = new Map<number, number>()
  for (const it of items) {
    const p = Number(it?.p)
    const q = Math.floor(Number(it?.q))
    if (!Number.isInteger(p) || Math.abs(p) > 2 ** 31 - 1 || !(q >= 1 && q <= 999)) return { error: 'Hay una cantidad no válida en la cesta.' }
    wanted.set(p, (wanted.get(p) ?? 0) + q)
  }
  await releaseExpired()
  const { rows } = await d.query<{ id: number; brand: string; name: string; stock: number; price: number }>(
    'SELECT id, brand, name, stock, price_cents AS price FROM products WHERE id = ANY($1::int[]) AND visible',
    [[...wanted.keys()]],
  )
  const lines: { id: number; brand: string; name: string; price: number; q: number }[] = []
  for (const [p, q] of wanted) {
    const r = rows.find((x) => x.id === p)
    if (!r) return { error: 'Algo de tu cesta ya no está a la venta. Revísala.' }
    if (r.stock <= 0) return { error: `${r.name} se ha agotado.` }
    if (q > r.stock) return { error: `De ${r.name} solo quedan ${r.stock}.` }
    lines.push({ ...r, q })
  }
  const subtotal = lines.reduce((s, l) => s + l.price * l.q, 0)
  let discount = 0
  if (coupon) {
    const c = await findCoupon(coupon, d.query)
    if (!c.coupon) return { error: c.error, badCoupon: true }
    discount = applyCoupon(c.coupon, lines).cents
  }
  const totalCents = subtotal - discount
  if (!code) return { code: newCode(), totalCents }

  const point = pt.rows[0].name + (pt.rows[0].address ? ` (${pt.rows[0].address})` : '')
  // Un cupón que no llega a descontar no se apunta, para no gastarle un uso.
  const used = discount > 0 ? coupon : null
  let fresh = false
  try {
    await d.tx(async (q) => {
      if (used) {
        const c = await findCoupon(used, q, true)
        // Si es el mismo pedido repetido, su propio uso no cuenta como agotado.
        if (!c.coupon && !(await q('SELECT 1 FROM orders WHERE code = $1', [code])).rows.length) throw new Stop(c.error!, true)
      }
      // Si el mismo pedido llega dos veces (doble toque, reintento), se guarda una.
      const o = await q<{ id: number }>(
        `INSERT INTO orders (code, customer, point, pickup_day, pickup_time, total_cents, notes, coupon, discount_cents) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (code) DO NOTHING RETURNING id`,
        [code, name, point, day, time, totalCents, notes, used, discount],
      )
      if (!o.rows[0]) return
      // Siempre en el mismo orden, para que dos pedidos a la vez no se bloqueen entre sí.
      for (const l of [...lines].sort((a, b) => a.id - b.id)) {
        const left = await q('UPDATE products SET stock = stock - $2 WHERE id = $1 AND stock >= $2 RETURNING stock', [l.id, l.q])
        if (!left.rows.length) throw new Stop(`Se acaban de llevar las últimas unidades de ${l.name}.`)
      }
      for (const l of lines) {
        await q('INSERT INTO order_items (order_id, product_id, product_name, flavor_name, qty, unit_cents, taken) VALUES ($1,$2,$3,$4,$5,$6,$5)', [
          o.rows[0].id, l.id, l.brand, l.name, l.q, l.price,
        ])
      }
      fresh = true
    })
  } catch (e) {
    if (e instanceof Stop) return { error: e.message, badCoupon: e.badCoupon || undefined }
    throw e
  }
  if (!fresh) return { code, totalCents }

  const money = (c: number) => (c / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })
  const hold = await holdHours()
  const notice = [
    `🛎️ Pedido nuevo · ${code}`,
    '',
    `👤 ${name}`,
    `🗓️ ${day}, ${time}`,
    `📍 ${point}`,
    '',
    ...lines.map((l) => `${l.q} × ${l.name}`),
    '',
    `💶 ${money(totalCents)}${used ? ` (cupón ${used}: −${money(discount)})` : ''}`,
    ...(notes ? ['', `📝 ${notes}`] : []),
    '',
    hold ? `Unidades apartadas. Confírmalo en menos de ${hold === 1 ? '1 hora' : `${hold} horas`} o volverán a la tienda.` : 'Unidades apartadas hasta que lo confirmes o lo canceles.',
  ].join('\n')
  return { code, totalCents, notice }
}
