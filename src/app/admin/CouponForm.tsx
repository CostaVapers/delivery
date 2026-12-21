'use client'
import { startTransition, useActionState, useEffect, useState } from 'react'
import type { Coupon } from '@/lib/coupons'
import type { CouponKind } from '@/lib/discount'
import { saveCoupon, type FormState } from './actions'

const KINDS: [CouponKind, string, string][] = [
  ['percent', 'Porcentaje', 'Ej. 10 % menos'],
  ['amount', 'Euros', 'Ej. 5 € menos'],
  ['bundle', 'Lleva y paga', 'Ej. 3x2'],
  ['unit', 'Por unidad', 'Ej. desde 3, 1 € menos cada uno'],
]
const eur = (c?: number) => (c ? String(c / 100).replace('.', ',') : '')

export default function CouponForm({ coupon, onDone }: { coupon?: Coupon; onDone?: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveCoupon, {})
  const [kind, setKind] = useState<CouponKind>(coupon?.kind ?? 'percent')
  const [fresh, setFresh] = useState(0)
  useEffect(() => {
    if (!state.ok) return
    if (coupon) onDone?.()
    else setFresh((n) => n + 1)
  }, [state]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    // Se envía a mano para que un error no borre lo escrito.
    <form
      key={fresh}
      className="coupon-form"
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        startTransition(() => action(fd))
      }}
    >
      <input type="hidden" name="id" value={coupon?.id ?? ''} />
      <label className="field">
        <span>Código</span>
        <input className="input code" name="code" required maxLength={24} autoCapitalize="characters" autoComplete="off" spellCheck={false} defaultValue={coupon?.code} placeholder="VERANO10" />
      </label>
      <div className="field">
        <span>Oferta</span>
        <div className="kinds">
          {KINDS.map(([k, label, eg]) => (
            <label className="pick" key={k}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
              <span><b>{label}</b><small>{eg}</small></span>
            </label>
          ))}
        </div>
      </div>
      {kind === 'percent' && (
        <label className="field">
          <span>Cuánto descuenta (%)</span>
          <input className="input" name="percent" inputMode="numeric" required defaultValue={coupon?.kind === 'percent' ? coupon.value : ''} placeholder="10" />
        </label>
      )}
      {kind === 'amount' && (
        <label className="field">
          <span>Cuánto descuenta (€)</span>
          <input className="input" name="amount" inputMode="decimal" required defaultValue={coupon?.kind === 'amount' ? eur(coupon.value) : ''} placeholder="5" />
        </label>
      )}
      {kind === 'bundle' && (
        <div className="two">
          <label className="field">
            <span>Lleva</span>
            <input className="input" name="buy" inputMode="numeric" required defaultValue={coupon?.buy || ''} placeholder="3" />
          </label>
          <label className="field">
            <span>Paga</span>
            <input className="input" name="pay" inputMode="numeric" required defaultValue={coupon?.pay || ''} placeholder="2" />
          </label>
        </div>
      )}
      {kind === 'unit' && (
        <div className="two">
          <label className="field">
            <span>A partir de (pods)</span>
            <input className="input" name="from" inputMode="numeric" required defaultValue={coupon?.kind === 'unit' ? coupon.buy : ''} placeholder="3" />
          </label>
          <label className="field">
            <span>Descuento por cada pod (€)</span>
            <input className="input" name="perunit" inputMode="decimal" required defaultValue={coupon?.kind === 'unit' ? eur(coupon.value) : ''} placeholder="1" />
          </label>
        </div>
      )}
      <div className="three">
        <label className="field">
          <span>Compra mínima (€)</span>
          <input className="input" name="min" inputMode="decimal" defaultValue={eur(coupon?.minCents)} placeholder="Sin mínimo" />
        </label>
        <label className="field">
          <span>Usos en total</span>
          <input className="input" name="uses" inputMode="numeric" defaultValue={coupon?.maxUses ?? ''} placeholder="Sin límite" />
        </label>
        <label className="field">
          <span>Último día</span>
          <input className="input" name="until" type="date" defaultValue={coupon?.until ?? ''} />
        </label>
      </div>
      {state.error && <p className="err">{state.error}</p>}
      {state.ok && !coupon && <p className="good" style={{ margin: '0 0 12px' }}>{state.ok}</p>}
      <div className="row">
        <button className="sbtn gold" style={{ height: 46 }} disabled={pending}>{pending ? 'Guardando…' : coupon ? 'Guardar cambios' : 'Crear cupón'}</button>
        {coupon && <button type="button" className="sbtn" style={{ height: 46 }} onClick={onDone}>Cancelar</button>}
      </div>
    </form>
  )
}
