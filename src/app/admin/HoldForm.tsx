'use client'
import { useActionState } from 'react'
import { saveHold, type FormState } from './actions'

const CHOICES: [number, string][] = [[2, '2 horas'], [4, '4 horas'], [8, '8 horas'], [12, '12 horas'], [24, '24 horas'], [48, '2 días'], [0, 'Hasta que yo lo confirme o lo cancele']]

export default function HoldForm({ hours }: { hours: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveHold, {})
  return (
    <form action={action}>
      <h2 className="group" style={{ margin: '0 0 10px' }}>Pedidos sin confirmar</h2>
      <p className="mut" style={{ marginTop: 0 }}>Al entrar un pedido, sus unidades se apartan. Si no lo confirmas en este tiempo, vuelven solas a la tienda.</p>
      <label className="field">
        <span>Guardar las unidades</span>
        <select className="input" name="hours" key={hours} defaultValue={hours}>{CHOICES.map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select>
      </label>
      {state.error && <p className="err">{state.error}</p>}
      {state.ok && <p className="good" style={{ margin: '0 0 12px' }}>{state.ok}</p>}
      <button className="sbtn gold" style={{ height: 46 }} disabled={pending}>Guardar</button>
    </form>
  )
}
