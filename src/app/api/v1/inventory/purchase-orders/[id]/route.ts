export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateFutureExpiryDate } from '@/lib/validation'

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = params.id

    const po = await prisma.inventoryPurchaseOrder.findFirst({
      where: {
        OR: [
          { id },
          { po_number: id }
        ]
      },
      include: {
        supplier: true,
        items: true,
        payments: {
          orderBy: { created_at: 'desc' }
        }
      }
    })

    if (!po) {
      return NextResponse.json({ success: false, error: 'Purchase Order not found' }, { status: 404 })
    }

    let meta: any = {}
    try {
      if (po.notes && (po.notes.startsWith('{') || po.notes.includes('{"'))) {
        meta = JSON.parse(po.notes)
      }
    } catch (e) {}

    const enriched = {
      ...po,
      received_by: meta.received_by || null,
      received_time: meta.received_time || null,
      received_date: po.received_date || meta.received_date || null,
      department: meta.department || (po.status === 'Received' ? 'Pharmacy' : null),
      rejected_by: meta.rejected_by || null,
      rejected_date: meta.rejected_date || null,
      reject_reason: meta.reject_reason || null,
      clean_notes: meta.text_notes !== undefined ? meta.text_notes : po.notes
    }

    return NextResponse.json({ success: true, data: enriched })
  } catch (error: any) {
    console.error('Get purchase order error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = params.id
    const body = await req.json()

    const po = await prisma.inventoryPurchaseOrder.findFirst({
      where: {
        OR: [
          { id },
          { po_number: id }
        ]
      }
    })

    if (!po) {
      return NextResponse.json({ success: false, error: 'Purchase Order not found' }, { status: 404 })
    }

    const {
      supplier_name,
      supplier_id,
      order_date,
      status,
      expected_delivery,
      due_date,
      payment_method,
      payment_status,
      amount_paid,
      items,
      notes,
      received_by,
      received_time,
      received_date,
      rejected_by,
      rejected_date,
      reject_reason
    } = body

    let existingMeta: any = {}
    try {
      if (po.notes && (po.notes.startsWith('{') || po.notes.includes('{"'))) {
        existingMeta = JSON.parse(po.notes)
      }
    } catch (e) {}

    const updatedMeta = {
      ...existingMeta,
      ...(received_by !== undefined && { received_by }),
      ...(received_time !== undefined && { received_time }),
      ...(received_date !== undefined && { received_date }),
      ...(rejected_by !== undefined && { rejected_by }),
      ...(rejected_date !== undefined && { rejected_date }),
      ...(reject_reason !== undefined && { reject_reason }),
      ...(notes !== undefined && { text_notes: notes })
    }

    // Enforce future-only expiry dates across all PO line items when updated
    if (items && Array.isArray(items)) {
      for (const item of items) {
        if (item?.expiry_date && String(item.expiry_date).trim() !== '') {
          const expRes = validateFutureExpiryDate(item.expiry_date, false, `Expiry date for ${item.item_name || item.name || 'item'}`)
          if (!expRes.valid) {
            return NextResponse.json({ success: false, error: expRes.error, detail: expRes.error }, { status: 400 })
          }
        }
      }
    }

    // STRICT RULE: Saving medicine prices must NEVER modify Payment Status,
    // Supplier Debt, Amount Paid, Balance, Credit, or Payment Records.
    if (body.only_pricing) {
      const updated = await prisma.$transaction(async (tx) => {
        if (items && Array.isArray(items) && items.length > 0) {
          await tx.inventoryPurchaseOrderItem.deleteMany({
            where: { po_id: po.id }
          })

          const cleanItems = items.map((item: any) => {
            const qty = Math.max(1, Number(item.quantity_ordered || item.quantity) || 1)
            const unitPrice = Math.max(0, Number(item.unit_price || item.purchase_price) || 0)
            const sellPrice = Number(item.selling_price) || 0
            const total = qty * unitPrice

            return {
              po_id: po.id,
              item_id: item.item_id ? Number(item.item_id) : null,
              item_name: (item.item_name || item.name || '').trim(),
              category: item.category || 'Medicines',
              quantity_ordered: qty,
              quantity_received: Number(item.quantity_received) || 0,
              quantity_damaged: Number(item.quantity_damaged) || 0,
              quantity: qty,
              unit: item.unit || 'Boxes',
              unit_price: unitPrice,
              selling_price: sellPrice,
              total,
              status: item.status || 'Pending',
              batch_number: item.batch_number || null,
              expiry_date: item.expiry_date || null
            }
          })

          await tx.inventoryPurchaseOrderItem.createMany({
            data: cleanItems
          })
        }

        // Only save medicine pricing information & notes; preserve payment_status, debt_balance, amount_paid, total_amount
        return await tx.inventoryPurchaseOrder.update({
          where: { id: po.id },
          data: {
            notes: JSON.stringify(updatedMeta)
          },
          include: {
            items: true,
            supplier: true
          }
        })
      })

      return NextResponse.json({
        success: true,
        message: `Purchase Order ${updated.po_number} prices saved successfully without modifying payment status.`,
        data: updated
      })
    }

    const updated = await prisma.$transaction(async (tx) => {
      let poTotal = po.total_amount
      const cleanPaid = amount_paid !== undefined ? Number(amount_paid) : (po.amount_paid || 0)

      if (items && Array.isArray(items) && items.length > 0) {
        await tx.inventoryPurchaseOrderItem.deleteMany({
          where: { po_id: po.id }
        })

        poTotal = 0
        const cleanItems = items.map((item: any) => {
          const qty = Math.max(1, Number(item.quantity_ordered || item.quantity) || 1)
          const unitPrice = Math.max(0, Number(item.unit_price || item.purchase_price) || 0)
          const sellPrice = Number(item.selling_price) || 0
          const total = qty * unitPrice
          poTotal += total

          return {
            po_id: po.id,
            item_id: item.item_id ? Number(item.item_id) : null,
            item_name: (item.item_name || item.name || '').trim(),
            category: item.category || 'Medicines',
            quantity_ordered: qty,
            quantity_received: Number(item.quantity_received) || 0,
            quantity_damaged: Number(item.quantity_damaged) || 0,
            quantity: qty,
            unit: item.unit || 'Boxes',
            unit_price: unitPrice,
            selling_price: sellPrice,
            total,
            status: item.status || 'Pending',
            batch_number: item.batch_number || null,
            expiry_date: item.expiry_date || null
          }
        })

        await tx.inventoryPurchaseOrderItem.createMany({
          data: cleanItems
        })
      }

      const cleanDebt = Math.max(0, poTotal - cleanPaid)
      // Payment status is controlled ONLY from the Manage button.
      // Respect explicitly passed payment_status; if not passed, preserve po.payment_status.
      const finalPaymentStatus = payment_status !== undefined ? payment_status : po.payment_status

      return await tx.inventoryPurchaseOrder.update({
        where: { id: po.id },
        data: {
          supplier_name: supplier_name !== undefined ? supplier_name.trim() : po.supplier_name,
          supplier_id: supplier_id !== undefined ? (supplier_id ? Number(supplier_id) : null) : po.supplier_id,
          order_date: order_date !== undefined ? order_date : po.order_date,
          status: status !== undefined ? status : po.status,
          expected_delivery: expected_delivery !== undefined ? expected_delivery : po.expected_delivery,
          due_date: due_date !== undefined ? due_date : po.due_date,
          received_date: received_date !== undefined ? received_date : po.received_date,
          payment_method: payment_method !== undefined ? payment_method : po.payment_method,
          payment_status: finalPaymentStatus,
          total_amount: poTotal,
          amount_paid: cleanPaid,
          debt_balance: cleanDebt,
          notes: JSON.stringify(updatedMeta)
        },
        include: {
          items: true,
          supplier: true
        }
      })
    })

    return NextResponse.json({
      success: true,
      message: `Purchase Order ${updated.po_number} updated successfully.`,
      data: updated
    })
  } catch (error: any) {
    console.error('Update purchase order error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = params.id

    const po = await prisma.inventoryPurchaseOrder.findFirst({
      where: {
        OR: [
          { id },
          { po_number: id }
        ]
      }
    })

    if (!po) {
      return NextResponse.json({ success: false, error: 'Purchase Order not found' }, { status: 404 })
    }

    if (po.status === 'Received' || po.status === 'Completed') {
      return NextResponse.json({
        success: false,
        error: `Cannot delete Purchase Order ${po.po_number} because goods have already been received into inventory.`
      }, { status: 400 })
    }

    await prisma.$transaction(async (tx) => {
      await tx.inventoryPurchaseOrderItem.deleteMany({
        where: { po_id: po.id }
      })
      await tx.supplierPayment.deleteMany({
        where: { po_id: po.id }
      })
      await tx.inventoryPurchaseOrder.delete({
        where: { id: po.id }
      })
    })

    return NextResponse.json({
      success: true,
      message: `Purchase Order ${po.po_number} deleted successfully.`
    })
  } catch (error: any) {
    console.error('Delete purchase order error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
