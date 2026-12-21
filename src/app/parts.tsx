'use client'
import type { Product } from '@/lib/catalog'
import { stockInfo } from './tienda'
import { VapeArt } from './VapeArt'

/** La foto del pod: recortada sobre la escena si es la oficial, o enmarcada si se ha subido otra. */
export function Pod({ p, eager, alt }: { p: Product; eager?: boolean; alt?: string }) {
  if (!p.image) return <span className="pod-img"><VapeArt seed={p.name} /></span>
  return <img className={`pod-img${p.cutout ? '' : ' own'}`} src={p.image} alt={alt ?? ''} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} />
}

export function Stock({ n }: { n: number }) {
  const s = stockInfo(n)
  return <span className={`stock-tag ${s.level}`}>{s.text}</span>
}

/** Un solo control para toda la web: primero «Añadir» y, en cuanto hay uno, menos y más. */
export function AddControl({ p, q, change, big, mini }: { p: Product; q: number; change: (p: Product, d: number, from?: Element) => void; big?: boolean; mini?: boolean }) {
  const cls = `add${big ? ' big' : ''}${mini ? ' mini' : ''}`
  if (p.stock <= 0 && mini) return null
  if (p.stock <= 0) return <button className={cls} disabled>Agotado</button>
  if (!q)
    return (
      <button className={cls} onClick={(e) => change(p, 1, e.currentTarget)} aria-label={`Añadir ${p.name} a la cesta`}>
        {mini ? '+' : 'Añadir'}
      </button>
    )
  return (
    <div className={`${cls} on`} role="group" aria-label={`Cantidad de ${p.name}`}>
      <button onClick={() => change(p, -1)} aria-label={`Quitar un ${p.name}`}>−</button>
      <span aria-live="polite">{q}</span>
      <button onClick={(e) => change(p, 1, e.currentTarget)} disabled={q >= p.stock} aria-label={`Añadir otro ${p.name}`}>+</button>
    </div>
  )
}

/** El nombre con los colores del logo: plata y oro. */
export const Wordmark = ({ inline }: { inline?: boolean }) => (
  <>
    <span className="plata">Costa</span>
    {inline ? ' ' : <br />}
    <span className="oro">Vapers</span>
  </>
)
