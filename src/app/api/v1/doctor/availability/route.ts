export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole, getNormalizedRole } from '@/lib/userIsolation'
import {
  DEFAULT_DOCTOR_SLOTS,
  DEFAULT_WORKING_DAYS,
  getDoctorAvailability,
  saveDoctorAvailability,
} from '@/lib/doctorAvailability'

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const role = getNormalizedRole(user)
    if (role !== 'DOCTOR' && !isAdminRole(user)) {
      return NextResponse.json({ detail: 'Forbidden: Doctor access required' }, { status: 403 })
    }

    const avail = await getDoctorAvailability(user.id, user.full_name)
    return NextResponse.json({
      ...avail,
      default_slots: DEFAULT_DOCTOR_SLOTS,
      default_days: DEFAULT_WORKING_DAYS,
    })
  } catch (err: any) {
    console.error('GET /api/v1/doctor/availability error:', err)
    return NextResponse.json({ detail: err?.message || 'Failed to load availability' }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const role = getNormalizedRole(user)
    if (role !== 'DOCTOR' && !isAdminRole(user)) {
      return NextResponse.json({ detail: 'Forbidden: Only Doctors can update their booking schedule' }, { status: 403 })
    }

    const body = await req.json()
    const isAvailable = Boolean(body?.is_available)
    const availableSlots = Array.isArray(body?.available_slots) ? body.available_slots : undefined
    const workingDays = Array.isArray(body?.working_days) ? body.working_days : undefined
    const daySlots = body?.day_slots && typeof body.day_slots === 'object' ? body.day_slots : undefined
    const unavailableNote = typeof body?.unavailable_note === 'string' ? body.unavailable_note : ''

    const saved = await saveDoctorAvailability({
      doctor_id: user.id,
      doctor_name: user.full_name || 'Doctor',
      is_available: isAvailable,
      available_slots: availableSlots,
      working_days: workingDays,
      day_slots: daySlots,
      unavailable_note: unavailableNote,
    })

    return NextResponse.json({
      success: true,
      ...saved,
      message: saved.is_available
        ? `Online booking is ON (${saved.working_days.join(', ')} • ${saved.hours_summary}).`
        : 'Online booking is OFF — you will appear as Not Available on the public website.',
    })
  } catch (err: any) {
    console.error('PUT /api/v1/doctor/availability error:', err)
    return NextResponse.json({ detail: err?.message || 'Failed to save availability' }, { status: 500 })
  }
}
