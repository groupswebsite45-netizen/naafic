export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { computeInpatientClearance } from '@/lib/inpatientClearance'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole, getNormalizedRole, getStaffNameVariants } from '@/lib/userIsolation'

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser(req)
    const { searchParams } = new URL(req.url)
    const patientId = searchParams.get('patient_id')

    const where: any = {}
    if (patientId) where.patient_id = patientId
    if (user && !isAdminRole(user) && getNormalizedRole(user) === 'NURSE') {
      const variants = getStaffNameVariants(user)
      where.OR = [
        { nurse_id: user.id },
        ...(variants.length > 0 ? [{ nurse_name: { in: variants } }] : [])
      ]
    }

    const records = await prisma.nursingDischarge.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    return NextResponse.json(records)
  } catch (err: any) {
    console.error('Error fetching discharge records:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch discharge records' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser(req)
    const body = await req.json()
    const {
      patient_id,
      admission_id,
      final_vitals_json,
      patient_condition,
      med_instructions,
      wound_instructions,
      follow_up_instructions,
      belongings_checked,
      nursing_summary,
      nurse_id,
      nurse_name
    } = body

    if (!patient_id || !nursing_summary) {
      return NextResponse.json({ detail: 'patient_id and nursing_summary are required' }, { status: 400 })
    }

    // HARD-ENFORCE Full Financial Clearance before finalizing inpatient nursing discharge
    const activeAdm = await prisma.admission.findFirst({
      where: {
        ...(admission_id ? { admission_id: String(admission_id) } : { patient_id: String(patient_id) }),
        status: { in: ['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL'] }
      },
      orderBy: { created_at: 'desc' }
    })
    if (activeAdm) {
      const clearance = await computeInpatientClearance(activeAdm)
      if (!clearance.can_discharge) {
        const reasonsStr = clearance.blocking_reasons.join(' | ')
        return NextResponse.json(
          {
            code: 'UNPAID_BALANCE_BLOCK',
            detail: `Discharge Blocked: Patient still has $${clearance.total_outstanding.toFixed(2)} unpaid hospital balance (${reasonsStr}). All bed, medication, and diagnostic bills must be paid at Reception before discharge.`,
            clearance
          },
          { status: 400 }
        )
      }
    }

    const resolvedAdmissionId =
      (admission_id && String(admission_id).trim()) ||
      activeAdm?.admission_id ||
      `ADM-${String(patient_id).trim()}`

    const record = await prisma.nursingDischarge.create({
      data: {
        patient_id: String(patient_id),
        admission_id: resolvedAdmissionId,
        final_vitals_json: typeof final_vitals_json === 'string' ? final_vitals_json : JSON.stringify(final_vitals_json || {}),
        patient_condition: patient_condition || 'Stable for discharge',
        med_instructions: med_instructions || 'Discharge medications reviewed and handed over',
        wound_instructions: wound_instructions || '',
        follow_up_instructions: follow_up_instructions || 'Return to OPD in 1 week',
        belongings_checked: Boolean(belongings_checked !== false),
        nursing_summary,
        nurse_id: user?.id || (nurse_id ? parseInt(nurse_id) : null),
        nurse_name: user?.full_name || nurse_name || 'Staff Nurse'
      }
    })

    await prisma.auditLog.create({
      data: {
        user_name: nurse_name || 'Staff Nurse',
        user_role: 'NURSE',
        action: 'DISCHARGE_NOTE_CREATED',
        entity: 'NursingDischarge',
        entity_id: String(record.id),
        details: `Completed nursing discharge care plan for Patient ${patient_id}`
      }
    })

    return NextResponse.json(record, { status: 201 })
  } catch (err: any) {
    console.error('Error saving discharge record:', err)
    return NextResponse.json({ detail: err.message || 'Failed to save discharge record' }, { status: 500 })
  }
}
