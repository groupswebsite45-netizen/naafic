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

    // Ensure appointment date is today or in the future
    const now = new Date()
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    if (date < todayStr) {
      return NextResponse.json(
        { detail: 'Appointment date cannot be in the past. Please choose today or a future date.' },
        { status: 400 }
      )
    }

    // Verify selected doctor exists in real hospital database (or resolve default active doctor)
    let resolvedDoctorName = doctorName
    let resolvedDepartment = department
    if (resolvedDoctorName) {
      const matchedDoctor = await prisma.user.findFirst({
        where: { role: 'DOCTOR', is_active: true, full_name: resolvedDoctorName },
        select: { full_name: true, department: true },
      })
      if (matchedDoctor) {
        resolvedDoctorName = matchedDoctor.full_name
        if (!resolvedDepartment && matchedDoctor.department) {
          resolvedDepartment = matchedDoctor.department
        }
      }
    } else {
      const deptDoctor = await prisma.user.findFirst({
        where: { role: 'DOCTOR', is_active: true, department: resolvedDepartment },
        select: { full_name: true },
      })
      const fallbackDoctor = deptDoctor || (await prisma.user.findFirst({
        where: { role: 'DOCTOR', is_active: true },
        select: { full_name: true },
        orderBy: { id: 'asc' },
      }))
      resolvedDoctorName = fallbackDoctor?.full_name || 'On-Duty Specialist'
    }

    const combinedAppointmentTime = `${date} ${time}`

    // Prevent double-booking the exact same doctor + date + time slot
    const slotConflict = await prisma.appointment.findFirst({
      where: {
        doctor_name: resolvedDoctorName,
        appointment_time: combinedAppointmentTime,
        status: { notIn: ['Cancelled', 'Cancelled (Refunded)', 'No Show'] },
      },
      select: { id: true },
    })
    if (slotConflict) {
      return NextResponse.json(
        { detail: `The ${time} slot with ${resolvedDoctorName} on ${date} is already booked. Please choose another time.` },
        { status: 409 }
      )
    }

    // Prevent duplicate active booking for the same patient on the same date
    const existingPatientApt = await prisma.appointment.findFirst({
      where: {
        patient_name: patientName,
        appointment_time: { startsWith: date },
        status: { in: ['Scheduled', 'Confirmed', 'Waiting', 'Arrived', 'In Progress'] },
      },
      select: { id: true, appointment_time: true },
    })
    if (existingPatientApt) {
      return NextResponse.json(
        { detail: `You already have an active appointment on ${date} (${existingPatientApt.appointment_time}). Please contact reception if you need to reschedule.` },
        { status: 409 }
      )
    }

    // Look up existing patient record by phone if registered (read-only link)
    const matchedPatient = await prisma.patient.findFirst({
      where: { phone },
      select: { patient_id: true },
    }).catch(() => null)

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

      // Notify Reception & Admin immediately inside the existing Hospital Notification Center
      try {
        await tx.notification.create({
          data: {
            title: 'New Online Appointment Request',
            message: `${patientName} (${phone}) booked ${resolvedDepartment} with ${resolvedDoctorName} on ${combinedAppointmentTime}.`,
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
