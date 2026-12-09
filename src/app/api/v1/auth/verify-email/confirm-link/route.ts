export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import { verifyToken } from '@/lib/emailValidation'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const token = searchParams.get('token')
    const email = searchParams.get('email')

    if (!token || !email) {
      return NextResponse.json(
        { verified: false, detail: 'Missing verification token or email parameters.' },
        { status: 400 }
      )
    }

    const result = await verifyToken(email, token)
    if (!result.success) {
      return NextResponse.json(
        { verified: false, detail: result.error || 'Verification link is invalid or expired.' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      verified: true,
      email: email.toLowerCase(),
      message: 'Gmail address verified successfully.'
    })
  } catch (err: any) {
    console.error('Confirm verification link error:', err)
    return NextResponse.json(
      { verified: false, detail: 'Verification failed.' },
      { status: 500 }
    )
  }
}
