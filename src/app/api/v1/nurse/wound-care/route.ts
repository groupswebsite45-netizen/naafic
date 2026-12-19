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

    const records = await prisma.woundCare.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    return NextResponse.json(records)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching wound care records:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch wound care' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const {
      patient_id,
      admission_id,
      wound_location,
      wound_condition,
      dressing_type,
      procedure_done,
      before_obs,
      after_obs,
      infection_signs,
      next_due_date,
      nurse_id,
      nurse_name,
      notes
    } = body

    if (!patient_id || !wound_location || !dressing_type) {
      return NextResponse.json({ detail: 'patient_id, wound_location, and dressing_type are required' }, { status: 400 })
    }

    const newRecord = await prisma.woundCare.create({
      data: {
        patient_id,
        admission_id: admission_id || null,
        wound_location,
        wound_condition: wound_condition || 'Clean & Granulating',
        dressing_type,
        procedure_done: procedure_done || 'Cleaned with normal saline, applied sterile dressing',
        before_obs: before_obs || '',
        after_obs: after_obs || '',
        infection_signs: infection_signs || 'None',
        next_due_date: next_due_date || '',
        nurse_id: nurse_id ? parseInt(nurse_id) : null,
        nurse_name: nurse_name || 'Staff Nurse',
        notes: notes || ''
      }
    })

    await prisma.auditLog.create({
      data: {
        user_name: nurse_name || 'Staff Nurse',
        user_role: 'NURSE',
        action: 'WOUND_CARE_RECORDED',
        entity: 'WoundCare',
        entity_id: String(newRecord.id),
        details: `Dressing change performed at ${wound_location} (${dressing_type}) for Patient ${patient_id}`
      }
    })

    // Auto-complete matching Wound Care nursing tasks
    try {
      await prisma.nursingTask.updateMany({
        where: {
          patient_id,
          task_type: { in: ['Wound Care', 'Dressing'] },
          status: { not: 'COMPLETED' }
        },
        data: {
          status: 'COMPLETED',
          completed_at: new Date()
        }
      })
    } catch (taskErr) {
      console.error('Error completing nursing task on wound care:', taskErr)
    }

    return NextResponse.json(newRecord, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error saving wound care record:', err)
    return NextResponse.json({ detail: err.message || 'Failed to save wound care record' }, { status: 500 })
  }
}
