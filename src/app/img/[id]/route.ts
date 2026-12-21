import { db } from '@/lib/db'
import { isAdmin } from '@/lib/auth'

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id)
  if (!Number.isInteger(id)) return new Response(null, { status: 404 })
  const { rows } = await (await db()).query<{ image: Uint8Array | null; visible: boolean }>(
    'SELECT image, visible FROM products WHERE id = $1',
    [id],
  )
  const row = rows[0]
  // Las fotos de vapers ocultos solo las ve el administrador.
  if (!row?.image || (!row.visible && !(await isAdmin()))) return new Response(null, { status: 404 })
  return new Response(Buffer.from(row.image), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': row.visible ? 'public, max-age=31536000, immutable' : 'private, no-store',
    },
  })
}
