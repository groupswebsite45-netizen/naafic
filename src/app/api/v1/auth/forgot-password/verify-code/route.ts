export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { hashVerificationCode } from '@/lib/mailService'
import { generateSecureToken, hashToken } from '@/lib/emailValidation'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { email, code } = body

    const cleanEmail = (email || '').trim().toLowerCase()
    const cleanCode = (code || '').trim().replace(/\D/g, '') // Keep digits only

    if (!cleanEmail || !cleanCode) {
      return NextResponse.json(
        { success: false, detail: 'Both email address and 6-digit verification code are required.' },
        { status: 400 }
      )
    }

    if (cleanCode.length !== 6) {
      return NextResponse.json(
        { success: false, detail: 'Verification code must be exactly 6 digits.' },
        { status: 400 }
      )
    }

    const user = await prisma.user.findFirst({
      where: { email: cleanEmail }
    })

    if (!user || !user.email_verification_code_hash) {
      return NextResponse.json(
        { success: false, detail: 'Invalid or expired verification code. Please request a new code.' },
        { status: 400 }
      )
    }

    // Check attempts limit (5 attempts max)
    if ((user.email_verification_attempts || 0) >= 5) {
      // Invalidate OTP on too many failed attempts
      await prisma.user.update({
        where: { id: user.id },
        data: {
          email_verification_code_hash: null,
          email_verification_expires_at: null,
          email_verification_attempts: 0
        }
      })
      return NextResponse.json(
        {
          success: false,
          detail: 'Too many incorrect attempts. For security, this verification code has been invalidated. Please request a new code.'
        },
        { status: 400 }
      )
    }

    // Check expiration (10 minutes)
    if (!user.email_verification_expires_at || new Date() > new Date(user.email_verification_expires_at)) {
      return NextResponse.json(
        {
          success: false,
          detail: 'This verification code has expired (10-minute limit). Please request a new code.'
        },
        { status: 400 }
      )
    }

    // Hash submitted code and compare with stored hash
    const submittedHash = hashVerificationCode(cleanCode)

    if (user.email_verification_code_hash !== submittedHash) {
      const newAttempts = (user.email_verification_attempts || 0) + 1
      const remainingAttempts = Math.max(0, 5 - newAttempts)

      await prisma.user.update({
        where: { id: user.id },
        data: {
          email_verification_attempts: newAttempts,
          ...(newAttempts >= 5 ? { email_verification_code_hash: null, email_verification_expires_at: null } : {})
        }
      })

      return NextResponse.json(
        {
          success: false,
          detail: remainingAttempts > 0
            ? `Invalid verification code. ${remainingAttempts} attempt(s) remaining.`
            : 'Too many incorrect attempts. This code has been invalidated. Please request a new code.'
        },
        { status: 400 }
      )
    }

    // Code is valid! Generate a 15-minute temporary secure reset authorization token
    const resetToken = generateSecureToken()
    const resetTokenHash = hashToken(resetToken)
    const resetExpiresAt = new Date(Date.now() + 15 * 60 * 1000)

    // Mark OTP as used (single-use requirement) and store reset token
    await prisma.user.update({
      where: { id: user.id },
      data: {
        email_verification_code_hash: null, // Invalidate OTP after use
        email_verification_expires_at: null,
        email_verification_attempts: 0,
        pwd_setup_token_hash: resetTokenHash,
        pwd_setup_expires_at: resetExpiresAt
      }
    })

    // Update EmailVerification audit table
    try {
      await prisma.emailVerification.updateMany({
        where: {
          email: cleanEmail,
          token_hash: submittedHash
        },
        data: {
          is_verified: true,
          is_used: true
        }
      })
    } catch (e) { }

    return NextResponse.json({
      success: true,
      message: 'Verification code verified successfully.',
      reset_token: resetToken,
      resetToken: resetToken,
      email: user.email,
      user: {
        fullName: user.full_name,
        email: user.email
      }
    })

  } catch (err: any) {
    console.error('Verify Code Error:', err)
    return NextResponse.json(
      { success: false, detail: err.message || 'Failed to verify verification code.' },
      { status: 500 }
    )
  }
}
