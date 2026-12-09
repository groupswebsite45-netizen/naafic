'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/lib/auth-context'
import { useRealtimeSync, HMS_EVENTS } from '@/lib/realtimeSync'

// Shared in-memory cache across mounted components
let cachedUnreadCount = 0
let lastFetchTime = 0
const listeners = new Set<(count: number) => void>()

function updateCount(count: number) {
  cachedUnreadCount = count
  lastFetchTime = Date.now()
  listeners.forEach(fn => fn(count))
}

export function useUnreadMessagesCount() {
  const { user } = useAuth()
  const [unreadCount, setUnreadCount] = useState<number>(cachedUnreadCount)

  useEffect(() => {
    listeners.add(setUnreadCount)
    return () => {
      listeners.delete(setUnreadCount)
    }
  }, [])

  const fetchCount = async () => {
    try {
      const params = new URLSearchParams()
      if (user?.id) params.set('user_id', String(user.id))
      if (user?.role) params.set('user_role', user.role)
      if (user?.department) params.set('user_dept', user.department)

      const res = await fetch(`/api/v1/messages/unread-count?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        if (typeof data.totalUnread === 'number') {
          updateCount(data.totalUnread)
        }
      }
    } catch (e) {
      // silent
    }
  }

  useEffect(() => {
    // Only fetch if stale (> 5 seconds old) or not fetched yet
    if (Date.now() - lastFetchTime > 5000) {
      fetchCount()
    }
  }, [user?.id])

  useRealtimeSync({
    intervalMs: 20000,
    onRefresh: fetchCount,
    onEvent: (event) => {
      if (event.type === HMS_EVENTS.MESSAGE_SENT) {
        fetchCount()
      }
    }
  })

  return unreadCount
}

export default useUnreadMessagesCount
