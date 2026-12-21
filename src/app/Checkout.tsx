'use client'
import { useEffect, useMemo, useState } from 'react'
import type { Product } from '@/lib/catalog'
import { applyCoupon, couponLabel, type CouponRule } from '@/lib/discount'
import { pickupDays, type Closure, type Week } from '@/lib/schedule'
import { checkCoupon, sendOrder } from './sendOrder'
import { DAY_PARTS, euros, hhmm, pods, stockInfo, tastesOf, tintStyle, whatsappLink, type Line, type Point } from './tienda'
import { AddControl, Pod } from './parts'

const NAME_KEY = 'cv-nombre'
const MAX_NOTES = 400
const STEPS = ['Tu cesta', 'Recogida', 'Enviar']
export type Sent = { code: string; point: Point; day: string; time: string; link: string; error?: string }

/** El pedido en tres pasos: qué, dónde y cuándo, y el mensaje listo para enviar. */
export default function Checkout({
  cart, byId, points, phone, week, closures, coupon, setCoupon, change, remove, clear, onSent, onStale, onClose,
}: {
  cart: Line[]
  byId: Map<number, Product>
  points: Point[]
  phone: string
  week: Week
  closures: Closure[]
  coupon: CouponRule | null
  setCoupon: (c: CouponRule | null) => void
  change: (p: Product, d: number) => void
  remove: (id: number) => void
  clear: () => void
  onSent: (s: Sent) => void
  onStale: () => void
  onClose: () => void
}) {
  const days = useMemo(() => pickupDays(week, closures), [week, closures])
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [point, setPoint] = useState<number | null>(points.length === 1 ? points[0].id : null)
  const [day, setDay] = useState(days[0]?.iso ?? '')
  const [time, setTime] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')

  useEffect(() => {
    try {
      setName(localStorage.getItem(NAME_KEY) ?? '')
    } catch {}
  }, [])
  const lines = cart.map((l) => ({ ...l, product: byId.get(l.p)! }))
  const count = cart.reduce((s, l) => s + l.q, 0)
  const subtotal = lines.reduce((s, l) => s + l.product.priceCents * l.q, 0)
  const deal = coupon ? applyCoupon(coupon, lines.map((l) => ({ price: l.product.priceCents, q: l.q }))) : null
  const discount = deal?.cents ?? 0
  const total = subtotal - discount
  // Cualquier cambio en la cesta o en los precios obliga a revisar otra vez antes de enviar.
  const basket = `${total}|${cart.map((l) => `${l.p}x${l.q}`)}`
  useEffect(() => {
    setCode('')
    setStep((s) => Math.min(s, 1))
  }, [basket])
  const d = days.find((x) => x.iso === day)
  // Si mientras tanto se cierra ese día o esa hora, hay que elegir otra.
  useEffect(() => {
    if (!d) setDay(days[0]?.iso ?? '')
    if (time !== null && !d?.slots.includes(time)) setTime(null)
  }, [days]) // eslint-disable-line react-hooks/exhaustive-deps
  const pt = points.find((x) => x.id === point)
  const cleanName = name.trim().replace(/\s+/g, ' ')
  const ok = () => setError('')

  /** Dice qué falta y lleva hasta ello. */
  function missing(id: string, msg: string) {
    setError(msg)
    const el = document.getElementById('pedido-' + id)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (el instanceof HTMLInputElement) el.focus({ preventScroll: true })
  }

  const order = (at: Point, date: string, t: number) => ({
    name: cleanName, pointId: at.id, date, time: hhmm(t), items: cart, notes: notes.trim(), coupon: discount ? coupon?.code : undefined,
  })

  async function review() {
    if (!pt) return missing('lugar', 'Elige dónde lo recoges.')
    if (!d || time === null) return missing('hora', 'Elige la hora.')
    if (cleanName.length < 2) return missing('nombre', 'Escribe tu nombre.')
    setBusy(true)
    const r = await sendOrder({ ...order(pt, d.iso, time) })
    setBusy(false)
    if (r.badCoupon) {
      setCoupon(null)
      setStep(0)
      return setError(`${r.error} Lo hemos quitado del pedido.`)
    }
    if (!r.code) {
      onStale()
      return setError(r.error ?? 'No se pudo preparar el pedido.')
    }
    if (r.totalCents !== total) {
      // Ha cambiado un precio o las condiciones del cupón: se ponen los dos al día.
      onStale()
      if (coupon) void checkCoupon(coupon.code).then((x) => setCoupon(x.rule ?? null))
      return setError('Los precios han cambiado. Revisa tu pedido.')
    }
    try {
      localStorage.setItem(NAME_KEY, cleanName)
    } catch {}
    ok()
    setCode(r.code)
    setStep(2)
  }

  const text =
    code && pt && d && time !== null
      ? [
          '*Nuevo pedido · Costa Vapers*',
          `🧾 *Pedido nº:* ${code}`,
          '',
          `👤 *Nombre:* ${cleanName}`,
          `📍 *Recogida:* ${pt.name}${pt.address ? ` (${pt.address})` : ''}`,
          `🗓️ *Día:* ${d.long}`,
          `🕒 *Hora:* ${hhmm(time)}`,
          '',
          '🛒 *Pedido:*',
          ...lines.map((l) => `• ${l.q} × ${l.product.brand} ${l.product.name} (${euros(l.product.priceCents * l.q)})`),
          '',
          ...(discount && coupon ? [`Subtotal: ${euros(subtotal)}`, `🎟️ *Cupón ${coupon.code}:* −${euros(discount)}`] : []),
          `💶 *Total:* ${euros(total)}`,
          ...(notes.trim() ? ['', '📝 *Detalles:*', notes.trim()] : []),
        ].join('\n')
      : ''
  const wa = text ? whatsappLink(phone, text) : null

  function send() {
    if (!wa || !pt || !d || time === null) return
    const sent: Sent = { code, point: pt, day: d.long, time: hhmm(time), link: wa.plainLink }
    // El enlace sigue su curso y abre WhatsApp; mientras, el pedido se guarda en el panel.
    const saving = sendOrder({ ...order(pt, d.iso, time), code })
    setTimeout(() => {
      onSent(sent)
      void saving.then((r) => r.error && onSent({ ...sent, error: r.error }))
    }, 80)
  }

  return (
    <>
      <div className="sheet-head steps-head">
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? 'step' : undefined} className={i < step ? 'done' : ''}>
              <button disabled={i >= step} onClick={() => (ok(), setStep(i))}>{s}</button>
            </li>
          ))}
        </ol>
        <button className="x" onClick={onClose} aria-label="Cerrar">×</button>
      </div>

      <div className="sheet-body" key={step}>
        {step === 0 && (
          <>
            <div className="basket-head">
              <div>
                <h2>Tu cesta</h2>
                <p>{pods(count)} · {euros(subtotal)}</p>
              </div>
              <button className="link" onClick={clear}>Vaciar</button>
            </div>
            <ul className="basket">
              {lines.map(({ product: p, q }) => (
                <li key={p.id} style={tintStyle(p)}>
                  <span className="shelf"><i className="disc" /><Pod p={p} eager /></span>
                  <div className="what">
                    <b>{p.name}</b>
                    {p.description && <small>{p.description}</small>}
                    <small>
                      {euros(p.priceCents)} cada uno
                      {q >= p.stock ? <em> Son los últimos</em> : stockInfo(p.stock).level === 'low' ? <em> {stockInfo(p.stock).text}</em> : null}
                    </small>
                  </div>
                  <button className="bin" onClick={() => remove(p.id)} aria-label={`Quitar ${p.name} de la cesta`}>Quitar</button>
                  <AddControl p={p} q={q} change={change} />
                  <strong>{euros(p.priceCents * q)}</strong>
                </li>
              ))}
            </ul>
            <button className="keep" onClick={onClose}>+ Seguir comprando</button>
            <CouponBox coupon={coupon} setCoupon={setCoupon} cents={discount} missing={deal?.missing} />
            <More cart={cart} byId={byId} change={change} />
          </>
        )}

        {step === 1 && (
          <>
            <fieldset id="pedido-lugar">
              <legend>¿Dónde lo recoges?</legend>
              <div className="points">
                {points.map((x) => (
                  <label className="point" key={x.id}>
                    <input type="radio" name="punto" checked={point === x.id} onChange={() => (setPoint(x.id), ok())} />
                    <span>
                      <b>{x.name}</b>
                      {x.address && <small>{x.address}</small>}
                    </span>
                  </label>
                ))}
                {!points.length && <p className="mut">Aún no hay lugares de recogida.</p>}
              </div>
            </fieldset>
            <fieldset>
              <legend>¿Qué día?</legend>
              <div className="daysrow">
                {!days.length && <p className="mut">Ahora mismo no hay recogidas. Vuelve a mirar en unos días.</p>}
                {days.map((x) => (
                  <label className="pick day" key={x.iso}>
                    <input type="radio" name="dia" checked={day === x.iso} onChange={() => (setDay(x.iso), time !== null && !x.slots.includes(time) && setTime(null), ok())} />
                    <span>
                      <b>{x.label}</b>
                      <small>{x.sub}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset id="pedido-hora" hidden={!days.length}>
              <legend>¿A qué hora?</legend>
              {DAY_PARTS.map(([part, inside]) => {
                const slots = d?.slots.filter(inside) ?? []
                if (!slots.length) return null
                return (
                  <div className="hours" key={part}>
                    <span>{part}</span>
                    <div>
                      {slots.map((m) => (
                        <label className="pick" key={m}>
                          <input type="radio" name="hora" checked={time === m} onChange={() => (setTime(m), ok())} />
                          <span>{hhmm(m)}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )
              })}
            </fieldset>
            <label className="field">
              <span className="legend">¿A nombre de quién?</span>
              <input id="pedido-nombre" className="input" value={name} onChange={(e) => (setName(e.target.value), ok())} autoComplete="name" placeholder="Nombre y apellidos" />
            </label>
            <label className="field">
              <span className="legend">Detalles</span>
              <textarea className="input" value={notes} maxLength={MAX_NOTES} onChange={(e) => setNotes(e.target.value)} placeholder="Escribe aquí lo que quieras contarnos. Es opcional." />
              {notes.length > MAX_NOTES - 100 && <small className="left">Quedan {MAX_NOTES - notes.length} letras</small>}
            </label>
          </>
        )}

        {step === 2 && (
          <>
            <p className="lead">Este es el mensaje que nos llega. Al tocar el botón se abre WhatsApp con todo escrito: solo tienes que darle a enviar.</p>
            <div className="bubble">
              {text.split('\n').map((t, i) => (
                <p key={i}>{t.split('*').map((x, k) => (k % 2 ? <b key={k}>{x}</b> : x))}</p>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="sheet-foot">
        {error && <p className="err" role="alert">{error}</p>}
        {discount > 0 && coupon && (
          <dl className="sums">
            <div><dt>Subtotal</dt><dd>{euros(subtotal)}</dd></div>
            <div className="save"><dt>Cupón {coupon.code}</dt><dd>−{euros(discount)}</dd></div>
          </dl>
        )}
        <div className="total">
          <span>Total</span>
          <span>{euros(total)}</span>
        </div>
        {step === 0 && <button className="btn" onClick={() => (ok(), setStep(1))}>Elegir recogida</button>}
        {step === 1 && <button className="btn" onClick={review} disabled={busy}>{busy ? 'Comprobando…' : 'Revisar pedido'}</button>}
        {step === 2 && wa && (
          <a className="btn wa" href={wa.href} target={wa.blank ? '_blank' : undefined} rel="noopener noreferrer" onClick={send}>
            <WaIcon />
            Enviar por WhatsApp
          </a>
        )}
      </div>
    </>
  )
}

/** Otros sabores que encajan con lo que ya lleva: primero los que comparten más gustos. */
function More({ cart, byId, change }: { cart: Line[]; byId: Map<number, Product>; change: (p: Product, d: number) => void }) {
  const likes = cart.flatMap((l) => tastesOf(byId.get(l.p)!))
  const fit = (p: Product) => tastesOf(p).reduce((s, t) => s + likes.filter((x) => x === t).length, 0)
  const picks = [...byId.values()].filter((p) => p.stock > 0 && !cart.some((l) => l.p === p.id)).sort((a, b) => fit(b) - fit(a)).slice(0, 6)
  if (!picks.length) return null
  return (
    <section className="more">
      <h3>También te pueden gustar</h3>
      <div>
        {picks.map((p) => (
          <button key={p.id} style={tintStyle(p)} onClick={() => change(p, 1)} aria-label={`Añadir ${p.name} a la cesta`}>
            <span className="shelf"><i className="disc" /><Pod p={p} eager /><i className="plus">+</i></span>
            <b>{p.name}</b>
            <small>{euros(p.priceCents)}</small>
          </button>
        ))}
      </div>
    </section>
  )
}

/** El cupón: un campo para escribirlo y, ya puesto, un vale con lo que ahorra. */
function CouponBox({ coupon, setCoupon, cents, missing }: { coupon: CouponRule | null; setCoupon: (c: CouponRule | null) => void; cents: number; missing?: string }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function apply(e: React.FormEvent) {
    e.preventDefault()
    const code = text.trim()
    if (!code) return setError('Escribe el código.')
    setBusy(true)
    const r = await checkCoupon(code)
    setBusy(false)
    if (!r.rule) return setError(r.error ?? 'No se pudo comprobar el cupón.')
    setError('')
    setText('')
    setCoupon(r.rule)
  }
  if (coupon)
    return (
      <section className={`voucher${cents ? '' : ' wait'}`} aria-live="polite">
        <div>
          <b className="code">{coupon.code}</b>
          <span>{couponLabel(coupon)}</span>
          {missing && <small>{missing}</small>}
        </div>
        <div>
          {cents > 0 && <strong>−{euros(cents)}</strong>}
          <button className="link" onClick={() => setCoupon(null)}>Quitar</button>
        </div>
      </section>
    )
  return (
    <form className="coupon-entry" onSubmit={apply}>
      <label htmlFor="cupon">¿Tienes un cupón?</label>
      <div>
        <input id="cupon" className="input code" value={text} onChange={(e) => (setText(e.target.value), setError(''))} placeholder="Escribe el código" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={24} aria-invalid={!!error} aria-describedby="cupon-error" />
        <button disabled={busy}>{busy ? 'Mirando…' : 'Aplicar'}</button>
      </div>
      <p className="err" id="cupon-error" role="alert">{error}</p>
    </form>
  )
}

const WaIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z" />
  </svg>
)

export function SentScreen({ sent, onClose }: { sent: Sent; onClose: () => void }) {
  return (
    <>
      <div className="sheet-head">
        <h2>{sent.error ? 'Falta un paso' : 'Pedido guardado'}</h2>
        <button className="x" onClick={onClose} aria-label="Cerrar">×</button>
      </div>
      <div className="sheet-body">
        {sent.error ? (
          <p className="lead err" role="alert">No hemos podido guardar el pedido: {sent.error} Envíanos el mensaje de WhatsApp y lo vemos contigo.</p>
        ) : (
          <>
            <div className="ticket">
              <span>Tu número de pedido</span>
              <strong>{sent.code}</strong>
              <p>
                <b>{sent.day}, {sent.time}</b>
                {sent.point.name}
                {sent.point.address && <small>{sent.point.address}</small>}
              </p>
            </div>
            <p className="lead">Dale a enviar en WhatsApp y te confirmamos por ahí.</p>
          </>
        )}
      </div>
      <div className="sheet-foot">
        <a className="btn wa" href={sent.link} target="_blank" rel="noopener noreferrer"><WaIcon />Volver a abrir WhatsApp</a>
        <button className="btn ghost" onClick={onClose}>Seguir mirando sabores</button>
      </div>
    </>
  )
}
