export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'

export async function GET(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR', 'RECEPTIONIST'])
    const { searchParams } = new URL(req.url)
    const nurseId = searchParams.get('nurse_id')

    const where: any = {}
    if (nurseId) where.nurse_id = parseInt(nurseId)

    const shifts = await prisma.nurseShift.findMany({
      where,
      orderBy: { start_time: 'desc' },
      take: 50
    })

    const activeShift = shifts.find(s => s.status === 'ACTIVE') || null

    const formattedHistory = shifts.map((s) => {
      const startDate = new Date(s.start_time)
      const endDate = s.end_time ? new Date(s.end_time) : null
      
      const shiftInStr = startDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' • ' + startDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
      const shiftOutStr = endDate 
        ? endDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' • ' + endDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
        : 'Active / In Progress'

      const diffMs = (endDate ? endDate.getTime() : Date.now()) - startDate.getTime()
      const totalMinutes = Math.max(0, Math.floor(diffMs / (1000 * 60)))
      const hours = Math.floor(totalMinutes / 60)
      const minutes = totalMinutes % 60
      const durationStr = s.status === 'ACTIVE'
        ? `Running (${hours}h ${minutes}m)`
        : `${hours}h ${minutes}m`

      return {
        ...s,
        shift_in_formatted: shiftInStr,
        shift_out_formatted: shiftOutStr,
        duration_minutes: totalMinutes,
        duration_formatted: durationStr
      }
    })

    return NextResponse.json({
      activeShift,
      history: formattedHistory
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching shifts:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch shifts' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const {
      action, // 'START' or 'END'
      shift_id,
      nurse_id,
      nurse_name,
      ward_name,
      shift, // Morning, Afternoon, Night
      notes
    } = body

    if (action === 'END') {
      if (!shift_id && !nurse_id) {
        return NextResponse.json({ detail: 'shift_id or nurse_id is required to end shift' }, { status: 400 })
      }

      const activeShift = shift_id
        ? await prisma.nurseShift.findUnique({ where: { id: parseInt(shift_id) } })
        : await prisma.nurseShift.findFirst({
            where: { nurse_id: parseInt(nurse_id), status: 'ACTIVE' },
            orderBy: { start_time: 'desc' }
          })

      if (!activeShift) {
        return NextResponse.json({ detail: 'No active shift found to complete.' }, { status: 404 })
      }

      const ended = await prisma.nurseShift.update({
        where: { id: activeShift.id },
        data: {
          status: 'COMPLETED',
          end_time: new Date(),
          notes: notes || activeShift.notes
        }
      })

      await prisma.auditLog.create({
        data: {
          user_name: activeShift.nurse_name,
          user_role: 'NURSE',
          action: 'NURSE_SHIFT_ENDED',
          entity: 'NurseShift',
          entity_id: String(ended.id),
          details: `Completed ${activeShift.shift} Shift in ${activeShift.ward_name}`
        }
      })

      return NextResponse.json(ended)
    }

    // Default action: 'START'
    if (!nurse_id || !nurse_name || !ward_name || !shift) {
      return NextResponse.json({ detail: 'nurse_id, nurse_name, ward_name, and shift are required' }, { status: 400 })
    }

    // Strict validation: Check if this nurse already has an ongoing ACTIVE shift
    const existingActiveShift = await prisma.nurseShift.findFirst({
      where: {
        nurse_id: parseInt(nurse_id),
        status: 'ACTIVE'
      }
    })

    if (existingActiveShift) {
      const startTimeStr = new Date(existingActiveShift.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
      return NextResponse.json(
        {
          detail: `Cannot check-in: You already have an active ${existingActiveShift.shift} Shift running in ${existingActiveShift.ward_name} (Started at ${startTimeStr}). You must clock out / complete your active shift first.`
        },
        { status: 400 }
      )
    }

    const newShift = await prisma.nurseShift.create({
      data: {
        nurse_id: parseInt(nurse_id),
        nurse_name,
        ward_name,
        shift,
        start_time: new Date(),
        status: 'ACTIVE',
        notes: notes || `Clocked in for ${shift} Shift`
      }
    })

    await prisma.auditLog.create({
      data: {
        user_name: nurse_name,
        user_role: 'NURSE',
        action: 'NURSE_SHIFT_STARTED',
        entity: 'NurseShift',
        entity_id: String(newShift.id),
        details: `Started ${shift} Shift in ${ward_name}`
      }
    })

    return NextResponse.json(newShift, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error managing nurse shift:', err)
    return NextResponse.json({ detail: err.message || 'Failed to manage shift' }, { status: 500 })
  }
}
