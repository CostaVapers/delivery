'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useRouter } from 'next/navigation'
import type { Product } from '@/lib/catalog'
import type { CouponRule } from '@/lib/discount'
import { hoursText, type Closure, type Week } from '@/lib/schedule'
import Checkout, { SentScreen, type Sent } from './Checkout'
import Stage from './Stage'
import { flyToCart } from './fx/fly'
import { toTop } from './fx/Motion'
import Words from './fx/Words'
import { AddControl, Pod, Stock } from './parts'
import { euros, plain, pods, puffs, TASTE_NAMES, tastesOf, tintStyle, type Line, type Point } from './tienda'

const KEY = 'cv-cesta-2'
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** El valor si es el mismo en toda la marca; así se dice una vez arriba y no en cada tarjeta. */
const shared = <T,>(xs: T[]) => (xs.every((x) => x === xs[0]) ? xs[0] : null)
const brandId = (b: string) => 'marca-' + plain(b).replace(/[^a-z0-9]+/g, '-')
const two = (n: number) => String(n).padStart(2, '0')

/** Abre un <dialog> como hoja y lo cierra con animación. */
function useSheet(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open) {
      el.classList.remove('closing')
      if (!el.open) el.showModal()
    } else if (el.open) {
      el.classList.add('closing')
      const t = setTimeout(() => {
        el.close()
        el.classList.remove('closing')
      }, 240)
      return () => clearTimeout(t)
    }
  }, [open])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const cancel = (e: Event) => (e.preventDefault(), onClose())
    const click = (e: MouseEvent) => void (e.target === el && onClose())
    el.addEventListener('cancel', cancel)
    el.addEventListener('click', click)
    return () => {
      el.removeEventListener('cancel', cancel)
      el.removeEventListener('click', click)
    }
  }, [onClose])
  return ref
}

export default function Shop({ products, points, phone, week, closures }: { products: Product[]; points: Point[]; phone: string; week: Week; closures: Closure[] }) {
  const router = useRouter()
  const [taste, setTaste] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Product | null>(null)
  const [cart, setCart] = useState<Line[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [sent, setSent] = useState<Sent | null>(null)
  const [coupon, setCoupon] = useState<CouponRule | null>(null)

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const qtyOf = (id: number) => cart.find((l) => l.p === id)?.q ?? 0

  // La cabecera aparece poco a poco al dejar atrás la portada.
  useEffect(() => {
    const on = () => {
      // Espera a que el título grande haya salido, para que no se crucen los dos nombres.
      const from = (document.querySelector<HTMLElement>('.stage h1')?.offsetHeight ?? 60) - 14
      document.documentElement.style.setProperty('--head', Math.max(0, Math.min(1, (scrollY - from) / 110)).toFixed(2))
    }
    on()
    addEventListener('scroll', on, { passive: true })
    return () => removeEventListener('scroll', on)
  }, [])

  // Al volver a la pestaña se pide el stock otra vez, para no enseñar unidades que ya no hay.
  useEffect(() => {
    let last = Date.now()
    const on = () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 20_000) {
        last = Date.now()
        router.refresh()
      }
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [router])

  // Cesta guardada en el navegador, ajustada a lo que queda de verdad.
  useEffect(() => {
    try {
      const saved: Line[] = JSON.parse(localStorage.getItem(KEY) ?? '[]')
      setCart(
        saved.flatMap((l) => {
          const p = byId.get(l.p)
          return p && p.stock > 0 && l.q >= 1 ? [{ p: l.p, q: Math.min(l.q, p.stock) }] : []
        }),
      )
    } catch {}
  }, [byId])
  const save = (next: Line[]) => {
    setCart(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {}
  }

  function change(p: Product, d: number, from?: Element) {
    const now = qtyOf(p.id)
    const q = Math.max(0, Math.min(p.stock, now + d))
    if (q === now) return
    if (d > 0) flyToCart(from)
    save(now ? cart.map((l) => (l.p === p.id ? { ...l, q } : l)).filter((l) => l.q) : [...cart, { p: p.id, q }])
  }

  // Los gustos que de verdad tienen algún sabor a la venta.
  const tastes = useMemo(() => {
    const n = new Map<string, number>()
    for (const p of products) for (const t of tastesOf(p)) n.set(t, (n.get(t) ?? 0) + 1)
    return TASTE_NAMES.filter((t) => n.has(t)).map((t) => [t, n.get(t)!] as const)
  }, [products])

  // Una sección por marca, en el orden del panel.
  const allBrands = useMemo(() => {
    const m = new Map<string, Product[]>()
    for (const p of products) m.set(p.brand, [...(m.get(p.brand) ?? []), p])
    return [...m].map(([b, ps]) => ({ b, n: ps.length, puffs: shared(ps.map((p) => p.puffs)) }))
  }, [products])
  const brands = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean)
    const groups = new Map<string, Product[]>()
    for (const p of products) {
      if (taste && !tastesOf(p).includes(taste)) continue
      const hay = plain(`${p.brand} ${p.name} ${p.description}`)
      if (words.every((w) => hay.includes(w))) groups.set(p.brand, [...(groups.get(p.brand) ?? []), p])
    }
    return [...groups]
  }, [products, query, taste])

  // Al filtrar, las tarjetas que quedan se recolocan a la vista.
  function pickTaste(t: string | null) {
    if (!document.startViewTransition || calm()) return setTaste(t)
    document.startViewTransition(() => flushSync(() => setTaste(t)))
  }

  // En la entrada, primero lo que se puede comprar.
  const onStage = useMemo(() => {
    const inStock = products.filter((p) => p.stock > 0)
    return inStock.length ? inStock : products
  }, [products])

  const count = cart.reduce((s, l) => s + l.q, 0)
  const total = cart.reduce((s, l) => s + (byId.get(l.p)?.priceCents ?? 0) * l.q, 0)
  const closeProduct = useCallback(() => setOpen(null), [])
  const closeCart = useCallback(() => (setCartOpen(false), setTimeout(() => setSent(null), 260), undefined), [])
  const productRef = useSheet(!!open, closeProduct)
  const cartRef = useSheet(cartOpen, closeCart)
  const shown = open ? byId.get(open.id) ?? open : null

  return (
    <>
      <header className="top">
        <div className="wrap">
          <a className="brandmark" href="#" aria-label="Costa Vapers, volver arriba" onClick={(e) => (e.preventDefault(), toTop())}>
            <img src="/titulo.webp" alt="" width={900} height={472} draggable={false} />
          </a>
          <button className={`cart-btn${count ? ' full' : ''}`} onClick={() => setCartOpen(true)} aria-label={count ? `Ver la cesta: ${pods(count)}, ${euros(total)}` : 'Ver la cesta, está vacía'}>
            <svg className="carro" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2.5 3.5h2.6l2.3 11.2h10.4l2-7.7H6.3" />
              <circle cx="9.3" cy="19.3" r="1.6" />
              <circle cx="17" cy="19.3" r="1.6" />
            </svg>
            <span className="cart-word">Cesta</span>
            {count > 0 && <span className="badge" key={count}>{count}</span>}
          </button>
        </div>
      </header>

      <Stage products={onStage} qtyOf={qtyOf} change={change} busy={count > 0} />

      <main>
        <div className="wrap" id="sabores">
        <section className="catalog" aria-labelledby="cat-t">
          <span className="eyebrow" data-reveal>Catálogo</span>
          <h2 id="cat-t" data-reveal><Words text="Elige tu vaper" /></h2>
          <p data-reveal>Cada marca tiene su apartado. Vamos sumando modelos nuevos.</p>
          <nav className="brand-tabs" aria-label="Marcas" data-reveal>
            {allBrands.map(({ b, n, puffs: pf }, i) => (
              <a key={b} className="brand-tab" href={`#${brandId(b)}`}>
                <small>{two(i + 1)}</small>
                <b>{b}</b>
                <span>{n === 1 ? '1 sabor' : `${n} sabores`}{pf ? ` · ${puffs(pf)}` : ''}</span>
              </a>
            ))}
            <div className="brand-tab soon" aria-label="Próximamente más marcas">
              <small>Próximamente</small>
              <b>Más marcas</b>
              <span>Nuevos modelos en camino</span>
            </div>
          </nav>
        </section>
        {tastes.length > 1 && (
          <section className="tastes" aria-label="Filtrar por gusto">
            <h2 data-reveal><Words text="¿Qué te apetece hoy?" /></h2>
            <p data-reveal>Toca + en todos los que quieras.</p>
            <div data-reveal>
              <button aria-pressed={!taste} onClick={() => pickTaste(null)}>Todos <small>{products.length}</small></button>
              {tastes.map(([t, n]) => (
                <button key={t} aria-pressed={taste === t} onClick={() => pickTaste(taste === t ? null : t)}>{t} <small>{n}</small></button>
              ))}
            </div>
          </section>
        )}
        {products.length > 12 && (
          <input className="search" type="search" placeholder="Buscar sabor: fresa, mango, limón…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar sabor" />
        )}

        {brands.map(([brand, items], b) => {
          const samePuffs = shared(products.filter((p) => p.brand === brand).map((p) => p.puffs))
          return (
            <section className="brand" key={brand} id={brandId(brand)}>
              <div className="head" data-reveal>
                <span className="eyebrow">Apartado {two(allBrands.findIndex((x) => x.b === brand) + 1)} · Marca</span>
                <h2><Words text={brand} /></h2>
                <p>{samePuffs ? `${puffs(samePuffs)} cada uno · ` : ''}{items.length === 1 ? '1 sabor' : `${items.length} sabores`}</p>
              </div>
              <div className="grid">
                {items.map((p, i) => (
                  <article key={p.id} data-reveal className={`card${p.stock <= 0 ? ' out' : ''}${qtyOf(p.id) ? ' in' : ''}`} style={{ ...tintStyle(p), viewTransitionName: `pod-${p.id}`, ['--d' as string]: i % 4 }}>
                    <button className="shot" onClick={() => setOpen(p)} aria-label={`Ver ${p.name} en grande`}>
                      <i className="disc" />
                      <Pod p={p} eager={b === 0 && i < 4} />
                      <Stock n={p.stock} />
                    </button>
                    <AddControl p={p} q={qtyOf(p.id)} change={change} mini />
                    <div className="body">
                      <h3>{p.name}</h3>
                      <p>{p.description}{!samePuffs && p.puffs ? ` ${puffs(p.puffs)}` : ''}</p>
                      <span className="price">{euros(p.priceCents)}</span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )
        })}
        {!brands.length && <p className="empty">{products.length ? 'No hay ningún sabor así. Prueba con otro gusto.' : 'Muy pronto habrá sabores aquí.'}</p>}

        <section className="how">
          <h2 data-reveal><Words text="Cómo recogerlo" /></h2>
          <ol data-reveal>
            <li><b>Llena la cesta</b>Toca + en todos los sabores que quieras.</li>
            <li><b>Di dónde y cuándo</b>{hoursText(week)}</li>
            <li><b>Envíanos el WhatsApp</b>Sale ya escrito. Pagas al recogerlo.</li>
          </ol>
        </section>
        </div>
      </main>

      <footer className="foot">
        <div className="wrap">
          <div className="foot-top">
            <div>
              <img src="/titulo.webp" alt="CostaVapers" width={900} height={472} loading="lazy" draggable={false} />
              <p>Vapers desechables en la Costa Tropical. Pides por WhatsApp y lo recoges en mano.</p>
            </div>
            <a className="insta" href="https://www.instagram.com/costa.vapers/" target="_blank" rel="noopener noreferrer">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4.2" />
                <circle cx="17.4" cy="6.6" r="1.1" className="dot" />
              </svg>
              <span><small>Síguenos en Instagram</small>@costa.vapers</span>
            </a>
          </div>
          <ul className="notices">
            <li><b>+18</b>Venta solo a mayores de 18 años. Prohibida la venta a menores.</li>
            <li><b>!</b>La nicotina es una sustancia muy adictiva. No se recomienda a no fumadores, embarazadas ni personas con problemas de salud.</li>
            <li><b>®</b>Tienda independiente: las marcas que vendemos pertenecen a sus dueños y no somos distribuidor oficial de ninguna.</li>
          </ul>
          <p className="copy">© {new Date().getFullYear()} CostaVapers</p>
        </div>
      </footer>

      {/* Siempre a mano en cuanto hay algo en la cesta */}
      <button className={`bar${count && !cartOpen ? ' on' : ''}`} onClick={() => setCartOpen(true)} tabIndex={count ? 0 : -1} aria-hidden={!count}>
        <span className="stack">
          {cart.slice(-3).map((l) => {
            const p = byId.get(l.p)
            return p ? <span className="thumb" key={l.p} style={tintStyle(p)}><Pod p={p} eager /></span> : null
          })}
        </span>
        <span className="sum"><small>Tu cesta · {pods(count)}</small><b>{euros(total)}</b></span>
        <span className="go">Ver cesta</span>
      </button>

      {/* Un sabor en grande */}
      <dialog ref={productRef} aria-label={shown?.name}>
        {shown && (
          <div className="sheet" style={tintStyle(shown)}>
            <button className="x over" onClick={closeProduct} aria-label="Cerrar">×</button>
            <div className="big-pod"><i className="disc" /><Pod p={shown} eager alt={`${shown.brand} ${shown.name}`} /></div>
            <div className="sheet-body">
              <h2>{shown.name}</h2>
              {shown.description && <p className="desc">{shown.description}</p>}
              <p className="facts"><span>{shown.brand}</span>{shown.puffs ? <span>{puffs(shown.puffs)}</span> : null}<Stock n={shown.stock} /></p>
            </div>
            <div className="sheet-foot buy">
              <span className="price">{euros(shown.priceCents)}</span>
              <AddControl p={shown} q={qtyOf(shown.id)} change={change} big />
            </div>
          </div>
        )}
      </dialog>

      {/* Cesta y pedido */}
      <dialog ref={cartRef} aria-label="Tu pedido">
        <div className="sheet">
          {sent ? (
            <SentScreen sent={sent} onClose={closeCart} />
          ) : cart.length ? (
            cartOpen && (
              <Checkout
                cart={cart}
                byId={byId}
                points={points}
                week={week}
                closures={closures}
                phone={phone}
                coupon={coupon}
                setCoupon={setCoupon}
                change={change}
                remove={(id) => save(cart.filter((l) => l.p !== id))}
                clear={() => save([])}
                onStale={() => router.refresh()}
                onClose={closeCart}
                onSent={(s) => {
                  setSent(s)
                  save([])
                  setCoupon(null)
                }}
              />
            )
          ) : (
            <>
              <div className="sheet-head">
                <h2>Tu cesta está vacía</h2>
                <button className="x" onClick={closeCart} aria-label="Cerrar">×</button>
              </div>
              <div className="sheet-body"><p className="lead">Añade un sabor y aparecerá aquí.</p></div>
              <div className="sheet-foot"><button className="btn" onClick={closeCart}>Ver sabores</button></div>
            </>
          )}
        </div>
      </dialog>
    </>
  )
}
