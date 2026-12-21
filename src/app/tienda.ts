import type { Product } from '@/lib/catalog'
import type { Sky } from '@/lib/sabores'

export type Point = { id: number; name: string; address: string }
export type Line = { p: number; q: number }

const LOW = 3
export const euros = (c: number) => (c / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })
export const puffs = (n: number) => (n >= 1000 ? `${(n / 1000).toLocaleString('es-ES')}K caladas` : `${n} caladas`)
export const pods = (n: number) => (n === 1 ? '1 pod' : `${n} pods`)

/**
 * Paisajes: cielo de arriba abajo (cuatro colores), sol, mar y el tono oscuro que toma el resto de la página.
 * El tono oscuro lleva texto encima: tiene que seguir siendo muy oscuro.
 */
const SKIES: Record<Sky, [string, string, string, string, string, string, string]> = {
  ocaso: ['#4a1466', '#c22f6b', '#ff7443', '#ffc861', '#fff1b8', '#b23a5e', '#210e38'],
  selva: ['#0a4a4f', '#1f9a72', '#9ad65f', '#fff0a0', '#fffbd0', '#1b8a6b', '#082c30'],
  limon: ['#1f6f8b', '#56b89a', '#e3e04f', '#fff6ae', '#fffce0', '#3d9d84', '#0b2e3b'],
  rosa: ['#3d1580', '#b92fa3', '#ff6799', '#ffc9a3', '#fff0c9', '#a32f8d', '#240e42'],
  oro: ['#7a1f5c', '#e34f4f', '#ff9f3b', '#ffe37f', '#fffbd6', '#c9503f', '#301030'],
  laguna: ['#0b3f6b', '#118fa0', '#63dcc0', '#ffe9b0', '#fff8dc', '#0f8b9b', '#072a42'],
  cielo: ['#2a3fa0', '#6f8bea', '#ff9fc0', '#ffdcb0', '#fff4d4', '#5a78d6', '#151c4d'],
  noche: ['#0b1250', '#3a2fb8', '#9a5bf0', '#ff9ad0', '#ffe3f0', '#3b35b0', '#0f0f3a'],
  mar: ['#0a3c8f', '#1c86dd', '#74cdf7', '#ffe0a6', '#fff6d6', '#1675c4', '#08234f'],
}
const NAMES = Object.keys(SKIES) as Sky[]
/** Un sabor añadido a mano no tiene paisaje asignado: le toca uno según su número, siempre el mismo. */
const skyOf = (p: Product) => SKIES[p.sky ?? NAMES[p.id % NAMES.length]]
export function tintStyle(p: Product) {
  return { '--tint': p.tint ?? skyOf(p)[2], ...skyStyle(skyOf(p)) } as React.CSSProperties
}
function skyStyle([a, b, c, d, sun, sea, deep]: (typeof SKIES)[Sky]) {
  return { '--k1': a, '--k2': b, '--k3': c, '--k4': d, '--ksun': sun, '--ksea': sea, '--deep': deep } as React.CSSProperties
}
/** El de la puerta de entrada. */
export const GATE_SKY = skyStyle(SKIES.ocaso)
export const deepOf = (p: Product) => skyOf(p)[6]
/** Para buscar sin que importen tildes ni mayúsculas. */
export const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function stockInfo(n: number): { level: 'ok' | 'low' | 'out'; text: string } {
  if (n <= 0) return { level: 'out', text: 'Agotado' }
  if (n === 1) return { level: 'low', text: 'Queda 1' }
  return { level: n <= LOW ? 'low' : 'ok', text: `Quedan ${n}` }
}

/**
 * Gustos para filtrar. Salen del nombre y de «Qué lleva», así que un sabor nuevo se clasifica solo.
 */
const TASTES: [string, RegExp][] = [
  ['Frutos rojos', /fresa|cereza|frambuesa|arandano|frutos|berry|strawberry|cherry/],
  ['Tropical', /mango|pina\b|coco|maracuya|guayaba|kiwi|platano|dragon/],
  ['Cítricos', /limon|lima\b|naranja/],
  ['Melón y melocotón', /melon|sandia|melocoton/],
  ['Fresco', /hielo|menta|\bice\b|mint/],
  ['Golosina', /algodon|cola\b|energetica|candy/],
]
export function tastesOf(p: Product) {
  const t = plain(`${p.name} ${p.description}`)
  return TASTES.filter(([, re]) => re.test(t)).map(([n]) => n)
}
export const TASTE_NAMES = TASTES.map(([n]) => n)

export { hhmm } from '@/lib/schedule'
export const DAY_PARTS: [string, (m: number) => boolean][] = [
  ['Mañana', (m) => m < 14 * 60],
  ['Tarde', (m) => m >= 14 * 60 && m < 20 * 60],
  ['Noche', (m) => m >= 20 * 60],
]
/**
 * Enlace que abre el chat con el mensaje escrito saltándose, siempre que se puede, la página intermedia de wa.me:
 * en Android y en los navegadores de Instagram, Facebook o TikTok, directo a la aplicación; en iPhone, wa.me
 * (Safari abre la app sin preguntar al tocar el enlace); en ordenador, WhatsApp Web.
 */
export function whatsappLink(phone: string, text: string) {
  const d = phone.replace(/\D/g, '')
  const number = d.length === 9 ? '34' + d : d
  const q = encodeURIComponent(text)
  const plainLink = `https://wa.me/${number}?text=${q}`
  const ua = navigator.userAgent
  const framed = window.top !== window.self
  const inApp = /Instagram|FBAN|FBAV|TikTok|musical_ly|BytedanceWebview/i.test(ua)
  const mobile = /Android|iPhone|iPad|iPod/i.test(ua)
  if (framed) return { href: mobile ? plainLink : `https://web.whatsapp.com/send?phone=${number}&text=${q}`, plainLink, blank: true }
  if (!mobile) return { href: `https://web.whatsapp.com/send?phone=${number}&text=${q}`, plainLink, blank: true }
  if (/Android/i.test(ua) || inApp) return { href: `whatsapp://send?phone=${number}&text=${q}`, plainLink, blank: false }
  return { href: plainLink, plainLink, blank: false }
}
