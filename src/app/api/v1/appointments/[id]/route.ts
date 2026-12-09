export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception, forbidAdminMutation } from '@/lib/auth'
import { isAdminRole, getNormalizedRole, getStaffNameVariants } from '@/lib/userIsolation'

const VALID_APPOINTMENT_STATUSES = [
  'Scheduled',
  'Confirmed',
  'Completed',
  'Cancelled',
  'Cancelled (Refunded)',
  'Arrived',
  'No Show',
  'Waiting',
  'In Progress'
]

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireReception(req)
    const resolvedParams = await Promise.resolve(params)
    const appointmentId = parseInt(resolvedParams.id, 10)
    if (isNaN(appointmentId)) {
      return NextResponse.json({ detail: 'Invalid appointment ID' }, { status: 400 })
    }

    const apt = await prisma.appointment.findUnique({
      where: { id: appointmentId }
    })

    if (!apt) {
      return NextResponse.json({ detail: 'Appointment not found' }, { status: 404 })
    }

    if (!isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'RECEPTIONIST' && apt.created_by_id != null && apt.created_by_id !== user.id) {
        return NextResponse.json({ detail: 'Access denied: appointment belongs to another reception workspace.' }, { status: 403 })
      }
      if (role === 'DOCTOR' && !getStaffNameVariants(user).includes(apt.doctor_name)) {
        return NextResponse.json({ detail: 'Access denied: appointment belongs to another doctor.' }, { status: 403 })
      }
    }

    return NextResponse.json(apt)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Fetch appointment error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireReception(req)
    const resolvedParams = await Promise.resolve(params)
    const appointmentId = parseInt(resolvedParams.id, 10)
    if (isNaN(appointmentId)) {
      return NextResponse.json({ detail: 'Invalid appointment ID' }, { status: 400 })
    }

    const existing = await prisma.appointment.findUnique({
      where: { id: appointmentId }
    })

    if (!existing) {
      return NextResponse.json({ detail: 'Appointment not found' }, { status: 404 })
    }

    if (!isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'RECEPTIONIST' && existing.created_by_id != null && existing.created_by_id !== user.id) {
        return NextResponse.json({ detail: 'Access denied: appointment belongs to another reception workspace.' }, { status: 403 })
      }
      if (role === 'DOCTOR' && !getStaffNameVariants(user).includes(existing.doctor_name)) {
        return NextResponse.json({ detail: 'Access denied: appointment belongs to another doctor.' }, { status: 403 })
      }
    }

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
      appointment_type,
      type,
      department,
      status,
      notes,
      fee,
      payment_status,
      paymentStatus,
      payment_method,
      paymentMethod,
      action
    } = body

    const cleanStatus = status && VALID_APPOINTMENT_STATUSES.includes(status) ? status : existing.status
    const targetFee = fee !== undefined && fee !== null ? Math.max(0, Number(fee)) : (existing.fee != null ? Number(existing.fee) : 0)
    let targetPaymentStatus = (payment_status || paymentStatus || (action === 'COLLECT_PAYMENT' ? 'Paid' : existing.payment_status || (targetFee > 0 ? 'Unpaid' : 'Free'))).trim()
    if (targetFee === 0) targetPaymentStatus = 'Free'

    const isPaymentCollectionRequest =
      action === 'COLLECT_PAYMENT' ||
      (targetPaymentStatus === 'Paid' && (existing.payment_status || '').toLowerCase() !== 'paid')

    if (isPaymentCollectionRequest) {
      forbidAdminMutation(user)
      if (getNormalizedRole(user) !== 'RECEPTIONIST') {
        return NextResponse.json(
          { code: 'ROLE_SEPARATION_VIOLATION', detail: 'Appointment & consultation fees must be collected by Reception staff.' },
          { status: 403 }
        )
      }
      if ((existing.payment_status || '').toLowerCase() === 'paid') {
        return NextResponse.json(
          { code: 'ALREADY_PAID', detail: `Appointment #${existing.id} is already paid. Charging the patient twice is blocked.` },
          { status: 409 }
        )
      }
    }
    const targetPaymentMethod = (payment_method || paymentMethod || existing.payment_method || (targetPaymentStatus === 'Paid' ? 'Cash' : 'Credit / Account')).trim()

    let invoiceNo = existing.invoice_no
    let txNo = existing.transaction_id

    if (targetFee > 0 && !invoiceNo) {
      invoiceNo = `INV-APT-${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`
      txNo = `TXN-APT-${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Auto-register or link real Patient record when checking in an online/unregistered appointment
      let resolvedPatientId: string | null =
        patient_id !== undefined
          ? (patient_id ? String(patient_id).trim().slice(0, 50) : null)
          : (patientId !== undefined ? (patientId ? String(patientId).trim().slice(0, 50) : null) : existing.patient_id)

      const resolvedPatientName = (patient_name || patientName || existing.patient_name).trim().slice(0, 255)
      const resolvedDoctorName = (doctor_name || doctor || existing.doctor_name).trim().slice(0, 255)

      if (cleanStatus === 'Arrived' && (!resolvedPatientId || resolvedPatientId.startsWith('PAT-APT-'))) {
        const noteText = String(notes !== undefined ? (notes || '') : (existing.notes || ''))
        const phoneMatch = noteText.match(/Phone:\s*([+\d\s-]{6,25})/i)
        const parsedPhone = phoneMatch ? phoneMatch[1].trim().slice(0, 40) : null

        let existingPat = parsedPhone
          ? await tx.patient.findFirst({ where: { phone: parsedPhone } })
          : null
        if (!existingPat) {
          existingPat = await tx.patient.findFirst({ where: { full_name: resolvedPatientName } })
        }

        if (existingPat) {
          resolvedPatientId = existingPat.patient_id
        } else {
          const lastPatient = await tx.patient.findFirst({
            orderBy: { id: 'desc' },
            select: { id: true, patient_id: true }
          })
          let nextNum = 1
          if (lastPatient) {
            const parsedPId = parseInt(String(lastPatient.patient_id || '').replace(/\D/g, ''), 10)
            nextNum = Math.max(lastPatient.id, isNaN(parsedPId) ? 0 : parsedPId) + 1
          }
          const createdPat = await tx.patient.create({
            data: {
              patient_id: String(nextNum),
              full_name: resolvedPatientName,
              phone: parsedPhone,
              age: 25,
              gender: 'Other',
              blood_group: 'Unknown',
              assigned_doctor: resolvedDoctorName,
              patient_type: 'OUTPATIENT',
              medical_history: `Registered automatically via Online Appointment #${appointmentId}`,
              created_by_id: user.id,
              created_by_name: user.full_name || user.email || null
            }
          })
          resolvedPatientId = createdPat.patient_id
          await tx.auditLog.create({
            data: {
              user_name: user.full_name || user.email,
              user_role: String(user.role),
              action: 'REGISTER_PATIENT_FROM_APPOINTMENT',
              entity: 'Patient',
              entity_id: resolvedPatientId,
              details: `Auto-registered online booking patient ${resolvedPatientName} (${resolvedPatientId}) at Reception check-in (Apt #${appointmentId})`
            }
          }).catch(() => {})
        }
      }

      const apt = await tx.appointment.update({
        where: { id: appointmentId },
        data: {
          patient_name: resolvedPatientName,
          patient_id: resolvedPatientId,
          doctor_name: resolvedDoctorName,
          appointment_time: (appointment_time || time || existing.appointment_time).trim().slice(0, 100),
          appointment_type: (appointment_type || type || existing.appointment_type).trim().slice(0, 100),
          department: department !== undefined ? String(department).trim().slice(0, 100) : existing.department,
          status: cleanStatus,
          notes: notes !== undefined ? (notes ? String(notes).trim() : null) : existing.notes,
          fee: targetFee,
          payment_status: targetPaymentStatus,
          payment_method: targetPaymentMethod,
          invoice_no: invoiceNo,
          transaction_id: txNo,
          paid_amount: targetPaymentStatus === 'Paid' ? targetFee : 0,
          ...(existing.created_by_id == null && getNormalizedRole(user) === 'RECEPTIONIST'
            ? { created_by_id: user.id, created_by_name: user.full_name || user.email || null }
            : {})
        }
      })

      // Only create/update payment & finance transaction when transitioning into Paid (prevent double entries on later status edits!)
      if (isPaymentCollectionRequest && targetPaymentStatus === 'Paid' && invoiceNo && targetFee > 0) {
        // 1. Update or create Payment record in unified reception billing
        try {
          const existingPayment = await tx.payment.findFirst({
            where: { invoice_no: invoiceNo }
          })

          if (existingPayment) {
            await tx.payment.update({
              where: { id: existingPayment.id },
              data: {
                status: 'Paid',
                payment_method: targetPaymentMethod,
                amount: targetFee
              }
            })
          } else {
            await tx.payment.create({
              data: {
                patient_name: apt.patient_name,
                patient_id: apt.patient_id || `PAT-APT-${apt.id}`,
                visit_id: `APT-${apt.id}`,
                doctor_name: apt.doctor_name,
                department: apt.department || 'General Medicine',
                service_type: 'Appointment Fee',
                invoice_no: invoiceNo,
                related_id: String(apt.id),
                services_summary: `Consultation Fee (${apt.doctor_name} - ${apt.appointment_type})`,
                items_json: JSON.stringify([
                  {
                    item_name: `Appointment Consultation Fee (${apt.doctor_name})`,
                    description: `${apt.appointment_type} - Apt #${apt.id}`,
                    quantity: 1,
                    unit_price: targetFee,
                    amount: targetFee
                  }
                ]),
                amount: targetFee,
                subtotal: targetFee,
                payment_method: targetPaymentMethod,
                status: 'Paid',
                created_by_id: user.id,
                received_by_id: user.id,
                received_by_name: user.full_name || user.email || null,
                received_by_role: String(user.role || 'RECEPTIONIST')
              }
            })
          }
        } catch (e) {
          console.warn('Could not sync payment record:', e)
        }

        // 2. Update or create Invoice record
        try {
          const existingInv = await tx.invoice.findFirst({
            where: { invoice_no: invoiceNo }
          })
          if (existingInv) {
            await tx.invoice.update({
              where: { id: existingInv.id },
              data: {
                status: 'PAID',
                amount_paid: targetFee,
                balance_due: 0
              }
            })
          }
        } catch (e) {
          console.warn('Could not sync invoice record:', e)
        }

        // 3. Post Finance Transaction (Payment Received)
        try {
          await tx.financeTransaction.create({
            data: {
              transaction_no: `TXN-APT-${Date.now().toString().slice(-6)}`,
              patient_id: apt.patient_id || `PAT-APT-${apt.id}`,
              patient_name: apt.patient_name,
              type: 'PAYMENT_RECEIVED',
              action_performed: `Appointment Fee Collected (${apt.doctor_name} - $${targetFee.toFixed(2)})`,
              reference_no: invoiceNo,
              debit: targetFee,
              credit: 0,
              net_amount: targetFee,
              payment_method: targetPaymentMethod,
              staff_name: user.full_name || user.email || 'Reception Staff',
              staff_role: String(user.role || 'Staff'),
              department: apt.department || 'General Medicine',
              notes: `Collected appointment fee for Apt #${apt.id} via ${targetPaymentMethod}`
            }
          })
        } catch (e) {
          console.warn('Could not sync finance transaction:', e)
        }
      }

      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'UPDATE_APPOINTMENT',
          entity: 'Appointment',
          entity_id: String(appointmentId),
          details: `Updated appointment #${appointmentId} for ${apt.patient_name} (Status: ${apt.status}, Fee: $${targetFee}, Payment: ${targetPaymentStatus})`
        }
      })

      return apt
    })

    return NextResponse.json({
      ...updated,
      patientName: updated.patient_name,
      doctor: updated.doctor_name,
      time: updated.appointment_time,
      type: updated.appointment_type,
      fee: updated.fee != null ? Number(updated.fee) : targetFee,
      payment_status: updated.payment_status || targetPaymentStatus,
      payment_method: updated.payment_method || targetPaymentMethod,
      invoice_no: updated.invoice_no || invoiceNo,
      transaction_id: updated.transaction_id || txNo,
      paid_amount: updated.paid_amount != null ? Number(updated.paid_amount) : (targetPaymentStatus === 'Paid' ? targetFee : 0)
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Update appointment error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> | { id: string } }
) {
  return PUT(req, context)
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireReception(req)
    const resolvedParams = await Promise.resolve(params)
    const appointmentId = parseInt(resolvedParams.id, 10)
    if (isNaN(appointmentId)) {
      return NextResponse.json({ detail: 'Invalid appointment ID' }, { status: 400 })
    }

    const existing = await prisma.appointment.findUnique({
      where: { id: appointmentId }
    })
    if (!existing) {
      return NextResponse.json({ detail: 'Appointment not found' }, { status: 404 })
    }

    await prisma.$transaction(async (tx) => {
      await tx.appointment.delete({
        where: { id: appointmentId }
      })

      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'DELETE_APPOINTMENT',
          entity: 'Appointment',
          entity_id: String(appointmentId),
          details: `Cancelled/deleted appointment #${appointmentId} for ${existing.patient_name}`
        }
      })
    })

    return NextResponse.json({ success: true, message: 'Appointment deleted successfully' })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Delete appointment error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
