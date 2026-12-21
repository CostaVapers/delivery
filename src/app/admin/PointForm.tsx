'use client'
import { useActionState, useEffect, useRef } from 'react'
import type { PickupPoint } from '@/lib/catalog'
import { savePoint, type FormState } from './actions'

export default function PointForm({ point }: { point?: PickupPoint }) {
  const [state, action, pending] = useActionState<FormState, FormData>(savePoint, {})
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state.ok && !point) ref.current?.reset()
  }, [state, point])
  return (
    <form ref={ref} action={action}>
      <input type="hidden" name="id" value={point?.id ?? ''} />
      <div className="two" style={{ gridTemplateColumns: '1fr 1.4fr auto', alignItems: 'end' }}>
        <label className="field" style={{ marginBottom: 0 }}>
          <span>Nombre</span>
          <input className="input" name="name" required maxLength={80} defaultValue={point?.name} placeholder="Ej. Puerto de Motril" />
        </label>
        <label className="field" style={{ marginBottom: 0 }}>
          <span>Dirección</span>
          <input className="input" name="address" maxLength={200} defaultValue={point?.address} placeholder="Calle, número, zona" />
        </label>
        <button className={`sbtn${point ? '' : ' gold'}`} style={{ height: 50 }} disabled={pending}>
          {point ? 'Guardar' : 'Añadir'}
        </button>
      </div>
      {state.error && <p className="err" style={{ marginTop: 8 }}>{state.error}</p>}
      {state.ok && <p className="good" style={{ margin: '8px 0 0' }}>{state.ok}</p>}
    </form>
  )
}
