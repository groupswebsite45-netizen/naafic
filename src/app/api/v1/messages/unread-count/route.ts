export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { normalizeDept, getDeptSlug } from '@/lib/deptUtils'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const userIdStr = searchParams.get('user_id') || searchParams.get('userId')
    const userRole = (searchParams.get('user_role') || searchParams.get('userRole') || '').trim().toUpperCase()
    const userDept = (searchParams.get('user_dept') || searchParams.get('userDept') || '').trim()

    const userId = userIdStr ? parseInt(userIdStr, 10) : null
    const userSlug = getDeptSlug(userDept, userRole)
    const userDeptNorm = normalizeDept(userDept, userRole)

    const orConditions: any[] = [
      { msg_type: 'ANNOUNCEMENT' },
      { target_dept: 'ALL' },
      { target_dept: 'All Staff' },
      { conversation_id: 'dept_all_staff' }
    ]

    if (userId) {
      orConditions.push({ recipient_id: userId })
      orConditions.push({ conversation_id: { startsWith: `direct_${userId}_` } })
      orConditions.push({ conversation_id: { endsWith: `_${userId}` } })
    }

    if (userDeptNorm) {
      orConditions.push({ target_dept: { contains: userDeptNorm } })
    }

    if (userSlug && userSlug !== 'admin') {
      orConditions.push({ target_dept: { contains: userSlug } })
      orConditions.push({ conversation_id: { contains: userSlug } })
    }

    const whereClause: any = {
      is_read: false,
      deleted_for_everyone: false,
      OR: orConditions
    }

    if (userId) {
      whereClause.sender_id = { not: userId }
    }

    const totalUnread = await prisma.chatMessage.count({
      where: whereClause
    })

    return NextResponse.json({
      success: true,
      totalUnread
    })
  } catch (error: any) {
    console.error('Error getting unread messages count:', error)
    return NextResponse.json({ success: false, totalUnread: 0, error: error.message }, { status: 500 })
  }
}
