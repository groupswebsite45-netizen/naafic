export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { generateVerificationCode, hashVerificationCode, sendPasswordResetOtpEmail } from '@/lib/mailService'
import { checkRateLimit } from '@/lib/auth'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { email } = body

    const cleanEmail = (email || '').trim().toLowerCase()

    if (!cleanEmail) {
      return NextResponse.json(
        { success: false, detail: 'Please enter your registered email address.' },
        { status: 400 }
      )
    }

    // Email format validation
    const emailRegex = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,63}$/
    if (!emailRegex.test(cleanEmail)) {
      return NextResponse.json(
        { success: false, detail: 'Please enter a valid email address (e.g. user@gmail.com).' },
        { status: 400 }
      )
    }

    // Rate Limiting Protection (Max 4 requests per 5 minutes per email)
    const rateLimit = checkRateLimit(`forgot-pwd-${cleanEmail}`, 4, 5 * 60 * 1000)
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, detail: 'Too many verification code requests. Please wait a few minutes before requesting again.' },
        { status: 429 }
      )
    }

    // Check if user exists in database
    const user = await prisma.user.findFirst({
      where: { email: cleanEmail }
    })

    // Account enumeration prevention:
    // If user does not exist, return generic success message without leaking account absence
    if (!user) {
      return NextResponse.json({
        success: true,
        message: `If an account with ${cleanEmail} exists, a 6-digit verification code has been dispatched.`,
        expiresInMinutes: 10
      })
    }

    // Generate cryptographically secure 6-digit OTP code
    const otpCode = generateVerificationCode()
    const hashedCode = hashVerificationCode(otpCode)
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000) // 10 minutes

    // Invalidate any previous OTPs and save new hashed OTP
    await prisma.user.update({
      where: { id: user.id },
      data: {
        email_verification_code_hash: hashedCode,
        email_verification_expires_at: expiresAt,
        email_verification_attempts: 0
      }
    })

    // Audit record in EmailVerification table
    try {
      await prisma.emailVerification.create({
        data: {
          email: cleanEmail,
          token_hash: hashedCode,
          expires_at: expiresAt,
          is_verified: false,
          is_used: false,
          attempts: 0
        }
      })
    } catch (e) {
      // Non-blocking fallback
    }

    // Dispatch email via Resend
    const mailResult = await sendPasswordResetOtpEmail(cleanEmail, otpCode, user.full_name)

    if (!mailResult.success) {
      console.warn(`[Warning] Resend mail delivery notice for ${cleanEmail}: ${mailResult.message}`)
    }

    return NextResponse.json({
      success: true,
      message: `If an account with ${cleanEmail} exists, a 6-digit verification code has been dispatched.`,
      expiresInMinutes: 10,
      devOtpCode: process.env.NODE_ENV !== 'production' ? otpCode : undefined
    })

  } catch (err: any) {
    console.error('Send Forgot Password Code Error:', err)
    return NextResponse.json(
      { success: false, detail: err.message || 'Failed to dispatch verification code. Please try again.' },
      { status: 500 }
    )
  }
}
