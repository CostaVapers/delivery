'use client'
import { useActionState } from 'react'
import { loginAction, type FormState } from './actions'

export default function Login({ configured }: { configured: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {})
  return (
    <main className="login">
      <form action={action}>
        <img src="/logo.webp" alt="" />
        <h1 style={{ fontSize: '1.5rem', marginBottom: 20 }}>Panel</h1>
        {configured ? (
          <>
            <label className="field" style={{ textAlign: 'left' }}>
              <span>Contraseña</span>
              <input className="input" type="password" name="password" autoComplete="current-password" required autoFocus />
            </label>
            {state.error && <p className="err">{state.error}</p>}
            <button className="btn" disabled={pending}>
              {pending ? 'Entrando…' : 'Entrar'}
            </button>
          </>
        ) : (
          <p className="mut">El panel está desactivado: falta poner la variable ADMIN_PASSWORD (mínimo 8 caracteres).</p>
        )}
      </form>
    </main>
  )
}
