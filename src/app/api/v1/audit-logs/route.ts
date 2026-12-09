export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const limit = parseInt(searchParams.get('limit') || '100', 10)
    const logs = await prisma.auditLog.findMany({
      take: limit,
      orderBy: { id: 'desc' }
    })
    return NextResponse.json(logs)
  } catch (err: any) {
    console.error('Fetch audit logs error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { user_name, userName, user_role, userRole, action, entity, entity_id, entityId, details } = body

    const log = await prisma.auditLog.create({
      data: {
        user_name: user_name || userName || 'Receptionist',
        user_role: user_role || userRole || 'RECEPTIONIST',
        action: action || 'ACTION',
        entity: entity || 'SYSTEM',
        entity_id: entity_id || entityId ? String(entity_id || entityId) : null,
        details: typeof details === 'object' ? JSON.stringify(details) : details || null
      }
    })

    return NextResponse.json(log, { status: 201 })
  } catch (err: any) {
    console.error('Create audit log error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
