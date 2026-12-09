export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception } from '@/lib/auth'

const VALID_QUEUE_STATUSES = ['Waiting', 'Called', 'Signed', 'In Progress', 'Completed', 'Cancelled']

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    await requireReception(req)
    const resolvedParams = await Promise.resolve(params)
    const visitId = parseInt(resolvedParams.id, 10)
    if (isNaN(visitId)) {
      return NextResponse.json({ detail: 'Invalid visit ID' }, { status: 400 })
    }

    const visit = await prisma.queueVisit.findUnique({
      where: { id: visitId }
    })

    if (!visit) {
      return NextResponse.json({ detail: 'Queue visit not found' }, { status: 404 })
    }

    return NextResponse.json(visit)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Get queue visit error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireReception(req)
    const resolvedParams = await Promise.resolve(params)
    const visitId = parseInt(resolvedParams.id, 10)
    if (isNaN(visitId)) {
      return NextResponse.json({ detail: 'Invalid visit ID' }, { status: 400 })
    }

    const visit = await prisma.queueVisit.findUnique({
      where: { id: visitId }
    })

    if (!visit) {
      return NextResponse.json({ detail: 'Queue visit not found' }, { status: 404 })
    }

    const body = await req.json()
    const { doctor_name, doctor, doctorName, department, status, visit_time, time, visitTime, chief_complaint, chiefComplaint, complaint } = body

    const updateData: any = {}
    if (doctor_name !== undefined || doctor !== undefined || doctorName !== undefined) {
      updateData.doctor_name = (doctor_name ?? doctor ?? doctorName ?? 'Unassigned').trim().slice(0, 255)
    }
    if (department !== undefined) {
      updateData.department = String(department).trim().slice(0, 100)
    }
    if (status !== undefined) {
      const cleanStatus = String(status).trim()
      if (VALID_QUEUE_STATUSES.includes(cleanStatus)) {
        updateData.status = cleanStatus
      }
    }
    if (visit_time !== undefined || time !== undefined || visitTime !== undefined) {
      updateData.visit_time = String(visit_time ?? time ?? visitTime).trim().slice(0, 50)
    }
    const resolvedComplaint = chief_complaint ?? chiefComplaint ?? complaint
    if (resolvedComplaint !== undefined) {
      updateData.chief_complaint = resolvedComplaint ? String(resolvedComplaint).trim() : null
    }

    const updated = await prisma.$transaction(async (tx) => {
      const v = await tx.queueVisit.update({
        where: { id: visitId },
        data: updateData
      })

      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'UPDATE_QUEUE',
          entity: 'QueueVisit',
          entity_id: String(visitId),
          details: `Updated queue token #${visit.token_no} (Status: ${v.status}, Doctor: ${v.doctor_name})`
        }
      })

      return v
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Update queue visit error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireReception(req)
    const resolvedParams = await Promise.resolve(params)
    const visitId = parseInt(resolvedParams.id, 10)
    if (isNaN(visitId)) {
      return NextResponse.json({ detail: 'Invalid visit ID' }, { status: 400 })
    }

    const visit = await prisma.queueVisit.findUnique({
      where: { id: visitId }
    })
    if (!visit) {
      return NextResponse.json({ detail: 'Queue visit not found' }, { status: 404 })
    }

    await prisma.$transaction(async (tx) => {
      await tx.queueVisit.delete({
        where: { id: visitId }
      })

      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'DELETE_QUEUE',
          entity: 'QueueVisit',
          entity_id: String(visitId),
          details: `Deleted queue token #${visit.token_no} for ${visit.patient_name}`
        }
      })
    })

    return NextResponse.json({ message: 'Queue visit deleted successfully' })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Delete queue visit error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
