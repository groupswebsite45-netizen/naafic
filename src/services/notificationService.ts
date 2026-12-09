import { getTabToken } from '@/lib/tabAuthStorage'

export interface HospitalNotification {
  id: number
  title: string
  message: string
  type: string
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL'
  category?: 'ALERT' | 'NOTIFICATION'
  recipientRole?: string | null
  recipientEmail?: string | null
  relatedEntity?: string | null
  relatedEntityId?: string | null
  patientId?: string | null
  isRead: boolean
  createdAt: string
  targetRoute: string
}

export interface NotificationResponse {
  notifications: HospitalNotification[]
  unreadCount: number
  totalCount: number
  alertCount?: number
  notificationCount?: number
}

class NotificationService {
  private getAuthHeaders(): HeadersInit {
    const token = typeof window !== 'undefined' ? getTabToken() : null
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  }

  async getNotifications(
    filter: 'ALL' | 'UNREAD' | 'READ' = 'ALL',
    type: string = 'ALL',
    limit: number = 60,
    portalRole?: string,
    category: 'ALL' | 'ALERT' | 'NOTIFICATION' = 'ALL'
  ): Promise<NotificationResponse> {
    try {
      const params: Record<string, string> = {
        filter,
        type,
        limit: String(limit)
      }
      if (portalRole && portalRole !== 'ALL') {
        params.portalRole = portalRole
      }
      if (category && category !== 'ALL') {
        params.category = category
      }
      const query = new URLSearchParams(params)

      const res = await fetch(`/api/v1/notifications?${query.toString()}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        cache: 'no-store'
      })

      if (!res.ok) {
        throw new Error(`Failed to fetch notifications: ${res.statusText}`)
      }

      return await res.json()
    } catch (err) {
      console.warn('NotificationService.getNotifications error:', err)
      return { notifications: [], unreadCount: 0, totalCount: 0, alertCount: 0, notificationCount: 0 }
    }
  }

  async markAsRead(id: number): Promise<boolean> {
    try {
      const res = await fetch('/api/v1/notifications', {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ id })
      })
      return res.ok
    } catch (err) {
      console.warn('NotificationService.markAsRead error:', err)
      return false
    }
  }

  async markAllAsRead(portalRole?: string): Promise<boolean> {
    try {
      const res = await fetch('/api/v1/notifications', {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ markAllAsRead: true, portalRole })
      })
      return res.ok
    } catch (err) {
      console.warn('NotificationService.markAllAsRead error:', err)
      return false
    }
  }

  async deleteNotification(id: number): Promise<boolean> {
    try {
      const res = await fetch(`/api/v1/notifications?id=${id}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })
      return res.ok
    } catch (err) {
      console.warn('NotificationService.deleteNotification error:', err)
      return false
    }
  }

  async clearAllNotifications(options?: { clearReadOnly?: boolean; category?: 'ALERT' | 'NOTIFICATION' }): Promise<boolean> {
    try {
      const params = new URLSearchParams()
      if (options?.clearReadOnly) {
        params.set('clearRead', 'true')
      } else {
        params.set('clearAll', 'true')
      }
      if (options?.category) {
        params.set('category', options.category)
      }

      const res = await fetch(`/api/v1/notifications?${params.toString()}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })
      return res.ok
    } catch (err) {
      console.warn('NotificationService.clearAllNotifications error:', err)
      return false
    }
  }

  async createNotification(payload: {
    title: string
    message: string
    type?: string
    priority?: string
    recipient_role?: string
    recipient_email?: string
    related_entity?: string
    related_entity_id?: string
    patient_id?: string
  }): Promise<HospitalNotification | null> {
    try {
      const res = await fetch('/api/v1/notifications', {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(payload)
      })
      if (!res.ok) return null
      const data = await res.json()
      return data.notification || null
    } catch (err) {
      console.warn('NotificationService.createNotification error:', err)
      return null
    }
  }
}

export const notificationService = new NotificationService()
export default notificationService
