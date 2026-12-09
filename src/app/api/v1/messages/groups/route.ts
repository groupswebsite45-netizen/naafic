export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const userIdStr = searchParams.get('user_id') || searchParams.get('userId')
    const userId = userIdStr ? parseInt(userIdStr, 10) : null

    if (!userId) {
      return NextResponse.json({ detail: 'userId is required' }, { status: 400 })
    }

    // Guard: chatGroup table may not exist yet
    if (!prisma.chatGroup) {
      return NextResponse.json({ success: true, groups: [] })
    }

    // Find all groups where user is creator or in members_json
    const allGroups = await prisma.chatGroup.findMany({
      orderBy: { created_at: 'desc' }
    })

    const userGroups = allGroups.filter(g => {
      if (g.created_by === userId) return true
      try {
        const members = JSON.parse(g.members_json || '[]')
        return members.some((m: any) => m.id === userId || m === userId)
      } catch {
        return false
      }
    })

    return NextResponse.json({ success: true, groups: userGroups })
  } catch (err: any) {
    console.error('Fetch groups error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { name, description, avatar_url, created_by, creator_name, creator_role, creator_dept, members } = body

    if (!name || !name.trim()) {
      return NextResponse.json({ detail: 'Group name is required' }, { status: 400 })
    }

    if (!created_by) {
      return NextResponse.json({ detail: 'created_by is required' }, { status: 400 })
    }

    const creatorId = parseInt(String(created_by), 10)
    const cleanMembers = Array.isArray(members) ? members : []

    // Ensure creator is in members list if not already
    const creatorExists = cleanMembers.some((m: any) => (m.id || m) === creatorId)
    if (!creatorExists) {
      cleanMembers.unshift({
        id: creatorId,
        name: creator_name || 'Admin',
        role: creator_role || 'Staff',
        dept: creator_dept || 'General'
      })
    }

    // Guard: chatGroup table may not exist yet
    if (!prisma.chatGroup) {
      return NextResponse.json({ detail: 'Chat groups table not yet migrated. Please run the SQL migration.' }, { status: 503 })
    }

    const groupId = `group_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`

    const newGroup = await prisma.chatGroup.create({
      data: {
        id: groupId,
        name: name.trim(),
        description: description ? description.trim() : null,
        avatar_url: avatar_url || null,
        created_by: creatorId,
        creator_name: creator_name ? creator_name.trim() : 'Staff Member',
        members_json: JSON.stringify(cleanMembers)
      }
    })

    // Create initial system message announcing the group creation
    if (prisma.chatMessage) await prisma.chatMessage.create({
      data: {
        sender_id: creatorId,
        sender_name: creator_name ? creator_name.trim() : 'Staff Member',
        sender_role: creator_role || 'STAFF',
        sender_dept: creator_dept || 'Hospital',
        target_dept: 'GROUP',
        conversation_id: groupId,
        msg_type: 'GROUP',
        message: `📢 ${creator_name || 'A staff member'} created group "${name.trim()}".`,
        status: 'SENT',
        is_read: false
      }
    })

    return NextResponse.json({
      success: true,
      group: newGroup
    }, { status: 201 })
  } catch (err: any) {
    console.error('Create group error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
