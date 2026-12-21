import type { NextConfig } from 'next'

const config: NextConfig = {
  serverExternalPackages: ['@electric-sql/pglite', 'pg', 'sharp'],
  poweredByHeader: false,
  experimental: {
    // Las fotos llegan ya reducidas desde el navegador; esto es solo un tope.
    serverActions: { bodySizeLimit: '4mb' },
  },
  // La primera dirección que dio Vercel lleva siempre a la buena, a la misma página.
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'delivery-opal-rho.vercel.app' }],
        destination: 'https://costavapers.vercel.app/:path*',
        permanent: true,
      },
    ]
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/admin/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
    ]
  },
}

export default config
