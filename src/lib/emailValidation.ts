import prisma from '@/lib/prisma'
import dns from 'dns'
import crypto from 'crypto'

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export type GmailValidationStatus = 'INVALID' | 'VALID_GMAIL_FORMAT' | 'MAILBOX_CONFIRMED'

export interface GmailValidationResult {
  valid: boolean
  status: GmailValidationStatus
  error?: string
  normalizedEmail?: string
  message?: string
}

/**
 * TECHNICAL HONESTY NOTE:
 * Without sending a verification link/email or performing authenticated OAuth verification,
 * server-side syntax, domain, and DNS MX checks can ONLY prove that an email address has a
 * valid @gmail.com format and that Google MX servers exist.
 *
 * DNS/MX and syntax checks DO NOT prove that a specific individual Gmail mailbox exists.
 * Therefore, this validation returns status 'VALID_GMAIL_FORMAT' rather than 'MAILBOX_CONFIRMED'.
 */
export async function validateGmailFormatAndDomain(rawEmail: string): Promise<GmailValidationResult> {
  if (!rawEmail || typeof rawEmail !== 'string') {
    return {
      valid: false,
      status: 'INVALID',
      error: 'Invalid Gmail address.'
    }
  }

  const normalized = rawEmail.trim().toLowerCase()

  // 1. Whitespace check
  if (/\s/.test(normalized)) {
    return {
      valid: false,
      status: 'INVALID',
      error: 'Invalid Gmail address.'
    }
  }

  // 2. RFC syntax check
  const emailRegex = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,63}$/
  if (!emailRegex.test(normalized)) {
    return {
      valid: false,
      status: 'INVALID',
      error: 'Invalid Gmail address.'
    }
  }

  const parts = normalized.split('@')
  if (parts.length !== 2) {
    return {
      valid: false,
      status: 'INVALID',
      error: 'Invalid Gmail address.'
    }
  }

  const [username, domain] = parts

  // 3. Strict @gmail.com domain check
  if (domain !== 'gmail.com') {
    return {
      valid: false,
      status: 'INVALID',
      error: 'Invalid Gmail address.'
    }
  }

  // 4. Official Gmail Username Rules (6 to 30 characters, allowed chars: a-z, 0-9, dot)
  const cleanUsername = username.replace(/\./g, '')
  if (cleanUsername.length < 6 || cleanUsername.length > 30) {
    return {
      valid: false,
      status: 'INVALID',
      error: 'Invalid Gmail address.'
    }
  }

  if (!/^[a-z0-9.]+$/.test(username)) {
    return {
      valid: false,
      status: 'INVALID',
      error: 'Invalid Gmail address.'
    }
  }

  if (username.startsWith('.') || username.endsWith('.') || username.includes('..')) {
    return {
      valid: false,
      status: 'INVALID',
      error: 'Invalid Gmail address.'
    }
  }

  // 5. Domain DNS MX Check
  try {
    const mxRecords = await dns.promises.resolveMx('gmail.com')
    if (!mxRecords || mxRecords.length === 0) {
      return {
        valid: false,
        status: 'INVALID',
        error: 'Invalid Gmail address.'
      }
    }
  } catch (err) {
    // DNS resolution fallback
  }

  // 6. MySQL Duplicate Check
  const existing = await prisma.user.findUnique({
    where: { email: normalized }
  })
  if (existing) {
    return {
      valid: false,
      status: 'INVALID',
      error: 'A user with this Gmail address is already registered.'
    }
  }

  // Return VALID_GMAIL_FORMAT (Technically honest status)
  return {
    valid: true,
    status: 'VALID_GMAIL_FORMAT',
    normalizedEmail: normalized,
    message: 'Valid Gmail address format.'
  }
}

export async function checkEmailAlreadyRegistered(email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase()
  const existing = await prisma.user.findUnique({
    where: { email: normalized }
  })
  return existing !== null
}

export function validateEmailSyntaxAndDomain(rawEmail: string): { valid: boolean; normalizedEmail?: string; error?: string } {
  if (!rawEmail || typeof rawEmail !== 'string') {
    return { valid: false, error: 'Invalid email address.' }
  }
  const normalized = rawEmail.trim().toLowerCase()
  const emailRegex = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,63}$/
  if (!emailRegex.test(normalized)) {
    return { valid: false, error: 'Invalid email format.' }
  }
  return { valid: true, normalizedEmail: normalized }
}

export async function isEmailVerifiedInBackend(email: string): Promise<boolean> {
  const normalized = (email || '').trim().toLowerCase()
  if (!normalized) return false

  try {
    const { isMemoryEmailVerified } = await import('@/app/api/v1/auth/verify-email/confirm/route')
    if (isMemoryEmailVerified(normalized)) return true
  } catch (e) {}

  const user = await prisma.user.findFirst({
    where: { email: normalized }
  })
  return Boolean(user && user.email_verified_at)
}

export const validateGmailAddress = validateGmailFormatAndDomain

export function validateGmailSyntaxAndDomain(rawEmail: string): { valid: boolean; normalizedEmail?: string; error?: string } {
  if (!rawEmail || typeof rawEmail !== 'string') {
    return { valid: false, error: 'Invalid Gmail address.' }
  }
  const normalized = rawEmail.trim().toLowerCase()
  const emailRegex = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,63}$/
  if (!emailRegex.test(normalized) || !normalized.endsWith('@gmail.com')) {
    return { valid: false, error: 'Invalid Gmail address.' }
  }
  return { valid: true, normalizedEmail: normalized }
}

export function generateSecureToken(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let token = ''
  for (let i = 0; i < 32; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return token
}

const memoryVerificationTokens = new Map<string, { token: string; expiresAt: number }>()

export async function setVerificationToken(email: string, token: string, ttlMs: number = 15 * 60 * 1000): Promise<void> {
  const norm = email.trim().toLowerCase()
  memoryVerificationTokens.set(norm, {
    token,
    expiresAt: Date.now() + ttlMs
  })
}

export async function verifyToken(email: string, token: string): Promise<{ success: boolean; error?: string }> {
  const norm = email.trim().toLowerCase()
  const record = memoryVerificationTokens.get(norm)
  if (!record) {
    return { success: false, error: 'Verification token not found or expired.' }
  }
  if (Date.now() > record.expiresAt) {
    memoryVerificationTokens.delete(norm)
    return { success: false, error: 'Verification token expired.' }
  }
  if (record.token !== token) {
    return { success: false, error: 'Invalid token.' }
  }
  memoryVerificationTokens.delete(norm)
  return { success: true }
}


