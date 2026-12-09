export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { normalizeDept, getDeptSlug, STANDARD_DEPARTMENTS } from '@/lib/deptUtils'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const deptParam = (searchParams.get('department') || searchParams.get('dept') || '').trim()
    const slugParam = (searchParams.get('slug') || '').trim().toLowerCase()
    const convId = (searchParams.get('conversation_id') || searchParams.get('convId') || '').trim()
    const viewerDept = (searchParams.get('viewer_dept') || '').trim()
    const viewerRole = (searchParams.get('viewer_role') || '').trim()

    // Determine target department slug and name
    let targetSlug = slugParam
    let targetDeptName = deptParam

    if (!targetSlug && convId.startsWith('dept_') && convId !== 'dept_all_staff') {
      const parts = convId.replace('dept_', '').split('_')
      if (parts.length >= 2) {
        const viewerSlug = getDeptSlug(viewerDept, viewerRole)
        // If viewer is one part, target the other part
        targetSlug = parts.find(p => p !== viewerSlug) || parts[1] || parts[0]
      } else if (parts.length === 1) {
        targetSlug = parts[0]
      }
    }

    if (!targetSlug && targetDeptName) {
      targetSlug = getDeptSlug(targetDeptName)
    }

    if (!targetSlug) {
      targetSlug = 'radiology' // fallback default if none specified
    }

    const standardDept = STANDARD_DEPARTMENTS.find(d => d.slug === targetSlug)
    const displayName = standardDept ? standardDept.name : (targetDeptName || targetSlug)
    const normalizedName = normalizeDept(targetDeptName || targetSlug)

    // Build Prisma query condition
    const orConditions: any[] = [
      { department: { contains: normalizedName } },
      { department: { contains: targetSlug } }
    ]

    // Role enum matching
    if (targetSlug === 'pharmacy') {
      orConditions.push({ role: 'PHARMACIST' })
    } else if (targetSlug === 'reception') {
      orConditions.push({ role: 'RECEPTIONIST' })
    } else if (targetSlug === 'doctors') {
      orConditions.push({ role: 'DOCTOR' })
    } else if (targetSlug === 'nurses') {
      orConditions.push({ role: 'NURSE' })
    } else if (targetSlug === 'laboratory') {
      orConditions.push({ role: 'LAB_TECHNICIAN' })
    } else if (targetSlug === 'radiology') {
      orConditions.push({ role: 'RADIOLOGIST' })
    } else if (targetSlug === 'admin') {
      orConditions.push({ role: 'ADMIN' }, { role: 'SUPER_ADMIN' })
    }

    const members = await prisma.user.findMany({
      where: {
        is_active: true,
        OR: orConditions
      },
      select: {
        id: true,
        full_name: true,
        email: true,
        role: true,
        department: true,
        avatar_url: true,
        status: true,
        phone: true,
        updated_at: true
      },
      orderBy: { full_name: 'asc' },
      take: 50
    })

    return NextResponse.json({
      success: true,
      department: displayName,
      deptName: standardDept?.deptName || normalizedName,
      slug: targetSlug,
      count: members.length,
      members
    })
  } catch (err: any) {
    console.error('Fetch department members error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
