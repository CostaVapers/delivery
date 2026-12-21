'use client'
import { useEffect, useState } from 'react'

/**
 * Palmeras a contraluz dibujadas con cÃ³digo: tronco curvo con anillos, cocos y una corona de hojas,
 * cada hoja con su nervio y sus foliolos, mÃ¡s largos en el medio y caÃ­dos por el peso.
 * Cada hoja se mece por su cuenta y la palmera entera se balancea: parece viento y no un vaivÃ©n.
 * Se generan en el navegador (son muchos trazos) y salen igual siempre (semilla fija).
 */

type V = [number, number]
type Frond = { d: string; dur: number; delay: number; amp: number }
type Tree = { trunk: string; rings: string; nuts: [number, number, number][]; crown: V; fronds: Frond[] }

const W = 760
const H = 1210

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}
const f = (n: number) => Math.round(n)
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k]
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1]) || 1
  return [a[0] / l, a[1] / l]
}

function grow(seed: number, lean: number): Tree {
  const r = rng(seed)
  // Con poca inclinación la base va casi bajo la copa: tronco esbelto con una curva suave.
  const base: V = [250 + (1 - Math.min(1, lean * 1.6)) * 62, H]
  const crown: V = [330 + lean * 100, 300]
  // Tronco: curva cÃºbica, mÃ¡s gordo abajo (con su pie ensanchado) y mÃ¡s fino arriba.
  const c1: V = [base[0] + 5 - lean * 20, 930]
  const c2: V = [base[0] + 50 + lean * 170 - (1 - Math.min(1, lean * 1.6)) * 30, 620]
  const P = (s: number): V => {
    const u = 1 - s
    return [
      u * u * u * base[0] + 3 * u * u * s * c1[0] + 3 * u * s * s * c2[0] + s * s * s * crown[0],
      u * u * u * base[1] + 3 * u * u * s * c1[1] + 3 * u * s * s * c2[1] + s * s * s * crown[1],
    ]
  }
  const left: V[] = []
  const right: V[] = []
  const rings: string[] = []
  const N = 60
  for (let i = 0; i <= N; i++) {
    const s = i / N
    const a = P(Math.max(0, s - 0.01))
    const b = P(Math.min(1, s + 0.01))
    const t = norm([b[0] - a[0], b[1] - a[1]])
    const n: V = [-t[1], t[0]]
    const wd = 19 - 8 * s + 12 * Math.exp(-s * 14) + Math.sin(s * 70) * 0.8
    const p = P(s)
    left.push(add(p, n, wd))
    right.push(add(p, n, -wd))
    // Anillos de la corteza, algo torcidos.
    if (i % 2 === 0 && s > 0.03 && s < 0.96) {
      const l = add(p, n, wd * 0.96)
      const rr = add(p, n, -wd * 0.96)
      const m = add(p, t, -3 - r() * 3)
      rings.push(`M${f(l[0])} ${f(l[1])}Q${f(m[0])} ${f(m[1])} ${f(rr[0])} ${f(rr[1])}`)
    }
  }
  const trunk = 'M' + [...left, ...right.reverse()].map((v) => `${f(v[0])} ${f(v[1])}`).join('L') + 'Z'

  // Hojas: salen en abanico hacia arriba y el peso las arquea hasta caer por debajo de la copa.
  // Las del centro son jóvenes (cortas y tiesas); un par de hojas viejas cuelgan pegadas al tronco.
  const specs: { deg: number; L: number; g: number; old?: boolean }[] = []
  const nUp = 13
  for (let i = 0; i < nUp; i++) {
    const u = i / (nUp - 1)
    const deg = -172 + 164 * u + (r() - 0.5) * 9
    const side = Math.abs(Math.cos((deg * Math.PI) / 180))
    const L = (260 + 170 * Math.pow(side, 0.6)) * (0.9 + r() * 0.2)
    specs.push({ deg, L, g: L * (0.42 + 0.78 * side * side + r() * 0.12) })
  }
  for (const deg of [112 + r() * 14, 70 - r() * 14]) specs.push({ deg, L: 200 + r() * 40, g: 50, old: true })
  // Primero las de detrás: las colgantes y las de los lados, y las jóvenes del centro encima.
  specs.sort((p, q) => Number(!!q.old) - Number(!!p.old) || Math.abs(Math.sin((q.deg * Math.PI) / 180)) - Math.abs(Math.sin((p.deg * Math.PI) / 180)))
  const fronds: Frond[] = specs.map(({ deg, L, g, old }) => {
    const a = (deg * Math.PI) / 180
    const dir: V = [Math.cos(a), Math.sin(a)]
    const at = (s: number): V => [crown[0] + dir[0] * L * s, crown[1] + dir[1] * L * s + g * s * s]
    const tan = (s: number): V => norm([dir[0] * L, dir[1] * L + 2 * g * s])
    const sl: V[] = []
    const sr: V[] = []
    for (let i = 0; i <= 18; i++) {
      const s = i / 18
      const p = at(s)
      const t = tan(s)
      const n: V = [-t[1], t[0]]
      const wd = 5 * (1 - s) + 0.7
      sl.push(add(p, n, wd))
      sr.push(add(p, n, -wd))
    }
    let d = 'M' + [...sl, ...sr.reverse()].map((v) => `${f(v[0])} ${f(v[1])}`).join('L') + 'Z'
    // Foliolos largos y finos que cuelgan de los dos lados; alguno roto o que falta.
    const steps = old ? 16 : Math.round(L / 10.5)
    for (let i = 1; i <= steps; i++) {
      const s = 0.06 + (0.92 * i) / steps
      const p = at(s)
      const t = tan(s)
      const n: V = [-t[1], t[0]]
      for (const side of [1, -1]) {
        if (r() < (old ? 0.3 : 0.07)) continue
        const broken = r() < 0.08 ? 0.45 : 1
        const len = Math.min(120, L * 0.3) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + s * 0.95)), 0.6) * (0.8 + r() * 0.35) * broken
        if (len < 7) continue
        let ld = norm(add([t[0] * 0.45, t[1] * 0.45], n, side))
        ld = norm(add(ld, [0, 1], (old ? 1.6 : 0.38) + r() * 0.3))
        const tip = add(add(p, ld, len), [0, 1], len * 0.18)
        const ctl = add(p, ld, len * 0.5)
        const wb = 3.2 * (1 - 0.55 * s) + 0.8
        const b1 = add(p, t, wb)
        const b2 = add(p, t, -wb)
        const bow = 2.6 * (1 - 0.4 * s)
        d += `M${f(b1[0])} ${f(b1[1])}Q${f(ctl[0] + t[0] * bow)} ${f(ctl[1] + t[1] * bow)} ${f(tip[0])} ${f(tip[1])}Q${f(ctl[0] - t[0] * bow)} ${f(ctl[1] - t[1] * bow)} ${f(b2[0])} ${f(b2[1])}Z`
      }
    }
    const side = Math.abs(dir[0])
    return { d, dur: 3.2 + r() * 2.8, delay: -r() * 6, amp: old ? 2 : 1.2 + side * 3 + r() * 1.5 }
  })
  const nuts: [number, number, number][] = [
    [crown[0] - 14, crown[1] + 22, 15],
    [crown[0] + 12, crown[1] + 26, 14],
    [crown[0] - 1, crown[1] + 40, 15],
    [crown[0] + 26, crown[1] + 12, 12],
  ]
  return { trunk, rings: rings.join(''), nuts, crown, fronds }
}

const cache = new Map<string, Tree>()
const tree = (seed: number, lean: number) => {
  const k = `${seed}:${lean}`
  if (!cache.has(k)) cache.set(k, grow(seed, lean))
  return cache.get(k)!
}

export function Palm({ className, seed, lean = 0, sway = 7 }: { className: string; seed: number; lean?: number; sway?: number }) {
  const [t, setT] = useState<Tree | null>(null)
  useEffect(() => setT(tree(seed, lean)), [seed, lean])
  // Hasta que se genera (o sin JavaScript), la silueta de siempre.
  if (!t) return <img className={className} src="/palmera.svg" alt="" />
  const [cx, cy] = t.crown
  return (
    <svg className={`${className} tree`} viewBox={`-40 -10 ${W} ${H}`} style={{ '--sway': `${sway}s` } as React.CSSProperties}>
      <g className="tree-all" style={{ transformOrigin: `250px ${H}px` }}>
        <path className="trunk" d={t.trunk} />
        <path className="rings" d={t.rings} />
        {t.nuts.map(([x, y, rr], i) => (
          <circle key={i} className="nut" cx={x} cy={y} r={rr} />
        ))}
        {t.fronds.map((fr, i) => (
          <g
            key={i}
            className="frond"
            style={{ transformOrigin: `${cx}px ${cy}px`, '--dur': `${fr.dur.toFixed(2)}s`, '--dl': `${fr.delay.toFixed(2)}s`, '--amp': `${fr.amp.toFixed(1)}deg` } as React.CSSProperties}
          >
            <path d={fr.d} />
          </g>
        ))}
      </g>
    </svg>
  )
}
