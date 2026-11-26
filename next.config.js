// Sem nonce: o App Router e o next-themes injetam scripts inline, e gerar nonce exigiria
// mexer no middleware. Em dev o React Refresh precisa de 'unsafe-eval'.
const isDev = process.env.NODE_ENV === 'development'

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

const siteOrigin = 'https://geovanne-meloni.vercel.app'

/** @type {import('next').NextConfig} */
const nextConfig = {
  // O redirect de barra final é feito em src/middleware.ts, que isenta /nuntech-auth/*.
  skipTrailingSlashRedirect: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // A CDN da Vercel põe Access-Control-Allow-Origin: * nas respostas estáticas.
      // Fixar a própria origem sobrescreve o curinga. /nuntech-auth fica de fora porque
      // tem CORS próprio, restrito à Nuntech (route.ts).
      {
        source: '/((?!nuntech-auth).*)',
        headers: [{ key: 'Access-Control-Allow-Origin', value: siteOrigin }],
      },
    ]
  },
}

module.exports = nextConfig
