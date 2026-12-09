export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { STANDARD_DEPARTMENTS } from '@/lib/deptUtils'
import { formatUserRole } from '@/lib/roleUtils'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const query = (searchParams.get('query') || searchParams.get('q') || '').trim()
    const currentUserIdStr = searchParams.get('userId') || searchParams.get('user_id')
    const currentUserId = currentUserIdStr ? parseInt(currentUserIdStr, 10) : null
    const excludeSelf = searchParams.get('excludeSelf') === 'true'

    if (!query) {
      return NextResponse.json({
        success: true,
        users: [],
        departments: []
      })
    }

    const qLower = query.toLowerCase()
    const cleanTokens = qLower
      .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 0)

    // Token-based AND search: each token must match at least one user attribute (name, email, dept, phone, or role alias)
    const andConditions = cleanTokens.map(tok => {
      const roleMatches: any[] = []
      if (tok.startsWith('doc') || tok === 'dr' || tok === 'physician') {
        roleMatches.push('DOCTOR')
      } else if (tok.startsWith('nur')) {
        roleMatches.push('NURSE')
      } else if (tok.startsWith('pharm')) {
        roleMatches.push('PHARMACIST')
      } else if (tok.startsWith('lab') || tok === 'tech') {
        roleMatches.push('LAB_TECHNICIAN')
      } else if (tok.startsWith('rad') || tok.includes('xray') || tok.includes('x-ray') || tok.includes('ct')) {
        roleMatches.push('RADIOLOGIST')
      } else if (tok.startsWith('rec') || tok.startsWith('front')) {
        roleMatches.push('RECEPTIONIST')
      } else if (tok.startsWith('admin') || tok.startsWith('super')) {
        roleMatches.push('ADMIN', 'SUPER_ADMIN')
      } else if (tok.startsWith('acc') || tok.startsWith('finan')) {
        roleMatches.push('ACCOUNTANT')
      }

      const orBranch: any[] = [
        { full_name: { contains: tok } },
        { email: { contains: tok } },
        { department: { contains: tok } },
        { phone: { contains: tok } }
      ]

      if (roleMatches.length > 0) {
        orBranch.push({ role: { in: roleMatches } })
      }

      return { OR: orBranch }
    })

    // 1. Search Hospital Users (staff, doctors, nurses, pharmacists, lab techs, etc.)
    const users = await prisma.user.findMany({
      where: {
        role: { not: 'PATIENT' },
        ...(andConditions.length > 0 ? { AND: andConditions } : {})
      },
      select: {
        id: true,
        full_name: true,
        email: true,
        role: true,
        department: true,
        avatar_url: true,
        status: true,
        phone: true
      },
      take: 50
    })

    // Optionally filter out current user if specifically requested via excludeSelf
    const filteredUsers = (excludeSelf && currentUserId) ? users.filter(u => u.id !== currentUserId) : users

    const formattedUsers = filteredUsers.map(u => ({
      id: u.id,
      full_name: u.full_name,
      email: u.email,
      role: formatUserRole(u.role),
      department: u.department || 'General',
      avatar_url: u.avatar_url,
      status: u.status,
      phone: u.phone
    }))

    // 2. Search Standard Departments
    const matchingDepartments = STANDARD_DEPARTMENTS.filter(d => 
      d.name.toLowerCase().includes(qLower) ||
      d.deptName.toLowerCase().includes(qLower) ||
      d.label.toLowerCase().includes(qLower) ||
      d.slug.toLowerCase().includes(qLower) ||
      cleanTokens.some(tok => 
        d.name.toLowerCase().includes(tok) ||
        d.deptName.toLowerCase().includes(tok) ||
        d.label.toLowerCase().includes(tok) ||
        d.slug.toLowerCase().includes(tok)
      )
    ).map(d => ({
      slug: d.slug,
      name: d.name,
      deptName: d.deptName,
      label: d.label
    }))

    return NextResponse.json({
      success: true,
      users: formattedUsers,
      departments: matchingDepartments
    })
  } catch (err: any) {
    console.error('Search messaging directory error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

