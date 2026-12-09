export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateNonNumericText, validatePatientName, validatePhone, validateEmail } from '@/lib/validation'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search')

    const where: any = {}
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { company: { contains: search } },
        { contact_person: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } }
      ]
    }

    const suppliers = await prisma.inventorySupplier.findMany({
      where,
      include: {
        purchase_orders: {
          select: {
            id: true,
            total_amount: true,
            amount_paid: true,
            debt_balance: true,
            status: true,
            payment_status: true
          }
        },
        items: {
          select: { id: true, name: true }
        }
      },
      orderBy: { name: 'asc' }
    })

    const enriched = suppliers.map(s => {
      const totalOrders = s.purchase_orders.length
      const totalSpend = s.purchase_orders.reduce((sum, po) => sum + (Number(po.total_amount) || 0), 0)
      const totalDebt = s.purchase_orders.reduce((sum, po) => sum + (Number(po.debt_balance) || 0), 0)

      let meta: any = {}
      try {
        if (s.notes && (s.notes.startsWith('{') || s.notes.includes('{"'))) {
          meta = JSON.parse(s.notes)
        }
      } catch (e) {
        meta = {}
      }

      return {
        ...s,
        company: s.company || s.name,
        country: meta.country || 'Somalia',
        products: meta.products || 'Pharmaceuticals & Medical Supplies',
        payment_terms: meta.payment_terms || 'Net 30 Days',
        clean_notes: meta.text_notes !== undefined ? meta.text_notes : s.notes,
        total_orders: totalOrders,
        total_spend: totalSpend,
        total_debt: totalDebt,
        items_count: s.items.length
      }
    })

    return NextResponse.json({
      success: true,
      data: enriched
    })
  } catch (error: any) {
    console.error('List suppliers error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      name,
      company,
      phone,
      email,
      country = 'Somalia',
      address,
      contact_person,
      products = '',
      payment_terms = 'Net 30 Days',
      status = 'Active',
      notes = ''
    } = body

    const supNameRes = validateNonNumericText(company || name, 'Company / Supplier name', 2, 150, true)
    if (!supNameRes.valid) {
      return NextResponse.json({ success: false, error: supNameRes.error }, { status: 400 })
    }
    if (contact_person && String(contact_person).trim() !== '') {
      const cpRes = validatePatientName(contact_person, 'Contact person')
      if (!cpRes.valid) return NextResponse.json({ success: false, error: cpRes.error }, { status: 400 })
    }
    if (phone && String(phone).trim() !== '') {
      const phRes = validatePhone(phone, false)
      if (!phRes.valid) return NextResponse.json({ success: false, error: phRes.error }, { status: 400 })
    }
    if (email && String(email).trim() !== '') {
      const emRes = validateEmail(email, false)
      if (!emRes.valid) return NextResponse.json({ success: false, error: emRes.error }, { status: 400 })
    }
    const supplierName = supNameRes.value

    const metaPayload = {
      country: country?.trim() || 'Somalia',
      products: products?.trim() || '',
      payment_terms: payment_terms?.trim() || 'Net 30 Days',
      text_notes: notes?.trim() || ''
    }

    const newSupplier = await prisma.inventorySupplier.create({
      data: {
        name: supplierName,
        company: (company || name)?.trim() || null,
        phone: phone?.trim() || null,
        email: email?.trim() || null,
        address: address?.trim() || null,
        contact_person: contact_person?.trim() || null,
        status: status || 'Active',
        notes: JSON.stringify(metaPayload)
      }
    })

    // Also sync to Supplier table for Pharmacy interoperability
    try {
      const existing = await prisma.supplier.findFirst({ where: { name: supplierName } })
      if (!existing) {
        await prisma.supplier.create({
          data: {
            supplier_id: `SUP-${newSupplier.id.toString().padStart(4, '0')}`,
            name: supplierName,
            contact_person: contact_person?.trim() || null,
            phone: phone?.trim() || null,
            email: email?.trim() || null,
            address: address?.trim() || null,
            status: status || 'Active'
          }
        })
      } else {
        await prisma.supplier.update({
          where: { id: existing.id },
          data: {
            contact_person: contact_person?.trim() || existing.contact_person,
            phone: phone?.trim() || existing.phone,
            email: email?.trim() || existing.email,
            address: address?.trim() || existing.address,
            status: status || existing.status
          }
        })
      }
    } catch (syncErr) {
      console.warn('Sync to Supplier table warning:', syncErr)
    }

    return NextResponse.json({
      success: true,
      message: `Supplier '${newSupplier.name}' registered successfully.`,
      data: newSupplier
    })
  } catch (error: any) {
    console.error('Create supplier error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      id,
      name,
      company,
      phone,
      email,
      country,
      address,
      contact_person,
      products,
      payment_terms,
      status,
      notes
    } = body

    if (!id) {
      return NextResponse.json({ success: false, error: 'Supplier ID is required.' }, { status: 400 })
    }

    const current = await prisma.inventorySupplier.findUnique({
      where: { id: Number(id) }
    })

    if (!current) {
      return NextResponse.json({ success: false, error: 'Supplier not found.' }, { status: 404 })
    }

    let existingMeta: any = {}
    try {
      if (current.notes && (current.notes.startsWith('{') || current.notes.includes('{"'))) {
        existingMeta = JSON.parse(current.notes)
      }
    } catch (e) {}

    const updatedMeta = {
      country: country !== undefined ? country?.trim() : (existingMeta.country || 'Somalia'),
      products: products !== undefined ? products?.trim() : (existingMeta.products || ''),
      payment_terms: payment_terms !== undefined ? payment_terms?.trim() : (existingMeta.payment_terms || 'Net 30 Days'),
      text_notes: notes !== undefined ? notes?.trim() : (existingMeta.text_notes || current.notes || '')
    }

    const supplierName = (company || name || current.name).trim()

    const updated = await prisma.inventorySupplier.update({
      where: { id: Number(id) },
      data: {
        name: supplierName,
        company: company !== undefined ? company?.trim() : current.company,
        phone: phone !== undefined ? phone?.trim() : current.phone,
        email: email !== undefined ? email?.trim() : current.email,
        address: address !== undefined ? address?.trim() : current.address,
        contact_person: contact_person !== undefined ? contact_person?.trim() : current.contact_person,
        status: status !== undefined ? status : current.status,
        notes: JSON.stringify(updatedMeta)
      }
    })

    // Sync to Supplier table
    try {
      const existing = await prisma.supplier.findFirst({
        where: {
          OR: [
            { name: current.name },
            { name: supplierName }
          ]
        }
      })
      if (existing) {
        await prisma.supplier.update({
          where: { id: existing.id },
          data: {
            name: supplierName,
            contact_person: updated.contact_person,
            phone: updated.phone,
            email: updated.email,
            address: updated.address,
            status: updated.status
          }
        })
      }
    } catch (syncErr) {
      console.warn('Sync supplier update error:', syncErr)
    }

    return NextResponse.json({
      success: true,
      message: `Supplier '${updated.name}' updated successfully.`,
      data: updated
    })
  } catch (error: any) {
    console.error('Update supplier error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json({ success: false, error: 'Supplier ID is required.' }, { status: 400 })
    }

    const supplier = await prisma.inventorySupplier.findUnique({
      where: { id: Number(id) },
      include: { purchase_orders: true }
    })

    if (supplier && supplier.purchase_orders.length > 0) {
      // Instead of hard delete when POs exist, deactivate
      const updated = await prisma.inventorySupplier.update({
        where: { id: Number(id) },
        data: { status: 'Inactive' }
      })
      return NextResponse.json({
        success: true,
        message: `Supplier '${updated.name}' has existing purchase orders and has been set to Inactive.`
      })
    }

    await prisma.inventorySupplier.delete({
      where: { id: Number(id) }
    })

    return NextResponse.json({
      success: true,
      message: 'Supplier deleted successfully.'
    })
  } catch (error: any) {
    console.error('Delete supplier error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
