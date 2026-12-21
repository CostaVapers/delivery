/**
 * Reserva de existencias: las unidades se apartan al entrar el pedido. Si el pedido se cancela,
 * o pasa el plazo sin que nadie lo confirme, vuelven solas a la tienda.
 */
import { db, type Query } from './db'

export const HOLD_HOURS = 12

/** Horas que se guarda un pedido sin confirmar. 0 = no caduca. */
export async function holdHours() {
  const { rows } = await (await db()).query<{ value: string }>("SELECT value FROM settings WHERE key = 'reserva_horas'")
  const n = Number(rows[0]?.value ?? HOLD_HOURS)
  return Number.isInteger(n) && n >= 0 ? n : HOLD_HOURS
}

export async function giveBack(q: Query, orderId: number) {
  await q(
    `UPDATE products p SET stock = p.stock + i.n
       FROM (SELECT product_id, sum(taken)::int AS n FROM order_items WHERE order_id = $1 AND taken > 0 GROUP BY product_id) i
      WHERE i.product_id = p.id`,
    [orderId],
  )
  await q('UPDATE order_items SET taken = 0 WHERE order_id = $1', [orderId])
}

/** Se llama antes de enseñar o gastar stock, así no hace falta ningún programador de tareas. */
export async function releaseExpired() {
  const hours = await holdHours()
  if (!hours) return
  const d = await db()
  const OLD = "status = 'pendiente' AND created_at < now() - make_interval(hours => $1)"
  if (!(await d.query(`SELECT 1 FROM orders WHERE ${OLD} LIMIT 1`, [hours])).rows.length) return
  await d.tx(async (q) => {
    const { rows } = await q<{ id: number }>(`SELECT id FROM orders WHERE ${OLD} ORDER BY id FOR UPDATE SKIP LOCKED`, [hours])
    for (const { id } of rows) {
      await giveBack(q, id)
      await q("UPDATE orders SET status = 'caducado' WHERE id = $1", [id])
    }
  })
}
