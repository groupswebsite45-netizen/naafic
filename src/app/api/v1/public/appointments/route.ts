export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import {
  getDoctorAvailability,
  getHospitalTodayDateStr,
  getSlotsForDay,
  getWeekdayDisplayName,
  getWeekdayShortFromDate,
  normalizeSlotLabel,
} from '@/lib/doctorAvailability'
import { autoCancelMissedAppointments } from '@/lib/appointmentExpiry'
import {
  validatePatientName,
  validateEmail,
  validatePublicPhone,
  validateNonNumericText,
} from '@/lib/validation'

// Simple in-memory rate limiter per IP for public submissions
const rateLimitMap = new Map<string, { count: number; resetAt: number }>()
const RATE_LIMIT_MAX = 10
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000 // 10 minutes

function checkRateLimit(ip: string): boolean {
  const now = Date.now()
  const entry = rateLimitMap.get(ip)
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
    return true
  }
  if (entry.count >= RATE_LIMIT_MAX) return false
  entry.count += 1
  return true
}

export async function POST(req: Request) {
  try {
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'local'

    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        { detail: 'Too many booking requests. Please wait a few minutes and try again.' },
        { status: 429 }
      )
    }

    const body = await req.json()
    const rawPatientName = String(body.patient_name || body.name || '').trim().slice(0, 120)
    const rawEmail = String(body.email || '').trim().toLowerCase().slice(0, 160)
    const rawPhone = String(body.phone || '').trim().slice(0, 40)
    const rawDepartment = String(body.department || 'General Medicine').trim().slice(0, 100)
    const doctorName = String(body.doctor_name || body.doctor || '').trim().slice(0, 120)
    const date = String(body.date || '').trim().slice(0, 20)
    const time = String(body.time || '09:00 AM').trim().slice(0, 30)
    const rawMessage = String(body.message || body.notes || '').trim().slice(0, 800)

    // Strict centralized validation
    const nameRes = validatePatientName(rawPatientName, 'Patient full name')
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }
    const emailRes = validateEmail(rawEmail, true)
    if (!emailRes.valid) {
      return NextResponse.json({ detail: emailRes.error }, { status: 400 })
    }
    const phoneRes = validatePublicPhone(rawPhone, true)
    if (!phoneRes.valid) {
      return NextResponse.json({ detail: phoneRes.error }, { status: 400 })
    }
    const deptRes = validateNonNumericText(rawDepartment, 'Department', 2, 100, true)
    if (!deptRes.valid) {
      return NextResponse.json({ detail: deptRes.error }, { status: 400 })
    }
    const msgRes = validateNonNumericText(rawMessage, 'Additional notes', 2, 800, false)
    if (!msgRes.valid) {
      return NextResponse.json({ detail: msgRes.error }, { status: 400 })
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(`${date}T00:00:00`).getTime())) {
      return NextResponse.json({ detail: 'Please select a valid appointment date.' }, { status: 400 })
    }

    const patientName = nameRes.value
    const email = emailRes.value
    const phone = phoneRes.value
    const department = deptRes.value
    const message = msgRes.value

    // Allow booking today or any upcoming available day within the next 14 days (Africa/Mogadishu EAT, UTC+3)
    const todayStr = getHospitalTodayDateStr()
    const [ty, tm, td] = todayStr.split('-').map(Number)
    const maxDt = new Date(Date.UTC(ty, tm - 1, td) + 14 * 86400000)
    const maxDateStr = `${maxDt.getUTCFullYear()}-${String(maxDt.getUTCMonth() + 1).padStart(2, '0')}-${String(maxDt.getUTCDate()).padStart(2, '0')}`
    if (date < todayStr) {
      return NextResponse.json(
        { detail: 'Appointment date cannot be in the past. Fadlan dooro maalin maanta ama soo socota.' },
        { status: 400 }
      )
    }
    if (date > maxDateStr) {
      return NextResponse.json(
        { detail: `Please select an available day within the next 14 days (up to ${maxDateStr}).` },
        { status: 400 }
      )
    }

    // Verify selected doctor exists in real hospital database (or resolve default active doctor)
    let resolvedDoctorName = doctorName
    let resolvedDoctorId: number | null = null
    let resolvedDepartment = department
    if (resolvedDoctorName) {
      const matchedDoctor = await prisma.user.findFirst({
        where: { role: 'DOCTOR', is_active: true, full_name: resolvedDoctorName },
        select: { id: true, full_name: true, department: true },
      })
      if (matchedDoctor) {
        resolvedDoctorId = matchedDoctor.id
        resolvedDoctorName = matchedDoctor.full_name
        if (matchedDoctor.department) {
          resolvedDepartment = matchedDoctor.department
        }
      }
    } else {
      const deptDoctor = await prisma.user.findFirst({
        where: { role: 'DOCTOR', is_active: true, department: resolvedDepartment },
        select: { id: true, full_name: true },
      })
      const fallbackDoctor = deptDoctor || (await prisma.user.findFirst({
        where: { role: 'DOCTOR', is_active: true },
        select: { id: true, full_name: true },
        orderBy: { id: 'asc' },
      }))
      resolvedDoctorId = fallbackDoctor?.id ?? null
      resolvedDoctorName = fallbackDoctor?.full_name || 'On-Duty Specialist'
    }

    const normalizedTime = normalizeSlotLabel(time)
    const combinedAppointmentTime = `${date} ${normalizedTime}`

    // 0. DOCTOR SELF-MANAGED AVAILABILITY CHECK (ON/OFF + Working Days + Custom Time Slots)
    const docAvail = await getDoctorAvailability(resolvedDoctorId, resolvedDoctorName)
    if (!docAvail.is_available || docAvail.available_slots.length === 0) {
      const noteText = docAvail.unavailable_note ? ` (${docAvail.unavailable_note})` : ''
      return NextResponse.json(
        {
          code: 'DOCTOR_UNAVAILABLE',
          detail: `${resolvedDoctorName} is currently Not Available for online booking${noteText}. Dhakhtarkani hadda ma furin waqti online booking ah — fadlan dooro dhakhtar kale.`,
        },
        { status: 409 }
      )
    }
    const requestedDay = getWeekdayShortFromDate(date)
    const slotsForThisDay = getSlotsForDay(docAvail, requestedDay)
    if (!requestedDay || slotsForThisDay.length === 0) {
      const dayDisplay = getWeekdayDisplayName(requestedDay)
      return NextResponse.json(
        {
          code: 'DOCTOR_DAY_OFF',
          detail: `${resolvedDoctorName} ma shaqeeyo maalinta ${dayDisplay}. Maalmaha uu diyaar yahay: ${docAvail.working_days.join(', ')}. Fadlan dooro maalin kale.`,
        },
        { status: 409 }
      )
    }
    const allowedSlotsNormalized = new Set(slotsForThisDay.map((s) => normalizeSlotLabel(s)))
    if (!allowedSlotsNormalized.has(normalizedTime)) {
      return NextResponse.json(
        {
          code: 'SLOT_NOT_AVAILABLE',
          detail: `Waqtigan (${normalizedTime}) kuma jiro saacadaha uu ${resolvedDoctorName} firaaqo yahay maalinta ${getWeekdayDisplayName(requestedDay)}. Fadlan dooro mid ka mid ah saacadaha maalintaas u furan.`,
        },
        { status: 409 }
      )
    }

    // Look up existing patient record by phone if registered (read-only link)
    const matchedPatient = await prisma.patient.findFirst({
      where: { phone },
      select: { patient_id: true },
    }).catch(() => null)

    // 1. STRICT DUPLICATE PERSON GUARD:
    // Block duplicate active booking ONLY by phone number or email (never by name alone, since two people can share the same name)
    const phoneDigits = phone.replace(/\D/g, '')
    const last9Phone = phoneDigits.length >= 9 ? phoneDigits.slice(-9) : phoneDigits
    const activeStatuses = ['Pending', 'Scheduled', 'Confirmed', 'Waiting', 'Arrived', 'In Progress']

    // Free up any expired/missed unpaid appointments before duplicate & slot checks
    await autoCancelMissedAppointments()

    const activeAppointments = await prisma.appointment.findMany({
      where: {
        status: { in: activeStatuses },
      },
      select: {
        id: true,
        patient_name: true,
        patient_id: true,
        doctor_name: true,
        appointment_time: true,
        notes: true,
        status: true,
      },
      orderBy: { id: 'desc' },
      take: 300,
    })

    const lowerEmail = email.trim().toLowerCase()

    const duplicatePersonApt = activeAppointments.find((apt) => {
      if (matchedPatient?.patient_id && apt.patient_id === matchedPatient.patient_id) return true
      const notesStr = (apt.notes || '').toLowerCase()
      if (lowerEmail && notesStr.includes(`email: ${lowerEmail}`)) return true
      if (last9Phone && last9Phone.length >= 7) {
        const notesDigits = notesStr.replace(/\D/g, '')
        if (notesDigits.includes(last9Phone)) return true
      }
      return false
    })

    if (duplicatePersonApt) {
      const refCode = `APT-${String(duplicatePersonApt.id).padStart(5, '0')}`
      return NextResponse.json(
        {
          code: 'DUPLICATE_BOOKING',
          detail: `Horay ayaad booking u samaysatay! You already have an active booking (${refCode} • ${duplicatePersonApt.appointment_time} • ${duplicatePersonApt.doctor_name}). Lama ogola in mar labaad booking la sameeyo ilaa ballanta hore dhammaato.`,
        },
        { status: 409 }
      )
    }

    // 2. STRICT PER-DOCTOR TIME-SLOT GUARD:
    // Each doctor has their own independent schedule; two people CANNOT book the same doctor at the same date + time
    const normalizedDoctor = resolvedDoctorName.trim().toLowerCase()
    const slotConflict = activeAppointments.find((apt) => {
      const aptTimeNorm = (apt.appointment_time || '').trim().replace(/\s+/g, ' ').toUpperCase()
      const aptDocNorm = (apt.doctor_name || '').trim().toLowerCase()
      return aptTimeNorm === combinedAppointmentTime && aptDocNorm === normalizedDoctor
    })

    if (slotConflict) {
      return NextResponse.json(
        {
          code: 'TIME_SLOT_TAKEN',
          detail: `Waqtigan (${normalizedTime} — ${date}) ee ${resolvedDoctorName} horay ayaa loo qabsaday! Two people cannot book the same doctor at the same time. Fadlan dooro waqti kale ama dhakhtar kale.`,
        },
        { status: 409 }
      )
    }

    const formattedNotes = [
      `[Online Website Booking]`,
      `Phone: ${phone}`,
      `Email: ${email}`,
      message ? `Notes: ${message}` : '',
    ]
      .filter(Boolean)
      .join(' | ')

    const created = await prisma.$transaction(async (tx) => {
      const apt = await tx.appointment.create({
        data: {
          patient_name: patientName,
          patient_id: matchedPatient?.patient_id || null,
          doctor_name: resolvedDoctorName,
          appointment_time: combinedAppointmentTime,
          appointment_type: 'Online Website Booking',
          department: resolvedDepartment,
          status: 'Scheduled',
          notes: formattedNotes,
          fee: 0,
          payment_status: 'Unpaid',
          payment_method: 'Pay at Reception',
          paid_amount: 0,
        },
      })

      const bookingRef = `APT-${String(apt.id).padStart(5, '0')}`
      await tx.appointment.update({
        where: { id: apt.id },
        data: {
          transaction_id: bookingRef,
          notes: `[Booking ID: ${bookingRef}] | ${formattedNotes}`,
        },
      })

      // Notify Reception & Admin immediately inside the existing Hospital Notification Center
      try {
        await tx.notification.create({
          data: {
            title: `New Online Booking (${bookingRef})`,
            message: `[${bookingRef}] ${patientName} (${phone}) booked ${resolvedDepartment} with ${resolvedDoctorName} on ${combinedAppointmentTime}.`,
            type: 'QUEUE',
            priority: 'HIGH',
            recipient_role: 'RECEPTIONIST',
            related_entity: 'Appointment',
            related_entity_id: String(apt.id),
            patient_id: matchedPatient?.patient_id || null,
            is_read: false,
          },
        })
      } catch (e) {
        console.warn('Optional notification creation skipped:', e)
      }

      try {
        await tx.auditLog.create({
          data: {
            user_name: patientName,
            user_role: 'PUBLIC_WEBSITE',
            action: 'PUBLIC_BOOK_APPOINTMENT',
            entity: 'Appointment',
            entity_id: String(apt.id),
            details: `Online booking: ${patientName} (${phone}, ${email}) -> ${resolvedDoctorName} (${resolvedDepartment}) on ${combinedAppointmentTime}`,
          },
        })
      } catch (e) {
        console.warn('Optional audit log skipped:', e)
      }

      return apt
    })

    return NextResponse.json(
      {
        success: true,
        appointment: {
          id: created.id,
          reference: `APT-${String(created.id).padStart(5, '0')}`,
          patient_name: created.patient_name,
          doctor_name: created.doctor_name,
          department: created.department,
          date,
          time,
          status: created.status,
        },
        message: 'Your appointment request has been sent to NAAFIC Hospital Reception. Please check in at Reception on arrival to confirm and proceed to your doctor.',
      },
      { status: 201 }
    )
  } catch (err: any) {
    console.error('Public appointment booking error:', err)
    return NextResponse.json(
      { detail: 'We could not complete your booking right now. Please try again or call our reception desk.' },
      { status: 500 }
    )
  }
}
