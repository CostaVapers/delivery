import type { CouponKind } from './discount'

type Parsed = { code: string; kind: CouponKind; value: number; buy: number; pay: number; minCents: number; maxUses: number | null; until: string | null }

const num = (raw: FormDataEntryValue | null) => Number(String(raw ?? '').replace(/\s|€|%/g, '').replace(',', '.'))
const whole = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max

/** Lee y comprueba el formulario de un cupón. */
export function readCoupon(fd: FormData): Parsed | { error: string } {
  const code = String(fd.get('code') ?? '').toUpperCase().replace(/\s+/g, '')
  if (!/^[A-Z0-9ÑÇ_-]{3,24}$/.test(code)) return { error: 'El código lleva entre 3 y 24 letras o números, sin espacios. Ejemplo: VERANO10' }
  const kind = String(fd.get('kind')) as CouponKind
  const base = { code, kind, value: 0, buy: 0, pay: 0 }
  if (kind === 'percent') {
    base.value = num(fd.get('percent'))
    if (!whole(base.value, 1, 100)) return { error: 'El porcentaje tiene que ser un número entero del 1 al 100.' }
  } else if (kind === 'amount') {
    base.value = Math.round(num(fd.get('amount')) * 100)
    if (!whole(base.value, 1, 100_000)) return { error: 'Escribe cuántos euros descuenta. Ejemplo: 5 o 2,50' }
  } else if (kind === 'bundle') {
    base.buy = num(fd.get('buy'))
    base.pay = num(fd.get('pay'))
    if (!whole(base.buy, 2, 50) || !whole(base.pay, 1, 49) || base.pay >= base.buy) return { error: 'En «lleva y paga», lo que paga tiene que ser menos de lo que lleva. Ejemplo: lleva 3 y paga 2.' }
  } else if (kind === 'unit') {
    base.buy = num(fd.get('from'))
    base.value = Math.round(num(fd.get('perunit')) * 100)
    if (!whole(base.buy, 1, 100)) return { error: 'Escribe a partir de cuántos pods se aplica. Ejemplo: 3' }
    if (!whole(base.value, 1, 100_000)) return { error: 'Escribe cuántos euros descuenta cada pod. Ejemplo: 1 o 0,50' }
  } else return { error: 'Elige el tipo de oferta.' }
  const min = String(fd.get('min') ?? '').trim()
  const minCents = min ? Math.round(num(fd.get('min')) * 100) : 0
  if (!whole(minCents, 0, 1_000_000)) return { error: 'La compra mínima no es válida.' }
  const uses = String(fd.get('uses') ?? '').trim()
  const maxUses = uses ? num(fd.get('uses')) : null
  if (maxUses !== null && !whole(maxUses, 1, 100_000)) return { error: 'El máximo de usos tiene que ser un número, o déjalo vacío.' }
  const until = String(fd.get('until') ?? '').trim() || null
  if (until && (!/^\d{4}-\d\d-\d\d$/.test(until) || Number.isNaN(Date.parse(until)))) return { error: 'La fecha no es válida.' }
  return { ...base, minCents, maxUses, until }
}
