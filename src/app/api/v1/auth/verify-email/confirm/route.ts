export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateEmailSyntaxAndDomain } from '@/lib/emailValidation'
import { hashVerificationCode } from '@/lib/mailService'

// Memory cache for verification sessions prior to user account creation
const activeVerificationCache = new Map<string, { codeHash: string; expiresAt: number; attempts: number }>()

export function setMemoryVerification(email: string, codeHash: string, expiresAt: number) {
  activeVerificationCache.set(email.toLowerCase(), { codeHash, expiresAt, attempts: 0 })
}

export function isMemoryEmailVerified(email: string): boolean {
  const item = activeVerificationCache.get(email.toLowerCase())
  return item ? (item as any).verified === true : false
}

export function markMemoryEmailVerified(email: string) {
  const clean = email.toLowerCase()
  const existing = activeVerificationCache.get(clean)
  if (existing) {
    (existing as any).verified = true
  } else {
    activeVerificationCache.set(clean, { codeHash: '', expiresAt: Date.now() + 3600000, attempts: 0, verified: true } as any)
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { email, code } = body

    // 1. Validate Syntax & Domain
    const syntaxCheck = validateEmailSyntaxAndDomain(email)
    if (!syntaxCheck.valid || !syntaxCheck.normalizedEmail) {
      return NextResponse.json(
        { detail: syntaxCheck.error || 'Invalid email address.' },
        { status: 400 }
      )
    }

    const targetEmail = syntaxCheck.normalizedEmail

    if (!code || typeof code !== 'string' || code.trim().length !== 6) {
      return NextResponse.json(
        { detail: 'Please enter a valid 6-digit verification code.' },
        { status: 400 }
      )
    }

    const cleanCode = code.trim()
    const enteredHash = hashVerificationCode(cleanCode)

    // Check DB User Record first
    const dbUser = await prisma.user.findFirst({
      where: { email: targetEmail }
    })

    if (dbUser) {
      if (!dbUser.email_verification_code_hash || !dbUser.email_verification_expires_at) {
        return NextResponse.json(
          { detail: 'No active verification request found for this email. Please request a code first.' },
          { status: 400 }
        )
      }

      if (dbUser.email_verification_attempts >= 5) {
        return NextResponse.json(
          { detail: 'Too many failed verification attempts. Please request a new code.' },
          { status: 429 }
        )
      }

      if (new Date() > new Date(dbUser.email_verification_expires_at)) {
        return NextResponse.json(
          { detail: 'Verification code has expired. Please request a new code.' },
          { status: 400 }
        )
      }

      if (dbUser.email_verification_code_hash !== enteredHash) {
        await prisma.user.update({
          where: { id: dbUser.id },
          data: { email_verification_attempts: { increment: 1 } }
        })
        const remaining = 5 - (dbUser.email_verification_attempts + 1)
        return NextResponse.json(
          { detail: `Incorrect verification code. ${remaining > 0 ? `${remaining} attempts remaining.` : 'Code locked.'}` },
          { status: 400 }
        )
      }

      // Success: Mark verified
      await prisma.user.update({
        where: { id: dbUser.id },
        data: {
          email_verified_at: new Date(),
          email_verification_code_hash: null,
          email_verification_expires_at: null,
          email_verification_attempts: 0
        }
      })

      markMemoryEmailVerified(targetEmail)

      return NextResponse.json({
        verified: true,
        email: targetEmail,
        message: 'Email address verified successfully!'
      })
    }

    // Check Memory Cache if user is being created for the first time
    const cacheItem = activeVerificationCache.get(targetEmail)
    if (!cacheItem || !cacheItem.codeHash) {
      return NextResponse.json(
        { detail: 'No active verification request found for this email. Please click "Send Verification Code".' },
        { status: 400 }
      )
    }

    if (cacheItem.attempts >= 5) {
      return NextResponse.json(
        { detail: 'Too many failed attempts. Please request a new verification code.' },
        { status: 429 }
      )
    }

    if (Date.now() > cacheItem.expiresAt) {
      return NextResponse.json(
        { detail: 'Verification code has expired. Please request a new code.' },
        { status: 400 }
      )
    }

    if (cacheItem.codeHash !== enteredHash) {
      cacheItem.attempts += 1
      const remaining = 5 - cacheItem.attempts
      return NextResponse.json(
        { detail: `Incorrect verification code. ${remaining > 0 ? `${remaining} attempts remaining.` : 'Code locked.'}` },
        { status: 400 }
      )
    }

    // Code Matched!
    markMemoryEmailVerified(targetEmail)

    return NextResponse.json({
      verified: true,
      email: targetEmail,
      message: 'Email address verified successfully!'
    })
  } catch (err: any) {
    console.error('Confirm Verification Code Error:', err)
    return NextResponse.json(
      { detail: err.message || 'Verification failed.' },
      { status: 500 }
    )
  }
}
