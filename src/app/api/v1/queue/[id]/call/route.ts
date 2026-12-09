export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception } from '@/lib/auth'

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

    const updated = await prisma.$transaction(async (tx) => {
      const v = await tx.queueVisit.update({
        where: { id: visitId },
        data: { status: 'Called' }
      })

      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'CALL_QUEUE',
          entity: 'QueueVisit',
          entity_id: String(visitId),
          details: `Called patient: ${visit.patient_name} (Token #${visit.token_no})`
        }
      })

      return v
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Call queue token error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
