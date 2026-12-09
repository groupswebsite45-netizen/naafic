export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { hashPassword } from '@/lib/auth'
import { hashToken } from '@/lib/emailValidation'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { email, token, password } = body

    const cleanEmail = (email || '').trim().toLowerCase()
    const cleanToken = (token || '').trim()
    const newPassword = (password || '').trim()

    if (!cleanEmail || !cleanToken || !newPassword) {
      return NextResponse.json(
        { detail: 'Email, token, and new password are required.' },
        { status: 400 }
      )
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { detail: 'Password must be at least 6 characters long.' },
        { status: 400 }
      )
    }

    const tokenHash = hashToken(cleanToken)
    const user = await prisma.user.findFirst({
      where: { email: cleanEmail }
    })

    if (!user) {
      return NextResponse.json(
        { detail: 'Account not found.' },
        { status: 400 }
      )
    }

    if (!user.pwd_setup_token_hash || !user.pwd_setup_expires_at) {
      return NextResponse.json(
        { detail: 'Password setup link has already been used or is invalid.' },
        { status: 400 }
      )
    }

    if (new Date() > new Date(user.pwd_setup_expires_at)) {
      return NextResponse.json(
        { detail: 'Password setup link has expired. Please contact your administrator.' },
        { status: 400 }
      )
    }

    if (user.pwd_setup_token_hash !== tokenHash) {
      return NextResponse.json(
        { detail: 'Invalid password setup token.' },
        { status: 400 }
      )
    }

    // Success: Hash new password, clear token
    const hashedPassword = await hashPassword(newPassword)
    await prisma.user.update({
      where: { id: user.id },
      data: {
        hashed_password: hashedPassword,
        pwd_setup_token_hash: null,
        pwd_setup_expires_at: null,
        status: 'Active',
        is_active: true
      }
    })

    return NextResponse.json({
      success: true,
      message: 'Password set successfully! You can now sign in to your HMS account.'
    })
  } catch (err: any) {
    console.error('Setup password error:', err)
    return NextResponse.json(
      { detail: err.message || 'Failed to setup password.' },
      { status: 500 }
    )
  }
}
