import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/unbounded'
import '@fontsource-variable/manrope'
import './globals.css'

export const metadata: Metadata = {
  title: 'Costa Vapers · Tienda de vapers',
  description: 'Tienda independiente de vapers: catálogo por marcas y sabores.',
}

export const viewport: Viewport = { themeColor: '#120d2a', width: 'device-width', initialScale: 1 }

// Se ejecuta antes de pintar: si ya confirmó la edad en esta visita, el aviso no llega a verse. En la siguiente se vuelve a preguntar.
// Lo mismo con la entrada del sol: una vez por visita.
// Con las animaciones del sistema apagadas la web va en calma (clase «calma»): sin 3D ni entradas.
// ?animaciones=1 en la dirección las enciende igualmente en ese navegador (y ?animaciones=0 lo deshace).
const ageScript = `try{var c=document.documentElement.classList,q=location.search;if(/[?&]animaciones=1/.test(q))localStorage.setItem('cv-anim','1');if(/[?&]animaciones=0/.test(q))localStorage.removeItem('cv-anim');if(matchMedia('(prefers-reduced-motion: reduce)').matches&&localStorage.getItem('cv-anim')!=='1')c.add('calma');if(sessionStorage.getItem('cv-edad')==='ok')c.add('adulto');if(sessionStorage.getItem('cv-intro')||c.contains('calma'))c.add('visto')}catch(e){}`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ageScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
