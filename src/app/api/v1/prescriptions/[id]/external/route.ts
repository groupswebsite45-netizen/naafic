export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception } from '@/lib/auth'

/**
 * POST /api/v1/prescriptions/[id]/external
 * Marks out-of-stock / unavailable prescribed medicine(s) as EXTERNAL_PHARMACY
 * so the patient can purchase them outside with the printed Doctor's Prescription paper:
 * - Waives hospital charge ($0.00) for referred external item(s)
 * - Recalculates prescription total_amount & linked Payment row (zero stuck debt!)
 * - Completes the prescription if all items are now dispensed or referred externally
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireReception(req)
    const resolved = await Promise.resolve(params)
    const rxId = parseInt(resolved.id, 10)
    if (isNaN(rxId)) {
      return NextResponse.json({ detail: 'Invalid prescription ID' }, { status: 400 })
    }

    const body = await req.json().catch(() => ({}))
    const requestedItemIds: number[] = Array.isArray(body.item_ids)
      ? body.item_ids.map((x: any) => Number(x)).filter((n: number) => !isNaN(n))
      : []
    const reasonText = String(body.reason || 'Patient opted to purchase prescribed medication at an external pharmacy ($0 hospital pharmacy fee)').trim()
    const staffName = user.full_name || user.email || 'Hospital Staff'

    const existing = await prisma.prescription.findUnique({
      where: { id: rxId },
      include: { items: true }
    })

    if (!existing) {
      return NextResponse.json({ detail: 'Prescription not found' }, { status: 404 })
    }

    const result = await prisma.$transaction(async (tx) => {
      const items = existing.items || []
      const referredNames: string[] = []

      if (items.length > 0) {
        const targetItems = requestedItemIds.length > 0
          ? items.filter((it) => requestedItemIds.includes(it.id) && it.dispense_status !== 'DISPENSED')
          : items.filter((it) => it.dispense_status !== 'DISPENSED')

        for (const it of targetItems) {
          referredNames.push(it.medicine_name)
          await tx.prescriptionItem.update({
            where: { id: it.id },
            data: {
              dispense_status: 'EXTERNAL_PHARMACY',
              total_price: 0,
              dispensed_by: staffName,
              dispensed_at: new Date()
            }
          })
        }
      } else {
        referredNames.push(existing.medication || 'Prescribed Medication')
      }

      // Reload items to compute exact updated hospital charges and overall completion
      const refreshedItems = await tx.prescriptionItem.findMany({
        where: { prescription_id: rxId }
      })

      const inHospitalItems = refreshedItems.filter((it) => it.dispense_status !== 'EXTERNAL_PHARMACY')
      const hospitalTotal = Number(
        inHospitalItems.reduce((sum, it) => sum + Number(it.total_price || 0), 0).toFixed(2)
      )

      const allDone = refreshedItems.length === 0
        ? true
        : refreshedItems.every((it) => it.dispense_status === 'DISPENSED' || it.dispense_status === 'EXTERNAL_PHARMACY')
      const anyDispensed = refreshedItems.some((it) => it.dispense_status === 'DISPENSED')
      const allExternal = refreshedItems.length === 0
        ? true
        : refreshedItems.every((it) => it.dispense_status === 'EXTERNAL_PHARMACY')

      const prevPaid = Number(existing.paid_amount || 0)
      const isHospitalBillCleared = hospitalTotal <= prevPaid

      let nextStatus = existing.status
      let nextDispenseStatus = existing.dispense_status
      let nextPaymentStatus = existing.payment_status

      if (allExternal) {
        nextStatus = 'Completed (External Rx)'
        nextDispenseStatus = 'EXTERNAL_PHARMACY'
        nextPaymentStatus = 'External Pharmacy'
      } else if (allDone) {
        nextStatus = 'Completed'
        nextDispenseStatus = anyDispensed ? 'DISPENSED' : 'EXTERNAL_PHARMACY'
        nextPaymentStatus = isHospitalBillCleared ? 'Paid' : existing.payment_status
      } else if (isHospitalBillCleared && hospitalTotal > 0) {
        nextPaymentStatus = 'Paid'
      }

      const updatedRx = await tx.prescription.update({
        where: { id: rxId },
        data: {
          total_amount: hospitalTotal,
          status: nextStatus,
          dispense_status: nextDispenseStatus,
          payment_status: nextPaymentStatus,
          reception_verified: allExternal || isHospitalBillCleared ? true : existing.reception_verified,
          reception_stamped: allExternal || isHospitalBillCleared ? true : existing.reception_stamped,
          dispensed_by: allDone ? staffName : existing.dispensed_by,
          dispensed_at: allDone ? new Date() : existing.dispensed_at
        },
        include: { items: true }
      })

      // Sync linked Pharmacy Prescription Payment record so zero phantom debt remains
      const linkedPayment = await tx.payment.findFirst({
        where: {
          OR: [
            { related_id: String(rxId), service_type: 'PRESCRIPTION_BILLING' },
            { related_id: String(rxId), department: 'Pharmacy' }
          ]
        },
        orderBy: { id: 'desc' }
      })

      if (linkedPayment) {
        if (allExternal || hospitalTotal <= 0) {
          await tx.payment.updateMany({
            where: {
              OR: [
                { id: linkedPayment.id },
                { related_id: String(rxId), department: 'Pharmacy', status: { in: ['Pending', 'PENDING'] } }
              ]
            },
            data: {
              status: 'Cancelled',
              amount: 0,
              subtotal: 0,
              services_summary: `External Pharmacy Purchase ($0 Hospital Fee): ${referredNames.join(', ')}`.slice(0, 490)
            }
          })
        } else {
          const newRem = Math.max(0, Number((hospitalTotal - prevPaid).toFixed(2)))
          let meta: any = {}
          try { meta = linkedPayment.items_json ? JSON.parse(linkedPayment.items_json) : {} } catch {}
          meta.total_amount = hospitalTotal
          meta.remaining_balance = newRem
          meta.outstanding_balance = newRem
          meta.external_referred_items = referredNames
          await tx.payment.update({
            where: { id: linkedPayment.id },
            data: {
              amount: hospitalTotal,
              status: newRem <= 0 ? 'Paid' : linkedPayment.status,
              items_json: JSON.stringify(meta)
            }
          })
        }
      }

      // Audit Log
      await tx.auditLog.create({
        data: {
          user_name: staffName,
          user_role: String(user.role || 'PHARMACIST'),
          action: 'EXTERNAL_PHARMACY_REFERRAL',
          entity: 'Prescription',
          entity_id: updatedRx.prescription_id || String(updatedRx.id),
          details: `Referred ${referredNames.join(', ')} for ${updatedRx.patient_name} (${updatedRx.patient_id}) to External Pharmacy with printed Doctor Rx. Updated hospital total: $${hospitalTotal.toFixed(2)}. Reason: ${reasonText}`
        }
      })

      return { updatedRx, referredNames, hospitalTotal, allExternal }
    })

    return NextResponse.json({
      success: true,
      message: result.allExternal
        ? `Prescription referred to External Pharmacy ($0.00 hospital fee). Doctor's prescription sheet is ready to print.`
        : `Out-of-stock item(s) referred to External Pharmacy. Remaining hospital bill adjusted to $${result.hospitalTotal.toFixed(2)}.`,
      referred_items: result.referredNames,
      prescription: result.updatedRx
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('External pharmacy referral error:', err)
    return NextResponse.json({ detail: err.message || 'Failed to refer prescription to external pharmacy' }, { status: 500 })
  }
}
