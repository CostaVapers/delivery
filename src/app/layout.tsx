import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/unbounded'
import '@fontsource-variable/manrope'
import './globals.css'

export const metadata: Metadata = {
  title: 'Costa Vapers · Vapsolo',
  description: 'Catálogo de vapers Vapsolo.',
}

export const viewport: Viewport = { themeColor: '#120d2a', width: 'device-width', initialScale: 1 }

// Se ejecuta antes de pintar: si ya confirmó la edad en esta visita, el aviso no llega a verse. En la siguiente se vuelve a preguntar.
const ageScript = `try{if(sessionStorage.getItem('cv-edad')==='ok')document.documentElement.classList.add('adulto')}catch(e){}`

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
