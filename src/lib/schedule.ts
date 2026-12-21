/**
 * Días y horas de recogida. Lo usan igual la tienda (para enseñar los huecos) y el servidor (para aceptarlos),
 * siempre con la hora de España, esté donde esté el móvil del cliente.
 */
export type DayHours = { open: boolean; from: number; to: number }
/** De lunes a domingo. `to` es la última hora a la que se puede recoger. */
export type Week = DayHours[]
/** Días cerrados, enteros (start y end vacíos) o solo entre dos horas (end no incluida). */
export type Closure = { from: string; to: string; start: number | null; end: number | null }
export type Day = { iso: string; label: string; sub: string; long: string; slots: number[] }

export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
export const STEP = 30
const MIN_AHEAD = 30
const DAYS_SHOWN = 7
const LOOK_AHEAD = 45
export const DEFAULT_WEEK: Week = WEEKDAYS.map(() => ({ open: true, from: 10 * 60, to: 23 * 60 }))

export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

export function madridNow() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  )
  return { iso: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) }
}

const utc = (iso: string) => new Date(iso + 'T12:00:00Z')
export const isDate = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(+utc(s)) && utc(s).toISOString().slice(0, 10) === s
export function addDays(iso: string, n: number) {
  const d = utc(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const say = (iso: string, o: Intl.DateTimeFormatOptions) => utc(iso).toLocaleDateString('es-ES', { timeZone: 'UTC', ...o })
export const longDay = (iso: string) => say(iso, { weekday: 'long', day: 'numeric', month: 'long' })
export const shortDay = (iso: string) => say(iso, { day: 'numeric', month: 'short' })

function slotsOn(iso: string, now: ReturnType<typeof madridNow>, week: Week, closures: Closure[]) {
  const h = week[(utc(iso).getUTCDay() + 6) % 7]
  if (!h?.open) return []
  const shut = closures.filter((c) => c.from <= iso && iso <= c.to)
  const out: number[] = []
  for (let m = h.from; m <= h.to; m += STEP) {
    if (iso === now.iso && m < now.min + MIN_AHEAD) continue
    if (shut.some((c) => c.start === null || c.end === null || (m >= c.start && m < c.end))) continue
    out.push(m)
  }
  return out
}

/** Los próximos siete días en los que se puede recoger, saltando los cerrados. */
export function pickupDays(week: Week, closures: Closure[], now = madridNow()): Day[] {
  const out: Day[] = []
  for (let i = 0; i < LOOK_AHEAD && out.length < DAYS_SHOWN; i++) {
    const iso = addDays(now.iso, i)
    const slots = slotsOn(iso, now, week, closures)
    if (!slots.length) continue
    const name = say(iso, { weekday: 'long' })
    out.push({ iso, label: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : name[0].toUpperCase() + name.slice(1), sub: shortDay(iso), long: longDay(iso), slots })
  }
  return out
}

/** Una frase con el horario, para la tienda. */
export function hoursText(week: Week) {
  const [a] = week
  if (week.every((d) => d.open && d.from === a.from && d.to === a.to)) return `Cualquier día, de ${hhmm(a.from)} a ${hhmm(a.to)}.`
  return 'Elige el día y la hora que mejor te vengan.'
}

export function parseWeek(raw: string): Week {
  try {
    const w = JSON.parse(raw)
    if (Array.isArray(w) && w.length === 7 && w.every(validHours)) return w.map(({ open, from, to }) => ({ open: !!open, from, to }))
  } catch {}
  return DEFAULT_WEEK
}
const onStep = (m: unknown): m is number => Number.isInteger(m) && (m as number) >= 0 && (m as number) < 1440 && (m as number) % STEP === 0
export const validHours = (d: DayHours) => !!d && onStep(d.from) && onStep(d.to) && d.from <= d.to
/** Una hora de un cierre: puede acabar a las 24:00. */
export const onStepOrNull = (m: number | null) => m === null || m === 1440 || onStep(m)
