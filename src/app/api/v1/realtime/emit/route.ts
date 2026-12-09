export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import { publishRealtimeEvent } from '@/lib/realtimeServerBus'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { type, targetUserId, targetDept, conversationId, payload = {} } = body

    if (!type) {
      return NextResponse.json({ detail: 'Event type is required' }, { status: 400 })
    }

    publishRealtimeEvent({
      type,
      targetUserId: targetUserId ? parseInt(String(targetUserId), 10) : null,
      targetDept,
      conversationId,
      payload
    })

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
