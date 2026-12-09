export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const supId = Number(params.id)
    if (isNaN(supId)) {
      return NextResponse.json({ detail: 'Invalid supplier ID' }, { status: 400 })
    }

    const supplier = await prisma.supplier.findUnique({
      where: { id: supId }
    })

    if (!supplier) {
      return NextResponse.json({ detail: 'Supplier not found' }, { status: 404 })
    }

    return NextResponse.json(supplier)
  } catch (err: any) {
    console.error('Get supplier error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const supId = Number(params.id)
    if (isNaN(supId)) {
      return NextResponse.json({ detail: 'Invalid supplier ID' }, { status: 400 })
    }

    const body = await req.json()
    const { name, contact_person, phone, email, address, status } = body

    if (!name) {
      return NextResponse.json({ detail: 'Supplier name is required.' }, { status: 400 })
    }

    const updated = await prisma.supplier.update({
      where: { id: supId },
      data: {
        name,
        contact_person: contact_person || null,
        phone: phone || null,
        email: email || null,
        address: address || null,
        status: status || 'Active'
      }
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    console.error('Update supplier error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const supId = Number(params.id)
    if (isNaN(supId)) {
      return NextResponse.json({ detail: 'Invalid supplier ID' }, { status: 400 })
    }

    await prisma.supplier.delete({
      where: { id: supId }
    })

    return NextResponse.json({ message: 'Supplier deleted successfully', id: supId })
  } catch (err: any) {
    console.error('Delete supplier error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
