'use client'
import { useEffect } from 'react'
import type Lenis from 'lenis'
import { isCalm } from './calm'

declare global {
  interface Window { cvLenis?: Lenis }
}

const calm = isCalm

/** Sube suave hasta arriba, con o sin el desplazamiento con inercia. */
export function toTop() {
  if (window.cvLenis) window.cvLenis.scrollTo(0)
  else scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' })
}

/**
 * Todo lo que se mueve por la página y no es de un componente concreto:
 * desplazamiento con inercia (solo con ratón), textos y tarjetas que entran al verse,
 * tarjetas que se inclinan bajo el ratón y el atardecer que baja con el scroll.
 */
export default function Motion() {
  useEffect(() => {
    const root = document.documentElement
    if (calm()) return
    root.classList.add('fx')
    const cleanups: (() => void)[] = []

    // ── Aparecer al entrar en pantalla ──
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (!e.isIntersecting) continue
          e.target.setAttribute('data-shown', '')
          io.unobserve(e.target)
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    )
    const watch = (n: ParentNode) => n.querySelectorAll?.('[data-reveal]:not([data-shown])').forEach((x) => io.observe(x))
    watch(document)
    const mo = new MutationObserver((ms) => {
      for (const m of ms) m.addedNodes.forEach((n) => n instanceof Element && (n.matches('[data-reveal]') ? io.observe(n) : watch(n)))
    })
    mo.observe(document.body, { childList: true, subtree: true })
    cleanups.push(() => (io.disconnect(), mo.disconnect()))

    // ── El sol baja y la portada se aleja al hacer scroll ──
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        const st = document.querySelector<HTMLElement>('.stage')
        if (!st) return
        const p = Math.max(0, Math.min(1, scrollY / Math.max(1, st.offsetHeight)))
        st.style.setProperty('--sc', p.toFixed(3))
      })
    }
    onScroll()
    addEventListener('scroll', onScroll, { passive: true })
    cleanups.push(() => removeEventListener('scroll', onScroll))

    // ── Con ratón: tarjetas que se inclinan y scroll con inercia ──
    if (matchMedia('(pointer: fine)').matches) {
      const tilt = (e: PointerEvent) => {
        const card = (e.target as Element).closest?.<HTMLElement>('.card')
        if (!card) return
        const r = card.getBoundingClientRect()
        const x = (e.clientX - r.left) / r.width
        const y = (e.clientY - r.top) / r.height
        card.style.setProperty('--ry', `${((x - 0.5) * 12).toFixed(2)}deg`)
        card.style.setProperty('--rx', `${((0.5 - y) * 10).toFixed(2)}deg`)
        card.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`)
        card.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`)
      }
      const flat = (e: PointerEvent) => {
        const card = (e.target as Element).closest?.<HTMLElement>('.card')
        if (card && !card.contains(e.relatedTarget as Node)) for (const k of ['--rx', '--ry']) card.style.setProperty(k, '0deg')
      }
      document.addEventListener('pointermove', tilt, { passive: true })
      document.addEventListener('pointerout', flat, { passive: true })
      cleanups.push(() => (document.removeEventListener('pointermove', tilt), document.removeEventListener('pointerout', flat)))

      let lenis: Lenis | null = null
      let raf = 0
      let dead = false
      // No arranca hasta que se ha pasado el aviso de edad: con él delante la página no se mueve.
      const start = () => {
        if (lenis || dead || !root.classList.contains('adulto')) return
        import('lenis').then(({ default: L }) => {
          if (lenis || dead) return
          lenis = new L({ anchors: true,lerp: 0.1, prevent: (n) => !!n.closest?.('dialog') })
          window.cvLenis = lenis
          const tick = (t: number) => (lenis!.raf(t), (raf = requestAnimationFrame(tick)))
          raf = requestAnimationFrame(tick)
        })
      }
      start()
      const watchAge = new MutationObserver(start)
      watchAge.observe(root, { attributes: true, attributeFilter: ['class'] })
      cleanups.push(() => {
        dead = true
        watchAge.disconnect()
        cancelAnimationFrame(raf)
        lenis?.destroy()
        delete window.cvLenis
      })
    }

    return () => {
      cleanups.forEach((f) => f())
      root.classList.remove('fx')
    }
  }, [])
  return null
}
