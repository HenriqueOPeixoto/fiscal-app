import { NextResponse } from 'next/server'
import { withAuth } from 'next-auth/middleware'

// Rotas restritas por perfil (o restante exige apenas login)
const SOMENTE_COMPRAS = ['/importar', '/incluir-nota', '/protocolar', '/canceladas']
const SOMENTE_ADMIN = ['/admin']

function casa(pathname: string, prefixos: string[]) {
  return prefixos.some(p => pathname === p || pathname.startsWith(p + '/'))
}

export default withAuth(
  function middleware(req) {
    const perfil = req.nextauth.token?.perfil as string | undefined
    const { pathname } = req.nextUrl

    const bloqueado =
      (casa(pathname, SOMENTE_ADMIN) && perfil !== 'admin') ||
      (casa(pathname, SOMENTE_COMPRAS) && perfil === 'fiscal')

    if (bloqueado) {
      return NextResponse.redirect(new URL('/dashboard', req.url))
    }
    return NextResponse.next()
  },
)

export const config = {
  matcher: [
    '/dashboard/:path*', '/importar/:path*', '/incluir-nota/:path*', '/protocolar/:path*',
    '/fiscal/:path*', '/admin/:path*', '/relatorio/:path*', '/canceladas/:path*', '/logs/:path*',
  ],
}
