export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getDeptSlug, normalizeDept } from '@/lib/deptUtils'
import { publishRealtimeEvent } from '@/lib/realtimeServerBus'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { conversation_id, conversationId, user_id, userId, user_role, userRole, user_dept, userDept } = body

    const convId = conversation_id || conversationId
    const uId = user_id || userId ? Number(user_id || userId) : null
    const uRole = (user_role || userRole || '').trim().toUpperCase()
    const uDept = (user_dept || userDept || '').trim()
    const uSlug = getDeptSlug(uDept, uRole)

    if (!convId) {
      return NextResponse.json({ detail: 'conversation_id is required.' }, { status: 400 })
    }

    let targetCondition: any = { conversation_id: convId }
    if (convId === 'dept_all_staff' || convId === 'announcements_hospital') {
      targetCondition = {
        OR: [
          { conversation_id: 'dept_all_staff' },
          { conversation_id: 'announcements_hospital' },
          { target_dept: 'ALL' },
          { target_dept: 'All Staff' },
          { msg_type: 'ANNOUNCEMENT' }
        ]
      }
    } else if (convId.startsWith('dept_')) {
      targetCondition = { conversation_id: convId }
    }

    const whereClause: any = {
      ...targetCondition,
      is_read: false
    }

    const andConditions: any[] = []

    // 1. Only mark messages sent by OTHERS as read (never mark your own outgoing messages as read by yourself)
    if (uId) {
      andConditions.push({ sender_id: { not: uId } })
    }

    // 2. In inter-department conversations, only mark incoming messages sent by the other department as read
    if (uSlug && uSlug !== 'admin' && convId.startsWith('dept_')) {
      const myDeptNorm = normalizeDept(uDept, uRole)
      andConditions.push({
        sender_dept: { not: { contains: myDeptNorm } }
      })
    }

    if (andConditions.length > 0) {
      whereClause.AND = andConditions
    }

    const updated = await prisma.chatMessage.updateMany({
      where: whereClause,
      data: {
        is_read: true,
        read_at: new Date(),
        status: 'READ'
      }
    })

    if (updated.count > 0) {
      try {
        publishRealtimeEvent({
          type: 'HMS_MESSAGES_READ',
          conversationId: convId,
          payload: {
            conversation_id: convId,
            read_by_id: uId,
            read_count: updated.count
          }
        })
      } catch (e) {
        console.warn('Realtime read publish warning:', e)
      }
    }

    return NextResponse.json({ success: true, count: updated.count })
  } catch (err: any) {
    console.error('Mark message as read error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
