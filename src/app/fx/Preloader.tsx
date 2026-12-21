'use client'
import { useEffect, useRef } from 'react'

const MIN_MS = 1300
const MAX_MS = 4500

/**
 * Entrada de la primera visita de la sesión: el sol sale del mar mientras cuenta de 0 a 100 lo que de verdad
 * se va cargando (fotos y letras). Al llegar, la cortina sube y deja ver el aviso de edad.
 * El script de <head> la quita antes de pintar si ya se vio en esta visita o si las animaciones están apagadas.
 */
export default function Preloader() {
  const ref = useRef<HTMLDivElement>(null)
  const num = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = ref.current
    const root = document.documentElement
    if (!el || root.classList.contains('visto')) return
    const t0 = performance.now()
    let shown = 0
    let raf = 0
    let fonts = false
    document.fonts?.ready.then(() => (fonts = true))

    const progress = () => {
      const imgs = [...document.images].filter((i) => i.loading !== 'lazy')
      const done = imgs.filter((i) => i.complete).length + (fonts ? 1 : 0)
      const real = (done + 1) / (imgs.length + 2)
      const time = Math.min(1, (performance.now() - t0) / MIN_MS)
      // Nunca más deprisa que el tiempo mínimo, ni más despacio que el máximo.
      const forced = (performance.now() - t0) / MAX_MS
      return Math.min(time, Math.max(real, forced))
    }

    const finish = () => {
      el.classList.add('done')
      try {
        sessionStorage.setItem('cv-intro', '1')
      } catch {}
      root.classList.add('intro-fuera')
      setTimeout(() => root.classList.add('visto'), 1000)
    }

    const tick = () => {
      const target = progress()
      shown += (target - shown) * 0.12
      if (target >= 1 && shown > 0.995) shown = 1
      el.style.setProperty('--p', shown.toFixed(4))
      if (num.current) num.current.textContent = String(Math.round(shown * 100)).padStart(3, '0')
      if (shown >= 1) return finish()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="intro" ref={ref} aria-hidden="true">
      <div className="intro-sky">
        <i className="intro-sun" />
        <i className="intro-sea" />
      </div>
      <p className="intro-name">
        <span className="plata">Costa</span> <span className="oro">Vapers</span>
      </p>
      <span className="intro-num" ref={num}>000</span>
      <span className="intro-bar"><i /></span>
    </div>
  )
}
