import type { Metadata } from 'next'
import { isAdmin, passwordConfigured } from '@/lib/auth'
import { pendingOrders } from '@/lib/catalog'
import { logoutAction } from './actions'
import AdminNav from './AdminNav'
import Login from './Login'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Panel · Costa Vapers', robots: { index: false, follow: false } }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) return <Login configured={passwordConfigured()} />
  return (
    <div className="wrap admin">
      <div className="admin-bar">
        <h1>Panel</h1>
        <div className="row">
          <a className="sbtn" href="/" target="_blank">
            Ver tienda
          </a>
          <form action={logoutAction}>
            <button className="sbtn">Salir</button>
          </form>
        </div>
      </div>
      <AdminNav pending={await pendingOrders()} />
      {children}
    </div>
  )
}
