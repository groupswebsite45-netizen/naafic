export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'

export async function GET(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR', 'RECEPTIONIST'])
    const { searchParams } = new URL(req.url)
    const wardName = searchParams.get('ward')
    const shift = searchParams.get('shift')

    const where: any = {}
    if (wardName && wardName !== 'ALL') where.ward_name = wardName
    if (shift && shift !== 'ALL') where.shift = shift

    const handovers = await prisma.nursingHandover.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: 30
    })

    return NextResponse.json(handovers)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching handovers:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch handovers' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const {
      ward_name,
      shift,
      from_nurse_id,
      from_nurse_name,
      to_nurse_id,
      to_nurse_name,
      handover_date,
      handover_time,
      patient_summary_json,
      critical_notes,
      pending_tasks_notes
    } = body

    if (!ward_name || !shift || !from_nurse_name) {
      return NextResponse.json({ detail: 'ward_name, shift, and from_nurse_name are required' }, { status: 400 })
    }

    const now = new Date()
    const handover = await prisma.nursingHandover.create({
      data: {
        ward_name,
        shift,
        from_nurse_id: from_nurse_id ? parseInt(from_nurse_id) : null,
        from_nurse_name,
        to_nurse_id: to_nurse_id ? parseInt(to_nurse_id) : null,
        to_nurse_name: to_nurse_name || null,
        handover_date: handover_date || now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
        handover_time: handover_time || now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        patient_summary_json: typeof patient_summary_json === 'string' ? patient_summary_json : JSON.stringify(patient_summary_json || []),
        critical_notes: critical_notes || '',
        pending_tasks_notes: pending_tasks_notes || '',
        acknowledged: false
      }
    })

    await prisma.auditLog.create({
      data: {
        user_name: from_nurse_name,
        user_role: 'NURSE',
        action: 'HANDOVER_CREATED',
        entity: 'NursingHandover',
        entity_id: String(handover.id),
        details: `Submitted ${shift} Shift Handover for ${ward_name}`
      }
    })

    return NextResponse.json(handover, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error creating handover:', err)
    return NextResponse.json({ detail: err.message || 'Failed to create handover' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const { id, to_nurse_id, to_nurse_name } = body

    if (!id) {
      return NextResponse.json({ detail: 'id is required' }, { status: 400 })
    }

    const updated = await prisma.nursingHandover.update({
      where: { id: parseInt(id) },
      data: {
        acknowledged: true,
        acknowledged_at: new Date(),
        to_nurse_id: to_nurse_id ? parseInt(to_nurse_id) : undefined,
        to_nurse_name: to_nurse_name || undefined
      }
    })

    await prisma.auditLog.create({
      data: {
        user_name: to_nurse_name || 'Incoming Nurse',
        user_role: 'NURSE',
        action: 'HANDOVER_ACKNOWLEDGED',
        entity: 'NursingHandover',
        entity_id: String(id),
        details: `Acknowledged handover #${id} for ${updated.ward_name}`
      }
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error acknowledging handover:', err)
    return NextResponse.json({ detail: err.message || 'Failed to acknowledge handover' }, { status: 500 })
  }
}
