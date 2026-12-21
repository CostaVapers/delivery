'use client'
import { useState, useTransition } from 'react'
import type { TelegramState } from '@/lib/telegram'
import { connectTelegram, disconnectTelegram, testTelegram, type FormState } from './actions'

export default function TelegramBox({ tg }: { tg: TelegramState }) {
  const [state, setState] = useState<FormState>({})
  const [busy, start] = useTransition()
  const run = (f: () => Promise<FormState | void>) => start(async () => setState((await f()) ?? {}))
  return (
    <>
      <h2 className="group" style={{ margin: '0 0 10px' }}>
        Avisos por Telegram
        {tg.chat && <span className="status confirmado">Conectado</span>}
      </h2>
      {!tg.configured ? (
        <>
          <p className="mut" style={{ marginTop: 0 }}>Te llega un mensaje al momento con cada pedido. Se prepara una sola vez:</p>
          <ol className="guide">
            <li>En Telegram, busca <b>@BotFather</b> (el que lleva la marca azul) y escríbele <b>/newbot</b>.</li>
            <li>Ponle un nombre, por ejemplo «Pedidos Costa Vapers», y un usuario que acabe en <b>bot</b>.</li>
            <li>Te dará un código largo, el token. Es como una contraseña: no se lo pases a nadie.</li>
            <li>En Vercel, abre tu proyecto, entra en Settings y luego en Environment Variables. Crea <b>TELEGRAM_BOT_TOKEN</b>, pega el token y vuelve a desplegar.</li>
            <li>Vuelve aquí: aparecerá un botón para conectar tu Telegram.</li>
          </ol>
        </>
      ) : tg.badToken ? (
        <p className="err">Telegram no reconoce el token. Revisa TELEGRAM_BOT_TOKEN en Vercel: cópialo entero de @BotFather y vuelve a desplegar.</p>
      ) : tg.chat ? (
        <>
          <p style={{ marginTop: 0 }}>Los avisos le llegan a <b>{tg.chat}</b>.</p>
          {tg.error && <div className="warn-box">El último aviso no llegó ({tg.error}). Los pedidos siguen entrando en el panel.</div>}
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="sbtn gold" disabled={busy} onClick={() => run(testTelegram)}>Enviar una prueba</button>
            <button className="sbtn danger" disabled={busy} onClick={() => run(disconnectTelegram)}>Desconectar</button>
          </div>
        </>
      ) : (
        <>
          <ol className="guide">
            <li>Abre tu bot con este botón y dale a <b>Iniciar</b>.</li>
            <li>Vuelve aquí y pulsa «Ya le he dado a Iniciar».</li>
          </ol>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <a className="sbtn gold" href={tg.link} target="_blank" rel="noopener noreferrer">Abrir mi bot</a>
            <button className="sbtn" disabled={busy} onClick={() => run(connectTelegram)}>{busy ? 'Buscando…' : 'Ya le he dado a Iniciar'}</button>
          </div>
        </>
      )}
      {state.error && <p className="err" style={{ margin: '12px 0 0' }}>{state.error}</p>}
      {state.ok && <p className="good" style={{ margin: '12px 0 0' }}>{state.ok}</p>}
    </>
  )
}
