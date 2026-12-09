export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import { validateSomaliPhone } from '@/lib/somaliPhone'
import { checkGlobalPhoneUniqueness } from '@/lib/phoneUniqueness'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const phone = searchParams.get('phone') || ''
    const excludeId = searchParams.get('excludeId') || undefined
    const excludeType = (searchParams.get('excludeType') || undefined) as any

    if (!phone || !phone.trim()) {
      return NextResponse.json({
        valid: false,
        available: false,
        status: 'EMPTY',
        message: 'Phone number is required.'
      })
    }

    const validation = validateSomaliPhone(phone, true)
    if (!validation.valid) {
      return NextResponse.json({
        valid: false,
        available: false,
        status: validation.status,
        message: validation.error,
        formatted: validation.value
      })
    }

    // Check database uniqueness
    const uniqueness = await checkGlobalPhoneUniqueness(validation.value, excludeId && excludeType ? {
      entityType: excludeType,
      id: excludeId
    } : undefined)

    if (uniqueness.isDuplicate) {
      return NextResponse.json({
        valid: false,
        available: false,
        status: 'DUPLICATE',
        message: 'This phone number is already registered.',
        existingEntity: uniqueness.entityType,
        existingName: uniqueness.name,
        formatted: validation.value
      })
    }

    return NextResponse.json({
      valid: true,
      available: true,
      status: 'VALID',
      message: 'Valid Somali Phone Number',
      formatted: validation.value,
      digitsOnly: validation.digitsOnly
    })
  } catch (error: any) {
    console.error('Phone validation error:', error)
    return NextResponse.json(
      { valid: false, available: false, error: 'Validation failed', detail: error.message },
      { status: 500 }
    )
  }
}
