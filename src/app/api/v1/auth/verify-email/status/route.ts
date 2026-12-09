export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import { isEmailVerifiedInBackend } from '@/lib/emailValidation'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { email } = body

    if (!email) {
      return NextResponse.json({ verified: false }, { status: 400 })
    }

    const verified = await isEmailVerifiedInBackend(email)
    return NextResponse.json({ verified })
  } catch (err) {
    return NextResponse.json({ verified: false }, { status: 400 })
  }
}
