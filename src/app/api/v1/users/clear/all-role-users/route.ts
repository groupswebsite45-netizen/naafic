export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function DELETE() {
  try {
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
