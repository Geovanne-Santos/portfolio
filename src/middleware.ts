// O redirect automático de barra final do Next está desligado (skipTrailingSlashRedirect)
// para que /nuntech-auth/* nunca redirecione. Aqui ele é refeito para o resto do site.
export function middleware(request: Request): Response | undefined {
  const url = new URL(request.url)
  const { pathname } = url

  if (pathname === '/' || !pathname.endsWith('/') || pathname.startsWith('/nuntech-auth/')) {
    return undefined
  }

  url.pathname = pathname.slice(0, -1)
  return new Response(null, { status: 308, headers: { Location: url.toString() } })
}

export const config = {
  matcher: '/((?!_next/).*)',
}
