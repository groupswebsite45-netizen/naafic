export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import { validateGmailSyntaxAndDomain, checkEmailAlreadyRegistered, generateSecureToken, setVerificationToken } from '@/lib/emailValidation'
import { sendVerificationLinkEmail } from '@/lib/mailService'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { email } = body

    // 1. Validate Syntax & Strict @gmail.com Domain
    const syntaxCheck = validateGmailSyntaxAndDomain(email)
    if (!syntaxCheck.valid || !syntaxCheck.normalizedEmail) {
      return NextResponse.json(
        { detail: syntaxCheck.error || 'This Gmail address could not be verified.' },
        { status: 400 }
      )
    }

    const targetEmail = syntaxCheck.normalizedEmail

    // 2. Check Duplicate Registration
    const isRegistered = await checkEmailAlreadyRegistered(targetEmail)
    if (isRegistered) {
      return NextResponse.json(
        { detail: 'A user with this Gmail address is already registered.' },
        { status: 400 }
      )
    }

    // 3. Generate Cryptographically Secure Random Token
    const plainToken = generateSecureToken()
    await setVerificationToken(targetEmail, plainToken, 15 * 60 * 1000) // 15 mins

    // 4. Send Verification Link Email
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://somaliamerican.somroyaltech.com'
    const verificationUrl = `${appUrl}/verify-email?token=${plainToken}&email=${encodeURIComponent(targetEmail)}`
    const mailResult = await sendVerificationLinkEmail(targetEmail, verificationUrl)

    if (!mailResult.success) {
      return NextResponse.json(
        { detail: mailResult.message },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      email: targetEmail,
      message: 'Verification email sent. Check the Gmail inbox.'
    })
  } catch (err: any) {
    console.error('Send verification link error:', err)
    return NextResponse.json(
      { detail: err.message || 'Failed to send verification email link.' },
      { status: 500 }
    )
  }
}
