/** La web va en calma si el sistema pide menos animaciones (lo decide el script de <head>, ver layout.tsx). */
export const isCalm = () => document.documentElement.classList.contains('calma')
