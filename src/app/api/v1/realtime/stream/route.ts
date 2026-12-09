import { NextRequest } from 'next/server'
import { registerSubscriber, removeSubscriber } from '@/lib/realtimeServerBus'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const userIdStr = searchParams.get('userId') || searchParams.get('user_id')
  const dept = searchParams.get('dept') || searchParams.get('department') || ''
  const role = searchParams.get('role') || ''

  if (!userIdStr) {
    return new Response('userId query parameter is required', { status: 400 })
  }

  const userId = parseInt(userIdStr, 10)
  if (isNaN(userId)) {
    return new Response('Invalid userId', { status: 400 })
  }

  const subId = `${userId}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
  const encoder = new TextEncoder()

  let keepAliveTimer: NodeJS.Timeout | null = null

  const stream = new ReadableStream({
    start(controller) {
      // Register with server bus
      registerSubscriber({
        id: subId,
        userId,
        dept,
        role,
        controller
      })

      // Send initial connection event
      controller.enqueue(encoder.encode(`event: connected\ndata: ${JSON.stringify({ status: 'connected', subId, timestamp: Date.now() })}\n\n`))

      // Keepalive ping every 15 seconds
      keepAliveTimer = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`))
        } catch {
          if (keepAliveTimer) clearInterval(keepAliveTimer)
          removeSubscriber(subId)
        }
      }, 15000)
    },
    cancel() {
      if (keepAliveTimer) clearInterval(keepAliveTimer)
      removeSubscriber(subId)
    }
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    }
  })
}
