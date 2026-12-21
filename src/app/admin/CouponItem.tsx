'use client'
import { useState } from 'react'
import type { Coupon } from '@/lib/coupons'
import { couponLabel } from '@/lib/discount'
import { deleteCoupon, toggleCoupon } from './actions'
import Confirm from './Confirm'
import CouponForm from './CouponForm'

const day = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })

export default function CouponItem({ c }: { c: Coupon }) {
  const [edit, setEdit] = useState(false)
  const spent = c.maxUses !== null && c.uses >= c.maxUses
  const status = !c.active ? 'Pausado' : c.expired ? 'Caducado' : spent ? 'Agotado' : 'Activo'
  if (edit)
    return (
      <div className="panel" style={{ margin: 0 }}>
        <CouponForm coupon={c} onDone={() => setEdit(false)} />
      </div>
    )
  return (
    <div className={`coupon${status === 'Activo' ? '' : ' off'}`}>
      <div>
        <b className="code">{c.code}</b>
        <span className={`status ${status === 'Activo' ? 'confirmado' : 'cancelado'}`}>{status}</span>
        <p>{couponLabel(c)}</p>
        <small className="mut">
          {c.uses === 1 ? 'Usado 1 vez' : `Usado ${c.uses} veces`}{c.maxUses ? ` de ${c.maxUses}` : ''}
          {c.minCents ? ` · compra mínima ${(c.minCents / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })}` : ''}
          {c.until ? ` · hasta el ${day(c.until)}` : ' · sin fecha de fin'}
        </small>
      </div>
      <div className="actions">
        <button className="sbtn" onClick={() => setEdit(true)}>Editar</button>
        <form action={toggleCoupon}>
          <input type="hidden" name="id" value={c.id} />
          <button className="sbtn">{c.active ? 'Pausar' : 'Activar'}</button>
        </form>
        <Confirm action={deleteCoupon} id={c.id} message={`¿Borrar el cupón ${c.code}? Los pedidos que ya lo usaron no cambian.`} />
      </div>
    </div>
  )
}
