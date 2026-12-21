import { clientIp, tooMany } from '@/lib/auth'
import { findCoupon, normalizeCode, ruleOf } from '@/lib/coupons'
import { db } from '@/lib/db'

/** Comprueba un cupón. Está limitado para que nadie los adivine probando. */
export async function POST(req: Request) {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return Response.json({ error: 'Petición no válida.' }, { status: 415 })
  let code = ''
  try {
    code = normalizeCode((await req.json())?.code)
  } catch {}
  if (!code) return Response.json({ error: 'Escribe el código.' })
  if (await tooMany('cupon:' + (await clientIp()), 15, 10)) return Response.json({ error: 'Demasiados intentos. Espera unos minutos.' })
  const r = await findCoupon(code, (await db()).query)
  return Response.json(r.coupon ? { rule: ruleOf(r.coupon) } : { error: r.error })
}
