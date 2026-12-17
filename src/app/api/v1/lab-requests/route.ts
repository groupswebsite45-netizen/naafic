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
    const { searchParams } = new URL(req.url)
    const skip = parseInt(searchParams.get('skip') || '0', 10)
    const limit = parseInt(searchParams.get('limit') || '500', 10)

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
      } else if (role === 'LAB_TECHNICIAN') {
        const variants = getStaffNameVariants(user)
        where.OR = [
          { performed_by: null },
          { performed_by: '' },
          ...(variants.length > 0 ? [{ performed_by: { in: variants } }] : [])
        ]
      }
    }

    const requests = await prisma.labRequest.findMany({
      where,
      skip,
      take: limit,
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
    console.error('List lab requests error:', err)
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
      doctor_name,
      doctorName,
      test_names,
      testNames,
      requested_date,
      requestedDate,
      status,
      urgency,
      payment_status,
      paymentStatus,
      results_summary,
      resultsSummary,
      notes,
      performed_by,
      performedBy,
      attachment_url,
      attachmentUrl
    } = body

    const rawName = patient_name || patientName
    const rawId = patient_id || patientId
    const tNames = (test_names || testNames || '').trim()

    const nameRes = validatePatientName(rawName)
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }

    const idRes = validatePatientId(rawId)
    if (!idRes.valid) {
      return NextResponse.json({ detail: idRes.error }, { status: 400 })
    }

    const testsRes = validateNonNumericText(tNames, 'Laboratory test names', 2, 500, true)
    if (!testsRes.valid) {
      return NextResponse.json({ detail: testsRes.error }, { status: 400 })
    }
    if (body.total_fee !== undefined || body.totalFee !== undefined) {
      const rawFee = body.total_fee ?? body.totalFee
      if (rawFee !== null && String(rawFee).trim() !== '') {
        const feeRes = validateAmount(rawFee, 'Laboratory fee', 0)
        if (!feeRes.valid) return NextResponse.json({ detail: feeRes.error }, { status: 400 })
      }
    }

    const pName = nameRes.value
    const pId = idRes.value

    const reqDate = requested_date || requestedDate || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

    // SYSTEM-WIDE DUPLICATE GUARD: Check ANY active incomplete lab request for this patient
    const existingActiveLab = await prisma.labRequest.findFirst({
      where: {
        patient_id: pId,
        status: { notIn: ['Completed', 'COMPLETED', 'Prescribed', 'PRESCRIBED', 'Archived', 'ARCHIVED', 'Cancelled', 'CANCELLED'] }
      },
      orderBy: { id: 'desc' }
    })

    if (existingActiveLab) {
      const paySt = (existingActiveLab.payment_status || '').toUpperCase()
      const isAlreadyPaidOrRunning = paySt === 'PAID' || !['pending', 'awaiting payment'].includes((existingActiveLab.status || '').toLowerCase())

      if (isAlreadyPaidOrRunning) {
        return NextResponse.json(
          {
            code: 'DUPLICATE_ACTIVE_LAB',
            detail: `Duplicate Lab Order Blocked: Patient "${pName}" already has an active Laboratory order in progress (${existingActiveLab.test_names} — ${existingActiveLab.status}). Wait for completion before ordering another lab test.`,
            existingRequest: existingActiveLab
          },
          { status: 409 }
        )
      }

      // Still unpaid: block identical re-submission, or merge genuinely new additional tests cleanly
      const currentTests = (existingActiveLab.test_names || '').split(/[,+&]/).map(s => s.trim()).filter(Boolean)
      const currentLower = new Set(currentTests.map(s => s.toLowerCase()))
      const newTests = tNames.split(/[,+&]/).map((s: string) => s.trim()).filter(Boolean)
      const genuinelyNew = newTests.filter((t: string) => !currentLower.has(t.toLowerCase()))

      if (genuinelyNew.length === 0) {
        return NextResponse.json(
          {
            code: 'DUPLICATE_LAB_TESTS',
            detail: `Duplicate Lab Order Blocked: Test(s) "${tNames}" are already ordered for "${pName}" and awaiting payment.`,
            existingRequest: existingActiveLab
          },
          { status: 409 }
        )
      }

      const mergedTests = [...currentTests, ...genuinelyNew].join(', ')
      const updated = await prisma.labRequest.update({
        where: { id: existingActiveLab.id },
        data: {
          test_names: mergedTests,
          urgency: urgency || existingActiveLab.urgency,
          notes: notes ? (existingActiveLab.notes ? `${existingActiveLab.notes} | ${notes}` : notes) : existingActiveLab.notes,
          doctor_name: doctor_name || doctorName || existingActiveLab.doctor_name
        } as any
      })
      return NextResponse.json(updated, { status: 200 })
    }

    const rawDoc = String(doctor_name || doctorName || '').trim()
    const isGenericDoc = !rawDoc || ['general physician', 'attending physician', 'attending doctor', 'hospital physician', 'hospital doctor', 'doctor'].includes(rawDoc.toLowerCase())
    const resolvedDoctorName = (user && getNormalizedRole(user) === 'DOCTOR' && user.full_name && isGenericDoc)
      ? user.full_name
      : (rawDoc && !isGenericDoc ? rawDoc : (user?.full_name || 'Attending Physician'))

    const newRequest = await prisma.labRequest.create({
      data: {
        patient_name: pName,
        patient_id: pId,
        doctor_name: resolvedDoctorName,
        created_by_id: user?.id || null,
        test_names: tNames,
        requested_date: reqDate,
        status: status || 'Pending',
        urgency: urgency || 'Normal',
        payment_status: payment_status || paymentStatus || 'PENDING',
        results_summary: results_summary ?? resultsSummary ?? null,
        notes: notes || null,
        performed_by: performed_by ?? performedBy ?? null,
        attachment_url: attachment_url ?? attachmentUrl ?? null,
        total_fee: body.total_fee || body.totalFee ? parseFloat(body.total_fee || body.totalFee) : 0.0,
        test_prices_json: body.test_prices_json ? (typeof body.test_prices_json === 'string' ? body.test_prices_json : JSON.stringify(body.test_prices_json)) : null
      } as any
    })

    // Notify Laboratory team immediately about the new lab order
    const isUrgentLab = ['STAT', 'URGENT', 'EMERGENCY'].includes((urgency || '').toUpperCase())
    await prisma.notification.create({
      data: {
        title: isUrgentLab ? `URGENT Lab Order: ${tNames}` : `New Lab Order: ${tNames}`,
        message: `${isUrgentLab ? 'Urgent' : 'New'} laboratory test (${tNames}) ordered for ${pName} (${pId}) by ${resolvedDoctorName}.`,
        type: 'LAB',
        priority: isUrgentLab ? 'CRITICAL' : 'NORMAL',
        recipient_role: 'LAB_TECHNICIAN',
        recipient_email: null,
        related_entity: 'LAB_REQUEST',
        related_entity_id: String(newRequest.id),
        patient_id: pId,
        is_read: false
      }
    }).catch(e => console.warn('Lab notification error:', e))

    return NextResponse.json(newRequest, { status: 201 })
  } catch (err: any) {
    console.error('Create lab request error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
