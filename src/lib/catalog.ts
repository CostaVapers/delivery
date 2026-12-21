import { db } from './db'
import { releaseExpired } from './stock'
import { skyOf, tintOf, type Sky } from './sabores'

/** Con estas unidades o menos, la tienda muestra «Poco stock». */
export const LOW_STOCK = 3

/** Un producto es un sabor de una marca. */
export type Product = {
  id: number
  brand: string
  name: string
  description: string
  puffs: number | null
  priceCents: number
  stock: number
  /** Apartadas en pedidos sin confirmar. Solo se rellena para el panel. */
  reserved: number
  visible: boolean
  image: string | null
  /** La imagen es la foto oficial recortada, sin fondo (no una subida desde el panel). */
  cutout: boolean
  tint: string | null
  /** Paisaje que le toca en la tienda. */
  sky: Sky | null
}

type Row = {
  id: number
  brand: string
  name: string
  description: string
  puffs: number | null
  price_cents: number
  stock: number
  visible: boolean
  art: string | null
  has_image: boolean
  reserved: number
  image_v: number
}

export async function listProducts(opts: { includeHidden?: boolean } = {}): Promise<Product[]> {
  await releaseExpired()
  const { rows } = await (await db()).query<Row>(
    `SELECT id, brand, name, description, puffs, price_cents, stock, visible, art,
            image IS NOT NULL AS has_image, image_v,
            ${
              opts.includeHidden
                ? `(SELECT COALESCE(sum(i.taken), 0)::int FROM order_items i JOIN orders o ON o.id = i.order_id
                     WHERE i.product_id = products.id AND o.status = 'pendiente')`
                : '0'
            } AS reserved
       FROM products ${opts.includeHidden ? '' : 'WHERE visible'}
      ORDER BY position, id`,
  )
  return rows.map((r) => ({
    id: r.id,
    brand: r.brand,
    name: r.name,
    description: r.description,
    puffs: r.puffs,
    priceCents: r.price_cents,
    stock: r.stock,
    reserved: r.reserved,
    visible: r.visible,
    image: r.has_image ? `/img/${r.id}?v=${r.image_v}` : r.art ? `/sabores/${r.art}.webp` : null,
    cutout: !r.has_image && !!r.art,
    tint: tintOf(r.art),
    sky: skyOf(r.art),
  }))
}

export async function getProduct(id: number) {
  return (await listProducts({ includeHidden: true })).find((p) => p.id === id) ?? null
}

export function euros(cents: number) {
  return (cents / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })
}

export function puffsLabel(n: number) {
  return n >= 1000 ? `${(n / 1000).toLocaleString('es-ES')}K caladas` : `${n} caladas`
}

export type PickupPoint = {
  id: number
  name: string
  address: string
  active: boolean
}

export async function listPoints(opts: { includeInactive?: boolean } = {}): Promise<PickupPoint[]> {
  const { rows } = await (await db()).query<PickupPoint>(
    `SELECT id, name, address, active FROM pickup_points
      ${opts.includeInactive ? '' : 'WHERE active'} ORDER BY position, id`,
  )
  return rows
}

export type OrderStatus = 'pendiente' | 'confirmado' | 'cancelado' | 'caducado'
export type Order = {
  id: number
  code: string
  customer: string
  point: string
  pickupDay: string
  pickupTime: string
  totalCents: number
  notes: string
  coupon: string | null
  discountCents: number
  status: OrderStatus
  createdAt: string
  items: { productName: string; flavorName: string; qty: number; unitCents: number }[]
}

export async function listOrders(limit = 100): Promise<Order[]> {
  await releaseExpired()
  const d = await db()
  const { rows } = await d.query<{
    id: number; code: string; customer: string; point: string; pickup_day: string; pickup_time: string
    total_cents: number; notes: string; coupon: string | null; discount_cents: number; status: OrderStatus; created_at: Date
  }>(
    `SELECT * FROM orders ORDER BY (status = 'pendiente') DESC, created_at DESC LIMIT $1`,
    [limit],
  )
  if (!rows.length) return []
  const items = await d.query<{ order_id: number; product_name: string; flavor_name: string; qty: number; unit_cents: number }>(
    'SELECT order_id, product_name, flavor_name, qty, unit_cents FROM order_items WHERE order_id = ANY($1::int[]) ORDER BY id',
    [rows.map((r) => r.id)],
  )
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    customer: r.customer,
    point: r.point,
    pickupDay: r.pickup_day,
    pickupTime: r.pickup_time,
    totalCents: r.total_cents,
    notes: r.notes,
    coupon: r.coupon,
    discountCents: r.discount_cents,
    status: r.status,
    createdAt: new Date(r.created_at).toISOString(),
    items: items.rows
      .filter((i) => i.order_id === r.id)
      .map((i) => ({ productName: i.product_name, flavorName: i.flavor_name, qty: i.qty, unitCents: i.unit_cents })),
  }))
}

export async function pendingOrders() {
  const { rows } = await (await db()).query<{ n: number }>("SELECT count(*)::int AS n FROM orders WHERE status = 'pendiente'")
  return rows[0].n
}
