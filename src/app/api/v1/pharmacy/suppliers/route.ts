export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

// GET /api/v1/pharmacy/suppliers - Read-only synchronized view of Admin suppliers
export async function GET(req: Request) {
  try {
    const invSuppliers = await prisma.inventorySupplier.findMany({
      orderBy: { name: 'asc' }
    })

    const formatted = invSuppliers.map(s => {
      let meta: any = {}
      try {
        if (s.notes && (s.notes.startsWith('{') || s.notes.includes('{"'))) {
          meta = JSON.parse(s.notes)
        }
      } catch (e) {}

      return {
        id: s.id,
        supplier_id: `SUP-${s.id.toString().padStart(4, '0')}`,
        name: s.name,
        company: s.company || s.name,
        contact_person: s.contact_person || 'Key Account Rep',
        phone: s.phone || 'N/A',
        email: s.email || 'N/A',
        country: meta.country || 'Somalia',
        address: s.address || '',
        products: meta.products || 'Pharmaceuticals & Medical Supplies',
        payment_terms: meta.payment_terms || 'Net 30 Days',
        status: s.status || 'Active',
        notes: meta.text_notes !== undefined ? meta.text_notes : (s.notes || ''),
        created_at: s.created_at
      }
    })

    return NextResponse.json(formatted)
  } catch (err: any) {
    console.error('List pharmacy suppliers error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

// Security: Pharmacy cannot create suppliers
export async function POST(req: Request) {
  return NextResponse.json({
    error: 'Permission Denied',
    detail: 'Suppliers are managed centrally by Admin. Pharmacy has read-only access.'
  }, { status: 403 })
}

// Security: Pharmacy cannot edit suppliers
export async function PUT(req: Request) {
  return NextResponse.json({
    error: 'Permission Denied',
    detail: 'Suppliers are managed centrally by Admin. Pharmacy has read-only access.'
  }, { status: 403 })
}

// Security: Pharmacy cannot delete suppliers
export async function DELETE(req: Request) {
  return NextResponse.json({
    error: 'Permission Denied',
    detail: 'Suppliers are managed centrally by Admin. Pharmacy has read-only access.'
  }, { status: 403 })
}


