export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const userIdStr = searchParams.get('user_id')
    const convId = searchParams.get('conversation_id')
    const callId = searchParams.get('call_id')
    const activeOnly = searchParams.get('active') === 'true' || searchParams.get('status') === 'active'

    if (callId) {
      if (!prisma.callLog) return NextResponse.json({ success: true, call: null })
      const call = await prisma.callLog.findUnique({
        where: { id: callId }
      })
      return NextResponse.json({ success: true, call })
    }

    const userId = userIdStr ? parseInt(userIdStr, 10) : null
    const userDept = searchParams.get('user_dept') || searchParams.get('userDept')
    const userRole = searchParams.get('user_role') || searchParams.get('userRole')

    const whereClause: any = {}

    if (convId) {
      whereClause.conversation_id = convId
    }

    if (userId) {
      const orList: any[] = [
        { caller_id: userId },
        { receiver_id: userId }
      ]

      if (userDept || userRole) {
        const { getDeptSlug } = require('@/lib/deptUtils')
        const userSlug = getDeptSlug(userDept, userRole)
        if (userSlug && userSlug !== 'admin') {
          orList.push({
            caller_id: { not: userId },
            conversation_id: { contains: userSlug }
          })
        }
        if (userDept) {
          orList.push({
            caller_id: { not: userId },
            receiver_role: { contains: userDept }
          })
          orList.push({
            caller_id: { not: userId },
            receiver_name: { contains: userDept }
          })
        }
      }

      whereClause.OR = orList
    }

    if (activeOnly) {
      whereClause.status = {
        in: ['CALLING', 'RINGING', 'ACCEPTED', 'CONNECTED']
      }
    }

    if (!prisma.callLog) {
      return NextResponse.json({ success: true, call: null, calls: [] })
    }

    const calls = await prisma.callLog.findMany({
      where: whereClause,
      orderBy: { created_at: 'desc' },
      take: 50
    })

    return NextResponse.json({
      success: true,
      call: calls[0] || null,
      calls
    })
  } catch (err: any) {
    console.error('Fetch calls error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const {
      conversation_id,
      caller_id,
      caller_name,
      caller_role,
      caller_dept,
      receiver_id,
      receiver_name,
      receiver_role,
      call_type = 'VOICE',
      offer_sdp
    } = body

    if (!caller_name || !conversation_id) {
      return NextResponse.json({ detail: 'caller_name and conversation_id are required' }, { status: 400 })
    }

    const callerIdNum = caller_id ? parseInt(String(caller_id), 10) : 0
    const receiverIdNum = receiver_id ? parseInt(String(receiver_id), 10) : null

    // 1. Create CallLog entry
    if (!prisma.callLog) {
      return NextResponse.json({ detail: 'call_logs table not yet migrated. Please run the SQL migration.' }, { status: 503 })
    }
    const call = await prisma.callLog.create({
      data: {
        conversation_id,
        caller_id: callerIdNum,
        caller_name: caller_name.trim(),
        caller_role: caller_role || 'Staff',
        caller_dept: caller_dept || null,
        receiver_id: receiverIdNum,
        receiver_name: receiver_name ? receiver_name.trim() : null,
        receiver_role: receiver_role || null,
        call_type: call_type.toUpperCase() === 'VIDEO' ? 'VIDEO' : 'VOICE',
        status: 'CALLING',
        offer_sdp: offer_sdp || null,
        ice_candidates: JSON.stringify([])
      }
    })

    // 2. Broadcast incoming call to recipient via realtime server bus
    const isVideo = call.call_type === 'VIDEO'
    try {
      const { publishRealtimeEvent } = require('@/lib/realtimeServerBus')
      publishRealtimeEvent({
        type: 'HMS_CALL_INCOMING',
        targetUserId: receiverIdNum,
        targetDept: receiver_role || caller_dept || null,
        conversationId: conversation_id,
        payload: {
          call_id: call.id,
          call: call,
          caller_id: callerIdNum,
          caller_name: caller_name.trim(),
          caller_role: caller_role || 'Staff',
          caller_dept: caller_dept || null,
          receiver_id: receiverIdNum,
          receiver_name: receiver_name ? receiver_name.trim() : null,
          receiver_role: receiver_role || null,
          call_type: call.call_type,
          status: 'CALLING',
          conversation_id,
          offer_sdp: call.offer_sdp
        }
      })

      publishRealtimeEvent({
        type: 'HMS_CALL_EVENT',
        targetUserId: receiverIdNum,
        targetDept: receiver_role || caller_dept || null,
        conversationId: conversation_id,
        payload: {
          call_id: call.id,
          status: 'CALLING',
          conversation_id,
          caller_name: caller_name.trim(),
          target: receiver_name || conversation_id
        }
      })
    } catch (e) {
      console.warn('Realtime call publish error:', e)
    }

    return NextResponse.json({
      success: true,
      call,
      message: null
    }, { status: 201 })
  } catch (err: any) {
    console.error('Create call error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
