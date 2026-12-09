export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception } from '@/lib/auth'

const VALID_QUEUE_STATUSES = ['Waiting', 'Called', 'Signed', 'In Room', 'In Consultation', 'In Progress', 'Completed', 'Cancelled']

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
    const { status, is_returned, visit_time } = body

    const cleanStatus = status ? String(status).trim() : ''
    if (!cleanStatus || !VALID_QUEUE_STATUSES.includes(cleanStatus)) {
      return NextResponse.json({ detail: `Valid status is required (${VALID_QUEUE_STATUSES.join(', ')})` }, { status: 400 })
    }

    // Enforce business state transitions
    if (visit.status === 'Completed' && (cleanStatus === 'Waiting' || cleanStatus === 'Called')) {
      return NextResponse.json({ detail: 'Cannot revert a completed patient visit to waiting queue' }, { status: 400 })
    }
    if (visit.status === 'Cancelled' && cleanStatus === 'In Progress') {
      return NextResponse.json({ detail: 'Cannot start consultation for a cancelled queue visit' }, { status: 400 })
    }

    const updateData: any = { status: cleanStatus }
    if (cleanStatus === 'Waiting' && (is_returned || visit.status === 'Called' || visit.status === 'In Room' || visit_time === 'Returned')) {
      updateData.visit_time = 'Returned'
    } else if (visit_time) {
      updateData.visit_time = String(visit_time).trim().slice(0, 100)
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
          action: 'STATUS_CHANGE_QUEUE',
          entity: 'QueueVisit',
          entity_id: String(visitId),
          details: `Queue token #${visit.token_no} status changed from ${visit.status} to ${cleanStatus}`
        }
      })

      return v
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Update queue status error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
