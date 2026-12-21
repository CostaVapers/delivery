'use client'
import { startTransition, useActionState, useEffect, useState } from 'react'
import { hhmm } from '@/lib/schedule'
import { addClosure, type FormState } from './actions'
import { HOURS } from './WeekForm'

export default function ClosureForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addClosure, {})
  const [partial, setPartial] = useState(false)
  const [from, setFrom] = useState('')
  const [fresh, setFresh] = useState(0)
  useEffect(() => {
    if (state.ok) setFresh((n) => n + 1), setPartial(false), setFrom('')
  }, [state])
  return (
    <form
      key={fresh}
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        startTransition(() => action(fd))
      }}
    >
      <div className="three">
        <label className="field">
          <span>Desde el día</span>
          <input className="input" type="date" name="from" min={today} required value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field">
          <span>Hasta (si son varios)</span>
          <input className="input" type="date" name="to" min={from || today} />
        </label>
        <label className="field">
          <span>Motivo (solo lo ves tú)</span>
          <input className="input" name="note" maxLength={80} placeholder="Ej. Vacaciones" />
        </label>
      </div>
      <label className="switch" style={{ marginBottom: 14 }}>
        <input type="checkbox" name="partial" checked={partial} onChange={(e) => setPartial(e.target.checked)} /> Cerrar solo unas horas
      </label>
      {partial && (
        <div className="two">
          <label className="field">
            <span>Cierras a las</span>
            <select className="input" name="start" defaultValue={960}>{HOURS.map((m) => <option key={m} value={m}>{hhmm(m)}</option>)}</select>
          </label>
          <label className="field">
            <span>Vuelves a abrir a las</span>
            <select className="input" name="end" defaultValue={1080}>{[...HOURS, 1440].map((m) => <option key={m} value={m}>{m === 1440 ? 'No abro más ese día' : hhmm(m)}</option>)}</select>
          </label>
        </div>
      )}
      {state.error && <p className="err">{state.error}</p>}
      {state.ok && <p className="good" style={{ margin: '0 0 12px' }}>{state.ok}</p>}
      <div>
        <button className="sbtn gold" style={{ height: 46 }} disabled={pending}>{pending ? 'Guardando…' : 'Añadir cierre'}</button>
      </div>
    </form>
  )
}
