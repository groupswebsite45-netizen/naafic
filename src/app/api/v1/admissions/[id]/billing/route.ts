export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception, forbidAdminMutation } from '@/lib/auth'
import { getNormalizedRole } from '@/lib/userIsolation'
import { validateAmount } from '@/lib/validation'
import { computeInpatientClearance } from '@/lib/inpatientClearance'

const VALID_METHODS = ['Cash', 'EVC Plus', 'Zaad', 'Sahal', 'Bank Transfer', 'Credit Card', 'Insurance', 'Other']

function computeAdmissionStayDays(admission: {
  created_at?: Date | string | null
  admission_date?: string | null
  discharge_date?: string | null
  status?: string | null
}): number {
  const start = admission.created_at
    ? new Date(admission.created_at)
    : (admission.admission_date ? new Date(admission.admission_date) : new Date())
  const validStart = isNaN(start.getTime()) ? new Date() : start

  let end = new Date()
  if ((admission.status || '').toUpperCase() === 'DISCHARGED' && admission.discharge_date) {
    const parsedEnd = new Date(admission.discharge_date)
    if (!isNaN(parsedEnd.getTime())) end = parsedEnd
  }

  const diffMs = Math.max(0, end.getTime() - validStart.getTime())
  const days = Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)))
  return days
}

async function computeBillingSummary(admission: any) {
  const daysStayed = computeAdmissionStayDays(admission)
  const dailyRate = Math.max(0, Number(admission.daily_rate ?? 25))
  const totalBedBill = Number((daysStayed * dailyRate).toFixed(2))

  const relatedOr: any[] = [{ related_id: admission.admission_id }]
  if (admission.invoice_no) {
    relatedOr.push({ invoice_no: admission.invoice_no })
  }

  const allPayments = await prisma.payment.findMany({
    where: {
      OR: relatedOr,
      NOT: { is_void: true }
    },
    orderBy: { created_at: 'desc' }
  })

  const paidPayments = allPayments.filter(p => {
    const st = (p.status || '').toLowerCase()
    return (st === 'paid' || st === 'completed') && Number(p.amount || 0) > 0
  })

  const totalPaid = Number(paidPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0).toFixed(2))
  const remainingBalance = Number(Math.max(0, totalBedBill - totalPaid).toFixed(2))
  const overpaidCredit = Number(Math.max(0, totalPaid - totalBedBill).toFixed(2))

  let billingStatus: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID' = 'UNPAID'
  if (totalBedBill === 0 || remainingBalance <= 0) {
    billingStatus = 'PAID'
  } else if (totalPaid > 0) {
    billingStatus = 'PARTIALLY_PAID'
  }

  const clearance = await computeInpatientClearance(admission)

  return {
    admission_id: admission.admission_id,
    patient_id: admission.patient_id,
    patient_name: admission.patient_name,
    ward_name: admission.ward_name,
    room_no: admission.room_no,
    bed_no: admission.bed_no,
    attending_doctor: admission.attending_doctor,
    admission_date: admission.admission_date,
    status: admission.status,
    daily_rate: dailyRate,
    days_stayed: daysStayed,
    total_bed_bill: totalBedBill,
    amount_paid: totalPaid,
    remaining_balance: remainingBalance,
    overpaid_credit: overpaidCredit,
    billing_status: billingStatus,
    invoice_no: admission.invoice_no,
    payments: paidPayments.map(p => ({
      id: p.id,
      invoice_no: p.invoice_no,
      receipt_no: p.receipt_no || p.invoice_no,
      amount: Number(p.amount || 0),
      payment_method: p.payment_method,
      status: p.status,
      services_summary: p.services_summary,
      received_by_name: p.received_by_name || 'Reception Desk',
      created_at: p.created_at
    })),
    clearance
  }
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    await requireReception(req)
    const resolved = await Promise.resolve(params)
    const id = resolved.id

    const admission = await prisma.admission.findFirst({
      where: {
        OR: [
          { admission_id: id },
          { id: isNaN(Number(id)) ? -1 : Number(id) }
        ]
      }
    })

    if (!admission) {
      return NextResponse.json({ detail: 'Admission record not found' }, { status: 404 })
    }

    const summary = await computeBillingSummary(admission)
    return NextResponse.json({ success: true, data: summary })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Fetch admission billing error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireReception(req)
    forbidAdminMutation(user)
    if (getNormalizedRole(user) !== 'RECEPTIONIST') {
      return NextResponse.json(
        {
          code: 'ROLE_SEPARATION_VIOLATION',
          detail: 'Inpatient Ward & Bed fees must be collected by Reception staff.'
        },
        { status: 403 }
      )
    }
    const resolved = await Promise.resolve(params)
    const id = resolved.id
    const body = await req.json()

    const admission = await prisma.admission.findFirst({
      where: {
        OR: [
          { admission_id: id },
          { id: isNaN(Number(id)) ? -1 : Number(id) }
        ]
      }
    })

    if (!admission) {
      return NextResponse.json({ detail: 'Admission record not found' }, { status: 404 })
    }

    const amtRes = validateAmount(body.amount, 'Payment amount', 0.01)
    if (!amtRes.valid) {
      return NextResponse.json({ detail: amtRes.error || 'Please enter a valid payment amount greater than 0.' }, { status: 400 })
    }
    const payAmount = Number(amtRes.value.toFixed(2))
    const rawMethod = String(body.payment_method || body.method || 'Cash').trim()
    const paymentMethod = VALID_METHODS.includes(rawMethod) ? rawMethod : 'Cash'
    const noteText = body.notes ? String(body.notes).trim().slice(0, 300) : ''
    const cashierName = user.full_name || user.email || 'Reception Officer'

    const lockKey = `adm_bill_${String(admission.admission_id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}`
    const receiptNo = `RCP-INP-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`
    const txNo = `TXN-INP-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`

    const txOutcome = await prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(`SELECT GET_LOCK(?, 5)`, lockKey).catch(() => {})
      try {
        const beforeSummary = await computeBillingSummary(admission)
        if (beforeSummary.remaining_balance <= 0.005) {
          return {
            errorStatus: 409,
            errorCode: 'ALREADY_PAID',
            errorDetail: `Ward & Bed fee for ${admission.patient_name} (${admission.admission_id}) is already fully paid ($${beforeSummary.amount_paid.toFixed(2)}). Charging twice is blocked.`
          }
        }
        if (payAmount > beforeSummary.remaining_balance + 0.01) {
          return {
            errorStatus: 400,
            errorCode: 'OVERPAYMENT_BLOCKED',
            errorDetail: `Payment amount ($${payAmount.toFixed(2)}) exceeds the remaining bed balance ($${beforeSummary.remaining_balance.toFixed(2)}).`
          }
        }

        const newTotalPaid = Number((beforeSummary.amount_paid + payAmount).toFixed(2))
        const newRemaining = Number(Math.max(0, beforeSummary.total_bed_bill - newTotalPaid).toFixed(2))
        const isFullSettlement = newRemaining <= 0

      // 1. Create Paid payment entry for this installment / settlement
      const pay = await tx.payment.create({
        data: {
          patient_name: admission.patient_name,
          patient_id: admission.patient_id,
          visit_id: admission.visit_id || admission.admission_id,
          doctor_name: admission.attending_doctor || 'Attending Physician',
          department: 'Inpatient',
          service_type: 'Inpatient Bed Payment',
          invoice_no: receiptNo,
          receipt_no: receiptNo,
          related_id: admission.admission_id,
          services_summary: `Inpatient Bed Payment (${admission.ward_name} - ${admission.room_no || 'Room 1'} / ${admission.bed_no}) • ${beforeSummary.days_stayed} day(s) @ $${beforeSummary.daily_rate.toFixed(2)}/day${noteText ? ` | ${noteText}` : ''}`,
          items_json: JSON.stringify([
            {
              item_name: `Inpatient Bed & Ward Charge (${admission.ward_name} / ${admission.bed_no})`,
              description: `${isFullSettlement ? 'Full Balance Settlement' : 'Partial / Deposit Payment'} for ${admission.admission_id}`,
              quantity: beforeSummary.days_stayed,
              unit_price: beforeSummary.daily_rate,
              amount: payAmount
            }
          ]),
          subtotal: payAmount,
          discount: 0,
          tax: 0,
          amount: payAmount,
          payment_method: paymentMethod,
          status: 'Paid',
          created_by_id: user.id || null,
          received_by_id: user.id || null,
          received_by_name: cashierName,
          received_by_role: 'RECEPTIONIST'
        }
      })

      // 2. Keep original Pending admission invoice/payment in sync so Reception Billing has zero stale Pending duplicates
      if (admission.invoice_no) {
        await tx.payment.updateMany({
          where: {
            invoice_no: admission.invoice_no,
            status: { in: ['Pending', 'Partially Paid'] }
          },
          data: {
            status: isFullSettlement ? 'Cancelled' : 'Partially Paid',
            amount: newRemaining,
            subtotal: newRemaining
          }
        }).catch(() => {})

        await tx.invoice.updateMany({
          where: { invoice_no: admission.invoice_no },
          data: {
            subtotal: beforeSummary.total_bed_bill,
            total_amount: beforeSummary.total_bed_bill,
            amount_paid: newTotalPaid,
            balance_due: newRemaining,
            status: isFullSettlement ? 'PAID' : 'PARTIAL'
          }
        }).catch(() => {})
      }

      // 3. Log Finance Transaction & Audit Log
      await tx.financeTransaction.create({
        data: {
          transaction_no: txNo,
          patient_id: admission.patient_id,
          patient_name: admission.patient_name,
          type: 'PAYMENT_RECEIVED',
          action_performed: `Inpatient Bed Payment Collected (${admission.ward_name} / ${admission.bed_no} - $${payAmount.toFixed(2)})`,
          reference_no: receiptNo,
          debit: payAmount,
          credit: 0,
          net_amount: payAmount,
          payment_method: paymentMethod,
          staff_name: cashierName,
          staff_role: String(user.role || 'RECEPTIONIST'),
          department: 'Inpatient',
          notes: `Admission ${admission.admission_id}. Paid: $${payAmount.toFixed(2)}, Total Paid: $${newTotalPaid.toFixed(2)}, Remaining: $${newRemaining.toFixed(2)}.`
        }
      }).catch(() => {})

      await tx.auditLog.create({
        data: {
          user_name: cashierName,
          user_role: String(user.role || 'RECEPTIONIST'),
          action: 'INPATIENT_BED_PAYMENT',
          entity: 'Admission',
          entity_id: admission.admission_id,
          details: `Collected $${payAmount.toFixed(2)} (${paymentMethod}) for ${admission.patient_name} (${admission.bed_no}). Remaining balance: $${newRemaining.toFixed(2)}.`
        }
      }).catch(() => {})

      await tx.admission.update({
        where: { id: admission.id },
        data: { last_billed_date: new Date().toISOString().split('T')[0] }
      }).catch(() => {})

      return { errorStatus: null, pay }
      } finally {
        await tx.$queryRawUnsafe(`SELECT RELEASE_LOCK(?)`, lockKey).catch(() => {})
      }
    })

    if (txOutcome.errorStatus) {
      return NextResponse.json(
        { code: txOutcome.errorCode, detail: txOutcome.errorDetail, error: txOutcome.errorDetail },
        { status: txOutcome.errorStatus }
      )
    }

    const afterSummary = await computeBillingSummary(admission)

    return NextResponse.json({
      success: true,
      message: `Collected $${payAmount.toFixed(2)} (${paymentMethod}) for ${admission.patient_name}. Remaining balance: $${afterSummary.remaining_balance.toFixed(2)}.`,
      payment: txOutcome.pay,
      data: afterSummary
    }, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Collect inpatient bed payment error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
