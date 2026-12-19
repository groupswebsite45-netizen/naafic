export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR', 'RECEPTIONIST'])
    const patientId = params.id
    if (!patientId) {
      return NextResponse.json({ detail: 'Patient ID is required' }, { status: 400 })
    }

    // 1. Patient Demographics
    const patient = await prisma.patient.findUnique({
      where: { patient_id: patientId }
    })

    // 2. Active or Latest Admission
    const admission = await prisma.admission.findFirst({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 3. Vital Signs History (all records)
    const vitalsHistory = await prisma.vitalSigns.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 4. Nursing Assessments
    const assessments = await prisma.nursingAssessment.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 5. Nursing Notes
    const nursingNotes = await prisma.nursingNote.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 6. Doctor Orders & Medical Notes (Read-only for Nurse)
    const doctorNotes = await prisma.medicalNote.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 7. Prescriptions & Medication Administration Records (MAR)
    const prescriptions = await prisma.prescription.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    const marHistory = await prisma.medicationAdministration.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 8. IV Monitorings
    const ivRecords = await prisma.ivMonitoring.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 9. Fluid Balance (Intake & Output)
    const fluidRecords = await prisma.fluidBalance.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 10. Nursing Tasks
    const tasks = await prisma.nursingTask.findMany({
      where: { patient_id: patientId },
      orderBy: [{ priority: 'desc' }, { created_at: 'desc' }]
    })

    // 11. Laboratory Results (Read-only with critical alerts)
    const labResults = await prisma.labRequest.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 12. Radiology Reports
    const radiologyResults = await prisma.radiologyRequest.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 13. Wound Care
    const woundCareRecords = await prisma.woundCare.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 14. Patient Education
    const educationRecords = await prisma.patientEducation.findMany({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    // 15. Discharge Records
    const dischargeRecord = await prisma.nursingDischarge.findFirst({
      where: { patient_id: patientId },
      orderBy: { created_at: 'desc' }
    })

    if (!patient && !admission) {
      return NextResponse.json({ detail: 'Patient record not found' }, { status: 404 })
    }

    return NextResponse.json({
      patient: patient || {
        patient_id: patientId,
        full_name: admission?.patient_name || 'Inpatient',
        gender: 'Unknown',
        age: null,
        blood_group: 'Unknown',
        allergies: 'Not Recorded'
      },
      admission,
      vitalsHistory,
      assessments,
      nursingNotes,
      doctorNotes,
      prescriptions,
      marHistory,
      ivRecords,
      fluidRecords,
      tasks,
      labResults,
      radiologyResults,
      woundCareRecords,
      educationRecords,
      dischargeRecord
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching patient nursing dossier:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch patient dossier' }, { status: 500 })
  }
}
