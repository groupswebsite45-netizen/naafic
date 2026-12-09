export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser(req)
    const body = await req.json()
    const {
      patient_id,
      patient_name,
      visit_id,
      recommended_ward,
      admission_reason,
      diagnosis,
      treatment_plan,
      daily_notes,
      priority,
      attending_doctor
    } = body

    if (!patient_id || !patient_name) {
      return NextResponse.json(
        { detail: 'Patient ID and Patient Name are required' },
        { status: 400 }
      )
    }

    const cleanPatientId = String(patient_id).trim()
    const cleanPatientName = String(patient_name).trim()
    const doctor = attending_doctor || user?.full_name || 'Attending Physician'
    const cleanWard = (recommended_ward || 'General Medical Ward').trim()
    const reason = admission_reason || 'Inpatient admission and clinical monitoring'

    // Generate unique Admission ID
    const admissionCode = `ADM-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`
    const now = new Date()
    const dateStr = now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })

    const result = await prisma.$transaction(async (tx) => {
      // 1. Check if patient already has an active admission or pending order
      const existingActive = await tx.admission.findFirst({
        where: {
          patient_id: cleanPatientId,
          status: { in: ['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL'] }
        }
      })

      if (existingActive) {
        throw new Error(`Patient is already admitted in ${existingActive.ward_name}, Bed ${existingActive.bed_no}.`)
      }

      // Check for an existing pending recommendation to update
      const existingPending = await tx.admission.findFirst({
        where: {
          patient_id: cleanPatientId,
          status: 'PENDING_BED_ASSIGNMENT'
        }
      })

      let admissionRecord
      if (existingPending) {
        admissionRecord = await tx.admission.update({
          where: { id: existingPending.id },
          data: {
            ward_name: cleanWard,
            attending_doctor: doctor,
            admission_reason: reason,
            diagnosis: diagnosis || existingPending.diagnosis || 'Clinical Assessment',
            treatment_plan: treatment_plan || existingPending.treatment_plan,
            daily_notes: daily_notes || `Priority: ${priority || 'Routine'}. Order by ${doctor}.`
          }
        })
      } else {
        admissionRecord = await tx.admission.create({
          data: {
            admission_id: admissionCode,
            patient_id: cleanPatientId,
            patient_name: cleanPatientName,
            visit_id: visit_id || `VIS-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`,
            ward_name: cleanWard,
            room_no: 'Pending Room',
            bed_no: 'PENDING_BED',
            attending_doctor: doctor,
            admission_date: dateStr,
            admission_reason: reason,
            diagnosis: diagnosis || 'Clinical Assessment',
            treatment_plan: treatment_plan || 'Inpatient assessment protocol',
            daily_notes: daily_notes || `Priority: ${priority || 'Routine'}. Doctor admission order placed.`,
            status: 'PENDING_BED_ASSIGNMENT',
            created_by_id: user?.id || null,
            created_by_name: user?.full_name || doctor || null
          }
        })
      }

      // 2. Set Patient classification to INPATIENT (match by patient_id, integer id, or full_name)
      const numericId = !isNaN(Number(cleanPatientId)) ? Number(cleanPatientId) : -1
      await tx.patient.updateMany({
        where: {
          OR: [
            { patient_id: cleanPatientId },
            ...(numericId > 0 ? [{ id: numericId }] : []),
            { full_name: cleanPatientName }
          ]
        },
        data: {
          patient_type: 'INPATIENT',
          assigned_doctor: doctor
        }
      })

      // 3. Create Audit Log
      await tx.auditLog.create({
        data: {
          user_name: doctor,
          user_role: 'DOCTOR',
          action: 'DOCTOR_ADMISSION_ORDER',
          entity: 'Admission',
          entity_id: admissionRecord.admission_id,
          details: `Doctor ${doctor} ordered Inpatient admission for ${cleanPatientName} (${cleanPatientId}) to ${cleanWard}. Reason: ${reason}`
        }
      })

      // 4. Create Notifications for Reception & Nurse Ward
      await tx.notification.createMany({
        data: [
          {
            title: 'Inpatient Admission Order',
            message: `${/^dr\.?\s/i.test(doctor) ? doctor : `Dr. ${doctor}`} ordered Inpatient admission for ${cleanPatientName} (${cleanPatientId}). Recommended Ward: ${cleanWard}. Ready for Bed Assignment.`,
            type: 'ADMISSION_REQUEST',
            priority: priority === 'Emergency' ? 'HIGH' : 'NORMAL',
            recipient_role: 'RECEPTIONIST',
            related_entity: 'Admission',
            related_entity_id: admissionRecord.admission_id,
            patient_id: cleanPatientId
          },
          {
            title: 'Incoming Inpatient Admission',
            message: `${/^dr\.?\s/i.test(doctor) ? doctor : `Dr. ${doctor}`} ordered Inpatient admission for ${cleanPatientName} (${cleanPatientId}) to ${cleanWard}. Awaiting bed assignment at Reception.`,
            type: 'ADMISSION_REQUEST',
            priority: priority === 'Emergency' ? 'HIGH' : 'NORMAL',
            recipient_role: 'NURSE',
            related_entity: 'Admission',
            related_entity_id: admissionRecord.admission_id,
            patient_id: cleanPatientId
          }
        ]
      })

      return admissionRecord
    })

    return NextResponse.json(result, { status: 201 })
  } catch (err: any) {
    console.error('Error creating doctor admission order:', err)
    return NextResponse.json({ detail: err.message || 'Failed to create admission order' }, { status: 400 })
  }
}
