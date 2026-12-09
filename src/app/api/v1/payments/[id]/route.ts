export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception, requireAdmin, forbidAdminMutation } from '@/lib/auth'
import { getNormalizedRole } from '@/lib/userIsolation'
import { validatePatientName } from '@/lib/validation'

const VALID_PAYMENT_METHODS = ['Cash', 'EVC Plus', 'Zaad', 'Sahal', 'Credit Card', 'Insurance', 'Bank Transfer', 'Other']
const VALID_PAYMENT_STATUSES = ['Paid', 'Pending', 'Partially Paid', 'Cancelled', 'Refunded']

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireReception(req)
    forbidAdminMutation(user)
    const resolvedParams = await Promise.resolve(params)
    const paymentId = parseInt(resolvedParams.id, 10)
    if (isNaN(paymentId)) {
      return NextResponse.json({ detail: 'Invalid payment ID' }, { status: 400 })
    }

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId }
    })

    if (!payment) {
      return NextResponse.json({ detail: 'Payment record not found' }, { status: 404 })
    }

    const actorRole = getNormalizedRole(user)
    const isPaymentPharmacy = (payment.department && String(payment.department).toLowerCase().includes('pharm')) ||
      ['PRESCRIPTION_BILLING', 'POS_SALE', 'OTC_SALE', 'PHARMACY_DEBT', 'DEBT_REPAYMENT'].includes(String(payment.service_type || '').toUpperCase()) ||
      Boolean(payment.invoice_no && payment.invoice_no.toUpperCase().startsWith('INV-RX-'))

    if (isPaymentPharmacy && actorRole !== 'PHARMACIST') {
      return NextResponse.json(
        { code: 'ROLE_SEPARATION_VIOLATION', detail: 'Only Pharmacy staff can update or settle Pharmacy payments.' },
        { status: 403 }
      )
    }
    if (!isPaymentPharmacy && actorRole !== 'RECEPTIONIST') {
      return NextResponse.json(
        { code: 'ROLE_SEPARATION_VIOLATION', detail: 'Only Reception staff can update or settle Reception payments.' },
        { status: 403 }
      )
    }

    const body = await req.json()
    const {
      patient_name,
      patientName,
      patient_id,
      patientId,
      doctor_name,
      doctorName,
      department,
      invoice_no,
      invoiceNo,
      services_summary,
      servicesSummary,
      items_json,
      itemsJson,
      subtotal,
      discount,
      tax,
      amount,
      payment_method,
      method,
      status
    } = body

    const updateData: any = {}
    if (patient_name !== undefined || patientName !== undefined) {
      const nameRes = validatePatientName(patient_name ?? patientName)
      if (!nameRes.valid) {
        return NextResponse.json({ detail: nameRes.error }, { status: 400 })
      }
      updateData.patient_name = nameRes.value
    }
    if (patient_id !== undefined || patientId !== undefined) {
      updateData.patient_id = patient_id || patientId ? String(patient_id || patientId).trim().slice(0, 100) : null
    }
    if (doctor_name !== undefined || doctorName !== undefined) {
      updateData.doctor_name = doctor_name || doctorName ? String(doctor_name || doctorName).trim().slice(0, 255) : null
    }
    if (department !== undefined) {
      updateData.department = department ? String(department).trim().slice(0, 255) : null
    }
    if (invoice_no !== undefined || invoiceNo !== undefined) {
      updateData.invoice_no = invoice_no || invoiceNo ? String(invoice_no || invoiceNo).trim().slice(0, 100) : null
    }
    if (services_summary !== undefined || servicesSummary !== undefined) {
      updateData.services_summary = services_summary || servicesSummary ? String(services_summary || servicesSummary).trim().slice(0, 500) : null
    }
    if (items_json !== undefined || itemsJson !== undefined) {
      updateData.items_json = items_json ?? (itemsJson ? (typeof itemsJson === 'string' ? itemsJson : JSON.stringify(itemsJson)) : null)
    }
    if (subtotal !== undefined) {
      const s = Number(subtotal)
      if (!isNaN(s) && s >= 0) updateData.subtotal = s
    }
    if (discount !== undefined) {
      const d = Number(discount)
      if (!isNaN(d) && d >= 0) updateData.discount = d
    }
    if (tax !== undefined) {
      const t = Number(tax)
      if (!isNaN(t) && t >= 0) updateData.tax = t
    }
    if (amount !== undefined) {
      const a = Number(amount)
      if (isNaN(a) || a < 0) {
        return NextResponse.json({ detail: 'Payment amount must be a positive number' }, { status: 400 })
      }
      updateData.amount = a
    }
    if (payment_method !== undefined || method !== undefined) {
      const m = String(payment_method || method).trim()
      if (VALID_PAYMENT_METHODS.includes(m)) updateData.payment_method = m
    }
    if (status !== undefined) {
      const st = String(status).trim()
      if (VALID_PAYMENT_STATUSES.includes(st)) updateData.status = st
    }

    if (body.received_by_name !== undefined || body.receivedByName !== undefined) {
      updateData.received_by_name = body.received_by_name || body.receivedByName
    }
    if (body.received_by_role !== undefined || body.receivedByRole !== undefined) {
      updateData.received_by_role = body.received_by_role || body.receivedByRole
    }

    if (payment.status === 'Paid' && updateData.status === 'Paid' && body.collect_payment === true) {
      return NextResponse.json(
        { code: 'ALREADY_PAID', detail: `Payment #${payment.invoice_no || payment.id} is already Paid. Duplicate charge blocked.` },
        { status: 409 }
      )
    }

    if (updateData.status === 'Paid' && payment.status !== 'Paid') {
      updateData.received_by_id = user.id
      updateData.received_by_name = user.full_name || user.email || (isPaymentPharmacy ? 'Pharmacy Staff' : 'Reception Staff')
      updateData.received_by_role = isPaymentPharmacy ? 'PHARMACIST' : (actorRole || 'RECEPTIONIST')
    }

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.payment.update({
        where: { id: paymentId },
        data: updateData
      })

      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'UPDATE_PAYMENT',
          entity: 'Payment',
          entity_id: String(paymentId),
          details: `Updated payment invoice #${p.invoice_no || paymentId} for ${p.patient_name} (Amount: $${p.amount}, Status: ${p.status})`
        }
      })

      return p
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Update payment error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireReception(req)
    forbidAdminMutation(user)
    const resolvedParams = await Promise.resolve(params)
    const paymentId = parseInt(resolvedParams.id, 10)
    if (isNaN(paymentId)) {
      return NextResponse.json({ detail: 'Invalid payment ID' }, { status: 400 })
    }

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId }
    })

    if (!payment) {
      return NextResponse.json({ detail: 'Payment record not found' }, { status: 404 })
    }

    await prisma.$transaction(async (tx) => {
      await tx.payment.delete({
        where: { id: paymentId }
      })

      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'DELETE_PAYMENT',
          entity: 'Payment',
          entity_id: String(paymentId),
          details: `${user.role} deleted payment record #${paymentId} (${payment.invoice_no}) for ${payment.patient_name}`
        }
      })
    })

    return NextResponse.json({ message: 'Payment record deleted successfully' })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Delete payment error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
