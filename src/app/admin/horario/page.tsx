import { getWeek, listClosures } from '@/lib/agenda'
import { isAdmin } from '@/lib/auth'
import { hhmm, longDay, madridNow, pickupDays } from '@/lib/schedule'
import { closeToday, deleteClosure } from '../actions'
import ClosureForm from '../ClosureForm'
import Confirm from '../Confirm'
import WeekForm from '../WeekForm'

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export default async function Schedule() {
  if (!(await isAdmin())) return null
  const [week, closures] = await Promise.all([getWeek(), listClosures()])
  const now = madridNow()
  const next = pickupDays(week, closures, now)[0]
  const shutToday = closures.some((c) => c.from <= now.iso && now.iso <= c.to && c.start === null)
  return (
    <>
      <div className="panel row between" style={{ flexWrap: 'wrap' }}>
        <span>
          <b>{next ? `Próxima recogida posible: ${next.label.toLowerCase()}, ${next.sub}, a las ${hhmm(next.slots[0])}` : 'Ahora mismo nadie puede elegir recogida'}</b>
          <br />
          <small className="mut">Los pedidos que ya tienes no cambian si cierras un día.</small>
        </span>
        {!shutToday && (
          <form action={closeToday}>
            <button className="sbtn">Cerrar hoy</button>
          </form>
        )}
      </div>

      <div className="panel">
        <h2 className="group" style={{ margin: '0 0 14px' }}>Horario de cada semana</h2>
        <WeekForm key={JSON.stringify(week)} week={week} />
      </div>

      <div className="panel">
        <h2 className="group" style={{ margin: '0 0 14px' }}>Cerrar unos días o unas horas</h2>
        <ClosureForm today={now.iso} />
        <div className="list" style={{ marginTop: closures.length ? 18 : 0 }}>
          {closures.map((c) => (
            <div className="closure" key={c.id}>
              <div>
                <b>{c.from === c.to ? cap(longDay(c.from)) : `Del ${longDay(c.from)} al ${longDay(c.to)}`}</b>
                <small className="mut">
                  {c.start === null || c.end === null ? 'Todo el día' : `De ${hhmm(c.start)} a ${hhmm(c.end)}`}
                  {c.note ? ` · ${c.note}` : ''}
                </small>
              </div>
              <Confirm action={deleteClosure} id={c.id} label="Volver a abrir" message="¿Quitar este cierre? Los clientes podrán volver a elegir esas horas." />
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
