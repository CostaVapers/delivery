/** Dibujo de un vaper para los productos que aún no tienen foto. El color sale del nombre. */
const PALETTES: [string, string][] = [
  ['#ffb347', '#ff5f6d'], ['#7f7fd5', '#86a8e7'], ['#43e97b', '#38f9d7'], ['#f5c242', '#c98d1d'],
  ['#fa709a', '#fee140'], ['#30cfd0', '#330867'], ['#ff9a9e', '#fad0c4'], ['#a18cd1', '#fbc2eb'],
  ['#f6d365', '#fda085'], ['#5ee7df', '#b490ca'], ['#ff0844', '#ffb199'], ['#c1dfc4', '#deecdd'],
]

export function palette(seed: string) {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return PALETTES[h % PALETTES.length]
}

export function VapeArt({ seed }: { seed: string }) {
  const [a, b] = palette(seed)
  const id = 'g' + seed.replace(/[^a-z0-9]/gi, '').slice(0, 12)
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <linearGradient id={id + 's'} x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset=".35" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id + 'h'}>
          <stop offset="0" stopColor={a} stopOpacity=".55" />
          <stop offset="1" stopColor={a} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="110" r="90" fill={`url(#${id}h)`} />
      <g transform="rotate(-14 100 100)">
        <rect x="80" y="22" width="40" height="26" rx="10" fill="#15110b" />
        <rect x="66" y="42" width="68" height="138" rx="22" fill={`url(#${id})`} />
        <rect x="66" y="42" width="68" height="138" rx="22" fill={`url(#${id}s)`} />
        <rect x="80" y="70" width="40" height="30" rx="7" fill="#0c0905" opacity=".85" />
        <rect x="86" y="78" width="18" height="5" rx="2.5" fill={a} />
        <rect x="86" y="88" width="26" height="5" rx="2.5" fill="#ffffff55" />
        <text x="100" y="150" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0c0905" opacity=".7" letterSpacing="1.5">VAPSOLO</text>
      </g>
    </svg>
  )
}
