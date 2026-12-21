/** Reglas de los cupones. Las usan igual la cesta (para enseñar el descuento al momento) y el servidor (que es quien manda). */
export type CouponKind = 'percent' | 'amount' | 'bundle' | 'unit'
export type CouponRule = {
  code: string
  kind: CouponKind
  /** percent: tanto por ciento. amount: céntimos. unit: céntimos menos en cada pod. bundle: no se usa. */
  value: number
  /** bundle: lleva `buy` y paga `pay`. unit: a partir de `buy` pods. */
  buy: number
  pay: number
  /** Compra mínima, en céntimos. 0 = sin mínimo. */
  minCents: number
}

const money = (c: number) => (c / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: c % 100 ? 2 : 0 })

export function couponLabel(c: CouponRule) {
  if (c.kind === 'percent') return `${c.value} % de descuento`
  if (c.kind === 'amount') return `${money(c.value)} de descuento`
  if (c.kind === 'unit') return c.buy > 1 ? `Desde ${c.buy} pods, ${money(c.value)} menos cada uno` : `${money(c.value)} menos en cada pod`
  return `Lleva ${c.buy} y paga ${c.pay}`
}

/** Lo que descuenta y, si todavía no descuenta nada, qué falta para que lo haga. */
export function applyCoupon(c: CouponRule, lines: { price: number; q: number }[]): { cents: number; missing?: string } {
  const subtotal = lines.reduce((s, l) => s + l.price * l.q, 0)
  if (subtotal < c.minCents) return { cents: 0, missing: `Te faltan ${money(c.minCents - subtotal)} para poder usarlo.` }
  if (c.kind === 'percent') return { cents: Math.round((subtotal * c.value) / 100) }
  if (c.kind === 'amount') return { cents: Math.min(subtotal, c.value) }
  const count = lines.reduce((s, l) => s + l.q, 0)
  const more = (n: number) => `Añade ${n === 1 ? 'un pod más' : `${n} pods más`} para aprovecharlo.`
  if (c.kind === 'unit') {
    if (count < c.buy) return { cents: 0, missing: more(c.buy - count) }
    return { cents: Math.min(subtotal, lines.reduce((s, l) => s + Math.min(l.price, c.value) * l.q, 0)) }
  }
  // Lleva X y paga Y: en cada grupo completo salen gratis los más baratos.
  const units = lines.flatMap((l) => Array<number>(l.q).fill(l.price)).sort((a, b) => b - a)
  const free = Math.floor(units.length / c.buy) * (c.buy - c.pay)
  if (!free) return { cents: 0, missing: more(c.buy - units.length) }
  return { cents: units.slice(units.length - free).reduce((s, p) => s + p, 0) }
}
