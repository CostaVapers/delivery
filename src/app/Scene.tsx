import { Palm } from './fx/Palm'

/**
 * Un paisaje de la Costa Tropical. En la tienda hay uno por sabor y se funden.
 * EstÃ¡ vivo pero tranquilo: las nubes van a la deriva, el reflejo brilla, las olas pasan y el sol baja con el scroll.
 */
export function Scene({ sky, on }: { sky: React.CSSProperties; on: boolean }) {
  return (
    <div className={`scene${on ? ' on' : ''}`} style={sky}>
      <i className="sun" />
      <svg className="clouds" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice">
        <path d="M72 92h236a12 12 0 0 1 0 24h-236a12 12 0 0 1 0-24ZM142 108h226a12 12 0 0 1 0 24h-226a12 12 0 0 1 0-24ZM651 44h208a11 11 0 0 1 0 22h-208a11 11 0 0 1 0-22ZM711 58h238a11 11 0 0 1 0 22h-238a11 11 0 0 1 0-22ZM401 170h308a11 11 0 0 1 0 22h-308a11 11 0 0 1 0-22ZM480 184h180a10 10 0 0 1 0 20h-180a10 10 0 0 1 0-20ZM912 140h236a12 12 0 0 1 0 24h-236a12 12 0 0 1 0-24ZM971 156h278a11 11 0 0 1 0 22h-278a11 11 0 0 1 0-22ZM-20 210h230a10 10 0 0 1 0 20h-230a10 10 0 0 1 0-20ZM770 232h210a10 10 0 0 1 0 20h-210a10 10 0 0 1 0-20Z" />
      </svg>
      <svg className="hills" viewBox="0 0 1200 160" preserveAspectRatio="none">
        <path className="far" d="M0 160V92l70-30 60 22 90-58 74 46 60-22 96 66 120 24h150l90-34 70 18 84-62 78 50 66-24 92 48v24Z" />
        <path className="near" d="M0 160v-42l96-26 84 30 70-12 110 40h410l90-30 96 12 84-40 80 26 80-20v62Z" />
      </svg>
      <i className="sea" />
      <svg className="waves" viewBox="0 0 800 120" preserveAspectRatio="none">
        {/* Cada lÃ­nea se repite cada 400 de ancho: al moverse media vuelta, encaja sin salto. */}
        <path d="M0 20q50-12 100 0t100 0 100 0 100 0 100 0 100 0 100 0 100 0M0 58q40-9 80 0t80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0M0 100q100-10 200 0t200 0 200 0 200 0" />
      </svg>
      <svg className="shine" viewBox="0 0 400 200" preserveAspectRatio="none">
        <path d="M30 8q170-12 340 0q-170 12-340 0M74 30q126-10 252 0q-126 10-252 0M52 54q148-11 296 0q-148 11-296 0M104 78q96-9 192 0q-96 9-192 0M84 102q116-9 232 0q-116 9-232 0M132 126q68-7 136 0q-68 7-136 0M112 150q88-7 176 0q-88 7-176 0M152 174q48-6 96 0q-48 6-96 0" />
      </svg>
    </div>
  )
}

export const Palms = () => (
  <>
    <Palm className="palm a" seed={11} lean={0.55} sway={7.5} />
    <Palm className="palm b" seed={29} lean={0.15} sway={8.6} />
    <Palm className="palm c" seed={47} lean={0.12} sway={6.4} />
  </>
)
