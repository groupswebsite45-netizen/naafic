export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const patientId = searchParams.get('patient_id')
    const limit = Number(searchParams.get('limit')) || 50

    const where: any = {}
    if (patientId) {
      where.patient_id = patientId
    }

    const transfers = await prisma.bedTransfer.findMany({
      where,
      orderBy: { transfer_date: 'desc' },
      take: limit
    })

    return NextResponse.json(transfers)
  } catch (err: any) {
    console.error('Error fetching bed transfers:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch transfers' }, { status: 500 })
  }
}
