'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Product } from '@/lib/catalog'
import { deepOf, euros, puffs, tintStyle } from './tienda'
import { AddControl, Pod, Stock } from './parts'
import { Palms, Scene } from './Scene'
import Fruits3D from './fx/Fruits3D'
import SkyGL from './fx/SkyGL'
import { kindsOf } from './fx/kinds'
import Words from './fx/Words'
import { isCalm } from './fx/calm'

/** El pod del centro se inclina hacia el ratón, suavemente, y vuelve a su sitio al irse. */
function useTilt(stage: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = stage.current
    if (!el || !matchMedia('(pointer: fine)').matches || isCalm()) return
    const want = { x: 0, y: 0 }
    const now = { x: 0, y: 0 }
    let raf = 0
    const step = () => {
      now.x += (want.x - now.x) * 0.08
      now.y += (want.y - now.y) * 0.08
      el.style.setProperty('--tx', now.x.toFixed(3))
      el.style.setProperty('--ty', now.y.toFixed(3))
      raf = Math.abs(want.x - now.x) + Math.abs(want.y - now.y) > 0.002 ? requestAnimationFrame(step) : 0
    }
    const kick = () => raf || (raf = requestAnimationFrame(step))
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      want.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1))
      want.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1))
      kick()
    }
    const leave = () => ((want.x = 0), (want.y = 0), kick())
    el.addEventListener('pointermove', move, { passive: true })
    el.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(raf)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [stage])
}

/** La entrada: un pod grande frente al mar, y cada sabor con su propia puesta de sol. */
export default function Stage({ products, qtyOf, change, busy }: { products: Product[]; qtyOf: (id: number) => number; change: (p: Product, d: number, from?: Element) => void; busy: boolean }) {
  const n = products.length
  const [at, setAt] = useState(0)
  const active = n ? Math.min(at, n - 1) : 0
  const p = products[active]
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLElement>(null)
  const swipe = useRef<{ x: number; y: number; done: boolean } | null>(null)
  const loop = n >= 5
  const go = (i: number) => n && setAt(loop ? (i + n) % n : Math.max(0, Math.min(n - 1, i)))

  /** Sitio que ocupa cada pod: 0 el centro, ±1 a los lados y ±2 ya fuera de la vista. */
  const place = (i: number) => {
    let d = i - active
    if (loop) d = ((((d + n / 2) % n) + n) % n) - n / 2
    return Math.max(-2, Math.min(2, Math.round(d)))
  }

  // En el móvil el mar empieza justo detrás de la base de los pods, quepa lo que quepa debajo.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => stage.current?.style.setProperty('--horizon', `${Math.round(el.offsetTop + el.offsetHeight * 0.79)}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [n > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  // El resto de la página toma el tono oscuro del paisaje que se está viendo.
  const deep = p ? deepOf(p) : null
  useTilt(stage)
  const kinds = useMemo(() => kindsOf(p), [p])
  const skyVars = p ? (tintStyle(p) as Record<string, string>) : null
  const sky = { k2: skyVars?.['--k2'] ?? '#c22f6b', ksun: skyVars?.['--ksun'] ?? '#fff1b8', deep: skyVars?.['--deep'] ?? '#210e38' }
  useEffect(() => {
    if (!deep) return
    document.documentElement.style.setProperty('--deep', deep)
    document.documentElement.classList.add('tienda')
    return () => document.documentElement.classList.remove('tienda')
  }, [deep])

  if (!p) return <section className="stage none" />
  return (
    <section
      ref={stage}
      className="stage"
      aria-label="Escaparate de sabores"
      onKeyDown={(e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
        if (d) e.preventDefault(), go(active + d)
      }}
    >
      <div aria-hidden="true">
        {products.map((x, i) => <Scene key={x.id} sky={tintStyle(x)} on={i === active} />)}
        <SkyGL />
        <Palms />
      </div>
      <Fruits3D kinds={kinds} sky={sky} />

      <h1><img className="titulo" src="/titulo.webp" alt="Costa Vapers" width={900} height={472} fetchPriority="high" draggable={false} /></h1>

      <div
        className="carousel"
        ref={box}
        onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY, done: false })}
        onPointerMove={(e) => {
          const s = swipe.current
          // Con ratón solo es deslizar si el botón sigue pulsado; si no, al moverlo tras un clic cambiaba de sabor.
          if (!s || s.done || (e.pointerType === 'mouse' && !e.buttons)) return
          const dx = e.clientX - s.x
          if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.3) {
            s.done = true
            go(active + (dx < 0 ? 1 : -1))
          }
        }}
      >
        {products.map((x, i) => {
          const o = place(i)
          return (
            <button
              key={x.id}
              className="pod"
              style={{ ['--o' as string]: o }}
              data-o={Math.abs(o)}
              tabIndex={-1}
              onClick={() => !swipe.current?.done && go(i)}
              aria-label={x.name}
              aria-current={o === 0}
              aria-hidden={Math.abs(o) > 1}
            >
              <Pod p={x} eager={Math.abs(o) < 3} />
              {x.cutout && <img className="mirror" src={x.image!} alt="" draggable={false} />}
            </button>
          )
        })}
        <button className="arrow prev" onClick={() => go(active - 1)} disabled={!loop && active === 0} aria-label="Sabor anterior">
          <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <button className="arrow next" onClick={() => go(active + 1)} disabled={!loop && active === n - 1} aria-label="Sabor siguiente">
          <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>

      <div className="info" style={tintStyle(p)}>
        <div className="swap" key={p.id} aria-live="polite">
          <h2 className={p.name.length > 18 ? 'long' : ''}><Words text={p.name} /></h2>
          <p>{p.description || `${p.brand}${p.puffs ? `, ${puffs(p.puffs)}` : ''}`}</p>
        </div>
        <div className="facts">
          <span className="price">{euros(p.priceCents)}</span>
          <Stock n={p.stock} />
        </div>
        <div className="cta">
          <AddControl p={p} q={qtyOf(p.id)} change={change} big />
          <a className="all" href="#sabores">Ver todos</a>
        </div>
        {n > 1 && n <= 14 && (
          <div className="dots">
            {products.map((x, i) => (
              <button key={x.id} style={tintStyle(x)} onClick={() => go(i)} aria-label={x.name} aria-current={i === active} />
            ))}
          </div>
        )}
      </div>

      <a className={`down${busy ? ' off' : ''}`} href="#sabores">
        Desliza
        <svg viewBox="0 0 32 34" aria-hidden="true">
          <path d="M6 5l10 9 10-9" />
          <path d="M6 18l10 9 10-9" />
        </svg>
      </a>
    </section>
  )
}
