import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// Public endpoints that do not require authentication
const PUBLIC_API_PATHS = [
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/reset-password',
  '/api/v1/auth/verify-email',
  '/api/v1/auth/setup-password',
  '/api/v1/public',
  '/api/v1/validate-phone',
  '/api/v1/health'
]

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // 1. API Route Protection & Header Check
  if (pathname.startsWith('/api/v1')) {
    const isPublic = PUBLIC_API_PATHS.some(path => pathname.startsWith(path))
    if (isPublic) {
      return NextResponse.next()
    }

    const authHeader = request.headers.get('authorization')
    const tokenCookie = request.cookies.get('token')?.value || request.cookies.get('hms_auth_token')?.value
    const token = (authHeader && authHeader.startsWith('Bearer ')) ? authHeader.substring(7) : tokenCookie

    if (!token && process.env.NODE_ENV === 'production') {
      return NextResponse.json(
        { error: 'Unauthorized: Authentication token is missing or invalid' },
        { status: 401 }
      )
    }
  }

  // 2. Add Security Headers to All Responses
  const response = NextResponse.next()
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  response.headers.set('X-XSS-Protection', '1; mode=block')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')

  return response
}

export const config = {
  matcher: [
    '/api/v1/:path*',
    '/((?!_next/static|_next/image|favicon.ico).*)'
  ]
}
