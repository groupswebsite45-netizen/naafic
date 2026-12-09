export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const callId = params.id
    if (!callId) {
      return NextResponse.json({ detail: 'Call ID is required' }, { status: 400 })
    }

    const call = await prisma.callLog.findUnique({
      where: { id: callId }
    })

    if (!call) {
      return NextResponse.json({ detail: 'Call not found' }, { status: 404 })
    }

    let candidates: any[] = []
    if (call.ice_candidates) {
      try {
        candidates = JSON.parse(call.ice_candidates)
      } catch {}
    }

    const callData = {
      id: call.id,
      status: call.status,
      call_type: call.call_type,
      offer_sdp: call.offer_sdp,
      answer_sdp: call.answer_sdp,
      ice_candidates: candidates,
      connected_at: call.connected_at,
      ended_at: call.ended_at,
      duration_seconds: call.duration_seconds
    }

    return NextResponse.json({
      success: true,
      ...callData,
      call: callData
    })
  } catch (err: any) {
    console.error('Fetch call signal error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const callId = params.id
    const body = await req.json()
    const { type, sdp, candidate, sender_id, offer_sdp, answer_sdp, ice_candidate } = body

    const call = await prisma.callLog.findUnique({
      where: { id: callId }
    })

    if (!call) {
      return NextResponse.json({ detail: 'Call not found' }, { status: 404 })
    }

    const updateData: any = {}

    const incomingOffer = offer_sdp || (type === 'offer' ? sdp : null)
    const incomingAnswer = answer_sdp || (type === 'answer' ? sdp : null)
    const incomingCand = ice_candidate || candidate

    if (incomingOffer) {
      updateData.offer_sdp = incomingOffer
      if (call.status === 'CALLING') {
        updateData.status = 'RINGING'
      }
    }
    if (incomingAnswer) {
      updateData.answer_sdp = incomingAnswer
      updateData.status = 'CONNECTED'
    }
    if (incomingCand) {
      let existingCandidates: any[] = []
      if (call.ice_candidates) {
        try {
          existingCandidates = JSON.parse(call.ice_candidates)
        } catch {}
      }
      existingCandidates.push({
        sender_id: sender_id || null,
        candidate: incomingCand,
        timestamp: Date.now()
      })
      if (existingCandidates.length > 50) {
        existingCandidates = existingCandidates.slice(-50)
      }
      updateData.ice_candidates = JSON.stringify(existingCandidates)
    }

    const updated = await prisma.callLog.update({
      where: { id: callId },
      data: updateData
    })

    // Broadcast signal event to the other party immediately
    try {
      const { publishRealtimeEvent } = require('@/lib/realtimeServerBus')
      const targetUserId = (sender_id && Number(sender_id) === call.caller_id)
        ? call.receiver_id
        : (sender_id && Number(sender_id) === call.receiver_id)
        ? call.caller_id
        : null

      publishRealtimeEvent({
        type: 'HMS_CALL_SIGNAL',
        targetUserId,
        conversationId: call.conversation_id,
        payload: {
          call_id: callId,
          type: type || (incomingOffer ? 'offer' : incomingAnswer ? 'answer' : 'candidate'),
          sdp: incomingOffer || incomingAnswer || sdp,
          candidate: incomingCand,
          offer_sdp: incomingOffer,
          answer_sdp: incomingAnswer,
          ice_candidate: incomingCand,
          status: updated.status,
          sender_id
        }
      })
    } catch (e) {
      console.warn('Realtime signal publish warning:', e)
    }

    return NextResponse.json({
      success: true,
      status: updated.status
    })
  } catch (err: any) {
    console.error('Update call signal error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
