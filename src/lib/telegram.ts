/**
 * Avisos por Telegram. El bot lo crea el dueño con @BotFather y su token va en la variable TELEGRAM_BOT_TOKEN.
 * El chat que recibe los avisos se vincula desde el panel con un enlace de un solo propietario.
 * El token nunca se escribe en registros ni en pantalla.
 */
import crypto from 'node:crypto'
import { getSetting, setSetting } from './settings'

const token = () => process.env.TELEGRAM_BOT_TOKEN?.trim() || null
const API = process.env.TELEGRAM_API ?? 'https://api.telegram.org'

type Reply<T> = { ok: true; result: T } | { ok: false; description: string }

async function call<T>(method: string, body: object = {}): Promise<Reply<T>> {
  const t = token()
  if (!t) return { ok: false, description: 'Falta el token.' }
  try {
    const r = await fetch(`${API}/bot${t}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    })
    return (await r.json()) as Reply<T>
  } catch {
    return { ok: false, description: 'No se ha podido conectar con Telegram.' }
  }
}

/** Secreto del enlace: solo quien ve el panel puede vincular su chat. */
const linkCode = () => crypto.createHash('sha256').update(`telegram\0${token()}\0${process.env.ADMIN_PASSWORD}`).digest('hex').slice(0, 24)

export type TelegramState = { configured: boolean; badToken?: boolean; link?: string; chat?: string; error?: string }

const chat = async (): Promise<{ id: number; name: string } | null> => {
  try {
    return JSON.parse(await getSetting('telegram_chat'))
  } catch {
    return null
  }
}

export async function telegramState(): Promise<TelegramState> {
  if (!token()) return { configured: false }
  const c = await chat()
  if (c) return { configured: true, chat: c.name, error: (await getSetting('telegram_error')) || undefined }
  const me = await call<{ username: string }>('getMe')
  if (!me.ok) return { configured: true, badToken: true }
  return { configured: true, link: `https://t.me/${me.result.username}?start=${linkCode()}` }
}

/** Busca entre lo último que ha recibido el bot el «Iniciar» del enlace y se queda con ese chat. */
export async function linkChat(): Promise<{ error?: string }> {
  type Update = { message?: { text?: string; chat: { id: number; type: string; first_name?: string; username?: string } } }
  const r = await call<Update[]>('getUpdates', { allowed_updates: ['message'] })
  if (!r.ok) return { error: 'Telegram no responde. Prueba otra vez.' }
  const m = r.result.map((u) => u.message).reverse().find((x) => x?.chat.type === 'private' && x.text === `/start ${linkCode()}`)
  if (!m) return { error: 'Todavía no nos llega. Abre el bot desde el botón, dale a «Iniciar» y vuelve a probar.' }
  await setSetting('telegram_chat', JSON.stringify({ id: m.chat.id, name: m.chat.first_name || m.chat.username || 'tu chat' }))
  const sent = await notify('✅ Conectado. Aquí te avisaré de cada pedido de Costa Vapers.')
  return sent ? {} : { error: 'Se ha conectado, pero el mensaje de prueba no ha llegado.' }
}

export async function unlinkChat() {
  await setSetting('telegram_chat', '')
  await setSetting('telegram_error', '')
}

/** Manda un aviso. Nunca lanza: un fallo de Telegram no puede estropear un pedido. */
export async function notify(text: string): Promise<boolean> {
  try {
    const c = await chat()
    if (!token() || !c) return false
    const site = process.env.VERCEL_PROJECT_PRODUCTION_URL
    const r = await call('sendMessage', {
      chat_id: c.id,
      text: text.slice(0, 4000),
      link_preview_options: { is_disabled: true },
      ...(site ? { reply_markup: { inline_keyboard: [[{ text: 'Abrir el panel', url: `https://${site}/admin/pedidos` }]] } } : {}),
    })
    await setSetting('telegram_error', r.ok ? '' : r.description.slice(0, 200))
    return r.ok
  } catch {
    return false
  }
}
