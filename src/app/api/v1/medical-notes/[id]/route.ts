export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateNonNumericText } from '@/lib/validation'

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  return handleUpdate(req, params.id)
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  return handleUpdate(req, params.id)
}

async function handleUpdate(req: Request, idStr: string) {
  try {
    const noteId = parseInt(idStr, 10)
    if (isNaN(noteId)) {
      return NextResponse.json({ detail: 'Invalid medical note ID' }, { status: 400 })
    }

    const note = await prisma.medicalNote.findUnique({
      where: { id: noteId }
    })

    if (!note) {
      return NextResponse.json({ detail: 'Medical note not found' }, { status: 404 })
    }

    const body = await req.json()
    const {
      diagnosis,
      clinical_notes,
      notes,
      referral_dept,
      referralDept,
      chief_complaint,
      chiefComplaint,
      treatment_plan,
      treatmentPlan,
      visit_id,
      visitId,
      medication,
      dosage,
      duration,
      instructions
    } = body

    const updateData: any = {}
    if (diagnosis !== undefined && String(diagnosis).trim() !== '') {
      const diagRes = validateNonNumericText(diagnosis, 'Diagnosis', 2, 300, true)
      if (!diagRes.valid) return NextResponse.json({ detail: diagRes.error }, { status: 400 })
      updateData.diagnosis = diagRes.value
    }
    if (clinical_notes !== undefined || notes !== undefined) {
      const rawNotes = clinical_notes ?? notes
      if (rawNotes && String(rawNotes).trim() !== '') {
        const notesRes = validateNonNumericText(rawNotes, 'Clinical notes', 2, 5000, true)
        if (!notesRes.valid) return NextResponse.json({ detail: notesRes.error }, { status: 400 })
        updateData.clinical_notes = notesRes.value
      }
    }
    if (medication !== undefined && String(medication).trim() !== '') {
      const medRes = validateNonNumericText(medication, 'Medication name', 2, 150, true)
      if (!medRes.valid) return NextResponse.json({ detail: medRes.error }, { status: 400 })
    }
    if (referral_dept !== undefined || referralDept !== undefined) {
      updateData.referral_dept = referral_dept ?? referralDept
    }
    if (chief_complaint !== undefined || chiefComplaint !== undefined) {
      updateData.chief_complaint = chief_complaint ?? chiefComplaint
    }
    if (visit_id !== undefined || visitId !== undefined) {
      updateData.visit_id = visit_id ? String(visit_id) : (visitId ? String(visitId) : null)
    }

    // Handle medicine / treatment_plan update
    let currentTp: any = {}
    try {
      currentTp = JSON.parse(treatment_plan || treatmentPlan || note.treatment_plan || '{}')
    } catch {}

    if (medication) {
      currentTp.medications = [{
        name: medication,
        medication: medication,
        dosage: dosage || '1 Tablet daily',
        duration: duration || '7 Days',
        instructions: instructions || 'Take after meals as directed',
        notes: instructions || 'Take after meals as directed'
      }]
      updateData.treatment_plan = JSON.stringify(currentTp)
    } else if (treatment_plan !== undefined || treatmentPlan !== undefined) {
      updateData.treatment_plan = treatment_plan ?? treatmentPlan
    }

    const updated = await prisma.medicalNote.update({
      where: { id: noteId },
      data: updateData
    })

    // Two-way synchronization: update medication text on existing prescription WITHOUT bypassing payment/dispensing
    if (medication) {
      try {
        const existingRx = await prisma.prescription.findFirst({
          where: {
            OR: [
              { patient_id: note.patient_id },
              { patient_name: note.patient_name }
            ]
          },
          orderBy: { id: 'desc' }
        })

        if (existingRx) {
          await prisma.prescription.update({
            where: { id: existingRx.id },
            data: {
              medication,
              dosage: dosage || existingRx.dosage,
              duration: duration || existingRx.duration,
              instructions: instructions || existingRx.instructions
            }
          })

          if (existingRx.prescription_id) {
            await prisma.dispensingRecord.updateMany({
              where: { prescription_id: existingRx.prescription_id },
              data: {
                medicine_name: medication,
                dosage: dosage || existingRx.dosage
              }
            })
          }
        }
      } catch (syncErr) {
        console.error('MedicalNote sync to Prescription/DispensingRecord error:', syncErr)
      }
    }

    return NextResponse.json(updated)
  } catch (err: any) {
    console.error('Update medical note error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const noteId = parseInt(params.id, 10)
    if (isNaN(noteId)) {
      return NextResponse.json({ detail: 'Invalid medical note ID' }, { status: 400 })
    }

    const note = await prisma.medicalNote.findUnique({
      where: { id: noteId }
    })

    if (!note) {
      return NextResponse.json({ detail: 'Medical note not found' }, { status: 404 })
    }

    await prisma.medicalNote.delete({
      where: { id: noteId }
    })

    return NextResponse.json({ message: `Medical note #${noteId} deleted successfully` })
  } catch (err: any) {
    console.error('Delete medical note error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
