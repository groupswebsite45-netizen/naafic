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
    const wardName = searchParams.get('ward')
    const status = searchParams.get('status')
    const priority = searchParams.get('priority')

    const where: any = {}
    if (patientId) where.patient_id = patientId
    if (wardName && wardName !== 'ALL') where.ward_name = wardName
    if (status && status !== 'ALL') where.status = status
    if (priority && priority !== 'ALL') where.priority = priority

    const tasks = await prisma.nursingTask.findMany({
      where,
      orderBy: [{ priority: 'desc' }, { created_at: 'desc' }]
    })

    return NextResponse.json(tasks)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching nursing tasks:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch tasks' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const {
      patient_id,
      patient_name,
      admission_id,
      ward_name,
      bed_no,
      task_type,
      title,
      description,
      priority, // NORMAL, HIGH, URGENT, CRITICAL
      due_date,
      due_time,
      assigned_nurse_id,
      assigned_nurse_name,
      notes
    } = body

    if (!title || !task_type) {
      return NextResponse.json({ detail: 'title and task_type are required' }, { status: 400 })
    }

    const now = new Date()
    const task = await prisma.nursingTask.create({
      data: {
        patient_id: patient_id || null,
        patient_name: patient_name || null,
        admission_id: admission_id || null,
        ward_name: ward_name || 'General Ward',
        bed_no: bed_no || null,
        task_type,
        title,
        description: description || '',
        priority: priority || 'NORMAL',
        due_date: due_date || now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
        due_time: due_time || now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        assigned_nurse_id: assigned_nurse_id ? parseInt(assigned_nurse_id) : null,
        assigned_nurse_name: assigned_nurse_name || null,
        status: 'PENDING',
        notes: notes || ''
      }
    })

    return NextResponse.json(task, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error creating nursing task:', err)
    return NextResponse.json({ detail: err.message || 'Failed to create task' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const { id, status, completed_by, notes } = body

    if (!id || !status) {
      return NextResponse.json({ detail: 'id and status are required' }, { status: 400 })
    }

    const isCompleted = status === 'COMPLETED'
    const updated = await prisma.nursingTask.update({
      where: { id: parseInt(id) },
      data: {
        status,
        completed_at: isCompleted ? new Date() : null,
        completed_by: isCompleted ? (completed_by || 'Staff Nurse') : null,
        notes: notes !== undefined ? notes : undefined
      }
    })

    await prisma.auditLog.create({
      data: {
        user_name: completed_by || 'Staff Nurse',
        user_role: 'NURSE',
        action: isCompleted ? 'TASK_COMPLETED' : 'TASK_STATUS_UPDATED',
        entity: 'NursingTask',
        entity_id: String(id),
        details: `Task #${id} "${updated.title}" updated to status ${status}`
      }
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error updating nursing task:', err)
    return NextResponse.json({ detail: err.message || 'Failed to update task' }, { status: 500 })
  }
}
