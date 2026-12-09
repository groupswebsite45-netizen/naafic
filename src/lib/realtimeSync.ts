'use client'

import { useEffect, useRef, useCallback, useState } from 'react'
import { getTabUser } from '@/lib/tabAuthStorage'

export const HMS_EVENTS = {
  QUEUE_UPDATED: 'HMS_QUEUE_UPDATED',
  PATIENT_CALLED: 'HMS_PATIENT_CALLED',
  PATIENT_REGISTERED: 'HMS_PATIENT_REGISTERED',
  APPOINTMENT_UPDATED: 'HMS_APPOINTMENT_UPDATED',
  PAYMENT_UPDATED: 'HMS_PAYMENT_UPDATED',
  MESSAGE_SENT: 'HMS_MESSAGE_SENT',
  ADMISSION_UPDATED: 'HMS_ADMISSION_UPDATED',
  WARD_UPDATED: 'HMS_WARD_UPDATED',
  LAB_UPDATED: 'HMS_LAB_UPDATED',
  RADIOLOGY_UPDATED: 'HMS_RADIOLOGY_UPDATED',
  PRESCRIPTION_UPDATED: 'HMS_PRESCRIPTION_UPDATED',
  DIRECT_ALERT: 'HMS_DIRECT_ALERT'
} as const

export type HMSEventType = typeof HMS_EVENTS[keyof typeof HMS_EVENTS]

export interface RealtimePayload {
  type: HMSEventType | string
  sender?: string
  senderRole?: string
  senderDept?: string
  targetDept?: string
  patientId?: string
  patientName?: string
  tokenNo?: string
  token?: string
  queueId?: number | string
  doctorId?: number | string
  room?: string
  doctor?: string
  doctorName?: string
  message?: string
  data?: any
  timestamp: number
  [key: string]: any
}

export type RealtimeEventInput = {
  type: HMSEventType | string
  sender?: string
  senderRole?: string
  senderDept?: string
  targetDept?: string
  patientId?: any
  patientName?: string | null
  tokenNo?: string | null
  token?: string | null
  queueId?: number | string | null
  doctorId?: number | string | null
  room?: string | null
  doctor?: string | null
  doctorName?: string | null
  message?: string | null
  data?: any
  [key: string]: any
}

const CHANNEL_NAME = 'naafic_hms_realtime_bus'
const STORAGE_KEY = 'naafic_hms_last_event'

// Web Audio API Chime generator
let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
    if (AudioContextClass) {
      audioCtx = new AudioContextClass()
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

export function playRealtimeSound(soundType: 'call' | 'message' | 'urgent' | 'success' | 'ping' = 'message') {
  try {
    if (typeof window !== 'undefined') {
      if (soundType === 'call' && localStorage.getItem('hms_ringtone_enabled') === 'false') return
      if (soundType === 'message' && localStorage.getItem('hms_message_sounds_enabled') === 'false') return
      if (soundType === 'urgent' && localStorage.getItem('hms_emergency_sound_enabled') === 'false') return
    }

    const ctx = getAudioContext()
    if (!ctx) return

    const now = ctx.currentTime

    if (soundType === 'call') {
      // Two-tone Hospital call chime (Ding-Dong: High F5 -> C5)
      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      const gain1 = ctx.createGain()
      const gain2 = ctx.createGain()

      osc1.type = 'sine'
      osc1.frequency.setValueAtTime(698.46, now) // F5
      gain1.gain.setValueAtTime(0.25, now)
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.6)
      osc1.connect(gain1)
      gain1.connect(ctx.destination)
      osc1.start(now)
      osc1.stop(now + 0.6)

      osc2.type = 'sine'
      osc2.frequency.setValueAtTime(523.25, now + 0.35) // C5
      gain2.gain.setValueAtTime(0.3, now + 0.35)
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.2)
      osc2.connect(gain2)
      gain2.connect(ctx.destination)
      osc2.start(now + 0.35)
      osc2.stop(now + 1.2)
    } else if (soundType === 'urgent') {
      // Triple urgent alert beep
      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'square'
        osc.frequency.setValueAtTime(880, now + i * 0.15) // A5
        gain.gain.setValueAtTime(0.15, now + i * 0.15)
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.15 + 0.1)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(now + i * 0.15)
        osc.stop(now + i * 0.15 + 0.1)
      }
    } else if (soundType === 'success') {
      // Bright major chord (C5 -> E5 -> G5)
      const notes = [523.25, 659.25, 783.99]
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(freq, now + i * 0.08)
        gain.gain.setValueAtTime(0.2, now + i * 0.08)
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.4)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(now + i * 0.08)
        osc.stop(now + i * 0.08 + 0.4)
      })
    } else {
      // Subtle gentle message bubble pop / ding
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(587.33, now) // D5
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.15) // A5
      gain.gain.setValueAtTime(0.2, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.35)
    }
  } catch (err) {
    // Audio autoplay restrictions or context blocked, fail gracefully
  }
}

// Global broadcast function
export function broadcastRealtimeEvent(payload: RealtimeEventInput) {
  const fullPayload: RealtimePayload = {
    ...payload,
    timestamp: Date.now()
  }

  // 1. BroadcastChannel for active tabs
  try {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      const channel = new BroadcastChannel(CHANNEL_NAME)
      channel.postMessage(fullPayload)
      channel.close()
    }
  } catch (err) {
    console.warn('BroadcastChannel error:', err)
  }

  // 2. Storage event fallback for cross-tab communication
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fullPayload))
    }
  } catch (err) {
    console.warn('LocalStorage broadcast error:', err)
  }

  // 3. CustomEvent on current window
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('hms:realtime', { detail: fullPayload }))
    }
  } catch (err) {}

  // 4. Server-Side Push to other browsers/devices across network
  try {
    if (typeof window !== 'undefined') {
      fetch('/api/v1/realtime/emit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: fullPayload.type,
          targetUserId: fullPayload.targetUserId || fullPayload.recipient_id || fullPayload.data?.recipient_id || fullPayload.data?.targetUserId,
          targetDept: fullPayload.targetDept || fullPayload.data?.targetDept,
          conversationId: fullPayload.conversation_id || fullPayload.data?.conversation_id,
          payload: fullPayload
        })
      }).catch(() => {})
    }
  } catch (err) {}
}

// Singleton SSE Manager to guarantee ONLY 1 EventSource per tab across all components
class SSEManager {
  private static instance: SSEManager | null = null
  private eventSource: EventSource | null = null
  private listeners = new Set<(payload: RealtimePayload) => void>()
  private connectTimer: NodeJS.Timeout | null = null
  private refCount = 0

  static getInstance(): SSEManager {
    if (!SSEManager.instance) {
      SSEManager.instance = new SSEManager()
    }
    return SSEManager.instance
  }

  subscribe(listener: (payload: RealtimePayload) => void): () => void {
    this.listeners.add(listener)
    this.refCount++
    if (this.refCount === 1) {
      this.scheduleConnect()
    }
    return () => {
      this.listeners.delete(listener)
      this.refCount = Math.max(0, this.refCount - 1)
      if (this.refCount === 0) {
        this.disconnect()
      }
    }
  }

  private scheduleConnect() {
    if (typeof window === 'undefined' || !('EventSource' in window)) return
    if (this.connectTimer) clearTimeout(this.connectTimer)
    // Defer SSE connection by 2500ms after mount to let page finish loading initial assets and API requests
    // cleanly without keeping the browser tab loading spinner active.
    this.connectTimer = setTimeout(() => {
      this.connect()
    }, 2500)
  }

  private connect() {
    if (typeof window === 'undefined' || !('EventSource' in window)) return
    if (this.eventSource) return

    try {
      const tabUser = getTabUser()
      const authUserStr = !tabUser ? (localStorage.getItem('auth_user') || localStorage.getItem('user')) : null
      let currentUId: number | null = null
      let currentUDept = ''
      let currentURole = ''
      if (tabUser) {
        currentUId = tabUser.id ? Number(tabUser.id) : null
        currentUDept = tabUser.department || ''
        currentURole = tabUser.role || ''
      } else if (authUserStr) {
        try {
          const parsed = JSON.parse(authUserStr)
          currentUId = parsed.id ? Number(parsed.id) : null
          currentUDept = parsed.department || ''
          currentURole = parsed.role || ''
        } catch {}
      }

      if (!currentUId) return

      const streamUrl = `/api/v1/realtime/stream?userId=${currentUId}&dept=${encodeURIComponent(currentUDept)}&role=${encodeURIComponent(currentURole)}`
      const es = new EventSource(streamUrl)
      this.eventSource = es

      es.addEventListener('hms_event', (e: MessageEvent) => {
        try {
          const payload = JSON.parse(e.data) as RealtimePayload
          if (payload) {
            this.listeners.forEach(fn => {
              try { fn(payload) } catch {}
            })
            window.dispatchEvent(new CustomEvent('hms:realtime', { detail: payload }))
          }
        } catch {}
      })

      es.onerror = () => {
        this.disconnect()
      }
    } catch (e) {
      console.warn('SSE EventSource setup error:', e)
    }
  }

  disconnect() {
    if (this.connectTimer) {
      clearTimeout(this.connectTimer)
      this.connectTimer = null
    }
    if (this.eventSource) {
      try {
        this.eventSource.close()
      } catch {}
      this.eventSource = null
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    SSEManager.getInstance().disconnect()
  })
}

/**
 * High-performance React hook for Sub-1-Second Synchronization
 * Combines BroadcastChannel & Storage event dispatching with a gentle background fallback
 */
export function useRealtimeSync({
  onRefresh,
  onEvent,
  intervalMs = 45000,
  enabled = true
}: {
  onRefresh?: () => Promise<void> | void
  onEvent?: (event: RealtimePayload) => void
  intervalMs?: number
  enabled?: boolean
}) {
  const [isLiveConnected, setIsLiveConnected] = useState(true)
  const [lastSyncTime, setLastSyncTime] = useState<Date>(new Date())
  const [syncPulse, setSyncPulse] = useState(0)

  const onRefreshRef = useRef(onRefresh)
  const onEventRef = useRef(onEvent)
  const isRefreshingRef = useRef(false)
  const lastRefreshTimeRef = useRef(0)

  useEffect(() => {
    onRefreshRef.current = onRefresh
  }, [onRefresh])

  useEffect(() => {
    onEventRef.current = onEvent
  }, [onEvent])

  const triggerRefresh = useCallback(async () => {
    const now = Date.now()
    if (!onRefreshRef.current || isRefreshingRef.current) return
    // Debounce triggers within 3 seconds to avoid duplicate burst storms from multiple channels
    if (now - lastRefreshTimeRef.current < 3000) return
    // Skip polling if document is hidden/minimized to conserve server resources
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return

    lastRefreshTimeRef.current = now
    isRefreshingRef.current = true
    try {
      await onRefreshRef.current()
      setLastSyncTime(new Date())
      setSyncPulse(p => (p + 1) % 1000)
    } catch (err) {
      console.warn('Background sync refresh error:', err)
    } finally {
      isRefreshingRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return

    // 1. Setup BroadcastChannel listener for 0ms instantaneous updates across tabs
    let channel: BroadcastChannel | null = null
    if ('BroadcastChannel' in window) {
      try {
        channel = new BroadcastChannel(CHANNEL_NAME)
        channel.onmessage = (msgEvent) => {
          const payload = msgEvent.data as RealtimePayload
          if (payload) {
            onEventRef.current?.(payload)
            triggerRefresh()
          }
        }
      } catch (e) {
        console.warn('BroadcastChannel init error:', e)
      }
    }

    // 2. Setup storage event listener for cross-window fallback
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const payload = JSON.parse(e.newValue) as RealtimePayload
          onEventRef.current?.(payload)
          triggerRefresh()
        } catch (err) {}
      }
    }
    window.addEventListener('storage', handleStorage)

    // 3. Setup CustomEvent listener on window
    const handleCustomEvent = (e: Event) => {
      const customEvent = e as CustomEvent<RealtimePayload>
      if (customEvent.detail) {
        onEventRef.current?.(customEvent.detail)
      }
    }
    window.addEventListener('hms:realtime', handleCustomEvent)

    // 4. Subscribe to Singleton SSE Manager for cross-device updates (1 connection per tab)
    const unsubscribeSSE = SSEManager.getInstance().subscribe((payload) => {
      onEventRef.current?.(payload)
      triggerRefresh()
    })

    // 5. Background fallback heartbeat interval (runs only when active & tab is visible)
    const effectiveInterval = Math.max(10000, intervalMs)
    const intervalTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        triggerRefresh()
      }
    }, effectiveInterval)

    // 6. Instantly refresh when user tabs back into the window
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerRefresh()
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    setIsLiveConnected(true)

    return () => {
      if (channel) {
        channel.close()
      }
      unsubscribeSSE()
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener('hms:realtime', handleCustomEvent)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      clearInterval(intervalTimer)
    }
  }, [enabled, intervalMs, triggerRefresh])

  return {
    isLiveConnected,
    lastSyncTime,
    syncPulse,
    broadcast: broadcastRealtimeEvent
  }
}
