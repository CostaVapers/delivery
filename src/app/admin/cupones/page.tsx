import { isAdmin } from '@/lib/auth'
import { listCoupons } from '@/lib/coupons'
import CouponForm from '../CouponForm'
import CouponItem from '../CouponItem'

export default async function Coupons() {
  if (!(await isAdmin())) return null
  const coupons = await listCoupons()
  return (
    <>
      <div className="panel">
        <h2 className="group" style={{ margin: '0 0 16px' }}>Nuevo cupón</h2>
        <CouponForm />
      </div>
      <div className="list">
        {coupons.map((c) => <CouponItem key={c.id} c={c} />)}
        {!coupons.length && <p className="empty">Aún no hay cupones. Crea el primero y dale el código a tus clientes.</p>}
      </div>
    </>
  )
}
