'use client'
import { useEffect, useState, useTransition } from 'react'
import { setStock } from './actions'

/** Stock de un sabor, editable en la propia lista. En los guardados, el botón además lo pone a la venta. */
export default function StockField({ id, name, stock, visible }: { id: number; name: string; stock: number; visible: boolean }) {
  const [n, setN] = useState(String(stock))
  const [busy, start] = useTransition()
  const [failed, setFailed] = useState(false)
  // Si cambia por fuera (al entrar un pedido, por ejemplo), se pone al día.
  useEffect(() => setN(String(stock)), [stock])

  const value = Math.max(0, Math.floor(Number(n) || 0))
  const changed = value !== stock
  const save = () =>
    start(async () => {
      setFailed(false)
      try {
        await setStock(id, stock, value, !visible)
      } catch {
        setFailed(true)
      }
    })

  return (
    <form
      className="stock"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div className="qty">
        <button type="button" onClick={() => setN(String(Math.max(0, value - 1)))} aria-label={`Quitar una unidad de ${name}`}>
          −
        </button>
        <input
          type="number"
          min={0}
          inputMode="numeric"
          value={n}
          onChange={(e) => setN(e.target.value)}
          onFocus={(e) => e.target.select()}
          aria-label={`Stock de ${name}`}
          style={value === 0 ? { color: 'var(--bad)' } : value <= 3 ? { color: 'var(--warn)' } : undefined}
        />
        <button type="button" onClick={() => setN(String(value + 1))} aria-label={`Añadir una unidad de ${name}`}>
          +
        </button>
      </div>
      {visible ? (
        changed && (
          <button className="sbtn gold" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        )
      ) : (
        <button className="sbtn gold" disabled={busy}>
          {busy ? 'Guardando…' : 'Poner en la tienda'}
        </button>
      )}
      {failed && <span className="err" style={{ margin: 0 }}>No se guardó. Prueba otra vez.</span>}
    </form>
  )
}
