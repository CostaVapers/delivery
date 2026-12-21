import type { CouponRule } from '@/lib/discount'
import type { OrderInput, OrderResult } from '@/lib/order'

async function post<T>(url: string, body: unknown): Promise<T | { error: string }> {
  try {
    // `keepalive` termina de guardar el pedido aunque el móvil ya haya saltado a WhatsApp.
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true })
    return await r.json()
  } catch {
    return { error: 'No hay conexión. Inténtalo otra vez.' }
  }
}

export const sendOrder = (input: OrderInput): Promise<OrderResult> => post<OrderResult>('/api/pedido', input)
export const checkCoupon = (code: string): Promise<{ rule?: CouponRule; error?: string }> => post('/api/cupon', { code })
