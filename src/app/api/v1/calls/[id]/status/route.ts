export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

function formatCallDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  const pad = (n: number) => n.toString().padStart(2, '0')
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60)
    const remMins = mins % 60
    return `${pad(hrs)}:${pad(remMins)}:${pad(secs)}`
  }
  return `${pad(mins)}:${pad(secs)}`
}

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const callId = params.id
    const body = await req.json()
    const { status, user_id, reason } = body

    if (!status) {
      return NextResponse.json({ detail: 'status is required' }, { status: 400 })
    }

    const validStatuses = ['CALLING', 'RINGING', 'ACCEPTED', 'CONNECTED', 'DECLINED', 'MISSED', 'ENDED', 'CANCELLED', 'FAILED']
    const nextStatus = status.toUpperCase().trim()

    if (!validStatuses.includes(nextStatus)) {
      return NextResponse.json({ detail: `Invalid status: ${status}` }, { status: 400 })
    }

    const call = await prisma.callLog.findUnique({
      where: { id: callId }
    })

    if (!call) {
      return NextResponse.json({ detail: 'Call not found' }, { status: 404 })
    }

    const updateData: any = { status: nextStatus }
    const now = new Date()

    if (nextStatus === 'CONNECTED' && !call.connected_at) {
      updateData.connected_at = now
    }

    if (['ENDED', 'DECLINED', 'MISSED', 'CANCELLED', 'FAILED'].includes(nextStatus)) {
      updateData.ended_at = now
      if (body.duration_seconds !== undefined || body.duration !== undefined) {
        updateData.duration_seconds = Math.max(0, parseInt(String(body.duration_seconds ?? body.duration), 10) || 0)
      } else if (call.connected_at) {
        const duration = Math.max(0, Math.round((now.getTime() - new Date(call.connected_at).getTime()) / 1000))
        updateData.duration_seconds = duration
      }
    }

    const updatedCall = await prisma.callLog.update({
      where: { id: callId },
      data: updateData
    })

    // Update or create associated timeline message in chat_messages ONLY when call ends/declines/misses
    const isVideo = call.call_type === 'VIDEO'
    const icon = isVideo ? '📹' : '📞'
    let summaryText = ''

    if (nextStatus === 'DECLINED') {
      summaryText = isVideo ? '📹 Declined video call' : '📞 Declined voice call'
    } else if (nextStatus === 'MISSED') {
      summaryText = isVideo ? '📹 Missed video call' : '📞 Missed voice call'
    } else if (nextStatus === 'CANCELLED') {
      summaryText = isVideo ? '📹 Cancelled video call' : '📞 Cancelled voice call'
    } else if (nextStatus === 'ENDED') {
      const durationSec = updatedCall.duration_seconds || 0
      if (durationSec > 0) {
        summaryText = `${icon} ${isVideo ? 'Video call' : 'Voice call'} • ${formatCallDuration(durationSec)}`
      } else if (call.connected_at) {
        summaryText = `${icon} ${isVideo ? 'Video call' : 'Voice call'} • 00:01`
      } else {
        summaryText = isVideo ? '📹 Missed video call' : '📞 Missed voice call'
      }
    }

    let createdOrUpdatedMsg: any = null

    if (summaryText) {
      const timelineMsg = await prisma.chatMessage.findFirst({
        where: { call_id: callId }
      })

      if (timelineMsg) {
        createdOrUpdatedMsg = await prisma.chatMessage.update({
          where: { id: timelineMsg.id },
          data: {
            message: summaryText,
            status: 'DELIVERED'
          }
        })
      } else {
        // Create new history record now that the call is finalized
        createdOrUpdatedMsg = await prisma.chatMessage.create({
          data: {
            sender_id: call.caller_id || null,
            sender_name: call.caller_name,
            sender_role: call.caller_role || 'Staff',
            sender_dept: call.caller_dept || null,
            target_dept: call.receiver_role || call.caller_dept || 'ALL',
            recipient_id: call.receiver_id,
            recipient_name: call.receiver_name,
            recipient_role: call.receiver_role,
            conversation_id: call.conversation_id,
            msg_type: isVideo ? 'VIDEO_CALL' : 'CALL',
            message: summaryText,
            call_id: call.id,
            status: 'DELIVERED',
            is_read: false
          }
        })
      }
    }

    // Broadcast call status change to both caller and recipient
    try {
      const { publishRealtimeEvent } = require('@/lib/realtimeServerBus')
      // Send to caller
      publishRealtimeEvent({
        type: 'HMS_CALL_STATUS_CHANGED',
        targetUserId: call.caller_id,
        conversationId: call.conversation_id,
        payload: {
          call_id: call.id,
          status: nextStatus,
          call: updatedCall,
          duration_seconds: updatedCall.duration_seconds
        }
      })

      // Send to recipient
      if (call.receiver_id) {
        publishRealtimeEvent({
          type: 'HMS_CALL_STATUS_CHANGED',
          targetUserId: call.receiver_id,
          conversationId: call.conversation_id,
          payload: {
            call_id: call.id,
            status: nextStatus,
            call: updatedCall,
            duration_seconds: updatedCall.duration_seconds
          }
        })
      }

      // If a chat timeline message was created, broadcast it so chat transcript shows it
      if (createdOrUpdatedMsg) {
        publishRealtimeEvent({
          type: 'HMS_MESSAGE_SENT',
          conversationId: call.conversation_id,
          payload: {
            message: createdOrUpdatedMsg,
            conversation_id: call.conversation_id,
            sender_id: createdOrUpdatedMsg.sender_id,
            sender_name: createdOrUpdatedMsg.sender_name,
            recipient_id: createdOrUpdatedMsg.recipient_id,
            msg_type: createdOrUpdatedMsg.msg_type
          }
        })
      }
    } catch (e) {
      console.warn('Realtime status broadcast warning:', e)
    }

    return NextResponse.json({
      success: true,
      call: updatedCall
    })
  } catch (err: any) {
    console.error('Update call status error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
