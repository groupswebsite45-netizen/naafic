export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser, forbidAdminMutation } from '@/lib/auth'
import { getNormalizedRole } from '@/lib/userIsolation'

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  return handleUpdate(req, params.id)
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  return handleUpdate(req, params.id)
}

async function handleUpdate(req: Request, idStr: string) {
  try {
    const user = await getCurrentUser(req)
    const prescriptionId = parseInt(idStr, 10)
    if (isNaN(prescriptionId)) {
      return NextResponse.json({ detail: 'Invalid prescription ID' }, { status: 400 })
    }

    const prescription = await prisma.prescription.findUnique({
      where: { id: prescriptionId },
      include: { items: true }
    })

    if (!prescription) {
      return NextResponse.json({ detail: 'Prescription not found' }, { status: 404 })
    }

    const body = await req.json()
    const {
      medication,
      dosage,
      duration,
      notes,
      quantity,
      total_amount,
      paid_amount,
      payment_status,
      payment_method,
      receipt_no,
      invoice_no,
      dispense_status,
      status,
      reception_verified,
      reception_stamped,
      reception_staff,
      reception_verified_at,
      dispensed_by,
      dispensed_at,
      batch_number
    } = body

    const updateData: any = {}
    if (medication !== undefined) updateData.medication = medication
    if (dosage !== undefined) updateData.dosage = dosage
    if (duration !== undefined) updateData.duration = duration
    if (notes !== undefined) updateData.notes = notes
    if (quantity !== undefined) updateData.quantity = Number(quantity)
    if (total_amount !== undefined && !isNaN(Number(total_amount))) updateData.total_amount = Number(Number(total_amount).toFixed(2))
    if (paid_amount !== undefined && !isNaN(Number(paid_amount))) updateData.paid_amount = Number(Number(paid_amount).toFixed(2))
    if (payment_status !== undefined) updateData.payment_status = payment_status
    if (dispense_status !== undefined) updateData.dispense_status = dispense_status
    if (status !== undefined) updateData.status = status
    if (reception_verified !== undefined) updateData.reception_verified = Boolean(reception_verified)
    if (reception_stamped !== undefined) updateData.reception_stamped = Boolean(reception_stamped)
    if (reception_staff !== undefined) updateData.reception_staff = reception_staff
    if (reception_verified_at !== undefined) updateData.reception_verified_at = new Date(reception_verified_at)
    if (dispensed_by !== undefined) updateData.dispensed_by = dispensed_by
    if (dispensed_at !== undefined) updateData.dispensed_at = new Date(dispensed_at)
    if (
      user &&
      getNormalizedRole(user) === 'PHARMACIST' &&
      !updateData.dispensed_by &&
      (String(dispense_status || '').toUpperCase().includes('DISPENSED') ||
        String(status || '').toLowerCase() === 'completed' ||
        String(status || '').toLowerCase() === 'dispensed')
    ) {
      updateData.dispensed_by = user.full_name || user.email
      if (!updateData.dispensed_at) updateData.dispensed_at = new Date()
    }
    if (batch_number !== undefined) updateData.batch_number = batch_number

    const isBeingMarkedPaid =
      (typeof payment_status === 'string' && payment_status.trim().toUpperCase() === 'PAID') ||
      reception_verified === true ||
      reception_stamped === true

    const effectiveTotal = Number(
      (updateData.total_amount !== undefined && updateData.total_amount > 0)
        ? updateData.total_amount
        : (prescription.total_amount > 0
            ? prescription.total_amount
            : (prescription.items || []).reduce((s, it) => s + Number(it.total_price || 0), 0))
    )

    if (isBeingMarkedPaid) {
      if (!user) {
        return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
      }
      forbidAdminMutation(user)
      if (getNormalizedRole(user) !== 'PHARMACIST') {
        return NextResponse.json(
          {
            code: 'ROLE_SEPARATION_VIOLATION',
            detail: 'Prescription medication payments must be collected directly at Pharmacy, not Reception.'
          },
          { status: 403 }
        )
      }
      const alreadyFullyPaid =
        (prescription.payment_status || '').trim().toUpperCase() === 'PAID' &&
        Number(prescription.paid_amount || 0) >= Math.max(0, effectiveTotal - 0.01)
      if (alreadyFullyPaid && (body.payment_status === 'Paid' || body.reception_verified === true)) {
        return NextResponse.json(
          {
            code: 'ALREADY_PAID',
            detail: `Prescription ${prescription.prescription_id || prescription.id} is already paid. Charging the patient twice is blocked.`
          },
          { status: 409 }
        )
      }
      updateData.payment_status = 'Paid'
      updateData.reception_verified = true
      updateData.reception_stamped = true
      if (!updateData.reception_verified_at) updateData.reception_verified_at = new Date()
      updateData.reception_staff = user.full_name || user.email || 'Pharmacy Staff'
      if (updateData.total_amount === undefined && effectiveTotal > 0) {
        updateData.total_amount = Number(effectiveTotal.toFixed(2))
      }
      if (updateData.paid_amount === undefined) {
        updateData.paid_amount = Number(effectiveTotal.toFixed(2))
      }
      const curSt = (prescription.status || '').toLowerCase()
      if (!updateData.status && (curSt === 'pending' || curSt === 'pending payment' || curSt === '')) {
        updateData.status = 'Active Medication'
      }
    }

    const updated = await prisma.prescription.update({
      where: { id: prescriptionId },
      data: updateData,
      include: { items: true }
    })

    // Sync linked Pharmacy/Reception Payment row so Pharmacy & Admin Finance immediately show Paid (zero duplicates)
    if (isBeingMarkedPaid) {
      try {
        const payMethod = String(payment_method || 'Cash').trim()
        const cashierName = String(user?.full_name || user?.email || updateData.reception_staff || 'Pharmacy Staff').trim()
        const finalPaid = Number(updated.paid_amount || effectiveTotal || 0)
        const finalTotal = Number(updated.total_amount || effectiveTotal || finalPaid)
        const remaining = Math.max(0, Number((finalTotal - finalPaid).toFixed(2)))
        const recNo = receipt_no || `REC-RX-${Date.now().toString().slice(-6)}`
        const invNo = invoice_no || `INV-RX-${String(updated.id).padStart(5, '0')}`

        const existingPayment = await prisma.payment.findFirst({
          where: {
            OR: [
              { related_id: String(updated.id), department: 'Pharmacy' },
              { related_id: String(updated.id), service_type: 'PRESCRIPTION_BILLING' },
              ...(updated.prescription_id ? [{ related_id: updated.prescription_id }] : [])
            ]
          },
          orderBy: { id: 'desc' }
        })

        const itemsPayload = (updated.items || []).map(it => ({
          id: it.id,
          medicine_name: it.medicine_name,
          quantity: it.quantity,
          unit_price: it.unit_price,
          total_price: it.total_price
        }))

        const paymentMeta = {
          prescription_id: updated.prescription_id,
          prescription_ids: [updated.id],
          customer_type: 'PRESCRIPTION_PATIENT',
          payment_status: remaining <= 0 ? 'Paid' : 'Partially Paid',
          amount_paid: finalPaid,
          paid_amount: finalPaid,
          outstanding_balance: remaining,
          remaining_balance: remaining,
          total_amount: finalTotal,
          payment_date: new Date().toISOString(),
          approved_by: cashierName,
          invoice_no: existingPayment?.invoice_no || invNo,
          items: itemsPayload
        }

        if (existingPayment) {
          await prisma.payment.update({
            where: { id: existingPayment.id },
            data: {
              status: remaining <= 0 ? 'Paid' : 'Partially Paid',
              amount: finalTotal,
              subtotal: finalPaid,
              payment_method: payMethod,
              receipt_no: existingPayment.receipt_no || recNo,
              received_by_id: user?.id || null,
              received_by_name: cashierName,
              received_by_role: 'PHARMACIST',
              items_json: JSON.stringify(paymentMeta),
              services_summary: (updated.medication || existingPayment.services_summary || 'Prescription Medication').slice(0, 490)
            }
          })
        } else if (finalTotal > 0) {
          await prisma.payment.create({
            data: {
              patient_name: updated.patient_name,
              patient_id: updated.patient_id,
              doctor_name: updated.doctor_name,
              visit_id: updated.visit_id || null,
              department: 'Pharmacy',
              invoice_no: invNo,
              receipt_no: recNo,
              service_type: 'PRESCRIPTION_BILLING',
              related_id: String(updated.id),
              services_summary: (updated.medication || 'Prescription Medication').slice(0, 490),
              items_json: JSON.stringify(paymentMeta),
              amount: finalTotal,
              subtotal: finalPaid,
              discount: 0,
              tax: 0,
              payment_method: payMethod,
              status: remaining <= 0 ? 'Paid' : 'Partially Paid',
              created_by_id: user?.id || null,
              received_by_id: user?.id || null,
              received_by_name: cashierName,
              received_by_role: 'PHARMACIST'
            }
          })
        }

        // Notify Pharmacy immediately that payment is cleared and ready to dispense
        const wasAlreadyVerified = Boolean(prescription.reception_verified || (prescription.payment_status || '').toUpperCase() === 'PAID')
        if (!wasAlreadyVerified) {
          await prisma.notification.create({
            data: {
              title: 'Prescription Paid — Ready to Dispense',
              message: `${updated.patient_name} (${updated.prescription_id}) paid $${finalPaid.toFixed(2)} (${payMethod}) at Pharmacy. Ready for dispensing.`,
              type: 'PRESCRIPTION',
              priority: 'HIGH',
              recipient_role: 'PHARMACIST',
              related_entity: 'Prescription',
              related_entity_id: String(updated.id),
              patient_id: updated.patient_id
            }
          }).catch(() => {})
        }
      } catch (paySyncErr) {
        console.error('Prescription payment settlement sync error:', paySyncErr)
      }
    }

    // Two-way synchronization: update matching DispensingRecord and MedicalNote
    if (medication || dosage) {
      try {
        await prisma.dispensingRecord.updateMany({
          where: {
            OR: [
              { prescription_id: prescription.prescription_id || String(prescription.id) },
              { patient_id: prescription.patient_id }
            ]
          },
          data: {
            medicine_name: updated.medication,
            dosage: updated.dosage || undefined
          }
        })

        const linkedNote = await prisma.medicalNote.findFirst({
          where: {
            OR: [
              { patient_id: prescription.patient_id },
              { patient_name: prescription.patient_name }
            ]
          },
          orderBy: { id: 'desc' }
        })

        if (linkedNote) {
          let tp: any = {}
          try { tp = JSON.parse(linkedNote.treatment_plan || '{}') } catch {}
          tp.medications = [{
            name: updated.medication,
            medication: updated.medication,
            dosage: updated.dosage || '1 Tablet daily',
            duration: updated.duration || '7 Days',
            instructions: updated.notes || 'Take as directed',
            notes: updated.notes || 'Take as directed'
          }]
          await prisma.medicalNote.update({
            where: { id: linkedNote.id },
            data: { treatment_plan: JSON.stringify(tp) }
          })
        }
      } catch (syncErr) {
        console.error('Prescription sync to DispensingRecord/MedicalNote error:', syncErr)
      }
    }

    return NextResponse.json(updated)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Update prescription error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const prescriptionId = parseInt(params.id, 10)
    if (isNaN(prescriptionId)) {
      return NextResponse.json({ detail: 'Invalid prescription ID' }, { status: 400 })
    }

    const prescription = await prisma.prescription.findUnique({
      where: { id: prescriptionId }
    })

    if (!prescription) {
      return NextResponse.json({ detail: 'Prescription not found' }, { status: 404 })
    }

    await prisma.prescription.delete({
      where: { id: prescriptionId }
    })

    return NextResponse.json({ message: `Prescription #${prescriptionId} deleted successfully` })
  } catch (err: any) {
    console.error('Delete prescription error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
