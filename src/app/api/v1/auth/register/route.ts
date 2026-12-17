export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { hashPassword } from '@/lib/auth'
import { parseUserRole, formatUserRole } from '@/lib/roleUtils'
import { validatePatientName, validateEmail, validatePhone } from '@/lib/validation'
import { checkGlobalPhoneUniqueness } from '@/lib/phoneUniqueness'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { email, full_name, name, password, role, department, phone, avatar_url } = body

    const rawEmail = email?.trim()
    const rawName = (full_name || name || '').trim()

    const nameRes = validatePatientName(rawName)
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }
    const userName = nameRes.value

    const emailRes = validateEmail(rawEmail, true)
    if (!emailRes.valid) {
      return NextResponse.json({ detail: emailRes.error }, { status: 400 })
    }
    const userEmail = emailRes.value

    const existingEmail = await prisma.user.findUnique({
      where: { email: userEmail }
    })

    if (existingEmail) {
      return NextResponse.json(
        { detail: 'An account with this email address already exists.' },
        { status: 400 }
      )
    }

    let cleanPhone: string | null = null
    if (phone && String(phone).trim() !== '') {
      const phoneRes = validatePhone(phone, false)
      if (!phoneRes.valid) {
        return NextResponse.json({ detail: phoneRes.error }, { status: 400 })
      }
      cleanPhone = phoneRes.value

      const uniqueness = await checkGlobalPhoneUniqueness(cleanPhone)
      if (uniqueness.isDuplicate) {
        return NextResponse.json(
          { detail: 'This phone number is already registered.' },
          { status: 400 }
        )
      }
    }

    const rawPwd = password ? String(password).trim() : ''
    if (rawPwd.length < 4) {
      return NextResponse.json(
        { detail: 'Password must be at least 4 characters long.' },
        { status: 400 }
      )
    }
    const hashedPassword = await hashPassword(rawPwd)
    const roleEnum = role ? parseUserRole(role) : 'RECEPTIONIST'
    if (roleEnum === 'SUPER_ADMIN' || roleEnum === 'ADMIN') {
      return NextResponse.json(
        { detail: 'Forbidden: Administrator accounts cannot be created via public registration.' },
        { status: 403 }
      )
    }

    const newUser = await prisma.user.create({
      data: {
        email: userEmail,
        full_name: userName,
        hashed_password: hashedPassword,
        role: roleEnum,
        department: department || 'General Medicine',
        phone: cleanPhone,
        avatar_url: avatar_url || null,
        status: 'Active',
        is_active: true,
        is_superuser: false
      }
    })

    return NextResponse.json(
      {
        id: newUser.id,
        full_name: newUser.full_name,
        email: newUser.email,
        role: formatUserRole(newUser.role),
        department: newUser.department,
        phone: newUser.phone,
        avatar_url: newUser.avatar_url,
        status: newUser.status,
        is_active: newUser.is_active,
        created_at: newUser.created_at,
        updated_at: newUser.updated_at,
        last_login: 'Just now'
      },
      { status: 201 }
    )
  } catch (err: any) {
    console.error('Registration error:', err)
    return NextResponse.json(
      { detail: err.message || 'Registration failed' },
      { status: 500 }
    )
  }
}
