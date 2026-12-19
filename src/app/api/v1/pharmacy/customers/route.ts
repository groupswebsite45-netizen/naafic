export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { generateNextSequentialPatientId } from '@/lib/patientIdGenerator'
import { validatePatientName, validatePhone } from '@/lib/validation'
import { checkGlobalPhoneUniqueness } from '@/lib/phoneUniqueness'

// GET /api/v1/pharmacy/customers - List all registered customers / patients
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const query = searchParams.get('q') || searchParams.get('search') || ''

    const where: any = {}
    if (query) {
      where.OR = [
        { full_name: { contains: query } },
        { phone: { contains: query } },
        { patient_id: { contains: query } },
        { address: { contains: query } }
      ]
    }

    const customers = await prisma.patient.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: 100
    })

    return NextResponse.json({
      success: true,
      data: customers.map(c => ({
        id: c.id,
        patient_id: c.patient_id,
        full_name: c.full_name,
        phone: c.phone || 'N/A',
        gender: c.gender || 'Male',
        address: c.address || 'N/A',
        notes: c.medical_history || '',
        created_at: c.created_at
      })),
      customers: customers.map(c => ({
        id: c.id,
        patient_id: c.patient_id,
        full_name: c.full_name,
        phone: c.phone || 'N/A',
        gender: c.gender || 'Male',
        address: c.address || 'N/A',
        notes: c.medical_history || '',
        created_at: c.created_at
      }))
    })
  } catch (error: any) {
    console.error('Error fetching pharmacy customers:', error)
    return NextResponse.json({ error: 'Failed to fetch customers', detail: error.message }, { status: 500 })
  }
}

// POST /api/v1/pharmacy/customers - Register a new customer
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { full_name, name, phone, gender = 'Male', address = '', notes = '' } = body

    const rawName = full_name || name
    const nameRes = validatePatientName(rawName)
    if (!nameRes.valid) {
      return NextResponse.json({ error: nameRes.error, detail: nameRes.error }, { status: 400 })
    }

    let cleanPhone: string | null = null
    if (phone && String(phone).trim() !== '') {
      const phoneRes = validatePhone(phone, false)
      if (!phoneRes.valid) {
        return NextResponse.json({ error: phoneRes.error, detail: phoneRes.error }, { status: 400 })
      }
      cleanPhone = phoneRes.value

      const uniqueness = await checkGlobalPhoneUniqueness(cleanPhone)
      if (uniqueness.isDuplicate) {
        return NextResponse.json({
          error: 'Duplicate Phone Number',
          detail: 'This phone number is already registered.'
        }, { status: 400 })
      }
    }

    const patientId = await generateNextSequentialPatientId(prisma)

    const newCustomer = await prisma.patient.create({
      data: {
        patient_id: patientId,
        full_name: nameRes.value,
        phone: cleanPhone,
        gender: gender || 'Male',
        address: address ? address.trim() : null,
        medical_history: notes ? notes.trim() : null,
        patient_type: 'OUTPATIENT'
      }
    })

    return NextResponse.json({
      success: true,
      message: 'Customer registered successfully',
      data: {
        id: newCustomer.id,
        patient_id: newCustomer.patient_id,
        full_name: newCustomer.full_name,
        phone: newCustomer.phone || 'N/A',
        gender: newCustomer.gender,
        address: newCustomer.address || 'N/A',
        notes: newCustomer.medical_history || '',
        created_at: newCustomer.created_at
      },
      customer: {
        id: newCustomer.id,
        patient_id: newCustomer.patient_id,
        full_name: newCustomer.full_name,
        phone: newCustomer.phone || 'N/A',
        gender: newCustomer.gender,
        address: newCustomer.address || 'N/A',
        notes: newCustomer.medical_history || '',
        created_at: newCustomer.created_at
      }
    })
  } catch (error: any) {
    console.error('Error creating pharmacy customer:', error)
    return NextResponse.json({ error: 'Failed to create customer', detail: error.message }, { status: 500 })
  }
}
