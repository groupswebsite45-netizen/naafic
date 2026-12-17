export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser, hashPassword } from '@/lib/auth'
import { isAdminRole } from '@/lib/userIsolation'
import { parseUserRole, formatUserRole } from '@/lib/roleUtils'
import { validateGmailFormatAndDomain } from '@/lib/emailValidation'
import { validatePatientName, validatePhone } from '@/lib/validation'
import { checkGlobalPhoneUniqueness } from '@/lib/phoneUniqueness'

export async function GET(req: Request) {
  try {
    const actor = await getCurrentUser(req)
    if (!actor) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const { searchParams } = new URL(req.url)
    const skip = parseInt(searchParams.get('skip') || '0', 10)
    const limit = parseInt(searchParams.get('limit') || '500', 10)

    const users = await prisma.user.findMany({
      skip,
      take: limit,
      orderBy: { id: 'asc' }
    })

    const formattedUsers = users.map((u) => ({
      id: u.id,
      full_name: u.full_name,
      email: u.email,
      role: formatUserRole(u.role),
      department: u.department || 'Administration',
      phone: u.phone || '+252 61 555 0000',
      avatar_url: u.avatar_url,
      status: u.status || (u.is_active ? 'Active' : 'Inactive'),
      is_active: u.is_active,
      created_at: u.created_at,
      updated_at: u.updated_at,
      last_login: 'Today'
    }))

    return NextResponse.json(formattedUsers)
  } catch (err: any) {
    console.error('List users error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const actor = await getCurrentUser(req)
    if (!actor) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    if (!isAdminRole(actor)) {
      return NextResponse.json({ detail: 'Forbidden: Only Administrators can create staff accounts.' }, { status: 403 })
    }
    const body = await req.json()
    const { email, full_name, name, password, role, department, phone, avatar_url, status, is_active } = body

    const rawEmail = email?.trim()
    const rawName = full_name || name || ''

    const nameRes = validatePatientName(rawName)
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }
    const userName = nameRes.value

    if (!rawEmail) {
      return NextResponse.json(
        { detail: 'Email address is required.' },
        { status: 400 }
      )
    }

    // 1. Authoritative Backend Gmail Format & Domain Validation (Ignores body.verified!)
    const verification = await validateGmailFormatAndDomain(rawEmail)
    if (!verification.valid || !verification.normalizedEmail) {
      return NextResponse.json(
        { detail: verification.error || 'Invalid Gmail address.' },
        { status: 400 }
      )
    }

    const targetEmail = verification.normalizedEmail

    // 2. Somali Phone validation & global uniqueness check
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

    // 3. Validate & normalize optional profile photo / avatar (stored directly in DB)
    let cleanAvatarUrl: string | null = null
    if (typeof avatar_url === 'string' && avatar_url.trim() !== '') {
      const trimmed = avatar_url.trim()
      const isValidDataImg = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)
      const isValidUrl = /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')
      if (!isValidDataImg && !isValidUrl) {
        return NextResponse.json(
          { detail: 'Invalid profile image format. Please upload a PNG, JPG, or WebP image.' },
          { status: 400 }
        )
      }
      if (trimmed.length > 2_500_000) {
        return NextResponse.json(
          { detail: 'Profile image is too large. Please choose a smaller image.' },
          { status: 400 }
        )
      }
      cleanAvatarUrl = trimmed
    }

    // 4. Hash Password Securely
    const rawPwd = password ? String(password) : '123'
    const hashedPassword = await hashPassword(rawPwd)
    const roleEnum = parseUserRole(role)

    // 5. Create User in MySQL Database Immediately
    const newUser = await prisma.user.create({
      data: {
        email: targetEmail,
        full_name: userName,
        hashed_password: hashedPassword,
        role: roleEnum,
        department: department || 'Administration',
        phone: cleanPhone,
        email_verified_at: new Date(),
        avatar_url: cleanAvatarUrl,
        status: status || 'Active',
        is_active: (status || 'Active') === 'Active' ? true : (is_active !== undefined ? Boolean(is_active) : false),
        is_superuser: roleEnum === 'SUPER_ADMIN' || roleEnum === 'ADMIN'
      }
    })

    const formattedRole = formatUserRole(newUser.role)

    return NextResponse.json(
      {
        id: newUser.id,
        full_name: newUser.full_name,
        email: newUser.email,
        role: formattedRole,
        department: newUser.department,
        phone: newUser.phone,
        avatar_url: newUser.avatar_url,
        status: newUser.status,
        is_active: newUser.is_active,
        created_at: newUser.created_at,
        updated_at: newUser.updated_at,
        message: 'Hospital user created successfully.'
      },
      { status: 201 }
    )
  } catch (err: any) {
    console.error('Create user error:', err)
    return NextResponse.json({ detail: err.message || 'Failed to create user' }, { status: 500 })
  }
}
