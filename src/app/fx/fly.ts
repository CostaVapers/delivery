import { isCalm } from './calm'

/**
 * Al añadir un sabor, una copia de su foto vuela hasta la cesta en curva y la cesta da un saltito.
 * Dentro de una ventana (ficha del sabor o cesta) no vuela: quedaría detrás de la ventana.
 */
export function flyToCart(from: Element | null | undefined) {
  if (!from || isCalm()) return
  if (from.closest('dialog')) return
  const box = from.closest('.card, .stage')
  const pic = box?.querySelector<HTMLElement>(box.classList.contains('stage') ? '.pod[data-o="0"] .pod-img' : '.shot .pod-img')
  const cart = document.querySelector<HTMLElement>('.cart-btn')
  if (!pic || !cart) return

  const a = pic.getBoundingClientRect()
  const b = cart.getBoundingClientRect()
  if (!a.width || !b.width) return
  const ghost = pic.cloneNode(true) as HTMLElement
  ghost.removeAttribute('loading')
  ghost.className = 'flying ' + ghost.className
  Object.assign(ghost.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` })
  document.body.appendChild(ghost)

  const dx = b.left + b.width / 2 - (a.left + a.width / 2)
  const dy = b.top + b.height / 2 - (a.top + a.height / 2)
  const s = Math.max(0.12, 44 / a.height)
  const lift = Math.min(160, Math.abs(dx) * 0.35 + 60)
  const anim = ghost.animate(
    [
      { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(${(1 + s) / 2}) rotate(-12deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${s}) rotate(8deg)`, opacity: 0.3 },
    ],
    { duration: 720, easing: 'cubic-bezier(.45,0,.25,1)' },
  )
  anim.onfinish = () => {
    ghost.remove()
    cart.classList.remove('bump')
    void cart.offsetWidth
    cart.classList.add('bump')
  }
}
