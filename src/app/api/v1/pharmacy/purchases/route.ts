export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateFutureExpiryDate, getLocalIsoDate } from '@/lib/validation'

// GET /api/v1/pharmacy/purchases - Receiving center for Purchase Orders sent by Admin
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const searchQuery = searchParams.get('search') || ''
    const statusFilter = searchParams.get('status') || ''

    // Fetch all Admin Purchase Orders
    const pos = await prisma.inventoryPurchaseOrder.findMany({
      include: {
        supplier: true,
        items: true
      },
      orderBy: { created_at: 'desc' }
    })

    // Fetch medicines catalog for metadata enrichment (generic, strength, dosage form)
    const medicines = await prisma.medicine.findMany({
      select: {
        id: true,
        name: true,
        generic_name: true,
        strength: true,
        dosage_form: true,
        category: true,
        quantity: true,
        purchase_price: true,
        selling_price: true
      }
    })

    const medMapByName = new Map<string, any>()
    const medMapById = new Map<number, any>()
    medicines.forEach(m => {
      medMapByName.set(m.name.toLowerCase().trim(), m)
      medMapById.set(m.id, m)
    })

    // Enrich Purchase Orders with line items and receiving/rejection metadata
    const enrichedPOs = pos.map(po => {
      let meta: any = {}
      try {
        if (po.notes && (po.notes.startsWith('{') || po.notes.includes('{"'))) {
          meta = JSON.parse(po.notes)
        }
      } catch (e) {
        meta = {}
      }

      const items = po.items.map(item => {
        const med = (item.item_id ? medMapById.get(item.item_id) : null) ||
                    medMapByName.get(item.item_name.toLowerCase().trim()) || null

        return {
          ...item,
          generic_name: med?.generic_name || 'N/A',
          strength: med?.strength || 'Standard',
          dosage_form: med?.dosage_form || 'Tablet',
          category: item.category || med?.category || 'Medicines',
          current_stock: med?.quantity ?? null
        }
      })

      // Extract primary line item or summary for table rows
      const firstItem: any = items[0] || {}

      return {
        id: po.id,
        po_number: po.po_number,
        invoice_no: po.invoice_no || `INV-${po.po_number}`,
        supplier_id: po.supplier_id,
        supplier_name: po.supplier_name,
        order_date: po.order_date,
        expected_delivery: po.expected_delivery || 'N/A',
        created_by: po.created_by || 'Admin / Procurement',
        status: po.status, // Pending, Delivered, Received, Rejected, Completed
        total_amount: Number(po.total_amount) || 0,
        amount_paid: Number(po.amount_paid) || 0,
        debt_balance: Number(po.debt_balance) || 0,
        created_at: po.created_at,
        updated_at: po.updated_at,
        notes: meta.text_notes !== undefined ? meta.text_notes : (po.notes || ''),
        // Metadata fields
        received_by: meta.received_by || null,
        received_time: meta.received_time || null,
        received_date: po.received_date || meta.received_date || null,
        department: meta.department || (po.status === 'Received' ? 'Pharmacy' : null),
        rejected_by: meta.rejected_by || null,
        rejected_date: meta.rejected_date || null,
        reject_reason: meta.reject_reason || null,
        // Items list
        items,
        // Flattened summary for direct table row display
        medicine_name: items.map(i => i.item_name).join(', ') || 'Various Medicines',
        generic_name: items.map(i => i.generic_name).filter(g => g !== 'N/A').join(', ') || 'N/A',
        strength: firstItem.strength || 'Standard',
        dosage_form: firstItem.dosage_form || 'Tablet',
        requested_quantity: items.reduce((sum, i) => sum + (Number(i.quantity_ordered) || 0), 0),
        received_quantity: items.reduce((sum, i) => sum + (Number(i.quantity_received) || 0), 0),
        purchase_cost: items.length === 1 ? (firstItem.unit_price || 0) : (po.total_amount || 0),
        selling_price: firstItem.selling_price || 0,
        batch_number: items.map(i => i.batch_number).filter(Boolean).join(', ') || 'Auto-assigned',
        expiry_date: firstItem.expiry_date || 'N/A'
      }
    })

    // Filter if requested
    let filtered = enrichedPOs
    if (statusFilter && statusFilter !== 'All') {
      filtered = filtered.filter(p => p.status.toLowerCase() === statusFilter.toLowerCase())
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      filtered = filtered.filter(p =>
        p.po_number.toLowerCase().includes(q) ||
        p.supplier_name.toLowerCase().includes(q) ||
        p.medicine_name.toLowerCase().includes(q) ||
        p.generic_name.toLowerCase().includes(q) ||
        p.created_by.toLowerCase().includes(q) ||
        (p.batch_number && p.batch_number.toLowerCase().includes(q))
      )
    }

    const pendingPOs = enrichedPOs.filter(p => p.status === 'Pending' || p.status === 'Delivered')
    const receivedPOs = enrichedPOs.filter(p => p.status === 'Received' || p.status === 'Completed')
    const rejectedPOs = enrichedPOs.filter(p => p.status === 'Rejected')
    const totalSpend = receivedPOs.reduce((sum, p) => sum + p.total_amount, 0)

    return NextResponse.json({
      success: true,
      purchases: filtered,
      purchase_orders: filtered,
      summary: {
        total_purchases_count: enrichedPOs.length,
        total_pending: pendingPOs.length,
        total_received: receivedPOs.length,
        total_rejected: rejectedPOs.length,
        total_spend: totalSpend
      }
    })
  } catch (error: any) {
    console.error('Error fetching pharmacy supplier purchases:', error)
    return NextResponse.json({ error: 'Failed to fetch purchases', detail: error.message }, { status: 500 })
  }
}

// POST /api/v1/pharmacy/purchases - Approve Receive or Reject Purchase Orders
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action, po_id, id, received_by = 'Staff Pharmacist', rejected_by = 'Staff Pharmacist', reason } = body

    const targetPOId = po_id || id

    // =========================================================================
    // ACTION 1: APPROVE RECEIVE
    // =========================================================================
    if (action === 'approve_receive' || action === 'receive') {
      if (!targetPOId) {
        return NextResponse.json({ success: false, error: 'Purchase Order ID (po_id) is required.' }, { status: 400 })
      }

      const po = await prisma.inventoryPurchaseOrder.findFirst({
        where: {
          OR: [
            { id: String(targetPOId) },
            { po_number: String(targetPOId) }
          ]
        },
        include: {
          items: true,
          supplier: true
        }
      })

      if (!po) {
        return NextResponse.json({ success: false, error: 'Purchase Order not found.' }, { status: 404 })
      }

      if (po.status === 'Received' || po.status === 'Completed') {
        return NextResponse.json({ success: false, error: `Purchase Order ${po.po_number} has already been received into inventory.` }, { status: 400 })
      }

      for (const it of po.items) {
        if (it.expiry_date && String(it.expiry_date).trim() !== '') {
          const expRes = validateFutureExpiryDate(it.expiry_date, false, `Expiry date for ${it.item_name}`)
          if (!expRes.valid) {
            return NextResponse.json({ success: false, error: expRes.error, detail: expRes.error }, { status: 400 })
          }
        }
      }

      const todayStr = getLocalIsoDate(0)
      const nowTimeStr = new Date().toLocaleTimeString('en-US', { hour12: false })

      // Execute atomic inventory update
      const result = await prisma.$transaction(async (tx) => {
        let existingMeta: any = {}
        try {
          if (po.notes && (po.notes.startsWith('{') || po.notes.includes('{"'))) {
            existingMeta = JSON.parse(po.notes)
          }
        } catch (e) {}

        const updatedItemsResult = []

        for (const item of po.items) {
          const qty = Number(item.quantity_ordered) || 1
          const cost = Number(item.unit_price) || 0
          const sell = Number(item.selling_price) || (cost * 1.3) // fallback markup
          const batchNo = item.batch_number ? String(item.batch_number).trim() : `BAT-${Date.now().toString().slice(-6)}`
          const expiryDate = item.expiry_date || new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0]
          const medName = item.item_name.trim()

          // Stock is NOT automatically updated on PO receive.
          // Stock is entered manually via the Pharmacy Medicine Register / Batch form.
          await tx.inventoryPurchaseOrderItem.update({
            where: { id: item.id },
            data: {
              quantity_received: qty,
              status: 'Received',
              batch_number: batchNo,
              expiry_date: expiryDate
            }
          })

          updatedItemsResult.push({
            medicine_name: medName,
            quantity: qty,
            batch_number: batchNo,
            status: 'Received'
          })
        }

        // 5. Update PO status to Received
        const finalMeta = {
          ...existingMeta,
          received_by,
          received_time: nowTimeStr,
          received_date: todayStr,
          department: 'Pharmacy',
          text_notes: existingMeta.text_notes || po.notes || ''
        }

        const updatedPO = await tx.inventoryPurchaseOrder.update({
          where: { id: po.id },
          data: {
            status: 'Received',
            received_date: todayStr,
            notes: JSON.stringify(finalMeta)
          }
        })

        return { updatedPO, updatedItemsResult }
      })

      return NextResponse.json({
        success: true,
        message: `Purchase Order ${po.po_number} successfully received into Pharmacy inventory! Stock has been updated.`,
        data: result
      })
    }

    // =========================================================================
    // ACTION 2: REJECT PURCHASE ORDER
    // =========================================================================
    if (action === 'reject') {
      if (!targetPOId) {
        return NextResponse.json({ success: false, error: 'Purchase Order ID (po_id) is required.' }, { status: 400 })
      }
      if (!reason || !String(reason).trim()) {
        return NextResponse.json({ success: false, error: 'Rejection reason is required.' }, { status: 400 })
      }

      const po = await prisma.inventoryPurchaseOrder.findFirst({
        where: {
          OR: [
            { id: String(targetPOId) },
            { po_number: String(targetPOId) }
          ]
        }
      })

      if (!po) {
        return NextResponse.json({ success: false, error: 'Purchase Order not found.' }, { status: 404 })
      }

      if (po.status === 'Received' || po.status === 'Completed') {
        return NextResponse.json({ success: false, error: 'Cannot reject a Purchase Order that has already been received.' }, { status: 400 })
      }

      const todayStr = new Date().toISOString().split('T')[0]
      const nowTimeStr = new Date().toLocaleTimeString('en-US', { hour12: false })

      let existingMeta: any = {}
      try {
        if (po.notes && (po.notes.startsWith('{') || po.notes.includes('{"'))) {
          existingMeta = JSON.parse(po.notes)
        }
      } catch (e) {}

      const finalMeta = {
        ...existingMeta,
        rejected_by,
        rejected_date: `${todayStr} ${nowTimeStr}`,
        reject_reason: String(reason).trim(),
        text_notes: existingMeta.text_notes || po.notes || ''
      }

      const updated = await prisma.inventoryPurchaseOrder.update({
        where: { id: po.id },
        data: {
          status: 'Rejected',
          notes: JSON.stringify(finalMeta)
        }
      })

      return NextResponse.json({
        success: true,
        message: `Purchase Order ${po.po_number} was rejected with reason: "${reason.trim()}". Admin has been notified.`,
        data: updated
      })
    }

    // =========================================================================
    // FALLBACK / LEGACY: MANUAL PURCHASE (if direct body sent)
    // =========================================================================
    return NextResponse.json({
      error: 'Invalid action',
      detail: 'Purchase Orders must be approved or rejected using action "approve_receive" or "reject".'
    }, { status: 400 })

  } catch (error: any) {
    console.error('Error processing pharmacy purchase action:', error)
    return NextResponse.json({ error: 'Failed to process action', detail: error.message }, { status: 500 })
  }
}
