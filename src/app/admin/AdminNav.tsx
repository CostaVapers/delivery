'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS = [
  ['/admin/pedidos', 'Pedidos'],
  ['/admin', 'Sabores y stock'],
  ['/admin/cupones', 'Cupones'],
  ['/admin/horario', 'Horario'],
  ['/admin/lugares', 'Lugares de recogida'],
  ['/admin/ajustes', 'Avisos y ajustes'],
] as const

export default function AdminNav({ pending }: { pending: number }) {
  const path = usePathname()
  return (
    <nav className="tabs" style={{ marginBottom: 20 }}>
      {TABS.map(([href, label]) => (
        <Link key={href} href={href} className="tab" aria-current={(href === '/admin' ? path === href || path.startsWith('/admin/producto') : path.startsWith(href)) ? 'page' : undefined}>
          {label}
          {href === '/admin/pedidos' && pending > 0 && <span className="pill">{pending}</span>}
        </Link>
      ))}
    </nav>
  )
}
