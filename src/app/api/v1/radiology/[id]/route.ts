export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateAmount, validateNonNumericText, validatePatientName } from '@/lib/validation'
import { getCurrentUser } from '@/lib/auth'
import { getNormalizedRole } from '@/lib/userIsolation'

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const user = await getCurrentUser(req)
    const reqId = parseInt(params.id, 10)
    if (isNaN(reqId)) return NextResponse.json({ detail: 'Invalid ID' }, { status: 400 })

    const body = await req.json()
    const {
      status,
      urgency,
      scan_type,
      scanType,
      body_part,
      bodyPart,
      clinical_reason,
      clinicalReason,
      payment_status,
      paymentStatus,
      findings,
      impression,
      recommendations,
      performed_by,
      performedBy,
      attachment_url,
      attachmentUrl,
      total_fee,
      totalFee,
      fee,
      test_prices_json,
      testPricesJson,
      items_json,
      itemsJson,
      calculated_at,
      paid_at
    } = body

    const updateData: any = {}
    if (status !== undefined) updateData.status = status
    if (urgency !== undefined) updateData.urgency = urgency
    if (scan_type !== undefined || scanType !== undefined) {
      const rawScan = scan_type ?? scanType
      if (rawScan && String(rawScan).trim() !== '') {
        const sRes = validateNonNumericText(rawScan, 'Scan type', 2, 300, true)
        if (!sRes.valid) return NextResponse.json({ detail: sRes.error }, { status: 400 })
        updateData.scan_type = sRes.value
      }
    }
    if (body_part !== undefined || bodyPart !== undefined) {
      const rawPart = body_part ?? bodyPart
      if (rawPart && String(rawPart).trim() !== '') {
        const bpRes = validateNonNumericText(rawPart, 'Body part', 2, 120, false)
        if (!bpRes.valid) return NextResponse.json({ detail: bpRes.error }, { status: 400 })
        updateData.body_part = bpRes.value
      }
    }
    if (clinical_reason !== undefined || clinicalReason !== undefined) {
      updateData.clinical_reason = clinical_reason ?? clinicalReason
    }
    if (payment_status !== undefined || paymentStatus !== undefined) {
      updateData.payment_status = payment_status ?? paymentStatus
      if (updateData.payment_status?.toUpperCase() === 'PAID') {
        updateData.paid_at = paid_at ? new Date(paid_at) : new Date()
      }
    }
    if (findings !== undefined) {
      if (findings && String(findings).trim() !== '') {
        const fRes = validateNonNumericText(findings, 'Diagnostic findings', 2, 5000, true)
        if (!fRes.valid) return NextResponse.json({ detail: fRes.error }, { status: 400 })
        updateData.findings = fRes.value
      } else {
        updateData.findings = findings
      }
    }
    if (impression !== undefined) {
      if (impression && String(impression).trim() !== '') {
        const impRes = validateNonNumericText(impression, 'Radiologist impression', 2, 3000, false)
        if (!impRes.valid) return NextResponse.json({ detail: impRes.error }, { status: 400 })
        updateData.impression = impRes.value
      } else {
        updateData.impression = impression
      }
    }
    if (recommendations !== undefined) updateData.recommendations = recommendations
    if (performed_by !== undefined || performedBy !== undefined) {
      const rawPerf = performed_by ?? performedBy
      if (rawPerf && String(rawPerf).trim() !== '') {
        const pRes = validatePatientName(rawPerf, 'Radiologist name')
        if (!pRes.valid) return NextResponse.json({ detail: pRes.error }, { status: 400 })
        updateData.performed_by = pRes.value
      } else {
        updateData.performed_by = null
      }
    }
    if (attachment_url !== undefined || attachmentUrl !== undefined) updateData.attachment_url = attachment_url ?? attachmentUrl

    const feeVal = total_fee ?? totalFee ?? fee
    if (feeVal !== undefined && feeVal !== null && String(feeVal).trim() !== '') {
      const feeRes = validateAmount(feeVal, 'Radiology fee', 0)
      if (!feeRes.valid) return NextResponse.json({ detail: feeRes.error }, { status: 400 })
      updateData.total_fee = feeRes.value
      if (!updateData.calculated_at) {
        updateData.calculated_at = new Date()
      }
    }

    const testPricesVal = test_prices_json ?? testPricesJson ?? items_json ?? itemsJson
    if (testPricesVal !== undefined) {
      updateData.test_prices_json = typeof testPricesVal === 'string' ? testPricesVal : JSON.stringify(testPricesVal)
    }

    if (calculated_at !== undefined) {
      updateData.calculated_at = calculated_at ? new Date(calculated_at) : new Date()
    }
    if (paid_at !== undefined) {
      updateData.paid_at = paid_at ? new Date(paid_at) : new Date()
    }

    if (user && getNormalizedRole(user) === 'RADIOLOGIST' && updateData.performed_by === undefined) {
      updateData.performed_by = user.full_name || user.email
    }

    const updated = await prisma.radiologyRequest.update({
      where: { id: reqId },
      data: updateData as any
    })

    // If scan was completed or findings updated, notify ordering Doctor
    if (status === 'Completed' || findings) {
      const isUrgent = (updated.urgency || '').toUpperCase() === 'STAT' || (updated.urgency || '').toUpperCase() === 'URGENT'
      await prisma.notification.create({
        data: {
          title: `Radiology Results Ready: ${updated.scan_type || 'Scan'}`,
          message: `Radiology report & imaging results for ${updated.patient_name} (${updated.patient_id}) are completed and verified by ${updated.performed_by || 'Radiology'}.`,
          type: 'RADIOLOGY',
          priority: isUrgent ? 'HIGH' : 'NORMAL',
          recipient_role: 'DOCTOR',
          recipient_email: null,
          related_entity: 'radiology_request',
          related_entity_id: updated.request_id || String(updated.id),
          patient_id: updated.patient_id,
          is_read: false
        }
      }).catch(e => console.warn('Doctor radiology notification error:', e))
    }

    return NextResponse.json(updated)
  } catch (err: any) {
    console.error('Update radiology request error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const reqId = parseInt(params.id, 10)
    if (isNaN(reqId)) return NextResponse.json({ detail: 'Invalid ID' }, { status: 400 })

    await prisma.radiologyRequest.delete({
      where: { id: reqId }
    })

    return NextResponse.json({ success: true, message: 'Radiology scan request deleted' })
  } catch (err: any) {
    console.error('Delete radiology request error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
