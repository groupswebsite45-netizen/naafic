export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser, hashPassword, invalidateUserAuthCache } from '@/lib/auth'
import { isAdminRole } from '@/lib/userIsolation'
import { parseUserRole, formatUserRole } from '@/lib/roleUtils'
import { validatePatientName, validateEmail, validatePhone } from '@/lib/validation'
import { checkGlobalPhoneUniqueness } from '@/lib/phoneUniqueness'
import bcrypt from 'bcryptjs'

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const actor = await getCurrentUser(req)
    if (!actor) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const userId = parseInt(params.id, 10)
    if (isNaN(userId)) {
      return NextResponse.json({ detail: 'Invalid user ID' }, { status: 400 })
    }

    const user = await prisma.user.findUnique({
      where: { id: userId }
    })

    if (!user) {
      return NextResponse.json({ detail: 'User not found in MySQL database' }, { status: 404 })
    }

    return NextResponse.json({
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      role: formatUserRole(user.role),
      department: user.department || 'Administration',
      phone: user.phone || 'N/A',
      avatar_url: user.avatar_url,
      status: user.status || 'Active',
      is_active: user.is_active,
      created_at: user.created_at,
      updated_at: user.updated_at,
      last_login: 'Today'
    })
  } catch (err: any) {
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = parseInt(params.id, 10)
    if (isNaN(userId)) {
      return NextResponse.json({ detail: 'Invalid user ID' }, { status: 400 })
    }

    const user = await prisma.user.findUnique({
      where: { id: userId }
    })

    if (!user) {
      return NextResponse.json({ detail: 'User not found in MySQL database' }, { status: 404 })
    }

    const body = await req.json()
    const { email, full_name, name, phone, department, avatar_url, status, is_active, role, password, current_password } = body

    const actor = await getCurrentUser(req)
    if (!actor) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const actorIsAdmin = isAdminRole(actor)

    // Non-admin staff can ONLY update their own avatar_url and password (with verified current_password)
    if (actor && !actorIsAdmin) {
      if (actor.id !== userId) {
        return NextResponse.json(
          { detail: 'Forbidden: You can only update your own profile photo and password.' },
          { status: 403 }
        )
      }

      const selfUpdateData: any = {}

      if (avatar_url !== undefined) {
        if (avatar_url === null || (typeof avatar_url === 'string' && avatar_url.trim() === '')) {
          selfUpdateData.avatar_url = null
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
              { detail: 'Profile image is too large. Please choose a smaller image.' },
              { status: 400 }
            )
          }
          selfUpdateData.avatar_url = trimmed
        }
      }

      if (password && String(password).trim() !== '') {
        if (!current_password || !String(current_password).trim()) {
          return NextResponse.json(
            { detail: 'Current (old) password is required before setting a new password.' },
            { status: 400 }
          )
        }
        const isMatch = await bcrypt.compare(String(current_password), user.hashed_password)
        if (!isMatch) {
          return NextResponse.json(
            { detail: 'Incorrect current password. Please enter your valid old password.' },
            { status: 400 }
          )
        }
        selfUpdateData.hashed_password = await hashPassword(String(password).trim())
      }

      if (Object.keys(selfUpdateData).length === 0) {
        return NextResponse.json(
          { detail: 'Staff accounts may only update their profile photo or password.' },
          { status: 403 }
        )
      }

      const selfUpdated = await prisma.user.update({
        where: { id: userId },
        data: selfUpdateData
      })
      invalidateUserAuthCache()

      return NextResponse.json({
        id: selfUpdated.id,
        full_name: selfUpdated.full_name,
        email: selfUpdated.email,
        role: formatUserRole(selfUpdated.role),
        department: selfUpdated.department,
        phone: selfUpdated.phone,
        avatar_url: selfUpdated.avatar_url,
        status: selfUpdated.status,
        is_active: selfUpdated.is_active,
        created_at: selfUpdated.created_at,
        updated_at: selfUpdated.updated_at,
        last_login: 'Today'
      })
    }

    const updateData: any = {}

    if (full_name !== undefined || name !== undefined) {
      const rawName = full_name || name || ''
      const nameRes = validatePatientName(rawName)
      if (!nameRes.valid) {
        return NextResponse.json({ detail: nameRes.error }, { status: 400 })
      }
      updateData.full_name = nameRes.value
    }

    if (email !== undefined) {
      const emailRes = validateEmail(email, true)
      if (!emailRes.valid) {
        return NextResponse.json({ detail: emailRes.error }, { status: 400 })
      }
      const targetEmail = emailRes.value

      const existingEmail = await prisma.user.findFirst({
        where: {
          email: targetEmail,
          id: { not: userId }
        }
      })
      if (existingEmail) {
        return NextResponse.json(
          { detail: `Another staff user is already registered with email "${targetEmail}".` },
          { status: 400 }
        )
      }
      updateData.email = targetEmail
    }

    if (phone !== undefined) {
      if (phone && String(phone).trim() !== '') {
        const phoneRes = validatePhone(phone, false)
        if (!phoneRes.valid) {
          return NextResponse.json({ detail: phoneRes.error }, { status: 400 })
        }
        const cleanPhone = phoneRes.value

        const uniqueness = await checkGlobalPhoneUniqueness(cleanPhone, {
          entityType: 'user',
          id: userId
        })
        if (uniqueness.isDuplicate) {
          return NextResponse.json(
            { detail: 'This phone number is already registered.' },
            { status: 400 }
          )
        }
        updateData.phone = cleanPhone
      } else {
        updateData.phone = null
      }
    }

    if (department !== undefined) updateData.department = department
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
            { detail: 'Profile image is too large. Please choose a smaller image.' },
            { status: 400 }
          )
        }
        updateData.avatar_url = trimmed
      }
    }

    if (status !== undefined) {
      if ((user.role === 'SUPER_ADMIN' || user.email === 'admin@hms.com') && status === 'Locked') {
        return NextResponse.json(
          { detail: 'Security Restriction: Super Administrator account cannot be locked.' },
          { status: 400 }
        )
      }
      updateData.status = status
      updateData.is_active = status === 'Active'
    }

    if (is_active !== undefined) {
      const activeFlag = Boolean(is_active)
      if (updateData.status === undefined) {
        if (activeFlag && user.status === 'Inactive') {
          updateData.status = 'Active'
        } else if (!activeFlag && user.status === 'Active') {
          updateData.status = 'Inactive'
        }
      }
      const effectiveStatus = updateData.status !== undefined ? updateData.status : user.status
      updateData.is_active = effectiveStatus === 'Active' ? true : activeFlag
    }

    if (role !== undefined) {
      const parsedRole = parseUserRole(role)
      updateData.role = parsedRole
      updateData.is_superuser = parsedRole === 'SUPER_ADMIN' || parsedRole === 'ADMIN'
    }

    if (password && password.trim() !== '') {
      // If current_password is provided, verify it (e.g. self-service password reset)
      if (current_password && current_password.trim() !== '') {
        const isMatch = await bcrypt.compare(current_password, user.hashed_password)
        if (!isMatch) {
          return NextResponse.json(
            { detail: 'Incorrect current password. Please enter your valid existing password.' },
            { status: 400 }
          )
        }
      }
      // Automatically hash and apply new password
      updateData.hashed_password = await hashPassword(password.trim())
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: updateData
    })

    invalidateUserAuthCache()

    return NextResponse.json({
      id: updatedUser.id,
      full_name: updatedUser.full_name,
      email: updatedUser.email,
      role: formatUserRole(updatedUser.role),
      department: updatedUser.department,
      phone: updatedUser.phone,
      avatar_url: updatedUser.avatar_url,
      status: updatedUser.status,
      is_active: updatedUser.is_active,
      created_at: updatedUser.created_at,
      updated_at: updatedUser.updated_at,
      last_login: 'Today'
    })
  } catch (err: any) {
    console.error('Update user error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const actor = await getCurrentUser(req)
    if (!actor) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    if (!isAdminRole(actor)) {
      return NextResponse.json({ detail: 'Forbidden: Only Administrators can delete staff accounts.' }, { status: 403 })
    }
    const userId = parseInt(params.id, 10)
    if (isNaN(userId)) {
      return NextResponse.json({ detail: 'Invalid user ID' }, { status: 400 })
    }

    const user = await prisma.user.findUnique({
      where: { id: userId }
    })

    if (!user) {
      return NextResponse.json({ detail: 'User not found in MySQL database' }, { status: 404 })
    }

    if (user.role === 'SUPER_ADMIN' || user.email === 'admin@hms.com') {
      return NextResponse.json(
        { detail: 'Security Restriction: Super Administrator account cannot be deleted.' },
        { status: 400 }
      )
    }

    await prisma.user.delete({
      where: { id: userId }
    })

    return NextResponse.json({ message: `User #${userId} deleted successfully from MySQL` })
  } catch (err: any) {
    console.error('Delete user error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
