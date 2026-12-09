import api from './api'

export interface ChatMessageType {
  id: number
  sender_id?: number | null
  sender_name: string
  sender_role: string
  sender_dept?: string | null
  target_dept: string
  recipient_id?: number | null
  recipient_name?: string | null
  recipient_role?: string | null
  conversation_id?: string | null
  msg_type?: 'DIRECT' | 'DEPARTMENT' | 'ANNOUNCEMENT' | 'IMAGE' | 'VIDEO' | 'VOICE' | 'FILE' | 'CALL' | 'VIDEO_CALL' | string
  patient_id?: string | null
  patient_name?: string | null
  message: string
  is_urgent?: boolean
  status?: 'SENT' | 'DELIVERED' | 'READ' | string
  is_read?: boolean
  read_at?: string | null
  attachment_url?: string | null
  attachment_name?: string | null
  attachment_type?: string | null
  attachment_size?: string | null
  deleted_for_everyone?: boolean
  deleted_by_users?: string | null
  is_forwarded?: boolean
  is_edited?: boolean
  edited_at?: string | null
  reply_to_id?: number | null
  reply_to_snippet?: string | null
  reply_to_sender?: string | null
  reactions_json?: string | null
  call_id?: number | null
  delivered_at?: string | null
  created_at: string
}

export interface ConversationSummary {
  conversation_id: string
  type: 'DIRECT' | 'DEPARTMENT' | 'ANNOUNCEMENT' | string
  name: string
  role?: string
  department?: string
  lastMessage: string
  lastMessageType?: 'TEXT' | 'IMAGE' | 'VOICE' | 'VIDEO' | 'FILE' | 'CALL' | 'VIDEO_CALL' | 'DELETED' | string
  lastMessageAt: string
  unreadCount: number
  otherUserId?: number
  otherUserName?: string
  otherUserRole?: string
  isUrgent?: boolean
  lastMessageSentByMe?: boolean
  lastMessageRead?: boolean
  lastMessageStatus?: string
  isPinned?: boolean
  isArchived?: boolean
  isMuted?: boolean
}

export interface CallLogType {
  id: string | number
  conversation_id: string
  caller_id: number
  caller_name: string
  caller_role?: string | null
  caller_dept?: string | null
  receiver_id?: number | null
  receiver_name?: string | null
  receiver_role?: string | null
  call_type: 'VOICE' | 'VIDEO'
  status: 'CALLING' | 'RINGING' | 'ACCEPTED' | 'CONNECTED' | 'DECLINED' | 'MISSED' | 'ENDED' | 'CANCELLED' | 'FAILED' | string
  started_at?: string
  connected_at?: string | null
  ended_at?: string | null
  duration_seconds?: number
  offer_sdp?: string | null
  answer_sdp?: string | null
  ice_candidates?: string | null
}

export const chatService = {
  // Fetch active conversations and unread counts for current user
  async getConversations(params?: { user_id?: number | string; user_role?: string; user_dept?: string; user_name?: string }) {
    const response = await api.get('/messages/conversations', { params })
    return response.data as {
      conversations: ConversationSummary[]
      totalUnread: number
      unreadDirect?: number
      unreadDepartments?: number
      unreadGroups?: number
      unreadAnnouncements?: number
    }
  },

  // Fetch messages in a conversation or department
  async getMessages(params?: {
    conversation_id?: string
    user_id?: number | string
    user_role?: string
    user_dept?: string
    target_dept?: string
    sender_dept?: string
    limit?: number
  }) {
    const response = await api.get('/messages', { params })
    return response.data as ChatMessageType[]
  },

  // Send a new message (direct, department, announcement, media, or call notification)
  async sendMessage(data: {
    sender_id?: number | null
    sender_name?: string
    sender_role?: string
    sender_dept?: string
    target_dept?: string
    recipient_id?: number | null
    recipient_name?: string | null
    recipient_role?: string | null
    conversation_id?: string | null
    msg_type?: string
    patient_id?: string
    patient_name?: string
    message: string
    is_urgent?: boolean
    is_forwarded?: boolean
    attachment_url?: string | null
    attachment_name?: string | null
    attachment_type?: string | null
    attachment_size?: string | null
    reply_to_id?: number | null
    reply_to_snippet?: string | null
    reply_to_sender?: string | null
    call_id?: number | null
  }) {
    const response = await api.post('/messages', data)
    return response.data as ChatMessageType
  },

  // Edit sent text message (strictly enforced within 15 minutes by backend)
  async editMessage(id: number | string, message: string, user_id?: number | string, user_role?: string) {
    const response = await api.put(`/messages/${id}`, {
      message,
      user_id,
      user_role
    })
    return response.data as { success: boolean; message: string; data: ChatMessageType }
  },

  // Mark all messages in a conversation as read
  async markConversationAsRead(conversation_id: string, user_id?: number | string, user_role?: string, user_dept?: string) {
    const response = await api.post('/messages/read', { conversation_id, user_id, user_role, user_dept })
    return response.data
  },

  // Delete message (delete_for_me or delete_for_everyone)
  async deleteMessage(
    id: number | string,
    action: 'delete_for_me' | 'delete_for_everyone' = 'delete_for_everyone',
    user_id?: number | string,
    user_role?: string
  ) {
    const response = await api.delete(`/messages/${id}`, {
      data: { action, user_id, user_role },
      params: { action, user_id, user_role }
    })
    return response.data
  },

  // Toggle emoji reaction (👍, ❤️, 😂, 😮, 😢, 🙏)
  async toggleReaction(message_id: number, user_id: number | string, user_name: string, emoji: string) {
    const response = await api.post('/messages/reactions', { message_id, user_id, user_name, emoji })
    return response.data as { success: boolean; reactions: Record<string, string[]> }
  },

  // Set conversation preferences (pin, archive, mute)
  async setPreference(conversation_id: string, user_id: number | string, preference: { is_pinned?: boolean; is_archived?: boolean; is_muted?: boolean; mute_until?: string | null; draft_text?: string | null }) {
    const response = await api.post('/messages/preferences', { conversation_id, user_id, ...preference })
    return response.data
  },

  // User presence heartbeat & check
  async sendPresenceHeartbeat(user_id: number | string) {
    const response = await api.post('/users/presence', { user_id })
    return response.data
  },

  async getPresence(user_ids?: string[]) {
    const response = await api.get('/users/presence', {
      params: { user_ids: user_ids?.join(',') }
    })
    return response.data as { presence: Record<string, { is_online: boolean; last_seen: string | null }> }
  },

  // CALL MANAGEMENT
  async startCall(data: {
    conversation_id: string
    caller_id: number | string
    caller_name: string
    caller_role?: string
    caller_dept?: string
    receiver_id?: number | string | null
    receiver_name: string
    receiver_role?: string
    call_type: 'VOICE' | 'VIDEO'
    offer_sdp?: string
  }) {
    const response = await api.post('/calls', data)
    return response.data as { success: boolean; call: CallLogType }
  },

  async getCall(call_id: number | string) {
    const response = await api.get('/calls', { params: { call_id } })
    return response.data as { success: boolean; call: CallLogType }
  },

  async getActiveCallForUser(user_id: number | string, user_dept?: string, user_role?: string) {
    const response = await api.get('/calls', { params: { user_id, user_dept, user_role, status: 'active' } })
    return response.data as { success: boolean; call: CallLogType | null }
  },

  async sendCallSignal(call_id: number | string, data: { offer_sdp?: string; answer_sdp?: string; ice_candidate?: any; sender_id?: number | string }) {
    const response = await api.post(`/calls/${call_id}/signal`, data)
    return response.data
  },

  async getCallSignals(call_id: number | string) {
    const response = await api.get(`/calls/${call_id}/signal`)
    return response.data as {
      offer_sdp: string | null
      answer_sdp: string | null
      ice_candidates: any[]
      status: string
    }
  },

  async updateCallStatus(call_id: number | string, status: string, duration_seconds?: number) {
    const response = await api.post(`/calls/${call_id}/status`, { status, duration_seconds })
    return response.data as { success: boolean; call: CallLogType }
  },

  // Groups & Global Directory Search
  async createGroup(data: {
    name: string
    description?: string
    avatar_url?: string
    created_by: number
    creator_name: string
    creator_role?: string
    creator_dept?: string
    members: Array<{ id: number; name: string; role?: string; dept?: string }>
  }) {
    const response = await api.post('/messages/groups', data)
    return response.data as { success: boolean; group: any }
  },

  async getGroups(userId: number | string) {
    const response = await api.get('/messages/groups', { params: { userId } })
    return response.data as { success: boolean; groups: any[] }
  },

  async searchDirectory(query: string, userId?: number | string) {
    const response = await api.get('/messages/search', { params: { query, userId } })
    return response.data as {
      success: boolean
      users: Array<{ id: number; full_name: string; email: string; role: string; department?: string; avatar_url?: string }>
      departments: Array<{ slug: string; name: string; deptName: string; label: string }>
    }
  },

  async getDepartmentMembers(params: {
    department?: string
    slug?: string
    conversation_id?: string
    viewer_dept?: string
    viewer_role?: string
  }) {
    const response = await api.get('/messages/department-members', { params })
    return response.data as {
      success: boolean
      department: string
      deptName: string
      slug: string
      count: number
      members: Array<{
        id: number
        full_name: string
        email: string
        role: string
        department?: string
        avatar_url?: string
        status?: string
        phone?: string
      }>
    }
  }
}

export default chatService
