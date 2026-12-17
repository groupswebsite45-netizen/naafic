export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole } from '@/lib/userIsolation'

export async function DELETE(req: Request) {
  try {
    const actor = await getCurrentUser(req)
    if (!actor) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    if (!isAdminRole(actor)) {
      return NextResponse.json({ detail: 'Forbidden: Only Administrators can clear staff accounts.' }, { status: 403 })
    }
    await prisma.user.deleteMany({
      where: {
        email: {
          not: 'admin@hms.com'
        }
      }
    })

    return NextResponse.json({
      message: 'All non-admin role users cleared successfully from MySQL database.'
    })
  } catch (err: any) {
    console.error('Clear role users error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
