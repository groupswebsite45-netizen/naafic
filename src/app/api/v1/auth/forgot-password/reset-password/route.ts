export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { hashPassword } from '@/lib/auth'
import { hashToken } from '@/lib/emailValidation'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const {
      email,
      resetToken,
      reset_token,
      newPassword,
      new_password,
      confirmPassword,
      confirm_password
    } = body

    const cleanToken = (reset_token || resetToken || '').trim()
    const cleanNewPass = (new_password || newPassword || '').trim()
    const cleanConfirmPass = (confirm_password || confirmPassword || '').trim()
    const cleanEmail = (email || '').trim().toLowerCase()

    if (!cleanToken || !cleanNewPass) {
      return NextResponse.json(
        { success: false, detail: 'Reset authorization token and new password are required.' },
        { status: 400 }
      )
    }

    // Password Validation Rules:
    // 1. Length check: at least 6 characters
    if (cleanNewPass.length < 6) {
      return NextResponse.json(
        { success: false, detail: 'Password must be at least 6 characters long.' },
        { status: 400 }
      )
    }

    // 2. Confirmation match
    if (cleanConfirmPass && cleanNewPass !== cleanConfirmPass) {
      return NextResponse.json(
        { success: false, detail: 'New password and confirmation password do not match.' },
        { status: 400 }
      )
    }

    const tokenHash = hashToken(cleanToken)

    // Locate user by reset token hash or email
    let user = await prisma.user.findFirst({
      where: cleanEmail
        ? { email: cleanEmail, pwd_setup_token_hash: tokenHash }
        : { pwd_setup_token_hash: tokenHash }
    })

    // If not found with exact combined filter, query by token hash alone
    if (!user) {
      user = await prisma.user.findFirst({
        where: { pwd_setup_token_hash: tokenHash }
      })
    }

    if (!user) {
      return NextResponse.json(
        { success: false, detail: 'Invalid or already used password reset session. Please request a new code.' },
        { status: 400 }
      )
    }

    // Verify token expiration
    if (!user.pwd_setup_expires_at || new Date() > new Date(user.pwd_setup_expires_at)) {
      return NextResponse.json(
        { success: false, detail: 'Password reset session has expired (15-minute limit). Please request a new code.' },
        { status: 400 }
      )
    }

    // Hash the new password securely with bcrypt
    const hashedPassword = await hashPassword(cleanNewPass)

    // Update password, invalidate reset token and clear OTP fields immediately
    await prisma.user.update({
      where: { id: user.id },
      data: {
        hashed_password: hashedPassword,
        pwd_setup_token_hash: null,
        pwd_setup_expires_at: null,
        email_verification_code_hash: null,
        email_verification_expires_at: null,
        email_verification_attempts: 0,
        status: 'Active',
        is_active: true
      }
    })

    return NextResponse.json({
      success: true,
      message: 'Your password has been updated successfully! You can now sign in with your new password.',
      email: user.email
    })

  } catch (err: any) {
    console.error('Reset Password Error:', err)
    return NextResponse.json(
      { success: false, detail: err.message || 'Failed to update password. Please try again.' },
      { status: 500 }
    )
  }
}
