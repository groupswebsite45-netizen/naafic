export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const userIdStr = searchParams.get('user_id')

    if (!userIdStr) {
      return NextResponse.json({ detail: 'user_id is required' }, { status: 400 })
    }

    const userId = parseInt(userIdStr, 10)
    const preferences = await prisma.conversationPreference.findMany({
      where: { user_id: userId }
    })

    return NextResponse.json({ success: true, preferences })
  } catch (err: any) {
    console.error('Fetch conversation preferences error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { conversation_id, user_id, is_pinned, is_archived, is_muted, mute_until, draft_text } = body

    if (!conversation_id || !user_id) {
      return NextResponse.json({ detail: 'conversation_id and user_id are required' }, { status: 400 })
    }

    const userIdNum = parseInt(String(user_id), 10)
    const updateData: any = {}

    if (typeof is_pinned === 'boolean') updateData.is_pinned = is_pinned
    if (typeof is_archived === 'boolean') updateData.is_archived = is_archived
    if (typeof is_muted === 'boolean') updateData.is_muted = is_muted
    if (mute_until !== undefined) updateData.mute_until = mute_until ? new Date(mute_until) : null
    if (draft_text !== undefined) updateData.draft_text = draft_text

    const pref = await prisma.conversationPreference.upsert({
      where: {
        conversation_id_user_id: {
          conversation_id,
          user_id: userIdNum
        }
      },
      create: {
        conversation_id,
        user_id: userIdNum,
        ...updateData
      },
      update: updateData
    })

    return NextResponse.json({ success: true, preference: pref })
  } catch (err: any) {
    console.error('Update conversation preference error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
