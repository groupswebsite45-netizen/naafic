export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { message_id, emoji, user_id, user_name } = body

    if (!message_id || !emoji || !user_id) {
      return NextResponse.json({ detail: 'message_id, emoji, and user_id are required' }, { status: 400 })
    }

    const msgIdNum = parseInt(String(message_id), 10)
    const userIdNum = parseInt(String(user_id), 10)

    const msg = await prisma.chatMessage.findUnique({
      where: { id: msgIdNum }
    })

    if (!msg) {
      return NextResponse.json({ detail: 'Message not found' }, { status: 404 })
    }

    let reactions: Record<string, number[]> = {}
    if (msg.reactions_json) {
      try {
        reactions = JSON.parse(msg.reactions_json)
      } catch {}
    }

    // Check if user already reacted with this exact emoji
    const userAlreadyReacted = Array.isArray(reactions[emoji]) && reactions[emoji].includes(userIdNum)

    // Remove user from all other reactions on this message first (single reaction per user like WhatsApp)
    Object.keys(reactions).forEach(e => {
      if (Array.isArray(reactions[e])) {
        reactions[e] = reactions[e].filter(id => id !== userIdNum)
        if (reactions[e].length === 0) {
          delete reactions[e]
        }
      }
    })

    // If they hadn't reacted with this emoji yet, add it
    if (!userAlreadyReacted) {
      if (!reactions[emoji]) {
        reactions[emoji] = []
      }
      reactions[emoji].push(userIdNum)
    }

    const updated = await prisma.chatMessage.update({
      where: { id: msgIdNum },
      data: {
        reactions_json: JSON.stringify(reactions)
      }
    })

    return NextResponse.json({
      success: true,
      message_id: msgIdNum,
      reactions
    })
  } catch (err: any) {
    console.error('Update reaction error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
