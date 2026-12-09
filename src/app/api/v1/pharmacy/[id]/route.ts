export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

function parseDurationDays(durationStr: string | null | undefined): number {
  if (!durationStr) return 7
  const match = durationStr.match(/(\d+)/)
  if (match) {
    const num = parseInt(match[1], 10)
    if (durationStr.toLowerCase().includes('month')) return num * 30
    if (durationStr.toLowerCase().includes('week')) return num * 7
    return num
  }
  return 7
}

function calculateExpectedCompletionDate(startDateStr: string | null | undefined, durationStr: string | null | undefined): string {
  const start = startDateStr ? new Date(startDateStr) : new Date()
  const days = parseDurationDays(durationStr)
  const completion = new Date(start.getTime() + days * 24 * 60 * 60 * 1000)
  return completion.toISOString().split('T')[0]
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const presId = parseInt(id, 10)
    if (isNaN(presId)) return NextResponse.json({ detail: 'Invalid ID' }, { status: 400 })

    const rx = await prisma.prescription.findUnique({
      where: { id: presId }
    })
    if (!rx) return NextResponse.json({ detail: 'Not found' }, { status: 404 })

    let meta: any = {}
    try {
      if (rx.notes && (rx.notes.startsWith('{') || rx.notes.startsWith('['))) {
        meta = JSON.parse(rx.notes)
      }
    } catch (e) {
      meta = {}
    }

    const totalQty = meta.total_quantity !== undefined ? Number(meta.total_quantity) : (rx.quantity || 1)
    const dispensingHistory = Array.isArray(meta.dispensing_history) ? meta.dispensing_history : []
    const dispensedQty = meta.dispensed_quantity !== undefined 
      ? Number(meta.dispensed_quantity)
      : dispensingHistory.reduce((sum: number, item: any) => sum + (Number(item.quantity) || 0), 0)
    
    const remainingQty = meta.remaining_quantity !== undefined 
      ? Number(meta.remaining_quantity) 
      : Math.max(0, totalQty - dispensedQty)

    const startDate = meta.start_date || (rx.created_at ? new Date(rx.created_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0])
    const expectedCompletionDate = meta.expected_completion_date || calculateExpectedCompletionDate(startDate, rx.duration)

    return NextResponse.json({
      ...rx,
      total_quantity: totalQty,
      quantity: totalQty,
      dispensed_quantity: dispensedQty,
      remaining_quantity: remainingQty,
      start_date: startDate,
      expected_completion_date: expectedCompletionDate,
      dispensing_history: dispensingHistory,
      completion_date: meta.completion_date || null
    })
  } catch (err: any) {
    return NextResponse.json({ detail: err.message }, { status: 500 })
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const presId = parseInt(id, 10)
    if (isNaN(presId)) return NextResponse.json({ detail: 'Invalid ID' }, { status: 400 })

    const rx = await prisma.prescription.findUnique({
      where: { id: presId }
    })
    if (!rx) return NextResponse.json({ detail: 'Prescription not found' }, { status: 404 })

    if (rx.status === 'Medication Completed' || rx.status === 'COMPLETED') {
      return NextResponse.json({ 
        detail: '🚫 Read Only: This prescription has been completed and cannot be modified.' 
      }, { status: 403 })
    }

    const body = await req.json()
    const { 
      medication, 
      dosage, 
      duration, 
      notes,
      quantity,
      payment_status,
      dispense_status,
      status,
      reception_verified,
      reception_stamped,
      reception_staff,
      reception_verified_at,
      dispensed_by,
      dispensed_at,
      batch_number
    } = body

    const updateData: any = {}
    if (medication !== undefined) updateData.medication = medication
    if (dosage !== undefined) updateData.dosage = dosage
    if (duration !== undefined) updateData.duration = duration
    if (notes !== undefined) updateData.notes = notes
    if (quantity !== undefined) updateData.quantity = Number(quantity)
    if (payment_status !== undefined) updateData.payment_status = payment_status
    if (dispense_status !== undefined) updateData.dispense_status = dispense_status
    if (status !== undefined) updateData.status = status
    if (reception_verified !== undefined) updateData.reception_verified = Boolean(reception_verified)
    if (reception_stamped !== undefined) updateData.reception_stamped = Boolean(reception_stamped)
    if (reception_staff !== undefined) updateData.reception_staff = reception_staff
    if (reception_verified_at !== undefined) updateData.reception_verified_at = new Date(reception_verified_at)
    if (dispensed_by !== undefined) updateData.dispensed_by = dispensed_by
    if (dispensed_at !== undefined) updateData.dispensed_at = new Date(dispensed_at)
    if (batch_number !== undefined) updateData.batch_number = batch_number

    const updated = await prisma.prescription.update({
      where: { id: presId },
      data: updateData
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    console.error('Update prescription error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const presId = parseInt(id, 10)
    if (isNaN(presId)) return NextResponse.json({ detail: 'Invalid ID' }, { status: 400 })

    const rx = await prisma.prescription.findUnique({
      where: { id: presId }
    })
    if (!rx) return NextResponse.json({ detail: 'Prescription not found' }, { status: 404 })

    if (rx.status === 'Medication Completed' || rx.status === 'COMPLETED') {
      return NextResponse.json({ 
        detail: '🚫 Read Only: This prescription has been completed and cannot be deleted.' 
      }, { status: 403 })
    }

    await prisma.prescription.delete({
      where: { id: presId }
    })

    return NextResponse.json({ success: true, message: 'Prescription deleted' })
  } catch (err: any) {
    console.error('Delete prescription error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
