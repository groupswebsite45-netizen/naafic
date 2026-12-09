export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import {
  validatePatientName,
  validateEmail,
  validatePublicPhone,
  validateNonNumericText,
} from '@/lib/validation'

const contactRateMap = new Map<string, { count: number; resetAt: number }>()

function checkContactRate(ip: string): boolean {
  const now = Date.now()
  const entry = contactRateMap.get(ip)
  if (!entry || now > entry.resetAt) {
    contactRateMap.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 })
    return true
  }
  if (entry.count >= 8) return false
  entry.count += 1
  return true
}

export async function POST(req: Request) {
  try {
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'local'

    if (!checkContactRate(ip)) {
      return NextResponse.json(
        { detail: 'Too many messages sent. Please wait a few minutes before sending another inquiry.' },
        { status: 429 }
      )
    }

    const body = await req.json()
    const rawName = String(body.name || '').trim().slice(0, 120)
    const rawEmail = String(body.email || '').trim().toLowerCase().slice(0, 160)
    const rawPhone = String(body.phone || '').trim().slice(0, 40)
    const rawSubject = String(body.subject || 'General Inquiry').trim().slice(0, 150)
    const rawMessage = String(body.message || '').trim().slice(0, 1200)

    const nameRes = validatePatientName(rawName, 'Full name')
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }
    const emailRes = validateEmail(rawEmail, true)
    if (!emailRes.valid) {
      return NextResponse.json({ detail: emailRes.error }, { status: 400 })
    }
    const phoneRes = validatePublicPhone(rawPhone, false)
    if (!phoneRes.valid) {
      return NextResponse.json({ detail: phoneRes.error }, { status: 400 })
    }
    const subjRes = validateNonNumericText(rawSubject, 'Subject', 2, 150, true)
    if (!subjRes.valid) {
      return NextResponse.json({ detail: subjRes.error }, { status: 400 })
    }
    const msgRes = validateNonNumericText(rawMessage, 'Message', 5, 1200, true)
    if (!msgRes.valid) {
      return NextResponse.json({ detail: msgRes.error }, { status: 400 })
    }

    const name = nameRes.value
    const email = emailRes.value
    const phone = phoneRes.value
    const subject = subjRes.value
    const message = msgRes.value

    await prisma.notification.create({
      data: {
        title: `Website Inquiry: ${subject}`,
        message: `From ${name} (${email}${phone ? `, ${phone}` : ''}): ${message}`,
        type: 'SYSTEM',
        priority: 'NORMAL',
        recipient_role: 'ADMIN',
        related_entity: 'PublicInquiry',
        is_read: false,
      },
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Thank you for reaching out to NAAFIC Specialist Hospital. Our team will respond shortly.',
      },
      { status: 201 }
    )
  } catch (err: any) {
    console.error('Public contact submission error:', err)
    return NextResponse.json(
      { detail: 'Unable to send your message right now. Please call us directly.' },
      { status: 500 }
    )
  }
}
