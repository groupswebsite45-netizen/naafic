export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'

export async function GET(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR', 'RECEPTIONIST'])
    const { searchParams } = new URL(req.url)
    const patientId = searchParams.get('patient_id')

    const where: any = {}
    if (patientId) where.patient_id = patientId

    const assessments = await prisma.nursingAssessment.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    return NextResponse.json(assessments)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching nursing assessments:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch assessments' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const {
      patient_id,
      admission_id,
      nurse_id,
      nurse_name,
      assessment_type,
      general_condition,
      consciousness,
      pain_level,
      mobility,
      nutrition,
      hydration,
      respiratory,
      cardiovascular,
      neurological,
      skin_condition,
      elimination,
      allergies,
      fall_risk,
      infection_risk,
      special_needs,
      notes
    } = body

    if (!patient_id) {
      return NextResponse.json({ detail: 'patient_id is required' }, { status: 400 })
    }

    const assessment = await prisma.nursingAssessment.create({
      data: {
        patient_id,
        admission_id: admission_id || null,
        nurse_id: nurse_id ? parseInt(nurse_id) : null,
        nurse_name: nurse_name || 'Staff Nurse',
        assessment_type: assessment_type || 'INITIAL',
        general_condition: general_condition || 'Fair',
        consciousness: consciousness || 'Alert & Oriented',
        pain_level: pain_level !== undefined ? parseInt(pain_level) : 0,
        mobility: mobility || 'Independent',
        nutrition: nutrition || 'Normal Diet',
        hydration: hydration || 'Adequate',
        respiratory: respiratory || 'Clear / Unlabored',
        cardiovascular: cardiovascular || 'Regular rhythm',
        neurological: neurological || 'Intact',
        skin_condition: skin_condition || 'Intact / Warm & Dry',
        elimination: elimination || 'Normal bowel & bladder',
        allergies: allergies || 'None noted',
        fall_risk: fall_risk || 'LOW',
        infection_risk: infection_risk || 'LOW',
        special_needs: special_needs || '',
        notes: notes || ''
      }
    })

    // Log in Audit Trail
    await prisma.auditLog.create({
      data: {
        user_name: nurse_name || 'Staff Nurse',
        user_role: 'NURSE',
        action: 'NURSING_ASSESSMENT_CREATED',
        entity: 'NursingAssessment',
        entity_id: String(assessment.id),
        details: `Completed ${assessment_type || 'INITIAL'} nursing assessment for Patient ${patient_id}`
      }
    })

    return NextResponse.json(assessment, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error creating nursing assessment:', err)
    return NextResponse.json({ detail: err.message || 'Failed to save assessment' }, { status: 500 })
  }
}
