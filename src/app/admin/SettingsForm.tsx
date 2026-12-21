'use client'
import { useActionState } from 'react'
import { saveSettings, type FormState } from './actions'

export default function SettingsForm({ phone }: { phone: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSettings, {})
  const shown = phone.startsWith('34') && phone.length === 11 ? phone.slice(2) : phone
  return (
    <form action={action}>
      <label className="field">
        <span>Móvil de WhatsApp que recibe los pedidos</span>
        <input className="input" name="whatsapp" inputMode="tel" defaultValue={shown} required />
      </label>
      {state.error && <p className="err">{state.error}</p>}
      {state.ok && <p className="good">{state.ok}</p>}
      <button className="sbtn gold" style={{ height: 46 }} disabled={pending}>
        Guardar
      </button>
    </form>
  )
}
