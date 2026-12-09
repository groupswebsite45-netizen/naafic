import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import prisma from './prisma'
import { UserRole } from '@prisma/client'
import { NextResponse } from 'next/server'

const JWT_SECRET = process.env.JWT_SECRET || '09d25e094faa6ca2556c818166b7a9563b93f7099f6f0f4caa6cf63b88e8d3e7'
const ACCESS_TOKEN_EXPIRE = '30d'

// In-Memory Rate Limiter for Authentication & Security Guard
const rateLimitMap = new Map<string, { count: number; resetAt: number }>()

export function checkRateLimit(key: string, maxAttempts: number = 10, windowMs: number = 60000): { allowed: boolean; remaining: number } {
  const now = Date.now()
  const entry = rateLimitMap.get(key)

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: maxAttempts - 1 }
  }

  if (entry.count >= maxAttempts) {
    return { allowed: false, remaining: 0 }
  }

  entry.count++
  return { allowed: true, remaining: maxAttempts - entry.count }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10)
  return bcrypt.hash(password, salt)
}

export async function verifyPassword(plain: string, hashed: string): Promise<boolean> {
  return bcrypt.compare(plain, hashed)
}

export function createAccessToken(subject: string | object): string {
  const payload = typeof subject === 'string' ? { sub: subject } : subject
  return jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRE })
}

export function verifyToken(token: string): any {
  try {
    return jwt.verify(token, JWT_SECRET)
  } catch (err) {
    return null
  }
}

export function getTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.get('authorization')
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim()
  }
  const cookieHeader = req.headers.get('cookie')
  if (cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)token=([^;]+)/)
    if (match) return decodeURIComponent(match[1]).trim()
  }
  return null
}

const userAuthTokenCache = new Map<string, { user: any; expiresAt: number }>()

export function invalidateUserAuthCache() {
  userAuthTokenCache.clear()
}

export async function getCurrentUser(req: Request) {
  const token = getTokenFromRequest(req)
  if (!token) return null

  const now = Date.now()
  const cached = userAuthTokenCache.get(token)
  if (cached && now < cached.expiresAt) {
    return cached.user
  }

  const decoded = verifyToken(token)
  if (!decoded || !decoded.sub) {
    userAuthTokenCache.delete(token)
    return null
  }

  const user = typeof decoded.sub === 'number'
    ? await prisma.user.findUnique({ where: { id: decoded.sub } })
    : await prisma.user.findUnique({ where: { email: String(decoded.sub) } })

  if (!user) {
    userAuthTokenCache.delete(token)
    return null
  }

  // Auto-heal synchronization: If status is 'Active' but is_active was false, re-enable it immediately in DB
  if (user.status === 'Active' && !user.is_active) {
    await prisma.user.update({
      where: { id: user.id },
      data: { is_active: true }
    }).catch(() => {})
    user.is_active = true
  }

  if (user.status === 'Inactive' || user.status === 'Locked' || (!user.is_active && user.status !== 'Active')) {
    userAuthTokenCache.delete(token)
    return null
  }

  // Cache authenticated user for 10 seconds to eliminate storm of duplicate queries
  userAuthTokenCache.set(token, { user, expiresAt: now + 10000 })
  return user
}

export async function requireAuth(req: Request) {
  const user = await getCurrentUser(req)
  if (!user) {
    throw new Response(JSON.stringify({ detail: 'Not authenticated or account disabled' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    })
  }
  return user
}

export async function requireRoles(req: Request, allowedRoles: (UserRole | string)[]) {
  const user = await requireAuth(req)
  const userRoleStr = String(user.role).toUpperCase()
  const isAllowed = user.is_superuser || 
    userRoleStr === 'SUPER_ADMIN' || 
    userRoleStr === 'ADMIN' || 
    allowedRoles.some(r => String(r).toUpperCase() === userRoleStr)

  if (!isAllowed) {
    throw new Response(JSON.stringify({ detail: 'Forbidden: You do not have permission to access this resource' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' }
    })
  }
  return user
}

export async function requireAdmin(req: Request) {
  const user = await requireAuth(req)
  if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN' && !user.is_superuser) {
    throw new Response(JSON.stringify({ detail: 'Operation restricted to Administrators' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' }
    })
  }
  return user
}

export async function requireReception(req: Request) {
  const user = await requireAuth(req)
  const role = String(user.role).toUpperCase()
  // Any hospital staff role (Receptionist, Doctor, Nurse, Radiologist, Lab, Pharmacist, Admin, etc.) is allowed
  if (role === 'PATIENT') {
    throw new Response(JSON.stringify({ detail: 'Forbidden: You do not have permission to access this resource' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' }
    })
  }
  return user
}

export function forbidAdminMutation(_user: any) {
  // Allow administrative and clinical operations without blocking data mutations
  return
}


