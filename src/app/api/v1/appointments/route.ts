export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { syncDueAppointmentsToDoctorQueue } from '@/lib/appointmentQueueSync'
import { autoCancelMissedAppointments, isAppointmentMissed } from '@/lib/appointmentExpiry'
import { requireReception } from '@/lib/auth'
import { validatePatientName, validateAmount } from '@/lib/validation'
import { checkPatientActiveWorkflow } from '@/lib/workflowDuplicateGuard'
import { isAdminRole, getNormalizedRole, getStaffNameVariants } from '@/lib/userIsolation'

const VALID_APPOINTMENT_STATUSES = [
  'Scheduled',
  'Confirmed',
  'Completed',
  'Cancelled',
  'Cancelled (Refunded)',
  'No Show',
  'Waiting',
  'Arrived',
  'In Progress'
]

export async function GET(req: Request) {
  try {
    const user = await requireReception(req)
    // Auto-cancel unpaid bookings whose booked time has passed (>30 min grace)
    await autoCancelMissedAppointments()
    const { searchParams } = new URL(req.url)
    const rawSkip = parseInt(searchParams.get('skip') || '0', 10)
    const rawLimit = parseInt(searchParams.get('limit') || '500', 10)
    const status = searchParams.get('status')?.trim()

    const skip = Math.max(0, isNaN(rawSkip) ? 0 : rawSkip)
    const limit = Math.min(500, Math.max(1, isNaN(rawLimit) ? 500 : rawLimit))

    const andConditions: any[] = []
    if (!isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'RECEPTIONIST') {
        andConditions.push({
          OR: [
            { created_by_id: user.id },
            {
              created_by_id: null,
              appointment_type: 'Online Website Booking',
              status: { in: ['Pending', 'Waiting', 'Scheduled'] }
            }
          ]
        })
      } else if (role === 'DOCTOR') {
        const variants = getStaffNameVariants(user)
        andConditions.push({ doctor_name: { in: variants.length > 0 ? variants : ['__NONE__'] } })
      }
    }
    if (status && status !== 'ALL') {
      andConditions.push({ status })
    }
    const where: any = andConditions.length > 0 ? { AND: andConditions } : {}

    const appointments = await prisma.appointment.findMany({
      where,
      skip,
      take: limit,
      orderBy: { id: 'desc' }
    })

    const mapped = appointments.map(apt => {
      let aptDate = apt.created_at ? new Date(apt.created_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
      let aptTime = (apt.appointment_time || '').trim() || '10:00 AM'

      // If appointment_time contains date prefix like "2026-08-29 07:15 PM"
      if (aptTime.includes(' ')) {
        const parts = aptTime.split(' ')
        if (parts[0].includes('-')) {
          aptDate = parts[0]
          aptTime = parts.slice(1).join(' ')
        }
      }

      const bookingId = `APT-${String(apt.id).padStart(5, '0')}`
      const isMissed =
        !['Arrived', 'Completed', 'Cancelled', 'Cancelled (Refunded)', 'No Show'].includes(apt.status || '') &&
        isAppointmentMissed(apt.appointment_time, apt.created_at, 0)
      return {
        ...apt,
        booking_id: bookingId,
        reference: bookingId,
        is_missed: isMissed,
        patientName: apt.patient_name,
        doctor: apt.doctor_name,
        time: aptTime,
        date: aptDate,
        type: apt.appointment_type,
        status: apt.status || 'Waiting',
        fee: apt.fee != null ? Number(apt.fee) : 0,
        payment_status: apt.payment_status || ((apt.fee != null && Number(apt.fee) > 0) ? 'Unpaid' : 'Free'),
        payment_method: apt.payment_method || (apt.fee && Number(apt.fee) > 0 ? 'Credit / Account' : 'Free'),
        invoice_no: apt.invoice_no || null,
        transaction_id: apt.transaction_id || null,
        paid_amount: apt.paid_amount != null ? Number(apt.paid_amount) : 0
      }
    })

    return NextResponse.json(mapped)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('List appointments error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireReception(req)
    const body = await req.json()
    const {
      patient_name,
      patientName,
      patient_id,
      patientId,
      doctor_name,
      doctor,
      appointment_time,
      time,
      date,
      appointment_type,
      type,
      department,
      status,
      notes,
      fee,
      payment_status,
      paymentStatus,
      payment_method,
      paymentMethod
    } = body

    const pNameRes = validatePatientName(patient_name || patientName)
    if (!pNameRes.valid) {
      return NextResponse.json({ detail: pNameRes.error }, { status: 400 })
    }
    const pName = pNameRes.value
    const dName = (doctor_name || doctor || '').trim().slice(0, 255)
    let rawTime = (time || appointment_time || '').trim().slice(0, 100)
    const selectedDate = (date || '').trim() || new Date().toISOString().split('T')[0]
    const pId = patient_id || patientId ? String(patient_id || patientId).trim().slice(0, 50) : null
    const dept = (department || 'General Medicine').trim().slice(0, 100)
    const aptType = (appointment_type || type || 'General Consultation').trim().slice(0, 100)
    const cleanNotes = notes ? String(notes).trim() : null

    // Appointment Fee & Payment resolution (strict non-negative validation)
    let parsedFee = 0
    if (fee !== undefined && fee !== null && String(fee).trim() !== '') {
      const feeRes = validateAmount(fee, 'Appointment fee', 0)
      if (!feeRes.valid) {
        return NextResponse.json({ detail: feeRes.error }, { status: 400 })
      }
      parsedFee = feeRes.value
    }
    let resolvedPaymentStatus = (payment_status || paymentStatus || (parsedFee > 0 ? 'Unpaid' : 'Free')).trim()
    if (parsedFee === 0) resolvedPaymentStatus = 'Free'
    const resolvedPaymentMethod = (payment_method || paymentMethod || (parsedFee === 0 ? 'Free' : (resolvedPaymentStatus === 'Paid' ? 'Cash' : 'Credit / Account'))).trim()

    let invoiceNo: string | null = null
    let txNo: string | null = null

    if (parsedFee > 0) {
      invoiceNo = `INV-APT-${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`
      txNo = `TXN-APT-${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`
    }

    if (!pName || !dName || !rawTime) {
      return NextResponse.json(
        { detail: 'Patient name, doctor name, and appointment time are required.' },
        { status: 400 }
      )
    }

    // Validate appointment date is not in the past
    const nowServer = new Date()
    const serverTodayStr = `${nowServer.getFullYear()}-${String(nowServer.getMonth() + 1).padStart(2, '0')}-${String(nowServer.getDate()).padStart(2, '0')}`
    if (selectedDate < serverTodayStr) {
      return NextResponse.json(
        { detail: 'Appointment date cannot be in the past. Only today or future dates can be scheduled.' },
        { status: 400 }
      )
    }

    // 1. Check if patient is currently active in the queue
    const activeQueueConditions: any[] = []
    if (pId) activeQueueConditions.push({ patient_id: pId })
    if (pName) activeQueueConditions.push({ patient_name: pName })

    if (activeQueueConditions.length > 0) {
      const activeQueueVisit = await prisma.queueVisit.findFirst({
        where: {
          OR: activeQueueConditions,
          status: { in: ['Waiting', 'Called', 'In Progress', 'Signed', 'In Room'] }
        },
        orderBy: { id: 'desc' }
      })
      if (activeQueueVisit) {
        return NextResponse.json(
          {
            detail: `Patient "${pName}" is currently active in the queue (Token #${activeQueueVisit.token_no}, Status: ${activeQueueVisit.status}). Patients already in the queue cannot be appointed again.`
          },
          { status: 409 }
        )
      }
    }

    // 2. Check if patient already has an active appointment ("before appointed")
    const activeAptConditions: any[] = []
    if (pId) activeAptConditions.push({ patient_id: pId })
    if (pName) activeAptConditions.push({ patient_name: pName })

    if (activeAptConditions.length > 0) {
      const existingApt = await prisma.appointment.findFirst({
        where: {
          OR: activeAptConditions,
          status: { in: ['Scheduled', 'Confirmed', 'Waiting', 'Arrived', 'In Progress'] }
        },
        orderBy: { id: 'desc' }
      })
      if (existingApt) {
        return NextResponse.json(
          {
            code: 'DUPLICATE_ACTIVE_APPOINTMENT',
            detail: `Patient "${pName}" already has an active appointment (Apt #${existingApt.id} at ${existingApt.appointment_time}, Status: ${existingApt.status}). A patient cannot be appointed again until their existing appointment is completed.`
          },
          { status: 409 }
        )
      }
    }

    // 3. SYSTEM-WIDE WORKFLOW GUARD: Block duplicate appointment if patient still has active Inpatient admission or unfinished Rx/Lab/Radiology
    const aptWfCheck = await checkPatientActiveWorkflow(pId, pName, {
      checkQueue: false,
      checkAdmission: true,
      checkPrescription: true,
      checkLab: true,
      checkRadiology: true,
      checkAppointment: false
    })
    if (aptWfCheck.hasActiveWorkflow) {
      return NextResponse.json(
        {
          code: aptWfCheck.blockingCode,
          stage: aptWfCheck.blockingStage,
          detail: aptWfCheck.detail
        },
        { status: 409 }
      )
    }

    // Format combined date and time: "YYYY-MM-DD HH:MM AM"
    const normalizedRawTime = rawTime.replace(/\s+/g, ' ').toUpperCase()
    const combinedAppointmentTime = normalizedRawTime.includes('-') ? normalizedRawTime : `${selectedDate} ${normalizedRawTime}`
    const cleanStatus = status && VALID_APPOINTMENT_STATUSES.includes(status) ? status : (status === 'Arrived' ? 'Arrived' : 'Waiting')

    // 4. STRICT PER-DOCTOR TIME-SLOT GUARD: Prevent two different patients from booking the same doctor at the exact same date + time
    const sameSlotBooking = await prisma.appointment.findFirst({
      where: {
        doctor_name: dName,
        appointment_time: combinedAppointmentTime,
        status: { notIn: ['Cancelled', 'Cancelled (Refunded)', 'No Show', 'Completed'] }
      },
      select: { id: true, patient_name: true, doctor_name: true }
    })
    if (sameSlotBooking) {
      return NextResponse.json(
        {
          code: 'TIME_SLOT_TAKEN',
          detail: `Waqtigan (${combinedAppointmentTime}) ee ${dName} horay ayaa loo qabsaday! Two patients cannot book the same doctor at the same time. Please choose another available time or doctor.`
        },
        { status: 409 }
      )
    }

    const newAppointment = await prisma.$transaction(async (tx) => {
      const apt = await tx.appointment.create({
        data: {
          patient_name: pName,
          patient_id: pId,
          doctor_name: dName,
          appointment_time: combinedAppointmentTime,
          appointment_type: aptType,
          department: dept,
          status: cleanStatus,
          notes: cleanNotes,
          fee: parsedFee,
          payment_status: resolvedPaymentStatus,
          payment_method: resolvedPaymentMethod,
          invoice_no: invoiceNo,
          transaction_id: txNo,
          paid_amount: resolvedPaymentStatus === 'Paid' ? parsedFee : 0,
          created_by_id: user.id,
          created_by_name: user.full_name || user.email || null
        }
      })

      // If fee > 0, automatically generate invoice and transaction records
      if (parsedFee > 0 && invoiceNo) {
        // 1. Unified Payment record for Reception Billing
        try {
          await tx.payment.create({
            data: {
              patient_name: pName,
              patient_id: pId || `PAT-APT-${apt.id}`,
              visit_id: `APT-${apt.id}`,
              doctor_name: dName,
              department: dept,
              service_type: 'Appointment Fee',
              invoice_no: invoiceNo,
              related_id: String(apt.id),
              services_summary: `Consultation Fee (${dName} - ${aptType})`,
              items_json: JSON.stringify([
                {
                  item_name: `Appointment Consultation Fee (${dName})`,
                  description: `${aptType} scheduled on ${selectedDate} at ${rawTime}`,
                  quantity: 1,
                  unit_price: parsedFee,
                  amount: parsedFee
                }
              ]),
              amount: parsedFee,
              subtotal: parsedFee,
              payment_method: resolvedPaymentMethod,
              status: resolvedPaymentStatus === 'Paid' ? 'Paid' : 'Pending',
              receipt_no: txNo,
              created_by_id: user.id,
              received_by_id: resolvedPaymentStatus === 'Paid' ? user.id : null,
              received_by_name: resolvedPaymentStatus === 'Paid' ? (user.full_name || user.email || null) : null,
              received_by_role: resolvedPaymentStatus === 'Paid' ? String(user.role || 'RECEPTIONIST') : null
            }
          })
        } catch (e) {
          console.warn('Could not write to payment table:', e)
        }

        // 2. Formal Invoices Table
        try {
          await tx.invoice.create({
            data: {
              invoice_no: invoiceNo,
              patient_id: pId || `PAT-APT-${apt.id}`,
              patient_name: pName,
              department: dept,
              service_type: 'Appointment Consultation',
              subtotal: parsedFee,
              total_amount: parsedFee,
              balance_due: resolvedPaymentStatus === 'Paid' ? 0 : parsedFee,
              amount_paid: resolvedPaymentStatus === 'Paid' ? parsedFee : 0,
              status: resolvedPaymentStatus === 'Paid' ? 'PAID' : 'UNPAID',
              notes: `Appointment consultation fee for ${dName} (${aptType}) on ${selectedDate}`,
              created_by_name: user.full_name || user.email || 'Reception Staff',
              created_by_role: String(user.role || 'Staff'),
              items: {
                create: [
                  {
                    item_name: `Doctor Consultation Fee - ${dName}`,
                    description: `Appointment #${apt.id} (${aptType}) on ${selectedDate}`,
                    quantity: 1,
                    unit_price: parsedFee,
                    amount: parsedFee
                  }
                ]
              }
            }
          })
        } catch (e) {
          console.warn('Could not write to invoice table (optional):', e)
        }

        // 3. Finance Transaction Record
        try {
          await tx.financeTransaction.create({
            data: {
              transaction_no: txNo || `TXN-APT-${Date.now().toString().slice(-6)}`,
              patient_id: pId || `PAT-APT-${apt.id}`,
              patient_name: pName,
              type: resolvedPaymentStatus === 'Paid' ? 'PAYMENT_RECEIVED' : 'INVOICE_CHARGE',
              action_performed: resolvedPaymentStatus === 'Paid'
                ? `Appointment Fee Paid (${dName} - $${parsedFee.toFixed(2)})`
                : `Appointment Fee Invoiced / Credit (${dName} - $${parsedFee.toFixed(2)})`,
              reference_no: invoiceNo,
              debit: resolvedPaymentStatus === 'Paid' ? parsedFee : 0,
              credit: resolvedPaymentStatus === 'Paid' ? 0 : parsedFee,
              net_amount: parsedFee,
              payment_method: resolvedPaymentMethod,
              staff_name: user.full_name || user.email || 'Reception Staff',
              staff_role: String(user.role || 'Staff'),
              department: dept,
              notes: `Appointment #${apt.id} fee of $${parsedFee.toFixed(2)} (${resolvedPaymentStatus})`
            }
          })
        } catch (e) {
          console.warn('Could not write to finance_transactions table (optional):', e)
        }
      }

      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'BOOK_APPOINTMENT',
          entity: 'Appointment',
          entity_id: String(apt.id),
          details: `Booked appointment for ${pName} with ${dName} at ${combinedAppointmentTime} (Fee: $${parsedFee.toFixed(2)}, Status: ${resolvedPaymentStatus})`
        }
      })

      return apt
    }, { timeout: 15000, maxWait: 10000 })

    let cleanTime = rawTime
    if (cleanTime.includes(' ') && cleanTime.split(' ')[0].includes('-')) {
      cleanTime = cleanTime.split(' ').slice(1).join(' ')
    }

    return NextResponse.json({
      ...newAppointment,
      patientName: newAppointment.patient_name,
      doctor: newAppointment.doctor_name,
      time: cleanTime,
      date: selectedDate,
      type: newAppointment.appointment_type,
      status: 'Waiting',
      fee: newAppointment.fee != null ? Number(newAppointment.fee) : parsedFee,
      payment_status: newAppointment.payment_status || resolvedPaymentStatus,
      payment_method: newAppointment.payment_method || resolvedPaymentMethod,
      invoice_no: newAppointment.invoice_no || invoiceNo,
      transaction_id: newAppointment.transaction_id || txNo,
      paid_amount: newAppointment.paid_amount != null ? Number(newAppointment.paid_amount) : (resolvedPaymentStatus === 'Paid' ? parsedFee : 0)
    }, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Create appointment error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
