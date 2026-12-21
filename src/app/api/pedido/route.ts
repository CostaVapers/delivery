import { after } from 'next/server'
import { placeOrder } from '@/lib/order'
import { notify } from '@/lib/telegram'

export async function POST(req: Request) {
  // Exigir JSON impide que otra web mande pedidos con un formulario.
  if (!req.headers.get('content-type')?.startsWith('application/json')) return Response.json({ error: 'Petición no válida.' }, { status: 415 })
  const body = await req.text()
  if (body.length > 10_000) return Response.json({ error: 'Petición no válida.' }, { status: 413 })
  let input
  try {
    input = JSON.parse(body)
  } catch {
    return Response.json({ error: 'Petición no válida.' }, { status: 400 })
  }
  const { notice, ...result } = await placeOrder(input)
  // El aviso sale después de responder: el cliente no espera a Telegram.
  if (notice) after(() => notify(notice))
  return Response.json(result)
}
