'use client'
import { useEffect, useRef } from 'react'
import { isCalm } from './calm'

/**
 * Lienzo del atardecer vivo. Va encima de las escenas CSS (que siguen ahí: sin WebGL se ven ellas)
 * y les pide los colores, el horizonte y el sol. Si arranca, marca el contenedor con .gl para ocultarlas.
 */
export default function SkyGL() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    const host = cv?.parentElement
    if (!cv || !host) return
    let stop: (() => void) | null = null
    let dead = false
    import('./skyRenderer').then(({ startSky }) => {
      if (dead) return
      stop = startSky(cv, host, isCalm())
      if (stop) host.classList.add('gl')
    })
    return () => {
      dead = true
      stop?.()
      host.classList.remove('gl')
    }
  }, [])
  return <canvas ref={ref} className="skygl" />
}
