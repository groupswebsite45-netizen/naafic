export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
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

    const notes = await prisma.nursingNote.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    return NextResponse.json(notes)
  } catch (err: any) {
    console.error('Error fetching nursing notes:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch notes' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser(req)
    const body = await req.json()
    const {
      patient_id,
      admission_id,
      nurse_id,
      nurse_name,
      note_type,
      patient_condition,
      complaints,
      symptoms,
      observations,
      interventions,
      response_to_treatment,
      doctor_communicated,
      education_given,
      notes
    } = body

    if (!patient_id || !notes) {
      return NextResponse.json({ detail: 'patient_id and notes are required' }, { status: 400 })
    }

    const newNote = await prisma.nursingNote.create({
      data: {
        patient_id,
        admission_id: admission_id || null,
        nurse_id: user?.id || (nurse_id ? parseInt(nurse_id) : null),
        nurse_name: user?.full_name || nurse_name || 'Staff Nurse',
        note_type: note_type || 'PROGRESS',
        patient_condition: patient_condition || 'Stable',
        complaints: complaints || '',
        symptoms: symptoms || '',
        observations: observations || '',
        interventions: interventions || '',
        response_to_treatment: response_to_treatment || '',
        doctor_communicated: Boolean(doctor_communicated),
        education_given: education_given || '',
        notes
      }
    })

    // Log in Audit Trail
    await prisma.auditLog.create({
      data: {
        user_name: nurse_name || 'Staff Nurse',
        user_role: 'NURSE',
        action: 'NURSING_NOTE_CREATED',
        entity: 'NursingNote',
        entity_id: String(newNote.id),
        details: `Created ${note_type || 'PROGRESS'} note for Patient ${patient_id}`
      }
    })

    return NextResponse.json(newNote, { status: 201 })
  } catch (err: any) {
    console.error('Error saving nursing note:', err)
    return NextResponse.json({ detail: err.message || 'Failed to save note' }, { status: 500 })
  }
}
