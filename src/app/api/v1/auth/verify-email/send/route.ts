export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateEmailSyntaxAndDomain, checkEmailAlreadyRegistered } from '@/lib/emailValidation'
import { generateVerificationCode, hashVerificationCode, sendVerificationEmail } from '@/lib/mailService'
import { setMemoryVerification } from '../confirm/route'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { email } = body

    // 1. Validate Syntax & Domain (@gmail.com requirement)
    const syntaxCheck = validateEmailSyntaxAndDomain(email)
    if (!syntaxCheck.valid || !syntaxCheck.normalizedEmail) {
      return NextResponse.json(
        { detail: syntaxCheck.error || 'Invalid email address.' },
        { status: 400 }
      )
    }

    const targetEmail = syntaxCheck.normalizedEmail

    // 2. Check Duplicate Registration
    const isRegistered = await checkEmailAlreadyRegistered(targetEmail)
    if (isRegistered) {
      return NextResponse.json(
        { detail: 'A user with this email address is already registered.' },
        { status: 400 }
      )
    }

    // 3. Rate-Limiting & Existing Verification Check
    const existingUser = await prisma.user.findFirst({
      where: { email: targetEmail }
    })

    if (existingUser && existingUser.email_verification_expires_at) {
      const now = new Date()
      // If code was sent less than 45 seconds ago, enforce resend rate limit
      const timeDiffSeconds = Math.floor((now.getTime() - new Date(existingUser.updated_at).getTime()) / 1000)
      if (timeDiffSeconds < 45) {
        return NextResponse.json(
          { detail: `Please wait ${45 - timeDiffSeconds} seconds before requesting another code.` },
          { status: 429 }
        )
      }
    }

    // 4. Generate 6-Digit Code & Expiration
    const plainCode = generateVerificationCode()
    const codeHash = hashVerificationCode(plainCode)
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000) // 10 minutes

    setMemoryVerification(targetEmail, codeHash, Date.now() + 10 * 60 * 1000)

    // Store in MySQL database pending records (if user record doesn't exist yet, store or update)
    if (existingUser) {
      await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          email_verification_code_hash: codeHash,
          email_verification_expires_at: expiresAt,
          email_verification_attempts: 0
        }
      })
    }

    // Send actual Email via SMTP / Mail Service
    const mailResult = await sendVerificationEmail(targetEmail, plainCode)
    if (!mailResult.success) {
      return NextResponse.json(
        { detail: mailResult.message },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      email: targetEmail,
      message: `Verification code sent to ${targetEmail}. Please check your inbox.`,
      expires_in_seconds: 600
    })
  } catch (err: any) {
    console.error('Send Verification Code Error:', err)
    return NextResponse.json(
      { detail: err.message || 'Failed to send verification code.' },
      { status: 500 }
    )
  }
}
