/**
 * Base de datos.
 * Con DATABASE_URL usa PostgreSQL (en Vercel, Neon). Sin ella, PGlite: un PostgreSQL
 * integrado que guarda los datos en ./data/db para probar en tu ordenador sin instalar nada.
 * Las tablas se crean solas la primera vez.
 */
import path from 'node:path'
import fs from 'node:fs'
import { SABORES } from './sabores'

type Rows<T> = { rows: T[] }
export type Query = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<Rows<T>>
export type Db = {
  query: Query
  exec(sql: string): Promise<void>
  /** Todo lo de dentro se guarda junto o no se guarda nada. */
  tx<T>(fn: (q: Query) => Promise<T>): Promise<T>
}

const SCHEMA = `
-- Cada producto es un sabor: un pod con su foto y su stock. La marca agrupa en la tienda.
CREATE TABLE IF NOT EXISTS products (
  id serial PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  puffs integer,
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  visible boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0,
  image bytea,
  image_v integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE products ADD COLUMN IF NOT EXISTS brand text NOT NULL DEFAULT 'Vapsolo';
ALTER TABLE products ADD COLUMN IF NOT EXISTS stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0);
-- Foto oficial que viene con la web (public/sabores/<art>.webp). Si se sube otra, manda la subida.
ALTER TABLE products ADD COLUMN IF NOT EXISTS art text;
CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value text NOT NULL
);
CREATE TABLE IF NOT EXISTS pickup_points (
  id serial PRIMARY KEY,
  name text NOT NULL,
  address text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS orders (
  id serial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  customer text NOT NULL,
  point text NOT NULL,
  pickup_day text NOT NULL,
  pickup_time text NOT NULL,
  total_cents integer NOT NULL,
  status text NOT NULL DEFAULT 'pendiente',
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Lo que el cliente quiera contar, y el cupón con lo que descontó (total_cents ya lo lleva restado).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS notes text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_cents integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS orders_coupon_idx ON orders(coupon) WHERE coupon IS NOT NULL;
-- Días u horas en los que no se puede recoger. Sin horas, el día entero.
CREATE TABLE IF NOT EXISTS closures (
  id serial PRIMARY KEY,
  from_day date NOT NULL,
  to_day date NOT NULL CHECK (to_day >= from_day),
  start_min integer,
  end_min integer,
  note text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS coupons (
  id serial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  kind text NOT NULL,
  value integer NOT NULL DEFAULT 0,
  buy integer NOT NULL DEFAULT 0,
  pay integer NOT NULL DEFAULT 0,
  min_cents integer NOT NULL DEFAULT 0,
  max_uses integer,
  until date,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Tipos de oferta. Se rehace para que las bases antiguas acepten los nuevos.
ALTER TABLE coupons DROP CONSTRAINT IF EXISTS coupons_kind_check;
ALTER TABLE coupons ADD CONSTRAINT coupons_kind_check CHECK (kind IN ('percent', 'amount', 'bundle', 'unit'));
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status, created_at);
CREATE TABLE IF NOT EXISTS order_items (
  id serial PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  -- Marca y sabor tal y como estaban al pedir.
  product_name text NOT NULL,
  flavor_name text NOT NULL,
  qty integer NOT NULL,
  unit_cents integer NOT NULL,
  -- Unidades apartadas del stock para este pedido. Vuelven si se cancela o caduca.
  taken integer NOT NULL DEFAULT 0
);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS product_id integer REFERENCES products(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items(order_id);
INSERT INTO settings (key, value) VALUES ('whatsapp', '34644050707') ON CONFLICT (key) DO NOTHING;
CREATE TABLE IF NOT EXISTS login_attempts (
  ip text PRIMARY KEY,
  count integer NOT NULL,
  reset_at timestamptz NOT NULL
);
`

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL
  if (url) {
    const { Pool } = await import('pg')
    const pool = new Pool({ connectionString: url, max: 5 })
    return {
      query: (sql, params) => pool.query(sql, params as unknown[]) as never,
      exec: async (sql) => {
        const c = await pool.connect()
        try {
          await c.query(sql)
        } finally {
          c.release()
        }
      },
      tx: async (fn) => {
        const c = await pool.connect()
        try {
          await c.query('BEGIN')
          const r = await fn(((sql: string, params?: unknown[]) => c.query(sql, params)) as Query)
          await c.query('COMMIT')
          return r
        } catch (e) {
          await c.query('ROLLBACK').catch(() => {})
          throw e
        } finally {
          c.release()
        }
      },
    }
  }
  if (process.env.VERCEL) {
    throw new Error('Falta DATABASE_URL. En Vercel: Storage → conectar una base Neon (Postgres) al proyecto y volver a desplegar.')
  }
  const { PGlite } = await import('@electric-sql/pglite')
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), 'data', 'db')
  if (dir !== 'memory://') fs.mkdirSync(path.dirname(dir), { recursive: true })
  const client = new PGlite(dir)
  return {
    query: (sql, params) => client.query(sql, params) as never,
    exec: async (sql) => {
      await client.exec(sql)
    },
    tx: (fn) => client.transaction((t) => fn(((sql: string, params?: unknown[]) => t.query(sql, params)) as Query)),
  }
}

async function init(): Promise<Db> {
  const db = await open()
  // El bloqueo evita que dos arranques simultáneos en Vercel creen las tablas a la vez.
  await db.exec(`BEGIN; SELECT pg_advisory_xact_lock(727274); ${SCHEMA} COMMIT;`)
  if (process.env.SEED !== '0') await seed(db)
  return db
}

const store = globalThis as typeof globalThis & { __cvDb?: Promise<Db> }

export function db(): Promise<Db> {
  if (!store.__cvDb) {
    store.__cvDb = init().catch((e) => {
      store.__cvDb = undefined
      throw e
    })
  }
  return store.__cvDb
}

/** Stock de partida de los sabores que hay en tienda, hasta que el dueño ponga el real en el panel. */
const FIRST_STOCK = 10

/** Modelos de ejemplo de la primera versión de la web, cuando cada producto tenía varios sabores. */
const OLD_EXAMPLES = ['Pro', 'Sixer', 'Super', 'Mini', 'King', 'Twin', 'Crystal', 'Max', 'Air', 'Ultra'].map((n) => 'Vapsolo ' + n)

/**
 * Carga los sabores una sola vez; lo que se borre desde el panel no vuelve.
 * Los que no había en tienda entran guardados (visible = false), con su foto lista.
 */
async function seed(db: Db) {
  await db.tx(async (q) => {
    const first = await q("INSERT INTO settings (key, value) VALUES ('sabores', '1') ON CONFLICT DO NOTHING RETURNING key")
    if (!first.rows.length) return
    // Si la base viene de la versión anterior: fuera los modelos de ejemplo, y lo demás se oculta sin borrarlo.
    await q('DELETE FROM products WHERE name = ANY($1::text[])', [OLD_EXAMPLES])
    await q('UPDATE products SET visible = false, position = position + 1000')
    for (const [pos, s] of SABORES.entries()) {
      await q(
        `INSERT INTO products (brand, name, description, puffs, price_cents, stock, visible, position, art)
         VALUES ('Vapsolo',$1,$2,65000,1200,$3,$4,$5,$6)`,
        [s.name, s.es, s.have ? FIRST_STOCK : 0, !!s.have, pos, s.slug],
      )
    }
    const points = await q<{ n: number }>('SELECT count(*)::int AS n FROM pickup_points')
    if (points.rows[0].n === 0) {
      await q(`INSERT INTO pickup_points (name, address, position) VALUES
        ('Punto de ejemplo 1', 'Calle Ejemplo 1, Motril', 0),
        ('Punto de ejemplo 2', 'Paseo Marítimo, Playa Granada', 1)`)
    }
  })
}
