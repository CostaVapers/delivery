import Link from 'next/link'
import { isAdmin } from '@/lib/auth'
import { euros, listProducts, LOW_STOCK, puffsLabel, type Product } from '@/lib/catalog'
import { VapeArt } from '../VapeArt'
import { deleteProduct, moveProduct, toggleProduct } from './actions'
import Confirm from './Confirm'
import StockField from './StockField'

function Item({ p, first, last }: { p: Product; first: boolean; last: boolean }) {
  return (
    <div className="item sabor">
      <div className={`pic${p.cutout ? ' cut' : ''}`} style={p.tint ? { ['--tint' as string]: p.tint } : undefined}>
        {p.image ? <img src={p.image} alt="" loading="lazy" /> : <VapeArt seed={p.name} />}
      </div>
      <div>
        <b>{p.name}</b>
        <small>
          {p.brand} · {euros(p.priceCents)}
          {p.puffs ? ` · ${puffsLabel(p.puffs)}` : ''}
          {p.reserved ? <span style={{ color: 'var(--gold)' }}> · {p.reserved} {p.reserved === 1 ? 'apartada' : 'apartadas'} en pedidos</span> : null}
          {p.visible && p.stock <= 0 ? <span style={{ color: 'var(--bad)' }}> · Agotado</span> : null}
          {p.visible && p.stock > 0 && p.stock <= LOW_STOCK ? <span style={{ color: 'var(--warn)' }}> · Poco stock</span> : null}
        </small>
      </div>
      <StockField id={p.id} name={p.name} stock={p.stock} visible={p.visible} />
      <div className="actions">
        {p.visible && (
          <>
            <form action={moveProduct}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="dir" value={-1} />
              <button className="sbtn" disabled={first} aria-label={`Subir ${p.name}`}>↑</button>
            </form>
            <form action={moveProduct}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="dir" value={1} />
              <button className="sbtn" disabled={last} aria-label={`Bajar ${p.name}`}>↓</button>
            </form>
            <form action={toggleProduct}>
              <input type="hidden" name="id" value={p.id} />
              <button className="sbtn">Quitar de la tienda</button>
            </form>
          </>
        )}
        <Link className="sbtn" href={`/admin/producto/${p.id}`}>
          Editar
        </Link>
        {!p.visible && <Confirm action={deleteProduct} id={p.id} message={`¿Borrar «${p.name}»? No se puede deshacer.`} />}
      </div>
    </div>
  )
}

export default async function AdminProducts({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  if (!(await isAdmin())) return null
  const [products, { ok }] = await Promise.all([listProducts({ includeHidden: true }), searchParams])
  const on = products.filter((p) => p.visible)
  const off = products.filter((p) => !p.visible)
  return (
    <>
      <div className="row between">
        <h2 className="group" style={{ margin: 0 }}>
          En la tienda <small>{on.length} sabores · {on.reduce((s, p) => s + p.stock, 0)} uds.</small>
        </h2>
        <Link className="sbtn gold" href="/admin/producto/nuevo">
          + Añadir sabor
        </Link>
      </div>
      {ok && <p className="good">Guardado: {ok}</p>}
      <div className="list" style={{ marginTop: 14 }}>
        {on.map((p, i) => (
          <Item key={p.id} p={p} first={i === 0} last={i === on.length - 1} />
        ))}
        {!on.length && <p className="empty">No hay ningún sabor a la venta. Pon uno de los de abajo.</p>}
      </div>
      {off.length > 0 && (
        <>
          <h2 className="group">
            Guardados <small>{off.length} sabores que no se ven en la tienda</small>
          </h2>
          <p className="mut" style={{ marginTop: 0 }}>
            Cuando te llegue uno, escribe las unidades y pulsa «Poner en la tienda».
          </p>
          <div className="list">
            {off.map((p) => (
              <Item key={p.id} p={p} first last />
            ))}
          </div>
        </>
      )}
    </>
  )
}
