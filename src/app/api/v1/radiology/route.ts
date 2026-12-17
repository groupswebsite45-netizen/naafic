export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validatePatientName, validatePatientId, validateNonNumericText, validateAmount } from '@/lib/validation'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole, getNormalizedRole, getStaffNameVariants, getReceptionistOwnedPatientIds } from '@/lib/userIsolation'

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const where: any = {}
    if (user && !isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'DOCTOR') {
        const variants = getStaffNameVariants(user)
        where.OR = [
          { created_by_id: user.id },
          ...(variants.length > 0 ? [{ doctor_name: { in: variants } }] : [])
        ]
      } else if (role === 'RECEPTIONIST') {
        const ownedIds = await getReceptionistOwnedPatientIds(user.id)
        where.patient_id = { in: ownedIds.length > 0 ? ownedIds : ['__NONE__'] }
      } else if (role === 'RADIOLOGIST') {
        const variants = getStaffNameVariants(user)
        where.OR = [
          { performed_by: null },
          { performed_by: '' },
          ...(variants.length > 0 ? [{ performed_by: { in: variants } }] : [])
        ]
      }
    }

    const requests = await prisma.radiologyRequest.findMany({
      where,
      orderBy: { id: 'desc' }
    })
    return NextResponse.json(requests, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      }
    })
  } catch (err: any) {
    console.error('List radiology requests error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const body = await req.json()
    const {
      patient_name,
      patientName,
      patient_id,
      patientId,
      visit_id,
      visitId,
      doctor_name,
      doctorName,
      scan_type,
      scanType,
      body_part,
      bodyPart,
      clinical_reason,
      clinicalReason,
      requested_date,
      status,
      urgency,
      payment_status,
      paymentStatus,
      findings,
      impression,
      recommendations,
      performed_by,
      performedBy,
      attachment_url,
      attachmentUrl
    } = body

    const nameRes = validatePatientName(patient_name || patientName)
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }
    const idRes = validatePatientId(patient_id || patientId)
    if (!idRes.valid) {
      return NextResponse.json({ detail: idRes.error }, { status: 400 })
    }
    const scanRes = validateNonNumericText(scan_type || scanType || 'X-Ray Chest PA', 'Scan type', 2, 300, true)
    if (!scanRes.valid) {
      return NextResponse.json({ detail: scanRes.error }, { status: 400 })
    }
    if (body.total_fee !== undefined || body.totalFee !== undefined) {
      const rawFee = body.total_fee ?? body.totalFee
      if (rawFee !== null && String(rawFee).trim() !== '') {
        const feeRes = validateAmount(rawFee, 'Radiology fee', 0)
        if (!feeRes.valid) return NextResponse.json({ detail: feeRes.error }, { status: 400 })
      }
    }

    const pName = nameRes.value
    const pId = idRes.value
    const sType = scanRes.value

    // SYSTEM-WIDE DUPLICATE GUARD: Check ANY active incomplete radiology request for this patient
    const existingActiveRad = await prisma.radiologyRequest.findFirst({
      where: {
        patient_id: pId,
        status: { notIn: ['Completed', 'COMPLETED', 'Prescribed', 'PRESCRIBED', 'Archived', 'ARCHIVED', 'Cancelled', 'CANCELLED'] }
      },
      orderBy: { id: 'desc' }
    })

    if (existingActiveRad) {
      const paySt = (existingActiveRad.payment_status || '').toUpperCase()
      const isAlreadyPaidOrRunning = paySt === 'PAID' || !['pending', 'awaiting payment'].includes((existingActiveRad.status || '').toLowerCase())

      if (isAlreadyPaidOrRunning) {
        return NextResponse.json(
          {
            code: 'DUPLICATE_ACTIVE_RADIOLOGY',
            detail: `Duplicate Radiology Order Blocked: Patient "${pName}" already has an active Radiology scan in progress (${existingActiveRad.scan_type} — ${existingActiveRad.status}). Wait for completion before ordering another scan.`,
            existingRequest: existingActiveRad
          },
          { status: 409 }
        )
      }

      const currentScans = (existingActiveRad.scan_type || '').split(/[,+&]/).map(s => s.trim()).filter(Boolean)
      const currentLower = new Set(currentScans.map(s => s.toLowerCase()))
      const newScans = sType.split(/[,+&]/).map((s: string) => s.trim()).filter(Boolean)
      const genuinelyNew = newScans.filter((s: string) => !currentLower.has(s.toLowerCase()))

      if (genuinelyNew.length === 0) {
        return NextResponse.json(
          {
            code: 'DUPLICATE_RADIOLOGY_SCANS',
            detail: `Duplicate Radiology Order Blocked: Scan(s) "${sType}" are already ordered for "${pName}" and awaiting payment.`,
            existingRequest: existingActiveRad
          },
          { status: 409 }
        )
      }

      const mergedScans = [...currentScans, ...genuinelyNew].join(', ')
      const updated = await prisma.radiologyRequest.update({
        where: { id: existingActiveRad.id },
        data: {
          scan_type: mergedScans,
          body_part: body_part || bodyPart || existingActiveRad.body_part,
          clinical_reason: clinical_reason || clinicalReason || existingActiveRad.clinical_reason,
          urgency: urgency || existingActiveRad.urgency,
          doctor_name: doctor_name || doctorName || existingActiveRad.doctor_name
        } as any
      })
      const isUrgent = (urgency || existingActiveRad.urgency || '').toUpperCase() === 'STAT' || (urgency || existingActiveRad.urgency || '').toUpperCase() === 'URGENT'
      await prisma.notification.create({
        data: {
          title: isUrgent ? `STAT Urgent Scan: ${mergedScans}` : `New Radiology Request: ${mergedScans}`,
          message: `${isUrgent ? 'STAT / Urgent' : 'New'} scan (${mergedScans}) updated for ${pName} (${pId}) by ${doctor_name || doctorName || existingActiveRad.doctor_name || 'the doctor'}.`,
          type: 'RADIOLOGY',
          priority: isUrgent ? 'CRITICAL' : 'NORMAL',
          recipient_role: 'RADIOLOGIST',
          recipient_email: null,
          related_entity: 'radiology_request',
          related_entity_id: existingActiveRad.request_id || String(existingActiveRad.id),
          patient_id: pId,
          is_read: false
        }
      }).catch(e => console.warn('Radiology notification error:', e))

      return NextResponse.json(updated, { status: 200 })
    }

    const rawDoc = String(doctor_name || doctorName || '').trim()
    const isGenericDoc = !rawDoc || ['general physician', 'attending physician', 'attending doctor', 'hospital physician', 'hospital doctor', 'doctor'].includes(rawDoc.toLowerCase())
    const resolvedDoctorName = (user && getNormalizedRole(user) === 'DOCTOR' && user.full_name && isGenericDoc)
      ? user.full_name
      : (rawDoc && !isGenericDoc ? rawDoc : (user?.full_name || 'Attending Physician'))

    const created = await prisma.radiologyRequest.create({
      data: {
        patient_name: pName,
        patient_id: pId,
        visit_id: visit_id || visitId || null,
        doctor_name: resolvedDoctorName,
        created_by_id: user?.id || null,
        scan_type: sType,
        body_part: body_part || bodyPart || 'Chest',
        clinical_reason: clinical_reason || clinicalReason || 'Diagnostic Imaging Evaluation',
        requested_date: requested_date || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        status: status || 'Pending',
        urgency: urgency || 'Normal',
        payment_status: payment_status || paymentStatus || 'PENDING',
        findings: findings || null,
        impression: impression || null,
        recommendations: recommendations || null,
        performed_by: performed_by || performedBy || null,
        attachment_url: attachment_url || attachmentUrl || null,
        total_fee: body.total_fee || body.totalFee ? parseFloat(body.total_fee || body.totalFee) : 0.0,
        test_prices_json: body.test_prices_json ? (typeof body.test_prices_json === 'string' ? body.test_prices_json : JSON.stringify(body.test_prices_json)) : null
      } as any
    })

    // Notify Radiology team about new scan request
    const isUrgent = (urgency || '').toUpperCase() === 'STAT' || (urgency || '').toUpperCase() === 'URGENT'
    await prisma.notification.create({
      data: {
        title: isUrgent ? `STAT Urgent Scan: ${sType}` : `New Radiology Request: ${sType}`,
        message: `${isUrgent ? 'STAT / Urgent' : 'New'} scan (${sType}) requested for ${pName} (${pId}) by ${doctor_name || doctorName || 'Attending Physician'}.`,
        type: 'RADIOLOGY',
        priority: isUrgent ? 'CRITICAL' : 'NORMAL',
        recipient_role: 'RADIOLOGIST',
        recipient_email: null,
        related_entity: 'radiology_request',
        related_entity_id: created.request_id || String(created.id),
        patient_id: pId,
        is_read: false
      }
    }).catch(e => console.warn('Radiology notification error:', e))

    return NextResponse.json(created, { status: 201 })
  } catch (err: any) {
    console.error('Create radiology request error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
