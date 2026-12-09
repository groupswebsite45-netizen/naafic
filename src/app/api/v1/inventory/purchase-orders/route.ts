export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateFutureExpiryDate } from '@/lib/validation'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')
    const paymentStatus = searchParams.get('payment_status')
    const supplier = searchParams.get('supplier')
    const search = searchParams.get('search')

    const where: any = {}

    if (status && status !== 'All' && status !== 'ALL') {
      where.status = status
    }

    if (paymentStatus && paymentStatus !== 'All' && paymentStatus !== 'ALL') {
      where.payment_status = paymentStatus
    }

    if (supplier && supplier !== 'All' && supplier !== 'ALL') {
      where.supplier_name = supplier
    }

    if (search) {
      where.OR = [
        { po_number: { contains: search } },
        { supplier_name: { contains: search } },
        { invoice_no: { contains: search } },
        { created_by: { contains: search } },
        { notes: { contains: search } }
      ]
    }

    const pos = await prisma.inventoryPurchaseOrder.findMany({
      where,
      include: {
        supplier: true,
        items: true,
        payments: {
          orderBy: { created_at: 'desc' }
        }
      },
      orderBy: { created_at: 'desc' }
    })

    // Fetch all medicines to join additional medicine details (generic_name, strength, dosage_form)
    const medicines = await prisma.medicine.findMany({
      select: {
        id: true,
        name: true,
        generic_name: true,
        strength: true,
        dosage_form: true,
        category: true
      }
    })

    const medMapByName = new Map<string, any>()
    const medMapById = new Map<number, any>()
    medicines.forEach(m => {
      medMapByName.set(m.name.toLowerCase().trim(), m)
      medMapById.set(m.id, m)
    })

    const enrichedPOs = pos.map(po => {
      let meta: any = {}
      try {
        if (po.notes && (po.notes.startsWith('{') || po.notes.includes('{"'))) {
          meta = JSON.parse(po.notes)
        }
      } catch (e) {
        meta = {}
      }

      const enrichedItems = po.items.map(item => {
        const med = (item.item_id ? medMapById.get(item.item_id) : null) ||
                    medMapByName.get(item.item_name.toLowerCase().trim()) || null

        return {
          ...item,
          generic_name: med?.generic_name || 'N/A',
          strength: med?.strength || 'Standard',
          dosage_form: med?.dosage_form || 'Tablet',
          category: item.category || med?.category || 'Medicines'
        }
      })

      return {
        ...po,
        received_by: meta.received_by || null,
        received_time: meta.received_time || null,
        received_date: po.received_date || meta.received_date || null,
        department: meta.department || (po.status === 'Received' ? 'Pharmacy' : null),
        rejected_by: meta.rejected_by || null,
        rejected_date: meta.rejected_date || null,
        reject_reason: meta.reject_reason || null,
        clean_notes: meta.text_notes !== undefined ? meta.text_notes : po.notes,
        items: enrichedItems
      }
    })

    const totalAmount = enrichedPOs.reduce((sum, po) => sum + (Number(po.total_amount) || 0), 0)
    const totalPaid = enrichedPOs.reduce((sum, po) => sum + (Number(po.amount_paid) || 0), 0)
    const totalDebt = enrichedPOs.reduce((sum, po) => sum + (Number(po.debt_balance) || 0), 0)
    const pendingCount = enrichedPOs.filter(p => p.status === 'Pending' || p.status === 'Delivered').length
    const receivedCount = enrichedPOs.filter(p => p.status === 'Received' || p.status === 'Completed').length
    const rejectedCount = enrichedPOs.filter(p => p.status === 'Rejected').length

    return NextResponse.json({
      success: true,
      data: enrichedPOs,
      summary: {
        totalPOs: enrichedPOs.length,
        pendingCount,
        receivedCount,
        rejectedCount,
        totalAmount,
        totalPaid,
        totalDebt
      }
    })
  } catch (error: any) {
    console.error('List purchase orders error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      supplier_name,
      supplier_id,
      order_date,
      expected_delivery,
      items,
      notes,
      payment_method = 'Credit',
      payment_status = 'UNPAID', // UNPAID, PARTIALLY PAID, PAID, CREDIT
      amount_paid = 0,
      due_date,
      created_by = 'Admin / Procurement Mgr'
    } = body

    if (!supplier_name || !supplier_name.trim()) {
      return NextResponse.json({ success: false, error: 'Supplier name is required.' }, { status: 400 })
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ success: false, error: 'Purchase Order must have at least one line item.' }, { status: 400 })
    }

    // Enforce future-only expiry dates across all PO line items
    for (const item of items) {
      if (item?.expiry_date && String(item.expiry_date).trim() !== '') {
        const expRes = validateFutureExpiryDate(item.expiry_date, false, `Expiry date for ${item.item_name || item.name || 'item'}`)
        if (!expRes.valid) {
          return NextResponse.json({ success: false, error: expRes.error, detail: expRes.error }, { status: 400 })
        }
      }
    }

    // Calculate item totals and PO total
    let poTotal = 0
    const cleanItems = items.map((item: any) => {
      const qty = Math.max(1, Number(item.quantity || item.quantity_ordered) || 1)
      const unitPrice = Math.max(0, Number(item.unit_price || item.purchase_price) || 0)
      const sellPrice = Number(item.selling_price) || 0
      const total = qty * unitPrice
      poTotal += total

      return {
        item_id: item.item_id ? Number(item.item_id) : null,
        item_name: (item.item_name || item.name || '').trim(),
        category: item.category || (item.item_type === 'Medicine' ? 'Medicines' : 'General'),
        quantity_ordered: qty,
        quantity_received: 0,
        quantity_damaged: 0,
        quantity: qty,
        unit: item.unit || 'Units',
        unit_price: unitPrice,
        selling_price: sellPrice,
        total,
        status: 'Pending',
        batch_number: item.batch_number || null,
        expiry_date: item.expiry_date || null
      }
    })

    const cleanPaid = Math.max(0, Math.min(poTotal, Number(amount_paid) || 0))
    const cleanDebt = Math.max(0, poTotal - cleanPaid)
    let finalPaymentStatus = payment_status
    if (cleanPaid >= poTotal && poTotal > 0) {
      finalPaymentStatus = 'PAID'
    } else if (cleanPaid > 0 && cleanPaid < poTotal) {
      finalPaymentStatus = 'PARTIALLY PAID'
    } else {
      finalPaymentStatus = payment_status || 'UNPAID'
    }

    const todayStr = new Date().toISOString().split('T')[0]
    const poNumber = `PO-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`

    const createdPO = await prisma.$transaction(async (tx) => {
      const newPO = await tx.inventoryPurchaseOrder.create({
        data: {
          po_number: poNumber,
          invoice_no: `INV-${poNumber}`,
          supplier_id: supplier_id ? Number(supplier_id) : null,
          supplier_name: supplier_name.trim(),
          order_date: order_date || todayStr,
          expected_delivery: expected_delivery || null,
          total_amount: poTotal,
          amount_paid: cleanPaid,
          debt_balance: cleanDebt,
          payment_method,
          payment_status: finalPaymentStatus,
          due_date: due_date || null,
          status: body.status === 'Delivered' ? 'Delivered' : 'Pending',
          created_by,
          notes: notes?.trim() || null,
          items: {
            create: cleanItems
          }
        },
        include: {
          items: true,
          supplier: true
        }
      })

      // If initial payment was made at order time, log payment record
      if (cleanPaid > 0) {
        await tx.supplierPayment.create({
          data: {
            payment_no: `SPAY-${Date.now().toString().slice(-6)}`,
            po_id: newPO.id,
            supplier_id: newPO.supplier_id,
            supplier_name: newPO.supplier_name,
            amount: cleanPaid,
            payment_method,
            payment_date: todayStr,
            reference_no: `Advance for ${poNumber}`,
            paid_by: created_by,
            notes: `Initial advance payment made on PO creation.`
          }
        })
      }

      // Log audit transaction
      await tx.inventoryTransaction.create({
        data: {
          transaction_id: `TXN-PO-${Date.now().toString().slice(-6)}`,
          medicine_name: `${cleanItems.length} Items (PO: ${poNumber})`,
          transaction_type: 'PURCHASE',
          quantity: cleanItems.reduce((s, i) => s + i.quantity_ordered, 0),
          previous_stock: 0,
          remaining_stock: 0,
          reference_id: poNumber,
          user_name: created_by,
          notes: `Created Purchase Order ${poNumber} to ${supplier_name}. Total: $${poTotal.toFixed(2)}, Paid: $${cleanPaid.toFixed(2)}, Debt: $${cleanDebt.toFixed(2)}`
        }
      })

      return newPO
    })

    return NextResponse.json({
      success: true,
      message: `Purchase Order ${poNumber} created successfully.`,
      data: createdPO
    })
  } catch (error: any) {
    console.error('Create purchase order error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
