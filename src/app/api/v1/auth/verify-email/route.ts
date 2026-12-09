export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import { validateGmailFormatAndDomain } from '@/lib/emailValidation'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { email } = body

    const result = await validateGmailFormatAndDomain(email)

    if (!result.valid || !result.normalizedEmail) {
      return NextResponse.json(
        { verified: false, status: 'INVALID', detail: result.error || 'Invalid Gmail address.' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      verified: true,
      status: result.status, // 'VALID_GMAIL_FORMAT'
      email: result.normalizedEmail,
      message: 'Valid Gmail address format.'
    })
  } catch (err: any) {
    console.error('Verify Gmail API Error:', err)
    return NextResponse.json(
      { verified: false, status: 'INVALID', detail: 'Invalid Gmail address.' },
      { status: 400 }
    )
  }
}
