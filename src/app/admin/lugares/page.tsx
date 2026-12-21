import { isAdmin } from '@/lib/auth'
import { listPoints } from '@/lib/catalog'
import { deletePoint, movePoint, togglePoint } from '../actions'
import Confirm from '../Confirm'
import PointForm from '../PointForm'

export default async function Points() {
  if (!(await isAdmin())) return null
  const points = await listPoints({ includeInactive: true })
  return (
    <>
      <div className="panel">
        <div className="label" style={{ marginTop: 0 }}>
          Añadir lugar
        </div>
        <PointForm />
      </div>
      <div className="list">
        {points.map((p, i) => (
          <div className="item" key={p.id} style={{ gridTemplateColumns: '1fr auto', opacity: p.active ? 1 : 0.6 }}>
            <div>
              <PointForm point={p} />
              {!p.active && <span className="hidden-tag" style={{ marginLeft: 0 }}>OCULTO</span>}
            </div>
            <div className="actions">
              <form action={movePoint}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="dir" value={-1} />
                <button className="sbtn" disabled={i === 0} aria-label="Subir">↑</button>
              </form>
              <form action={movePoint}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="dir" value={1} />
                <button className="sbtn" disabled={i === points.length - 1} aria-label="Bajar">↓</button>
              </form>
              <form action={togglePoint}>
                <input type="hidden" name="id" value={p.id} />
                <button className="sbtn">{p.active ? 'Ocultar' : 'Mostrar'}</button>
              </form>
              <Confirm action={deletePoint} id={p.id} message={`¿Borrar «${p.name}»?`} />
            </div>
          </div>
        ))}
        {!points.length && <p className="empty">Sin lugares, los clientes no pueden hacer pedidos. Añade al menos uno.</p>}
      </div>
    </>
  )
}
