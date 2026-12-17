export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validatePatientName, validatePatientId, validateClinicalNote } from '@/lib/validation'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole, getNormalizedRole, getStaffNameVariants, getReceptionistOwnedPatientIds } from '@/lib/userIsolation'

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser(req)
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
      }
    }

    const notes = await prisma.medicalNote.findMany({
      where,
      skip,
      take: limit,
      orderBy: { id: 'desc' }
    })

    return NextResponse.json(notes)
  } catch (err: any) {
    console.error('List medical notes error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser(req)
    const body = await req.json()
    const {
      patient_name,
      patientName,
      patient_id,
      patientId,
      doctor_name,
      doctorName,
      diagnosis,
      clinical_notes,
      notes,
      referral_dept,
      referralDept
    } = body

    const nameRes = validatePatientName(patient_name || patientName)
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }
    const idRes = validatePatientId(patient_id || patientId)
    if (!idRes.valid) {
      return NextResponse.json({ detail: idRes.error }, { status: 400 })
    }
    const noteRes = validateClinicalNote(diagnosis || '', clinical_notes || notes || '')
    if (!noteRes.valid) {
      return NextResponse.json({ detail: noteRes.error }, { status: 400 })
    }

    const pName = nameRes.value
    const pId = idRes.value
    const diag = noteRes.value.diagnosis
    const cNotes = noteRes.value.clinicalNotes

    const rawDoc = String(doctor_name || doctorName || '').trim()
    const isGenericDoc = !rawDoc || ['general physician', 'attending physician', 'attending doctor', 'hospital physician', 'hospital doctor', 'doctor'].includes(rawDoc.toLowerCase())
    const resolvedDocName = (user && getNormalizedRole(user) === 'DOCTOR' && user.full_name && isGenericDoc)
      ? user.full_name
      : (rawDoc && !isGenericDoc ? rawDoc : (user?.full_name || 'Attending Physician'))

    const newNote = await prisma.medicalNote.create({
      data: {
        patient_name: pName,
        patient_id: pId,
        doctor_name: resolvedDocName,
        diagnosis: diag,
        clinical_notes: cNotes,
        referral_dept: referral_dept || referralDept || null,
        chief_complaint: body.chief_complaint || body.chiefComplaint || null,
        treatment_plan: body.treatment_plan || body.treatmentPlan || null,
        visit_id: body.visit_id || body.visitId ? String(body.visit_id || body.visitId) : null,
        author_role: body.author_role || body.authorRole || 'DOCTOR',
        created_by_id: user?.id || null
      }
    })

    return NextResponse.json(newNote, { status: 201 })
  } catch (err: any) {
    console.error('Create medical note error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
