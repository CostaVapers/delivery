import { isAdmin } from '@/lib/auth'
import { euros, listOrders } from '@/lib/catalog'
import { holdHours } from '@/lib/stock'
import { cancelOrder, confirmOrder, deleteOrder } from '../actions'
import Confirm from '../Confirm'

const when = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default async function Orders({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  if (!(await isAdmin())) return null
  const [orders, { aviso }, hours] = await Promise.all([listOrders(), searchParams, holdHours()])
  return (
    <>
      <p className="mut" style={{ marginTop: 0 }}>
        Cada pedido llega aquí y a tu WhatsApp con el mismo número. Sus unidades quedan <b>apartadas</b> desde que entra; si lo cancelas{hours ? `, o pasan ${hours} horas sin que lo confirmes` : ''}, vuelven a la tienda.
      </p>
      {aviso && <div className="warn-box">{aviso}</div>}
      <div className="list">
        {orders.map((o) => (
          <article className={`order ${o.status}`} key={o.id}>
            <header>
              <b>
                Nº {o.code} · {o.customer}
              </b>
              <span className={`status ${o.status}`}>{o.status}</span>
            </header>
            <small className="mut">
              📍 {o.point} · 🗓️ {o.pickupDay} a las {o.pickupTime} · hecho el {when(o.createdAt)}
            </small>
            <ul>
              {o.items.map((i, k) => (
                <li key={k}>
                  {i.qty} × {i.productName} {i.flavorName}
                </li>
              ))}
            </ul>
            {o.notes && <p className="note">{o.notes}</p>}
            <div className="row between" style={{ flexWrap: 'wrap' }}>
              <span>
                <b style={{ color: 'var(--gold-hi)' }}>{euros(o.totalCents)}</b>
                {o.coupon && <small className="mut"> · cupón {o.coupon}: −{euros(o.discountCents)}</small>}
              </span>
              <div className="actions">
                {(o.status === 'pendiente' || o.status === 'caducado') && (
                  <form action={confirmOrder}>
                    <input type="hidden" name="id" value={o.id} />
                    <button className={`sbtn${o.status === 'pendiente' ? ' gold' : ''}`}>{o.status === 'pendiente' ? 'Confirmar' : 'Confirmar igualmente'}</button>
                  </form>
                )}
                {(o.status === 'pendiente' || o.status === 'confirmado') && (
                  <Confirm
                    action={cancelOrder}
                    id={o.id}
                    label="Cancelar"
                    message={`¿Cancelar el pedido ${o.code}? Las unidades vuelven al stock.`}
                  />
                )}
                {(o.status === 'cancelado' || o.status === 'caducado') && <Confirm action={deleteOrder} id={o.id} message={`¿Borrar el pedido ${o.code}?`} />}
              </div>
            </div>
          </article>
        ))}
        {!orders.length && <p className="empty">Todavía no hay pedidos.</p>}
      </div>
    </>
  )
}
