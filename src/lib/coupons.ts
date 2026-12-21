import { db, type Query } from './db'
import type { CouponKind, CouponRule } from './discount'

export type Coupon = CouponRule & { id: number; active: boolean; maxUses: number | null; uses: number; until: string | null; expired: boolean }

type Row = {
  id: number; code: string; kind: CouponKind; value: number; buy: number; pay: number; min_cents: number
  active: boolean; max_uses: number | null; until: string | null; expired: boolean; uses: number
}

export const normalizeCode = (raw: unknown) => String(raw ?? '').toUpperCase().replace(/\s+/g, '').slice(0, 24)

// Los usos se cuentan por los pedidos que lo llevan: si uno se cancela, el uso vuelve solo.
const SELECT = `SELECT c.id, c.code, c.kind, c.value, c.buy, c.pay, c.min_cents, c.active, c.max_uses,
  to_char(c.until, 'YYYY-MM-DD') AS until,
  COALESCE(c.until < (now() AT TIME ZONE 'Europe/Madrid')::date, false) AS expired,
  (SELECT count(*)::int FROM orders o WHERE o.coupon = c.code AND o.status NOT IN ('cancelado', 'caducado') AND o.created_at >= c.created_at) AS uses
  FROM coupons c`
const map = (r: Row): Coupon => ({
  id: r.id, code: r.code, kind: r.kind, value: r.value, buy: r.buy, pay: r.pay, minCents: r.min_cents,
  active: r.active, maxUses: r.max_uses, uses: r.uses, until: r.until, expired: r.expired,
})

export async function listCoupons(): Promise<Coupon[]> {
  return (await (await db()).query<Row>(`${SELECT} ORDER BY c.id DESC`)).rows.map(map)
}

/** El cupón si se puede usar ahora mismo, o por qué no. Con `lock`, nadie más gasta el último uso a la vez. */
export async function findCoupon(code: string, q: Query, lock = false): Promise<{ coupon?: Coupon; error?: string }> {
  if (lock) await q('SELECT id FROM coupons WHERE code = $1 FOR UPDATE', [code])
  const r = (await q<Row>(`${SELECT} WHERE c.code = $1`, [code])).rows[0]
  if (!r || !r.active) return { error: 'Ese cupón no existe.' }
  if (r.expired) return { error: 'Ese cupón ha caducado.' }
  if (r.max_uses !== null && r.uses >= r.max_uses) return { error: 'Ese cupón ya se ha agotado.' }
  return { coupon: map(r) }
}

export const ruleOf = ({ code, kind, value, buy, pay, minCents }: Coupon): CouponRule => ({ code, kind, value, buy, pay, minCents })
