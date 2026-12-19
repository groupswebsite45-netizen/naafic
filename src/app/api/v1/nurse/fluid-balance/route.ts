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

    const where: any = {}
    if (patientId) where.patient_id = patientId

    const records = await prisma.fluidBalance.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    // Compute cumulative totals
    const cumulative = records.reduce(
      (acc, r) => {
        acc.totalIntake += r.total_intake
        acc.totalOutput += r.total_output
        acc.netBalance += r.fluid_balance
        return acc
      },
      { totalIntake: 0, totalOutput: 0, netBalance: 0 }
    )

    return NextResponse.json({
      records,
      summary: cumulative
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching fluid balance:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch fluid balance' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const {
      patient_id,
      admission_id,
      record_date,
      record_time,
      nurse_id,
      nurse_name,
      oral_in = 0,
      iv_in = 0,
      blood_in = 0,
      other_in = 0,
      urine_out = 0,
      vomit_out = 0,
      drain_out = 0,
      stool_out = 0,
      other_out = 0,
      notes
    } = body

    if (!patient_id) {
      return NextResponse.json({ detail: 'patient_id is required' }, { status: 400 })
    }

    // Helper to sanitize and validate non-negative volume
    const parseVol = (val: any, fieldName: string) => {
      if (val === undefined || val === null || val === '') return 0
      const cleanStr = String(val).replace(/[^\d.-]/g, '')
      const num = parseInt(cleanStr)
      if (isNaN(num)) {
        throw new Error(`Invalid numeric value for ${fieldName}. Received: "${val}"`)
      }
      if (num < 0) {
        throw new Error(`${fieldName} cannot be negative. Received: ${num}`)
      }
      if (num > 20000) {
        throw new Error(`${fieldName} exceeds maximum allowable clinical limit (20,000 ml). Received: ${num}`)
      }
      return num
    }

    let oral = 0, iv = 0, blood = 0, otherIn = 0
    let urine = 0, vomit = 0, drain = 0, stool = 0, otherOut = 0

    try {
      oral = parseVol(oral_in, 'Oral Intake')
      iv = parseVol(iv_in, 'IV Intake')
      blood = parseVol(blood_in, 'Blood Products Intake')
      otherIn = parseVol(other_in, 'Other Intake')

      urine = parseVol(urine_out, 'Urine Output')
      vomit = parseVol(vomit_out, 'Vomitus Output')
      drain = parseVol(drain_out, 'Drainage Output')
      stool = parseVol(stool_out, 'Stool Output')
      otherOut = parseVol(other_out, 'Other Output')
    } catch (valErr: any) {
      return NextResponse.json({ detail: valErr.message }, { status: 400 })
    }

    const totalIntake = oral + iv + blood + otherIn
    const totalOutput = urine + vomit + drain + stool + otherOut
    const fluidBalance = totalIntake - totalOutput

    const now = new Date()
    const newRecord = await prisma.fluidBalance.create({
      data: {
        patient_id,
        admission_id: admission_id || null,
        record_date: record_date || now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
        record_time: record_time || now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        nurse_id: nurse_id ? parseInt(nurse_id) : null,
        nurse_name: nurse_name || 'Staff Nurse',
        oral_in: oral,
        iv_in: iv,
        blood_in: blood,
        other_in: otherIn,
        total_intake: totalIntake,
        urine_out: urine,
        vomit_out: vomit,
        drain_out: drain,
        stool_out: stool,
        other_out: otherOut,
        total_output: totalOutput,
        fluid_balance: fluidBalance,
        notes: notes || ''
      }
    })

    // Log in Audit Trail
    await prisma.auditLog.create({
      data: {
        user_name: nurse_name || 'Staff Nurse',
        user_role: 'NURSE',
        action: 'FLUID_BALANCE_RECORDED',
        entity: 'FluidBalance',
        entity_id: String(newRecord.id),
        details: `Logged I&O for Patient ${patient_id}: In ${totalIntake}ml, Out ${totalOutput}ml, Balance ${fluidBalance > 0 ? '+' : ''}${fluidBalance}ml`
      }
    })

    return NextResponse.json(newRecord, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error saving fluid balance record:', err)
    return NextResponse.json({ detail: err.message || 'Failed to save fluid balance' }, { status: 500 })
  }
}
