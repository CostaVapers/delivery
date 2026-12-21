'use client'
import { useRef, useState } from 'react'
import { Palms, Scene } from './Scene'
import { GATE_SKY } from './tienda'
import SkyGL from './fx/SkyGL'

export default function AgeGate() {
  const [minor, setMinor] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  function yes() {
    try {
      sessionStorage.setItem('cv-edad', 'ok')
    } catch {}
    ref.current?.classList.add('leaving')
    // La tienda empieza a aparecer mientras la puerta termina de fundirse.
    document.documentElement.classList.add('entrando')
    setTimeout(() => document.documentElement.classList.add('adulto'), 950)
  }

  return (
    <div className="gate" style={GATE_SKY} ref={ref} role="dialog" aria-modal="true" aria-labelledby="gate-t">
      <div aria-hidden="true">
        <Scene sky={GATE_SKY} on />
        <SkyGL />
        <Palms />
      </div>
      <div className="gate-box">
        <img src="/logo.webp" alt="Costa Vapers" />
        {minor ? (
          <>
            <h1 id="gate-t">Lo sentimos</h1>
            <p>Esta web es solo para mayores de 18 años.</p>
          </>
        ) : (
          <>
            <h1 id="gate-t">¿Tienes 18 años o más?</h1>
            <p>Para entrar tienes que ser mayor de edad.</p>
            <button className="btn" onClick={yes} autoFocus>
              Sí, soy mayor de 18
            </button>
            <button className="btn ghost" onClick={() => setMinor(true)}>
              No
            </button>
          </>
        )}
      </div>
    </div>
  )
}
