export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const singleUserId = searchParams.get('user_id') || searchParams.get('userId')
    const userIdsParam = searchParams.get('user_ids') || searchParams.get('userIds')

    let whereClause: any = {}
    if (singleUserId) {
      const parsed = parseInt(singleUserId, 10)
      if (!isNaN(parsed)) whereClause.user_id = parsed
    } else if (userIdsParam) {
      const ids = userIdsParam.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
      if (ids.length > 0) {
        whereClause.user_id = { in: ids }
      }
    }

    if (!prisma.userPresence) {
      return NextResponse.json({ success: true, presence: {}, is_online: false, last_seen: '' })
    }

    const presenceList = await prisma.userPresence.findMany({
      where: whereClause
    })

    const now = Date.now()
    const presenceMap: Record<number, { is_online: boolean; last_seen: string }> = {}

    presenceList.forEach(p => {
      // Consider online if heartbeat was within the last 45 seconds
      const diffSecs = (now - new Date(p.last_seen).getTime()) / 1000
      const isActuallyOnline = p.is_online && diffSecs <= 45
      presenceMap[p.user_id] = {
        is_online: isActuallyOnline,
        last_seen: p.last_seen.toISOString()
      }
    })

    if (singleUserId) {
      const parsed = parseInt(singleUserId, 10)
      const userPres = presenceMap[parsed] || { is_online: false, last_seen: '' }
      return NextResponse.json({
        success: true,
        is_online: userPres.is_online,
        last_seen: userPres.last_seen,
        presence: presenceMap
      })
    }

    return NextResponse.json({ success: true, presence: presenceMap })
  } catch (err: any) {
    console.error('Fetch presence error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { user_id, user_name, is_online = true } = body

    if (!user_id) {
      return NextResponse.json({ detail: 'user_id is required' }, { status: 400 })
    }

    const userIdNum = parseInt(String(user_id), 10)
    const now = new Date()

    if (!prisma.userPresence) {
      return NextResponse.json({ success: true, user_id: parseInt(String(user_id), 10), is_online: true, last_seen: new Date().toISOString() })
    }

    const record = await prisma.userPresence.upsert({
      where: { user_id: userIdNum },
      create: {
        user_id: userIdNum,
        user_name: user_name || null,
        is_online: Boolean(is_online),
        last_seen: now
      },
      update: {
        is_online: Boolean(is_online),
        last_seen: now,
        ...(user_name ? { user_name } : {})
      }
    })

    return NextResponse.json({
      success: true,
      user_id: userIdNum,
      is_online: record.is_online,
      last_seen: record.last_seen
    })
  } catch (err: any) {
    console.error('Update presence error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
