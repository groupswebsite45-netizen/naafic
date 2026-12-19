export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'
import { computeInpatientClearance } from '@/lib/inpatientClearance'

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    await requireAuth(req)
    const id = params.id
    const admission = await prisma.admission.findFirst({
      where: {
        OR: [
          { admission_id: id },
          { id: isNaN(Number(id)) ? -1 : Number(id) }
        ]
      }
    })

    if (!admission) {
      return NextResponse.json({ detail: 'Admission not found' }, { status: 404 })
    }

    return NextResponse.json(admission)
  } catch (err: any) {
    if (err instanceof Response) return err
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    await requireAuth(req)
    const id = params.id
    const body = await req.json()

    const existing = await prisma.admission.findFirst({
      where: {
        OR: [
          { admission_id: id },
          { id: isNaN(Number(id)) ? -1 : Number(id) }
        ]
      }
    })

    if (!existing) {
      return NextResponse.json({ detail: 'Admission record not found' }, { status: 404 })
    }

    const {
      status,
      discharge_summary,
      discharge_notes,
      final_diagnosis,
      discharged_by,
      treatment_plan,
      daily_notes,
      ward_name,
      bed_no
    } = body

    const updateData: any = {}
    if (status) updateData.status = status
    if (treatment_plan !== undefined) updateData.treatment_plan = treatment_plan
    if (daily_notes !== undefined) updateData.daily_notes = daily_notes
    if (ward_name) updateData.ward_name = ward_name
    if (bed_no) updateData.bed_no = bed_no

    // If discharging the patient, HARD-ENFORCE Full Financial Clearance before allowing discharge!
    const isDischarging = status === 'DISCHARGED' || status === 'Discharged'
    if (isDischarging) {
      const clearance = await computeInpatientClearance(existing)
      if (!clearance.can_discharge) {
        const reasonsStr = clearance.blocking_reasons.join(' | ')
        return NextResponse.json(
          {
            code: 'UNPAID_BALANCE_BLOCK',
            detail: `Discharge Blocked: Patient ${existing.patient_name} still has $${clearance.total_outstanding.toFixed(2)} unpaid balance (${reasonsStr}). Please collect all bed, medication, and diagnostic payments before discharging.`,
            clearance
          },
          { status: 400 }
        )
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (isDischarging) {
        const now = new Date()
        updateData.status = 'DISCHARGED'
        updateData.discharge_date = now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
        updateData.discharge_summary = discharge_summary || 'Patient successfully treated and discharged.'
        updateData.discharge_notes = discharge_notes || ''
        updateData.final_diagnosis = final_diagnosis || existing.diagnosis || 'Pneumonia / Resolved'
        updateData.discharged_by = discharged_by || 'Attending Physician'

        // AUTOMATICALLY RELEASE ALL ASSOCIATED WARD BEDS (scoped strictly to this patient/admission/ward!)
        const orConditions: any[] = [
          { admission_id: existing.admission_id }
        ]
        if (existing.patient_id) {
          orConditions.push({ patient_id: existing.patient_id })
        }
        const targetWard = existing.ward_name || (existing as any).ward || undefined
        if (existing.bed_no && targetWard) {
          orConditions.push({ bed_no: existing.bed_no, ward_name: targetWard })
        }
        if (bed_no && targetWard) {
          orConditions.push({ bed_no: bed_no, ward_name: targetWard })
        }

        await tx.wardBed.updateMany({
          where: {
            OR: orConditions
          },
          data: {
            status: 'AVAILABLE',
            patient_id: null,
            patient_name: null,
            admission_id: null,
            admission_date: null,
            doctor_name: null
          }
        })



        if (existing.patient_id) {
          await tx.patient.updateMany({
            where: { patient_id: existing.patient_id },
            data: { patient_type: 'OUTPATIENT' }
          })
        }

        const currentBedNo = existing.bed_no || bed_no || 'N/A'

        // Record Audit Log for discharge
        await tx.auditLog.create({
          data: {
            user_name: discharged_by || 'Attending Physician',
            user_role: 'DOCTOR',
            action: 'PATIENT_DISCHARGE',
            entity: 'Admission',
            entity_id: existing.admission_id,
            details: `Discharged ${existing.patient_name} (${existing.patient_id}). Bed ${currentBedNo} released to AVAILABLE.`
          }
        })

        // Create Notification for discharge
        await tx.notification.create({
          data: {
            title: 'Patient Discharged',
            message: `${existing.patient_name} (${existing.patient_id}) was discharged. Bed ${currentBedNo} is now AVAILABLE.`,
            type: 'DISCHARGE',
            priority: 'NORMAL',
            recipient_role: 'ALL',
            related_entity: 'Admission',
            related_entity_id: existing.admission_id,
            patient_id: existing.patient_id
          }
        })
      }

      const updatedRecord = await tx.admission.update({
        where: { id: existing.id },
        data: updateData
      })

      return updatedRecord
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    console.error('Error updating admission:', err)
    return NextResponse.json({ detail: err.message || 'Failed to update admission' }, { status: 500 })
  }
}
