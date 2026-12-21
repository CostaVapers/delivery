'use client'
import { useState, useTransition } from 'react'
import { hhmm, WEEKDAYS, type DayHours, type Week } from '@/lib/schedule'
import { saveWeek, type FormState } from './actions'

/** De 6:00 a 23:30, cada media hora. */
export const HOURS = Array.from({ length: 36 }, (_, i) => 360 + i * 30)

export default function WeekForm({ week }: { week: Week }) {
  const [days, setDays] = useState(week)
  const [state, setState] = useState<FormState>({})
  const [busy, start] = useTransition()
  const set = (i: number, patch: Partial<DayHours>) => (setDays((w) => w.map((d, k) => (k === i ? { ...d, ...patch } : d))), setState({}))
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => setState(await saveWeek(days)))
      }}
    >
      {days.map((d, i) => (
        <div className={`wday${d.open ? '' : ' shut'}`} key={WEEKDAYS[i]}>
          <label className="switch">
            <input type="checkbox" checked={d.open} onChange={(e) => set(i, { open: e.target.checked })} />
            <b>{WEEKDAYS[i]}</b>
          </label>
          {d.open ? (
            <span>
              <select className="input" value={d.from} onChange={(e) => set(i, { from: Number(e.target.value) })} aria-label={`Primera recogida del ${WEEKDAYS[i].toLowerCase()}`}>
                {HOURS.map((m) => <option key={m} value={m}>{hhmm(m)}</option>)}
              </select>
              a
              <select className="input" value={d.to} onChange={(e) => set(i, { to: Number(e.target.value) })} aria-label={`Última recogida del ${WEEKDAYS[i].toLowerCase()}`}>
                {HOURS.map((m) => <option key={m} value={m}>{hhmm(m)}</option>)}
              </select>
            </span>
          ) : (
            <span className="mut">Cerrado</span>
          )}
        </div>
      ))}
      <div className="row" style={{ marginTop: 14, flexWrap: 'wrap' }}>
        <button className="sbtn gold" style={{ height: 46 }} disabled={busy}>{busy ? 'Guardando…' : 'Guardar horario'}</button>
        <button type="button" className="sbtn" style={{ height: 46 }} onClick={() => (setDays((w) => w.map(() => ({ ...w[0] }))), setState({}))}>Poner todos como el lunes</button>
      </div>
      {state.error && <p className="err" style={{ margin: '12px 0 0' }}>{state.error}</p>}
      {state.ok && <p className="good" style={{ margin: '12px 0 0' }}>{state.ok}</p>}
    </form>
  )
}
