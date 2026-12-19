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

    const records = await prisma.patientEducation.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    return NextResponse.json(records)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching patient education:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch education records' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const {
      patient_id,
      admission_id,
      topic,
      education_details,
      understanding_level,
      recipient,
      nurse_id,
      nurse_name
    } = body

    if (!patient_id || !topic || !education_details) {
      return NextResponse.json({ detail: 'patient_id, topic, and education_details are required' }, { status: 400 })
    }

    const record = await prisma.patientEducation.create({
      data: {
        patient_id,
        admission_id: admission_id || null,
        topic,
        education_details,
        understanding_level: understanding_level || 'Good Comprehension',
        recipient: recipient || 'Patient & Caregiver',
        nurse_id: nurse_id ? parseInt(nurse_id) : null,
        nurse_name: nurse_name || 'Staff Nurse'
      }
    })

    await prisma.auditLog.create({
      data: {
        user_name: nurse_name || 'Staff Nurse',
        user_role: 'NURSE',
        action: 'PATIENT_EDUCATION_RECORDED',
        entity: 'PatientEducation',
        entity_id: String(record.id),
        details: `Documented education on "${topic}" for Patient ${patient_id}`
      }
    })

    // Auto-complete matching Patient Education nursing tasks
    try {
      await prisma.nursingTask.updateMany({
        where: {
          patient_id,
          task_type: 'Education',
          status: { not: 'COMPLETED' }
        },
        data: {
          status: 'COMPLETED',
          completed_at: new Date()
        }
      })
    } catch (taskErr) {
      console.error('Error completing nursing task on education:', taskErr)
    }

    return NextResponse.json(record, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error saving education record:', err)
    return NextResponse.json({ detail: err.message || 'Failed to save education record' }, { status: 500 })
  }
}
