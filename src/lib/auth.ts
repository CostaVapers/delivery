/**
 * Acceso al panel. Hay un único administrador: quien conoce ADMIN_PASSWORD.
 * La sesión es una cookie firmada con la propia contraseña, así que cambiarla
 * en Vercel cierra todas las sesiones abiertas.
 */
import crypto from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { db } from './db'

const COOKIE = 'cv_admin'
const DAYS = 7
const MAX_TRIES = 5
const WINDOW_MIN = 15

function password(): string | null {
  const p = process.env.ADMIN_PASSWORD
  return p && p.length >= 8 ? p : null
}

function key(p: string) {
  return crypto.createHash('sha256').update('costavapers-session\0' + p).digest()
}

function signature(p: string, exp: number) {
  return crypto.createHmac('sha256', key(p)).update(String(exp)).digest('base64url')
}

function same(a: string, b: string) {
  const ha = crypto.createHash('sha256').update(a).digest()
  const hb = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(ha, hb)
}

export function passwordConfigured() {
  return password() !== null
}

export async function isAdmin(): Promise<boolean> {
  const p = password()
  if (!p) return false
  const value = (await cookies()).get(COOKIE)?.value
  if (!value) return false
  const [e, sig] = value.split('.')
  const exp = Number(e)
  if (!exp || exp < Date.now() || !sig) return false
  return same(sig, signature(p, exp))
}

/** Para server actions y rutas: corta en seco si no es el administrador. */
export async function assertAdmin() {
  if (!(await isAdmin())) throw new Error('No autorizado')
}

/** Cuenta intentos por clave (IP, acción…) y dice si se ha pasado del máximo en la ventana. */
export async function tooMany(key: string, max: number, minutes: number) {
  const { rows } = await (await db()).query<{ count: number }>(
    `INSERT INTO login_attempts (ip, count, reset_at) VALUES ($1, 1, now() + make_interval(mins => $2))
     ON CONFLICT (ip) DO UPDATE SET
       count = CASE WHEN login_attempts.reset_at < now() THEN 1 ELSE login_attempts.count + 1 END,
       reset_at = CASE WHEN login_attempts.reset_at < now() THEN now() + make_interval(mins => $2) ELSE login_attempts.reset_at END
     RETURNING count`,
    [key, minutes],
  )
  return rows[0].count > max
}

export async function clientIp() {
  const h = await headers()
  return (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? 'local').trim()
}

export type LoginResult = { error?: string }

export async function login(input: string): Promise<LoginResult> {
  const p = password()
  if (!p) return { error: 'Falta configurar ADMIN_PASSWORD (mínimo 8 caracteres).' }

  const ip = await clientIp()
  if (await tooMany(ip, MAX_TRIES, WINDOW_MIN)) return { error: `Demasiados intentos. Espera ${WINDOW_MIN} minutos.` }
  if (!same(input, p)) return { error: 'Contraseña incorrecta.' }

  await (await db()).query('DELETE FROM login_attempts WHERE ip = $1', [ip])
  const exp = Date.now() + DAYS * 86400_000
  ;(await cookies()).set(COOKIE, `${exp}.${signature(p, exp)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: DAYS * 86400,
  })
  return {}
}

export async function logout() {
  ;(await cookies()).delete(COOKIE)
}
