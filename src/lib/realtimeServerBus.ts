// Server-side Real-time In-Memory Event Bus for Multi-Browser SSE Push
// Handles instantaneous message alerts, read receipts, and WebRTC call signaling across distinct devices.

type SSEController = ReadableStreamDefaultController<Uint8Array>

interface Subscriber {
  id: string
  userId: number
  dept?: string
  role?: string
  controller: SSEController
}

const globalForBus = globalThis as unknown as {
  hmsSubscribers?: Map<string, Subscriber>
}

const subscribers = globalForBus.hmsSubscribers || new Map<string, Subscriber>()
if (process.env.NODE_ENV !== 'production') {
  globalForBus.hmsSubscribers = subscribers
}

export function registerSubscriber(sub: Subscriber) {
  subscribers.set(sub.id, sub)
}

export function removeSubscriber(id: string) {
  subscribers.delete(id)
}

const encoder = new TextEncoder()

export function publishRealtimeEvent(event: {
  type: string
  targetUserId?: number | null
  targetDept?: string | null
  conversationId?: string | null
  payload: any
}) {
  const dataString = `event: hms_event\ndata: ${JSON.stringify({
    type: event.type,
    targetUserId: event.targetUserId,
    targetDept: event.targetDept,
    conversationId: event.conversationId,
    timestamp: Date.now(),
    ...event.payload
  })}\n\n`
  const encoded = encoder.encode(dataString)

  subscribers.forEach((sub, id) => {
    try {
      // Direct recipient matching
      let shouldSend = false

      if (event.targetUserId && sub.userId === event.targetUserId) {
        shouldSend = true
      } else if (!event.targetUserId && !event.targetDept) {
        // Global broadcast
        shouldSend = true
      } else if (event.targetDept) {
        const normTarget = event.targetDept.toLowerCase()
        const normSubDept = (sub.dept || '').toLowerCase()
        if (normTarget === 'all' || normSubDept.includes(normTarget) || normTarget.includes(normSubDept)) {
          shouldSend = true
        }
      }

      if (shouldSend) {
        sub.controller.enqueue(encoded)
      }
    } catch (err) {
      // Controller closed or broken, cleanup
      subscribers.delete(id)
    }
  })
}

export function getActiveSubscriberCount(): number {
  return subscribers.size
}
