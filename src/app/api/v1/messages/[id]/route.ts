export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const messageId = parseInt(params.id, 10)
    if (isNaN(messageId)) {
      return NextResponse.json({ detail: 'Invalid message ID' }, { status: 400 })
    }

    let body: any = {}
    try {
      body = await req.json()
    } catch {
      // Body may be empty if query params used
    }

    const { searchParams } = new URL(req.url)
    const action = body.action || searchParams.get('action') || 'delete_for_everyone'
    const userIdStr = body.user_id || body.userId || searchParams.get('user_id')
    const userRole = (body.user_role || body.userRole || searchParams.get('user_role') || '').trim().toUpperCase()

    const userId = userIdStr ? parseInt(String(userIdStr), 10) : null

    if (!userId && userRole !== 'ADMIN' && userRole !== 'SUPER_ADMIN') {
      return NextResponse.json({ detail: 'Authentication required for message deletion.' }, { status: 401 })
    }

    const msg = await prisma.chatMessage.findUnique({
      where: { id: messageId }
    })

    if (!msg) {
      return NextResponse.json({ detail: 'Message not found' }, { status: 404 })
    }

    // Security Authorization Check: User must be sender, recipient, or conversation participant
    const isSender = userId !== null && msg.sender_id === userId
    const isRecipient = userId !== null && msg.recipient_id === userId
    const isAdmin = userRole === 'ADMIN' || userRole === 'SUPER_ADMIN'

    // Check direct conversation membership
    if (msg.conversation_id && msg.conversation_id.startsWith('direct_')) {
      const parts = msg.conversation_id.replace('direct_', '').split('_').map(Number)
      if (userId && !parts.includes(userId) && !isAdmin) {
        return NextResponse.json({ detail: 'Unauthorized: Access denied to this private message.' }, { status: 403 })
      }
    } else if (!isSender && !isRecipient && !isAdmin) {
      // Check department membership if not sender or recipient
      const userDept = (searchParams.get('user_dept') || body.user_dept || '').trim().toLowerCase()
      const isDeptMember = userDept && (msg.target_dept.toLowerCase() === userDept || msg.sender_dept?.toLowerCase() === userDept || msg.target_dept === 'ALL')
      if (!isDeptMember) {
        return NextResponse.json({ detail: 'Unauthorized: Access denied to this message.' }, { status: 403 })
      }
    }

    if (action === 'delete_for_me') {
      let deletedUsers: number[] = []
      try {
        if (msg.deleted_by_users) {
          deletedUsers = JSON.parse(msg.deleted_by_users)
        }
      } catch {}

      if (userId && !deletedUsers.includes(userId)) {
        deletedUsers.push(userId)
      }

      const updated = await prisma.chatMessage.update({
        where: { id: messageId },
        data: { deleted_by_users: JSON.stringify(deletedUsers) }
      })

      return NextResponse.json({
        success: true,
        action: 'delete_for_me',
        message: `Message #${messageId} removed for user`,
        data: updated
      })
    }

    // Delete for everyone: Only message sender or Admin can delete for everyone
    if (!isSender && !isAdmin) {
      return NextResponse.json({ detail: 'Unauthorized: Only the message sender or an administrator can delete this message for everyone.' }, { status: 403 })
    }

    const updated = await prisma.chatMessage.update({
      where: { id: messageId },
      data: { deleted_for_everyone: true }
    })

    return NextResponse.json({
      success: true,
      action: 'delete_for_everyone',
      message: `Message #${messageId} deleted for everyone`,
      data: updated
    })
  } catch (err: any) {
    console.error('Delete chat message error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const messageId = parseInt(params.id, 10)
    if (isNaN(messageId)) {
      return NextResponse.json({ detail: 'Invalid message ID' }, { status: 400 })
    }

    const body = await req.json()
    const { user_id, userId, user_role, userRole, message } = body
    const uId = user_id ?? userId ? Number(user_id ?? userId) : null
    const uRole = (user_role || userRole || '').trim().toUpperCase()
    const newText = (message || '').trim()

    if (!newText) {
      return NextResponse.json({ detail: 'Message content cannot be empty.' }, { status: 400 })
    }

    if (!uId && uRole !== 'ADMIN' && uRole !== 'SUPER_ADMIN') {
      return NextResponse.json({ detail: 'Authentication required to edit message.' }, { status: 401 })
    }

    const msg = await prisma.chatMessage.findUnique({
      where: { id: messageId }
    })

    if (!msg) {
      return NextResponse.json({ detail: 'Message not found' }, { status: 404 })
    }

    if (msg.deleted_for_everyone) {
      return NextResponse.json({ detail: 'Cannot edit a deleted message.' }, { status: 400 })
    }

    // Only text messages can be edited (no voice notes or media attachments)
    if (msg.msg_type === 'VOICE' || (msg.attachment_url && msg.msg_type !== 'TEXT' && msg.msg_type !== 'DEPARTMENT' && msg.msg_type !== 'DIRECT' && msg.msg_type !== 'ANNOUNCEMENT')) {
      return NextResponse.json({ detail: 'Only text messages can be edited.' }, { status: 400 })
    }

    const isSender = uId !== null && msg.sender_id === uId
    const isAdmin = uRole === 'ADMIN' || uRole === 'SUPER_ADMIN'

    if (!isSender && !isAdmin) {
      return NextResponse.json({ detail: 'Unauthorized: You can only edit your own messages.' }, { status: 403 })
    }

    // Strict Backend 15-Minute Rule: Current Time - Created Time <= 15 minutes
    const elapsedMinutes = (Date.now() - new Date(msg.created_at).getTime()) / (1000 * 60)
    if (elapsedMinutes > 15 && !isAdmin) {
      return NextResponse.json({
        detail: 'Message edit window expired. Messages can only be edited within 15 minutes of sending.'
      }, { status: 400 })
    }

    const updated = await prisma.chatMessage.update({
      where: { id: messageId },
      data: {
        message: newText,
        is_edited: true,
        edited_at: new Date()
      }
    })

    return NextResponse.json({
      success: true,
      message: 'Message updated successfully',
      data: updated
    })
  } catch (err: any) {
    console.error('Edit chat message error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  return PUT(req, { params })
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  return DELETE(req, { params })
}
