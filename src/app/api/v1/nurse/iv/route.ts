export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'

export async function GET(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR', 'RECEPTIONIST'])
    const { searchParams } = new URL(req.url)
    const patientId = searchParams.get('patient_id')
    const status = searchParams.get('status')

    const where: any = {}
    if (patientId) where.patient_id = patientId
    if (status && status !== 'ALL') where.status = status

    const ivs = await prisma.ivMonitoring.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    return NextResponse.json(ivs)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching IV records:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch IV records' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const {
      id,
      patient_id,
      admission_id,
      fluid_name,
      fluid_type,
      volume_ml,
      rate_ml_hr,
      start_time,
      expected_completion,
      actual_completion,
      iv_site,
      site_condition,
      nurse_id,
      nurse_name,
      status, // RUNNING, COMPLETED, DISCONTINUED, PAUSED
      notes
    } = body

    if (id) {
      // Update existing IV infusion record
      const updated = await prisma.ivMonitoring.update({
        where: { id: parseInt(id) },
        data: {
          status: status || undefined,
          site_condition: site_condition || undefined,
          actual_completion: actual_completion || undefined,
          notes: notes !== undefined ? notes : undefined
        }
      })

      await prisma.auditLog.create({
        data: {
          user_name: nurse_name || 'Staff Nurse',
          user_role: 'NURSE',
          action: 'IV_STATUS_UPDATED',
          entity: 'IvMonitoring',
          entity_id: String(id),
          details: `Updated IV infusion #${id} to status ${status || 'MODIFIED'}`
        }
      })

      return NextResponse.json(updated)
    }

    if (!patient_id || !fluid_name || !volume_ml || !rate_ml_hr) {
      return NextResponse.json({ detail: 'patient_id, fluid_name, volume_ml, and rate_ml_hr are required' }, { status: 400 })
    }

    const volNum = parseInt(String(volume_ml))
    const rateNum = parseInt(String(rate_ml_hr))
    if (isNaN(volNum) || volNum <= 0 || volNum > 10000) {
      return NextResponse.json({ detail: 'Invalid IV Volume (ml). Must be a positive number between 1 and 10000 ml.' }, { status: 400 })
    }
    if (isNaN(rateNum) || rateNum <= 0 || rateNum > 2000) {
      return NextResponse.json({ detail: 'Invalid IV Rate (ml/hr). Must be a positive number between 1 and 2000 ml/hr.' }, { status: 400 })
    }

    const newIv = await prisma.ivMonitoring.create({
      data: {
        patient_id,
        admission_id: admission_id || null,
        fluid_name,
        fluid_type: fluid_type || 'Crystalloid',
        volume_ml: volNum,
        rate_ml_hr: rateNum,
        start_time: start_time || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        expected_completion: expected_completion || '',
        actual_completion: actual_completion || null,
        iv_site: iv_site || 'Left Forearm',
        site_condition: site_condition || 'Clean & Intact, No Phlebitis',
        nurse_id: nurse_id ? parseInt(nurse_id) : null,
        nurse_name: nurse_name || 'Staff Nurse',
        status: status || 'RUNNING',
        notes: notes || ''
      }
    })

    // Auto-synchronize IV volume with Fluid Balance Intake tracker
    try {
      const now = new Date()
      await prisma.fluidBalance.create({
        data: {
          patient_id,
          admission_id: admission_id || null,
          record_date: now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
          record_time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
          nurse_id: nurse_id ? parseInt(nurse_id) : null,
          nurse_name: nurse_name || 'Staff Nurse',
          oral_in: 0,
          iv_in: volNum,
          blood_in: 0,
          other_in: 0,
          total_intake: volNum,
          urine_out: 0,
          vomit_out: 0,
          drain_out: 0,
          stool_out: 0,
          other_out: 0,
          total_output: 0,
          fluid_balance: volNum,
          notes: `Auto-logged from IV infusion: ${fluid_name} (${volNum}ml @ ${rateNum}ml/hr)`
        }
      })
    } catch (syncErr) {
      console.error('Error auto-syncing IV to fluid balance:', syncErr)
    }

    await prisma.auditLog.create({
      data: {
        user_name: nurse_name || 'Staff Nurse',
        user_role: 'NURSE',
        action: 'IV_RECORDED',
        entity: 'IvMonitoring',
        entity_id: String(newIv.id),
        details: `Started IV infusion: ${fluid_name} (${volume_ml}ml @ ${rate_ml_hr}ml/hr) for Patient ${patient_id}`
      }
    })

    return NextResponse.json(newIv, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error saving IV record:', err)
    return NextResponse.json({ detail: err.message || 'Failed to record IV monitoring' }, { status: 500 })
  }
}
