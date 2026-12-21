'use client'
import { useEffect, useRef } from 'react'
import type { Kind } from './kinds'
import { isCalm } from './calm'

type Sky = { k2: string; ksun: string; deep: string }
type Api = { setKinds: (k: Kind[]) => void; setSky: (s: Sky) => void; dispose: () => void }

/** ¿Merece la pena el 3D aquí? Sin WebGL, con ahorro de datos o con las animaciones apagadas, no. */
function canRun() {
  if (isCalm()) return false
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }
  if (nav.connection?.saveData) return false
  if ((nav.deviceMemory ?? 8) < 3) return false
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

/**
 * Frutas del sabor que se está viendo, flotando delante del atardecer. Se apartan del ratón (o del dedo),
 * giran despacio y suben al bajar por la página. Solo se dibuja mientras la portada está a la vista.
 */
export default function Fruits3D({ kinds, sky }: { kinds: Kind[]; sky: Sky }) {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<Api | null>(null)
  const latest = useRef({ kinds, sky })
  latest.current = { kinds, sky }

  useEffect(() => {
    const el = host.current
    if (!el || !canRun()) return
    let dead = false
    let asked = false
    let started: Api | null = null

    // Espera a que se haya pasado el aviso de edad: detrás no se ve y solo gastaría batería.
    // Se pide una sola vez aunque la clase de <html> cambie varias veces mientras llega el código.
    const go = () => {
      if (dead || asked) return
      asked = true
      import('./fruitScene').then(({ startScene }) => {
        if (dead) return
        started = startScene(el, latest.current.kinds, latest.current.sky)
        api.current = started
      })
    }
    const root = document.documentElement
    if (root.classList.contains('adulto') || root.classList.contains('entrando')) go()
    const mo = new MutationObserver(() => (root.classList.contains('adulto') || root.classList.contains('entrando')) && go())
    mo.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => {
      dead = true
      mo.disconnect()
      started?.dispose()
      api.current = null
    }
  }, [])

  const key = kinds.join(',')
  useEffect(() => api.current?.setKinds(kinds), [key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => api.current?.setSky(sky), [sky.k2, sky.ksun, sky.deep]) // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="fruits" ref={host} aria-hidden="true" />
}
