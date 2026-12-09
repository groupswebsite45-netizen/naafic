export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { formatUserRole } from '@/lib/roleUtils'

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 })
    }

    return NextResponse.json({
      id: user.id,
      full_name: user.full_name,
      name: user.full_name,
      email: user.email,
      role: user.role,
      department: user.department || 'Administration',
      phone: user.phone || '+252 61 555 0000',
      avatar_url: user.avatar_url,
      status: user.status,
      is_active: user.is_active,
      is_superuser: user.is_superuser,
      created_at: user.created_at,
      updated_at: user.updated_at,
      last_login: 'Just now'
    })
  } catch (err: any) {
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
