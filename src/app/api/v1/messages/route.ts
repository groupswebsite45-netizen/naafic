export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { normalizeDept, getDeptSlug } from '@/lib/deptUtils'
import { publishRealtimeEvent } from '@/lib/realtimeServerBus'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const conversationId = searchParams.get('conversation_id') || searchParams.get('conversationId')
    const userIdStr = searchParams.get('user_id') || searchParams.get('userId')
    const userRole = (searchParams.get('user_role') || searchParams.get('userRole') || '').trim().toUpperCase()
    const userDept = (searchParams.get('user_dept') || searchParams.get('userDept') || '').trim()
    const targetDept = searchParams.get('target_dept') || searchParams.get('targetDept')
    const senderDept = searchParams.get('sender_dept') || searchParams.get('senderDept')
    const msgType = searchParams.get('msg_type') || searchParams.get('msgType')
    const limit = parseInt(searchParams.get('limit') || '500', 10)

    const userId = userIdStr ? parseInt(userIdStr, 10) : null

    const filterAccessibleMessages = (rawMessages: any[], uId: number | null) => {
      return rawMessages
        .filter(msg => {
          // Strict direct message privacy: Only sender and recipient can see direct messages
          if (msg.msg_type === 'DIRECT' || msg.conversation_id?.startsWith('direct_')) {
            if (!uId || (msg.sender_id !== uId && msg.recipient_id !== uId)) {
              return false
            }
          }

          // If deleted for specific user (delete for me), exclude
          if (uId && msg.deleted_by_users) {
            try {
              const list = JSON.parse(msg.deleted_by_users)
              if (Array.isArray(list) && list.includes(uId)) return false
            } catch {}
          }
          return true
        })
        .map(msg => {
          if (msg.deleted_for_everyone) {
            return {
              ...msg,
              message: 'This message was deleted',
              attachment_url: null
            }
          }
          return msg
        })
    }

    // 1. If fetching messages for a specific conversation
    if (conversationId) {
      // Privacy check: If conversation is direct, strictly ensure user is a participant
      if (conversationId.startsWith('direct_')) {
        const parts = conversationId.replace('direct_', '').split('_').map(Number)
        if (!userId || !parts.includes(userId)) {
          return NextResponse.json({ detail: 'Access denied to this private conversation.' }, { status: 403 })
        }
      } else if (conversationId.startsWith('group_')) {
        if (userId) {
          const group = await prisma.chatGroup.findUnique({
            where: { id: conversationId }
          })
          if (group) {
            let isMember = group.created_by === userId
            if (!isMember) {
              try {
                const members = JSON.parse(group.members_json || '[]')
                isMember = members.some((m: any) => (m.id || m) === userId)
              } catch {}
            }
            if (!isMember) {
              return NextResponse.json({ detail: 'Access denied to this group conversation.' }, { status: 403 })
            }
          }
        }
      } else if (conversationId.startsWith('dept_') && conversationId !== 'dept_all_staff') {
        // Inter-department privacy check:
        const rawDepts = conversationId.replace('dept_', '').split('_').map(d => d.toLowerCase())
        const userSlug = getDeptSlug(userDept, userRole)
        const userNorm = normalizeDept(userDept, userRole).toLowerCase()
        const isAdmin = userRole === 'ADMIN' || userRole === 'SUPER_ADMIN' || userSlug === 'admin'
        if (!isAdmin && !rawDepts.includes(userSlug) && !rawDepts.includes(userNorm)) {
          return NextResponse.json({ detail: 'Access denied to this department conversation.' }, { status: 403 })
        }
      }

      let conversationWhere: any = { conversation_id: conversationId }
      if (conversationId === 'dept_all_staff' || conversationId === 'announcements_hospital') {
        conversationWhere = {
          OR: [
            { conversation_id: 'dept_all_staff' },
            { conversation_id: 'announcements_hospital' },
            { msg_type: 'ANNOUNCEMENT' },
            { target_dept: 'ALL' },
            { target_dept: 'All Staff' },
            { target_dept: 'General', msg_type: { not: 'DIRECT' } }
          ]
        }
      } else if (conversationId.startsWith('direct_')) {
        const parts = conversationId.replace('direct_', '').split('_').map(Number)
        if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
          conversationWhere = {
            OR: [
              { conversation_id: conversationId },
              { AND: [{ sender_id: parts[0] }, { recipient_id: parts[1] }] },
              { AND: [{ sender_id: parts[1] }, { recipient_id: parts[0] }] }
            ]
          }
        }
      } else if (conversationId.startsWith('dept_')) {
        const parts = conversationId.replace('dept_', '').split('_').map(d => d.toLowerCase())
        if (parts.length >= 2) {
          const dept1 = parts[0]
          const dept2 = parts[1]
          conversationWhere = {
            OR: [
              { conversation_id: conversationId },
              {
                AND: [
                  { sender_dept: { contains: dept1 } },
                  { target_dept: { contains: dept2 } }
                ]
              },
              {
                AND: [
                  { sender_dept: { contains: dept2 } },
                  { target_dept: { contains: dept1 } }
                ]
              }
            ]
          }
        }
      }

      let messages = await prisma.chatMessage.findMany({
        where: conversationWhere,
        take: limit,
        orderBy: { created_at: 'asc' }
      })

      // Fallback for department conversations if direct query didn't catch synonyms
      if (messages.length === 0 && conversationId.startsWith('dept_') && conversationId !== 'dept_all_staff') {
        const parts = conversationId.replace('dept_', '').split('_').map(d => d.toLowerCase())
        if (parts.length >= 2) {
          const allDeptMsgs = await prisma.chatMessage.findMany({
            where: {
              msg_type: { not: 'DIRECT' },
              recipient_id: null
            },
            take: limit,
            orderBy: { created_at: 'asc' }
          })
          messages = allDeptMsgs.filter(m => {
            if (m.conversation_id === conversationId) return true
            const sSlug = getDeptSlug(m.sender_dept, m.sender_role)
            const tSlug = getDeptSlug(m.target_dept)
            return (sSlug === parts[0] && tSlug === parts[1]) || (sSlug === parts[1] && tSlug === parts[0])
          })
        }
      }

      return NextResponse.json(filterAccessibleMessages(messages, userId))
    }

    // 2. Legacy / Department-based queries (backward compatible with existing widgets)
    if (targetDept || senderDept) {
      const whereClause: any = {
        msg_type: { not: 'DIRECT' },
        recipient_id: null
      }
      if (targetDept === 'ALL') {
        whereClause.OR = [
          { target_dept: 'ALL' },
          { sender_dept: 'ALL' },
          { msg_type: 'ANNOUNCEMENT' }
        ]
      } else if (targetDept && senderDept) {
        whereClause.OR = [
          { target_dept: targetDept, sender_dept: senderDept },
          { target_dept: senderDept, sender_dept: targetDept },
          { target_dept: targetDept },
          { target_dept: 'ALL' }
        ]
      } else if (targetDept) {
        whereClause.OR = [
          { target_dept: targetDept },
          { target_dept: 'ALL' }
        ]
      }

      const messages = await prisma.chatMessage.findMany({
        where: whereClause,
        take: limit,
        orderBy: { created_at: 'asc' }
      })
      return NextResponse.json(filterAccessibleMessages(messages, userId))
    }

    // 3. If fetching all accessible messages for a user
    if (userId) {
      const orConditions: any[] = [
        // Direct messages strictly involving the user
        { sender_id: userId, msg_type: 'DIRECT' },
        { recipient_id: userId, msg_type: 'DIRECT' },
        // Broadcasts to All Staff
        { target_dept: 'ALL', msg_type: { not: 'DIRECT' } },
        { target_dept: 'All Staff', msg_type: { not: 'DIRECT' } },
        { msg_type: 'ANNOUNCEMENT' }
      ]

      if (userDept) {
        orConditions.push({ target_dept: userDept, msg_type: { not: 'DIRECT' } })
        orConditions.push({ sender_dept: userDept, msg_type: { not: 'DIRECT' } })
      }
      if (userRole) {
        orConditions.push({ target_dept: userRole, msg_type: { not: 'DIRECT' } })
      }

      const messages = await prisma.chatMessage.findMany({
        where: {
          OR: orConditions
        },
        take: limit,
        orderBy: { created_at: 'asc' }
      })
      // Auto-update status from SENT to DELIVERED when recipient fetches conversation
      if (userId) {
        prisma.chatMessage.updateMany({
          where: {
            conversation_id: conversationId,
            status: 'SENT',
            sender_id: { not: userId }
          },
          data: {
            status: 'DELIVERED',
            delivered_at: new Date()
          }
        }).catch(() => {})
      }

      return NextResponse.json(filterAccessibleMessages(messages, userId))
    }

    // Default: fetch latest public/department messages ONLY (NEVER direct messages)
    const messages = await prisma.chatMessage.findMany({
      where: {
        msg_type: { not: 'DIRECT' },
        recipient_id: null,
        OR: [
          { msg_type: 'DEPARTMENT' },
          { msg_type: 'ANNOUNCEMENT' },
          { target_dept: 'ALL' }
        ]
      },
      take: limit,
      orderBy: { created_at: 'asc' }
    })
    return NextResponse.json(filterAccessibleMessages(messages, userId))
  } catch (err: any) {
    console.error('Fetch chat messages error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const {
      sender_id,
      senderId,
      sender_name,
      senderName,
      sender_role,
      senderRole,
      sender_dept,
      senderDept,
      target_dept,
      targetDept,
      recipient_id,
      recipientId,
      recipient_name,
      recipientName,
      recipient_role,
      recipientRole,
      conversation_id,
      conversationId,
      msg_type,
      msgType,
      patient_id,
      patientId,
      patient_name,
      patientName,
      message,
      is_urgent,
      isUrgent,
      attachment_url,
      attachmentUrl,
      attachment_name,
      attachmentName,
      attachment_type,
      attachmentType,
      attachment_size,
      attachmentSize,
      reply_to_id,
      replyToId,
      reply_to_snippet,
      replyToSnippet,
      reply_to_sender,
      replyToSender,
      call_id,
      callId
    } = body

    const sId = sender_id ?? senderId ?? null
    const sName = (sender_name || senderName || 'Staff Member').trim()
    const sRole = (sender_role || senderRole || 'STAFF').trim()
    const sDept = (sender_dept || senderDept || 'General').trim()
    let rId = recipient_id ?? recipientId ?? body.target_user_id ?? body.targetUserId ?? null
    const rName = recipient_name || recipientName || null
    const rRole = recipient_role || recipientRole || null

    // Determine deterministic conversation_id
    let resolvedConvId = conversation_id || conversationId || null

    if (!rId && resolvedConvId?.startsWith('direct_') && sId) {
      const parts = resolvedConvId.replace('direct_', '').split('_').map(Number)
      if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        rId = parts[0] === Number(sId) ? parts[1] : parts[0]
      }
    }

    const mType = (msg_type || msgType || (rId ? 'DIRECT' : 'DEPARTMENT')).toUpperCase()
    const tDept = (target_dept || targetDept || (rId ? 'DIRECT' : 'ALL')).trim()
    const msgText = (message || '').trim()
    const attUrl = attachment_url || attachmentUrl || null
    const attName = attachment_name || attachmentName || null
    const attType = attachment_type || attachmentType || null
    const attSize = attachment_size || attachmentSize || null

    const repId = reply_to_id ?? replyToId ?? null
    const repSnippet = reply_to_snippet || replyToSnippet || null
    const repSender = reply_to_sender || replyToSender || null
    const cId = call_id || callId || null

    if (!msgText && !attUrl) {
      return NextResponse.json({ detail: 'Message content or an attachment is required.' }, { status: 400 })
    }

    if (msgText.length > 5000) {
      return NextResponse.json({ detail: 'Message cannot exceed 5,000 characters.' }, { status: 400 })
    }

    const isDirect = Boolean(rId || mType === 'DIRECT' || resolvedConvId?.startsWith('direct_'))
    if (resolvedConvId?.startsWith('group_') || mType === 'GROUP') {
      // Group conversation ID is preserved directly
    } else if (isDirect && sId && rId) {
      const minId = Math.min(Number(sId), Number(rId))
      const maxId = Math.max(Number(sId), Number(rId))
      resolvedConvId = `direct_${minId}_${maxId}`
    } else if (mType === 'ANNOUNCEMENT' || tDept === 'ALL' || resolvedConvId === 'announcements_hospital' || resolvedConvId === 'dept_all_staff') {
      resolvedConvId = 'dept_all_staff'
    } else {
      const sSlug = getDeptSlug(sDept, sRole)
      const tSlug = getDeptSlug(tDept)
      if (tSlug === 'all' || tDept === 'ALL') {
        resolvedConvId = 'dept_all_staff'
      } else if (sSlug !== tSlug) {
        const pair = [sSlug, tSlug].sort()
        resolvedConvId = `dept_${pair[0]}_${pair[1]}`
      } else {
        resolvedConvId = `dept_${tSlug}`
      }
    }

    const newMessage = await prisma.chatMessage.create({
      data: {
        sender_id: sId ? Number(sId) : null,
        sender_name: sName,
        sender_role: sRole,
        sender_dept: sDept,
        target_dept: tDept,
        recipient_id: rId ? Number(rId) : null,
        recipient_name: rName,
        recipient_role: rRole,
        conversation_id: resolvedConvId,
        msg_type: mType,
        patient_id: patient_id || patientId || null,
        patient_name: patient_name || patientName || null,
        message: msgText,
        is_urgent: Boolean(is_urgent || isUrgent),
        status: 'SENT',
        is_read: false,
        is_forwarded: Boolean(body.is_forwarded || body.isForwarded),
        attachment_url: attUrl,
        attachment_name: attName,
        attachment_type: attType,
        attachment_size: attSize,
        reply_to_id: repId ? Number(repId) : null,
        reply_to_snippet: repSnippet,
        reply_to_sender: repSender,
        call_id: cId
      }
    })

    // Instantly notify online subscribers across all browsers/devices
    try {
      publishRealtimeEvent({
        type: 'HMS_MESSAGE_SENT',
        targetUserId: newMessage.recipient_id,
        targetDept: newMessage.target_dept,
        conversationId: newMessage.conversation_id,
        payload: {
          message: newMessage,
          conversation_id: newMessage.conversation_id,
          sender_id: newMessage.sender_id,
          sender_name: newMessage.sender_name,
          recipient_id: newMessage.recipient_id,
          msg_type: newMessage.msg_type,
          is_urgent: newMessage.is_urgent
        }
      })
    } catch (pubErr) {
      console.warn('Realtime publish warning:', pubErr)
    }

    return NextResponse.json(newMessage, { status: 201 })
  } catch (err: any) {
    console.error('Create chat message error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
