export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { normalizeDept, getDeptSlug, STANDARD_DEPARTMENTS } from '@/lib/deptUtils'

function getDeptDisplayName(slug: string): string {
  const found = STANDARD_DEPARTMENTS.find(d => d.slug === slug.toLowerCase())
  if (found) return found.deptName
  return slug.charAt(0).toUpperCase() + slug.slice(1)
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const userIdStr = searchParams.get('user_id') || searchParams.get('userId')
    const userRole = (searchParams.get('user_role') || searchParams.get('userRole') || '').trim().toUpperCase()
    const userDept = (searchParams.get('user_dept') || searchParams.get('userDept') || '').trim()
    const userName = (searchParams.get('user_name') || searchParams.get('userName') || '').trim().toLowerCase()

    const userId = userIdStr ? parseInt(userIdStr, 10) : null
    const userSlug = getDeptSlug(userDept, userRole)
    const isAdmin = userRole === 'ADMIN' || userRole === 'SUPER_ADMIN' || userSlug === 'admin'
    const userDeptNorm = normalizeDept(userDept, userRole)

    // Determine query conditions based on user identity - STRICT PRIVACY:
    // Direct messages are strictly restricted to sender_id == userId OR recipient_id == userId.
    // Inter-department messages are strictly restricted to participating departments.
    const orConditions: any[] = [
      { msg_type: 'ANNOUNCEMENT' },
      { target_dept: 'ALL', msg_type: { not: 'DIRECT' } },
      { target_dept: 'All Staff', msg_type: { not: 'DIRECT' } },
      { conversation_id: 'dept_all_staff' }
    ]

    if (userId) {
      orConditions.push({ sender_id: userId })
      orConditions.push({ recipient_id: userId })
      orConditions.push({ msg_type: 'DIRECT', sender_id: userId })
      orConditions.push({ msg_type: 'DIRECT', recipient_id: userId })
      orConditions.push({ conversation_id: { startsWith: `direct_${userId}_` } })
      orConditions.push({ conversation_id: { endsWith: `_${userId}` } })
    }

    // 1. Fetch user groups where user is creator or listed in members_json
    let userGroups: any[] = []
    if (userId) {
      try {
        if (!prisma.chatGroup) return
        const allGroups = await prisma.chatGroup.findMany({
          orderBy: { created_at: 'desc' }
        })
        userGroups = allGroups.filter(g => {
          if (g.created_by === userId) return true
          try {
            const members = JSON.parse(g.members_json || '[]')
            return members.some((m: any) => (m.id || m) === userId)
          } catch {
            return false
          }
        })
        userGroups.forEach(g => {
          orConditions.push({ conversation_id: g.id })
        })
      } catch (err) {
        console.error('Error fetching chat groups:', err)
      }
    }

    // Only query department messages where the user's own department is sender or target
    if (userDeptNorm || userSlug) {
      orConditions.push({
        msg_type: 'DEPARTMENT',
        OR: [
          { sender_dept: { contains: userDeptNorm } },
          { target_dept: { contains: userDeptNorm } },
          { conversation_id: { contains: userSlug } }
        ]
      })
    }

    // Initialize conversation map with User's Groups (empty channels for non-communicated depts are NOT added)
    const conversationMap: Record<string, {
      conversation_id: string
      type: string
      name: string
      role?: string
      department?: string
      lastMessage: string
      lastMessageType: string
      lastMessageAt: string
      unreadCount: number
      otherUserId?: number
      otherUserName?: string
      otherUserRole?: string
      isUrgent?: boolean
      lastMessageSentByMe?: boolean
      lastMessageRead?: boolean
      lastMessageStatus?: string
    }> = {}

    // User's Groups
    userGroups.forEach(g => {
      let memberCount = 0
      try {
        memberCount = JSON.parse(g.members_json || '[]').length
      } catch {}

      conversationMap[g.id] = {
        conversation_id: g.id,
        type: 'GROUP',
        name: g.name,
        department: `${memberCount} members`,
        role: 'Group',
        lastMessage: g.description || 'Group created',
        lastMessageType: 'TEXT',
        lastMessageAt: g.created_at.toISOString(),
        unreadCount: 0
      }
    })

    // Fetch messages for the user
    const messages = await prisma.chatMessage.findMany({
      where: {
        deleted_for_everyone: false,
        OR: orConditions
      },
      orderBy: { created_at: 'desc' },
      take: 1000
    })

    // Helper to resolve message type & display preview text
    const getMessageTypeAndSnippet = (msg: any): { type: string; snippet: string } => {
      if (msg.deleted_for_everyone) {
        return { type: 'DELETED', snippet: 'This message was deleted' }
      }

      const mType = (msg.msg_type || '').toUpperCase()
      const attType = (msg.attachment_type || '').toLowerCase()
      const attName = msg.attachment_name || ''
      const text = (msg.message || '').trim()

      // 1. Voice Note / Audio
      if (mType === 'VOICE' || attType.startsWith('audio') || text.includes('Voice Note') || text.includes('Voice Message')) {
        const duration = msg.attachment_size ? ` (${msg.attachment_size})` : ''
        return { type: 'VOICE', snippet: `Voice note${duration}` }
      }

      // 2. Image / Photo
      if (mType === 'IMAGE' || attType.startsWith('image') || attName.match(/\.(jpg|jpeg|png|gif|webp|svg)$/i)) {
        return { type: 'IMAGE', snippet: text || (attName ? attName : 'Photo') }
      }

      // 3. Video
      if (mType === 'VIDEO' || attType.startsWith('video') || attName.match(/\.(mp4|mov|webm|avi|mkv)$/i)) {
        return { type: 'VIDEO', snippet: text || (attName ? attName : 'Video') }
      }

      // 4. Voice Call / Video Call
      if (mType === 'CALL' || mType === 'VOICE_CALL' || text.includes('Voice call') || text.includes('voice call')) {
        return { type: 'CALL', snippet: text || 'Voice call' }
      }
      if (mType === 'VIDEO_CALL' || text.includes('Video call') || text.includes('video call')) {
        return { type: 'VIDEO_CALL', snippet: text || 'Video call' }
      }

      // 5. File / Document
      if (mType === 'FILE' || msg.attachment_url || attName) {
        return { type: 'FILE', snippet: attName ? attName : (text ? text : 'Document') }
      }

      // 6. Text
      return { type: 'TEXT', snippet: text || 'No text content' }
    }

    const userPrefs = (userId && prisma.conversationPreference)
      ? await prisma.conversationPreference.findMany({
          where: { user_id: userId }
        })
      : []
    const prefMap = new Map<string, any>()
    userPrefs.forEach(p => prefMap.set(p.conversation_id, p))

    let totalUnreadCount = 0
    let unreadDirectCount = 0
    let unreadDepartmentsCount = 0
    let unreadGroupsCount = 0
    let unreadAnnouncementsCount = 0

    // Process messages into conversations (ordered DESC by created_at)
    for (const msg of messages) {
      // Filter out messages deleted for current user
      if (userId && msg.deleted_by_users) {
        try {
          const deletedUsers = JSON.parse(msg.deleted_by_users)
          if (Array.isArray(deletedUsers) && deletedUsers.includes(userId)) continue
        } catch {}
      }

      // Strict Privacy enforcement: If direct message, ensure user is sender or recipient
      const isDirectMsg = msg.msg_type === 'DIRECT' || msg.conversation_id?.startsWith('direct_') || msg.recipient_id !== null
      if (isDirectMsg) {
        if (!userId || (msg.sender_id !== userId && msg.recipient_id !== userId)) {
          continue
        }
      }

      let convId = msg.conversation_id
      if (!convId) {
        if (isDirectMsg && msg.sender_id && msg.recipient_id) {
          const minId = Math.min(msg.sender_id, msg.recipient_id)
          const maxId = Math.max(msg.sender_id, msg.recipient_id)
          convId = `direct_${minId}_${maxId}`
        } else if (msg.msg_type === 'ANNOUNCEMENT' || msg.target_dept === 'ALL' || msg.target_dept === 'All Staff') {
          convId = 'dept_all_staff'
        } else {
          const sSlug = getDeptSlug(msg.sender_dept, msg.sender_role)
          const tSlug = getDeptSlug(msg.target_dept)
          if (tSlug === 'all' || msg.target_dept === 'ALL') {
            convId = 'dept_all_staff'
          } else if (sSlug !== tSlug) {
            const pair = [sSlug, tSlug].sort()
            convId = `dept_${pair[0]}_${pair[1]}`
          } else {
            convId = `dept_${tSlug}`
          }
        }
      } else if (convId === 'announcements_hospital' || msg.msg_type === 'ANNOUNCEMENT' || msg.target_dept === 'ALL' || msg.target_dept === 'All Staff') {
        convId = 'dept_all_staff'
      }

      // STRICT PRIVACY CHECK:
      // If it's a group conversation, ensure user is a member
      if (convId.startsWith('group_')) {
        const isMember = userGroups.some(g => g.id === convId)
        if (!isMember) continue
      }

      // If it's a department conversation, non-admin users must be a participant or have personally communicated!
      if (convId.startsWith('dept_') && convId !== 'dept_all_staff') {
        const parts = convId.replace('dept_', '').split('_')
        if (!isAdmin && !parts.includes(userSlug) && msg.sender_id !== userId) {
          continue // Exclude message completely from non-participating departments
        }
      }

      // Determine if this message is OUTGOING (sent by the viewer or viewer's department)
      const msgSenderSlug = getDeptSlug(msg.sender_dept, msg.sender_role)

      let isSentByViewer = false
      if (userId && msg.sender_id === userId) {
        isSentByViewer = true
      } else if (userName && msg.sender_name && msg.sender_name.toLowerCase().trim() === userName) {
        isSentByViewer = true
      } else if (!isDirectMsg && userSlug && userSlug !== 'admin' && msgSenderSlug === userSlug) {
        // In department channels, messages sent by the viewer's own department are outgoing messages!
        isSentByViewer = true
      }

      // STRICT WHATSAPP RULE:
      // Outgoing messages NEVER count as unread for the sender!
      // The unread counter is strictly for incoming messages received by the viewer/viewer's department!
      const isUnread = !isSentByViewer && !msg.is_read && !msg.deleted_for_everyone

      if (isUnread) {
        totalUnreadCount++
        if (isDirectMsg || convId.startsWith('direct_')) {
          unreadDirectCount++
        } else if (convId.startsWith('group_') || msg.msg_type === 'GROUP') {
          unreadGroupsCount++
        } else if (msg.msg_type === 'ANNOUNCEMENT' || convId === 'dept_all_staff') {
          unreadAnnouncementsCount++
        } else {
          unreadDepartmentsCount++
        }
      }

      const { type: detectedType, snippet: displayLastMsg } = getMessageTypeAndSnippet(msg)

      if (!conversationMap[convId]) {
        if (isDirectMsg || convId.startsWith('direct_')) {
          let otherName = msg.recipient_name || 'Staff Member'
          let otherRole = msg.recipient_role || 'Staff'
          let otherId = msg.recipient_id

          if (userId && msg.recipient_id === userId) {
            otherName = msg.sender_name
            otherRole = msg.sender_role
            otherId = msg.sender_id
          }

          if (!otherId && convId.startsWith('direct_')) {
            const parts = convId.replace('direct_', '').split('_').map(Number)
            if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
              otherId = userId ? (parts.find(id => id !== userId) || parts[1]) : parts[1]
            }
          }

          conversationMap[convId] = {
            conversation_id: convId,
            type: 'DIRECT',
            name: otherName,
            role: otherRole,
            department: msg.sender_dept || msg.target_dept,
            lastMessage: displayLastMsg,
            lastMessageType: detectedType,
            lastMessageAt: msg.created_at.toISOString(),
            unreadCount: isUnread ? 1 : 0,
            otherUserId: otherId || undefined,
            otherUserName: otherName,
            otherUserRole: otherRole,
            isUrgent: msg.is_urgent,
            lastMessageSentByMe: isSentByViewer,
            lastMessageRead: msg.is_read,
            lastMessageStatus: msg.status
          }
        } else if (convId.startsWith('dept_') && convId !== 'dept_all_staff') {
          // Dynamic Inter-department Channel
          const parts = convId.replace('dept_', '').split('_')
          let displayName = '👥 Department Channel'
          let deptLabel = 'Department'

          if (parts.length >= 2) {
            const otherSlug = parts.find(p => p !== userSlug) || parts[0]
            const meta = STANDARD_DEPARTMENTS.find(d => d.slug === otherSlug)
            if (meta) {
              displayName = meta.name
              deptLabel = meta.deptName
            } else {
              displayName = getDeptDisplayName(otherSlug)
              deptLabel = getDeptDisplayName(otherSlug)
            }
            if (isAdmin && !parts.includes(userSlug)) {
              // Admin view for third-party department channel
              const d1 = getDeptDisplayName(parts[0])
              const d2 = getDeptDisplayName(parts[1])
              displayName = `${d1} ⇄ ${d2}`
              deptLabel = `${d1} & ${d2}`
            }
          }

          conversationMap[convId] = {
            conversation_id: convId,
            type: msg.msg_type || 'DEPARTMENT',
            name: displayName,
            department: deptLabel,
            role: deptLabel,
            lastMessage: displayLastMsg,
            lastMessageType: detectedType,
            lastMessageAt: msg.created_at.toISOString(),
            unreadCount: isUnread ? 1 : 0,
            isUrgent: msg.is_urgent,
            lastMessageSentByMe: isSentByViewer,
            lastMessageRead: msg.is_read,
            lastMessageStatus: msg.status
          }
        } else if (convId.startsWith('group_') || msg.msg_type === 'GROUP') {
          const groupMeta = userGroups.find(g => g.id === convId)
          let memberCount = 0
          try {
            memberCount = JSON.parse(groupMeta?.members_json || '[]').length
          } catch {}

          conversationMap[convId] = {
            conversation_id: convId,
            type: 'GROUP',
            name: groupMeta?.name || 'Group Chat',
            department: `${memberCount || 'Hospital'} members`,
            role: 'Group',
            lastMessage: displayLastMsg,
            lastMessageType: detectedType,
            lastMessageAt: msg.created_at.toISOString(),
            unreadCount: isUnread ? 1 : 0,
            isUrgent: msg.is_urgent,
            lastMessageSentByMe: isSentByViewer,
            lastMessageRead: msg.is_read,
            lastMessageStatus: msg.status
          }
        } else {
          const deptDisplayName = msg.target_dept || 'Department'
          conversationMap[convId] = {
            conversation_id: convId,
            type: msg.msg_type || 'DEPARTMENT',
            name: deptDisplayName,
            department: deptDisplayName,
            role: deptDisplayName,
            lastMessage: displayLastMsg,
            lastMessageType: detectedType,
            lastMessageAt: msg.created_at.toISOString(),
            unreadCount: isUnread ? 1 : 0,
            isUrgent: msg.is_urgent,
            lastMessageSentByMe: isSentByViewer,
            lastMessageRead: msg.is_read,
            lastMessageStatus: msg.status
          }
        }
      } else {
        const conv = conversationMap[convId]
        if (!conv.lastMessageAt || new Date(msg.created_at) > new Date(conv.lastMessageAt)) {
          conv.lastMessage = displayLastMsg
          conv.lastMessageType = detectedType
          conv.lastMessageAt = msg.created_at.toISOString()
          conv.isUrgent = msg.is_urgent
          conv.lastMessageSentByMe = isSentByViewer
          conv.lastMessageRead = msg.is_read
          conv.lastMessageStatus = msg.status
        }
        if (isUnread) {
          conv.unreadCount += 1
        }
      }
    }

    // Load user preferences (pinned, archived, muted)
    const userPreferences: Record<string, any> = {}
    if (userId) {
      try {
        const prefs = await prisma.conversationPreference.findMany({
          where: { user_id: userId }
        })
        prefs.forEach(p => {
          userPreferences[p.conversation_id] = p
        })
      } catch (e) {
        // ignore
      }
    }

    const conversationsList = Object.values(conversationMap).map(conv => {
      const pref = userPreferences[conv.conversation_id]
      return {
        ...conv,
        isPinned: Boolean(pref?.is_pinned),
        isArchived: Boolean(pref?.is_archived),
        isMuted: Boolean(pref?.is_muted)
      }
    }).sort((a, b) => {
      // Pinned first
      if (a.isPinned && !b.isPinned) return -1
      if (!a.isPinned && b.isPinned) return 1
      // Announcements next
      if (a.type === 'ANNOUNCEMENT') return -1
      if (b.type === 'ANNOUNCEMENT') return 1
      // Channels with messages sorted by most recent message
      if (a.lastMessageAt && b.lastMessageAt) {
        return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
      }
      if (a.lastMessageAt) return -1
      if (b.lastMessageAt) return 1
      return 0
    })

    return NextResponse.json({
      conversations: conversationsList,
      totalUnread: totalUnreadCount,
      unreadDirect: unreadDirectCount,
      unreadDepartments: unreadDepartmentsCount,
      unreadGroups: unreadGroupsCount,
      unreadAnnouncements: unreadAnnouncementsCount
    })
  } catch (err: any) {
    console.error('Fetch conversations error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
