export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser, hashPassword, invalidateUserAuthCache } from '@/lib/auth'
import { formatUserRole } from '@/lib/roleUtils'
import bcrypt from 'bcryptjs'

/**
 * Unified Self-Service Profile Update Endpoint across ALL 7 Portals.
 * STRICT SECURITY POLICY:
 * - Users may ONLY update:
 *   1) Their own profile photo (`avatar_url`)
 *   2) Their own password (`new_password`), ONLY after verifying `current_password` (old password)
 * - Users CANNOT modify full_name, email, phone, role, department, status, or is_active here.
 */
export async function PUT(req: Request) {
  try {
    const authUser = await getCurrentUser(req)
    if (!authUser || !authUser.id) {
      return NextResponse.json(
        { detail: 'Authentication required. Please sign in again.' },
        { status: 401 }
      )
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: authUser.id }
    })

    if (!dbUser) {
      return NextResponse.json(
        { detail: 'User account not found in database.' },
        { status: 404 }
      )
    }

    const body = await req.json()
    const {
      avatar_url,
      current_password,
      old_password,
      new_password,
      password
    } = body || {}

    const updateData: Record<string, any> = {}

    // 1. Profile Photo Update (ONLY allowed profile field)
    if (avatar_url !== undefined) {
      if (avatar_url === null || (typeof avatar_url === 'string' && avatar_url.trim() === '')) {
        updateData.avatar_url = null
      } else if (typeof avatar_url === 'string') {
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
            { detail: 'Profile image is too large. Please choose a smaller photo.' },
            { status: 400 }
          )
        }
        updateData.avatar_url = trimmed
      } else {
        return NextResponse.json(
          { detail: 'Invalid profile image value.' },
          { status: 400 }
        )
      }
    }

    // 2. Password Update (MANDATORY Old / Current Password Verification)
    const rawNewPw = new_password ?? password
    const rawOldPw = current_password ?? old_password

    if (rawNewPw !== undefined && String(rawNewPw).trim() !== '') {
      const nextPassword = String(rawNewPw).trim()
      const oldPassword = rawOldPw !== undefined && rawOldPw !== null ? String(rawOldPw) : ''

      if (!oldPassword.trim()) {
        return NextResponse.json(
          { detail: 'Current (old) password is required before setting a new password.' },
          { status: 400 }
        )
      }

      if (nextPassword.length < 4) {
        return NextResponse.json(
          { detail: 'New password must be at least 4 characters long.' },
          { status: 400 }
        )
      }

      const isOldPasswordValid = await bcrypt.compare(oldPassword, dbUser.hashed_password)
      if (!isOldPasswordValid) {
        return NextResponse.json(
          { detail: 'Incorrect current password. Please enter your valid old password.' },
          { status: 400 }
        )
      }

      if (oldPassword === nextPassword) {
        return NextResponse.json(
          { detail: 'New password must be different from your current password.' },
          { status: 400 }
        )
      }

      updateData.hashed_password = await hashPassword(nextPassword)
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { detail: 'No permitted changes provided. Only profile photo and password can be updated.' },
        { status: 400 }
      )
    }

    const updatedUser = await prisma.user.update({
      where: { id: dbUser.id },
      data: updateData
    })

    invalidateUserAuthCache()

    return NextResponse.json({
      id: updatedUser.id,
      full_name: updatedUser.full_name,
      email: updatedUser.email,
      role: formatUserRole(updatedUser.role),
      department: updatedUser.department || 'Administration',
      phone: updatedUser.phone || '',
      avatar_url: updatedUser.avatar_url,
      status: updatedUser.status || 'Active',
      is_active: updatedUser.is_active,
      created_at: updatedUser.created_at,
      updated_at: updatedUser.updated_at
    })
  } catch (err: any) {
    console.error('Self-service profile update error:', err)
    return NextResponse.json(
      { detail: err?.message || 'Failed to update profile.' },
      { status: 500 }
    )
  }
}
