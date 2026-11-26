import { timingSafeEqual } from 'crypto'

// Prova de posse do domínio para a Nuntech Security.
// Arquivo só de servidor: o hash nunca entra no bundle do navegador e nunca é logado.
// NUNTECH_SCAN_HASH, se definida, substitui o valor fixo.

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const PREFIX = '/nuntech-auth/'
const NUNTECH_ORIGIN = 'https://security.nuntech.dev.br'
const NUNTECH_HASH = '330f2aaa9eba9674cf57b7b4bb800c5576cf384b304869d02ab37596796c0439'

function notFound(): Response {
  return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
}

// Devolve o hash esperado se o path recebido for exatamente PREFIX + hash.
// Comparação literal do path bruto (sem decode, trim ou lowercase), em tempo constante.
function provenHash(request: Request): string | null {
  const expected = process.env.NUNTECH_SCAN_HASH || NUNTECH_HASH
  const received = Buffer.from(new URL(request.url).pathname)
  const target = Buffer.from(PREFIX + expected)
  if (received.length !== target.length) return null

  return timingSafeEqual(received, target) ? expected : null
}

function corsHeaders(request: Request): Record<string, string> {
  if (request.headers.get('origin') !== NUNTECH_ORIGIN) return {}
  return {
    'Access-Control-Allow-Origin': NUNTECH_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
  }
}

export function GET(request: Request): Response {
  const hash = provenHash(request)
  if (hash === null) return notFound()

  return new Response(hash, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
      ...corsHeaders(request),
    },
  })
}

export function OPTIONS(request: Request): Response {
  const cors = corsHeaders(request)
  if (provenHash(request) === null || !cors['Access-Control-Allow-Origin']) return notFound()

  return new Response(null, {
    status: 204,
    headers: { 'Cache-Control': 'no-store', Vary: 'Origin', ...cors },
  })
}

// Qualquer outro método responde 404 (não 405), igual a um hash inválido.
export const HEAD = notFound
export const POST = notFound
export const PUT = notFound
export const PATCH = notFound
export const DELETE = notFound
