export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status') // 'ALL', 'PENDING', 'APPROVED', 'FULFILLED', 'REJECTED'
    const urgency = searchParams.get('urgency')

    const where: any = {}
    if (status && status !== 'ALL' && status !== 'All') {
      where.status = status
    }
    if (urgency && urgency !== 'ALL' && urgency !== 'All') {
      where.urgency = urgency
    }

    const requests = await prisma.pharmacyStockRequest.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    // Fetch corresponding depot items to show current central stock availability alongside each request
    const itemNames = requests.map(r => r.item_name)
    const depotItems = await prisma.inventoryItem.findMany({
      where: {
        name: { in: itemNames }
      }
    })
    const depotStockMap = new Map(depotItems.map(i => [i.name.toLowerCase(), i.quantity]))

    const enrichedRequests = requests.map(r => ({
      ...r,
      depot_available_stock: depotStockMap.get(r.item_name.toLowerCase()) ?? 0
    }))

    return NextResponse.json({
      success: true,
      data: enrichedRequests,
      summary: {
        total: requests.length,
        pending: requests.filter(r => r.status === 'PENDING').length,
        approved: requests.filter(r => r.status === 'APPROVED').length,
        fulfilled: requests.filter(r => r.status === 'FULFILLED').length,
        rejected: requests.filter(r => r.status === 'REJECTED').length
      }
    })
  } catch (error: any) {
    console.error('List pharmacy stock requests error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      item_name,
      item_id,
      category = 'Medicine',
      quantity_requested,
      unit = 'Boxes',
      urgency = 'Normal', // Normal, High, Urgent
      requested_by = 'Staff Pharmacist',
      reason = 'Low pharmacy shelf stock',
      notes = ''
    } = body

    if (!item_name || !item_name.trim()) {
      return NextResponse.json({ success: false, error: 'Item name is required.' }, { status: 400 })
    }

    const qty = Math.max(1, Number(quantity_requested) || 1)
    const reqNo = `REQ-PHARM-${Date.now().toString().slice(-6)}`

    const newRequest = await prisma.pharmacyStockRequest.create({
      data: {
        request_no: reqNo,
        item_id: item_id ? Number(item_id) : null,
        item_name: item_name.trim(),
        category,
        quantity_requested: qty,
        quantity_approved: qty,
        unit,
        urgency,
        status: 'PENDING',
        requested_by,
        reason,
        notes
      }
    })

    // Also create notification for Admin
    try {
      await prisma.notification.create({
        data: {
          title: `New Pharmacy Stock Request: ${item_name} (${qty} ${unit})`,
          message: `${requested_by} submitted a ${urgency} restock request for ${qty} ${unit} of '${item_name}'. Reason: ${reason}`,
          type: 'STOCK_REQUEST',
          priority: urgency === 'Urgent' ? 'CRITICAL' : (urgency === 'High' ? 'HIGH' : 'NORMAL'),
          recipient_role: 'ADMIN',
          related_entity: 'pharmacy_stock_requests',
          related_entity_id: String(newRequest.id)
        }
      })
    } catch (nErr) {
      console.warn('Could not create notification for stock request:', nErr)
    }

    return NextResponse.json({
      success: true,
      message: `Stock request ${reqNo} submitted to Central Inventory successfully.`,
      data: newRequest
    })
  } catch (error: any) {
    console.error('Create pharmacy stock request error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      id,
      request_no,
      action, // 'APPROVE', 'REJECT', 'FULFILL', 'TRANSFER'
      quantity_approved,
      approved_by = 'Admin / Inventory Manager',
      fulfilled_by = 'Admin / Depot Officer',
      reason = '',
      notes = ''
    } = body

    const request = await prisma.pharmacyStockRequest.findFirst({
      where: {
        OR: [
          ...(id ? [{ id: Number(id) }] : []),
          ...(request_no ? [{ request_no }] : [])
        ]
      }
    })

    if (!request) {
      return NextResponse.json({ success: false, error: 'Pharmacy stock request not found.' }, { status: 404 })
    }

    if (request.status === 'FULFILLED') {
      return NextResponse.json({ success: false, error: 'This stock request has already been fulfilled.' }, { status: 400 })
    }

    const todayStr = new Date().toISOString().split('T')[0]

    // Action 1: Reject
    if (action === 'REJECT') {
      const updated = await prisma.pharmacyStockRequest.update({
        where: { id: request.id },
        data: {
          status: 'REJECTED',
          approved_by,
          notes: notes || reason || 'Request declined by inventory administrator.'
        }
      })
      return NextResponse.json({
        success: true,
        message: `Request ${request.request_no} has been rejected.`,
        data: updated
      })
    }

    // Action 2: Approve
    if (action === 'APPROVE') {
      const approvedQty = Number(quantity_approved) > 0 ? Number(quantity_approved) : request.quantity_requested
      const updated = await prisma.pharmacyStockRequest.update({
        where: { id: request.id },
        data: {
          status: 'APPROVED',
          quantity_approved: approvedQty,
          approved_by,
          notes: notes || `Approved for ${approvedQty} ${request.unit} by ${approved_by}`
        }
      })
      return NextResponse.json({
        success: true,
        message: `Request ${request.request_no} approved for ${approvedQty} ${request.unit}.`,
        data: updated
      })
    }

    // Action 3: Fulfill / Transfer Stock from Central Depot to Pharmacy
    if (action === 'FULFILL' || action === 'TRANSFER') {
      const qtyToTransfer = Number(quantity_approved) > 0 ? Number(quantity_approved) : (request.quantity_approved || request.quantity_requested)

      const result = await prisma.$transaction(async (tx) => {
        // 1. Check Central Depot Stock
        let invItem = null
        if (request.item_id) {
          invItem = await tx.inventoryItem.findUnique({ where: { id: request.item_id } })
        }
        if (!invItem) {
          invItem = await tx.inventoryItem.findFirst({
            where: {
              OR: [
                { name: request.item_name },
                { generic_name: request.item_name }
              ]
            }
          })
        }

        const currentDepotStock = Number(invItem?.quantity) || 0

        if (currentDepotStock < qtyToTransfer) {
          throw new Error(`🚫 INSUFFICIENT CENTRAL STOCK: Central Depot has ${currentDepotStock} ${request.unit} of '${request.item_name}', but transfer requires ${qtyToTransfer} ${request.unit}. Please order/receive stock first.`)
        }

        // 2. Decrement Central Depot Stock
        const newDepotStock = currentDepotStock - qtyToTransfer
        let newStatus = 'In Stock'
        if (newDepotStock <= 0) {
          newStatus = 'Out of Stock'
        } else if (newDepotStock <= (Number(invItem?.min_stock) || 0)) {
          newStatus = 'Low Stock'
        }

        if (invItem) {
          await tx.inventoryItem.update({
            where: { id: invItem.id },
            data: {
              quantity: newDepotStock,
              status: newStatus
            }
          })
        }

        // 3. Increment Pharmacy Medicine & Batch Stock
        let med = await tx.medicine.findFirst({
          where: {
            OR: [
              { name: request.item_name },
              { generic_name: request.item_name }
            ]
          }
        })

        const batchNo = invItem?.batch_number || `BAT-${Date.now().toString().slice(-4)}`
        const expiryDate = invItem?.expiry_date || '2028-12-31'
        const unitCost = Number(invItem?.purchase_price) || 0
        const sellingPrice = Number(invItem?.selling_price) || (unitCost * 1.3)

        if (!med) {
          med = await tx.medicine.create({
            data: {
              medicine_id: `MED-${Date.now().toString().slice(-6)}`,
              name: request.item_name,
              dosage_form: 'Tablet',
              category: 'General',
              batch_no: batchNo,
              quantity: qtyToTransfer,
              min_threshold: 20,
              expiry_date: expiryDate,
              supplier: invItem?.supplier_name || 'Central Depot',
              purchase_price: unitCost,
              selling_price: sellingPrice,
              status: 'In Stock'
            }
          })
        } else {
          await tx.medicine.update({
            where: { id: med.id },
            data: {
              quantity: { increment: qtyToTransfer },
              status: 'In Stock'
            }
          })
        }

        // Create or update batch in pharmacy
        await tx.medicineBatch.create({
          data: {
            batch_id: `BAT-${Date.now().toString().slice(-6)}`,
            medicine_id: med.id,
            medicine_name: med.name,
            batch_number: batchNo,
            quantity: qtyToTransfer,
            initial_quantity: qtyToTransfer,
            expiry_date: expiryDate,
            supplier: 'Central Depot Transfer',
            purchase_price: unitCost,
            selling_price: sellingPrice,
            received_date: todayStr,
            status: 'Active',
            notes: `Transferred from Central Depot per request ${request.request_no}.`
          }
        })

        // 4. Create InventoryStockOut record
        const issNo = `ISS-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`
        if (invItem) {
          await tx.inventoryStockOut.create({
            data: {
              ref_no: issNo,
              item_id: invItem.id,
              item_name: request.item_name,
              quantity: qtyToTransfer,
              unit: request.unit || 'Boxes',
              department: 'Pharmacy',
              reason: `Fulfillment of Pharmacy Stock Request ${request.request_no}`,
              issued_by: fulfilled_by,
              date: todayStr,
              notes: `Transferred ${qtyToTransfer} ${request.unit} to Main Pharmacy. ${notes}`
            }
          })
        }

        // 5. Create InventoryTransaction record
        await tx.inventoryTransaction.create({
          data: {
            transaction_id: `TXN-XFER-${Date.now().toString().slice(-6)}`,
            medicine_name: request.item_name,
            batch_number: batchNo,
            transaction_type: 'TRANSFER_TO_PHARMACY',
            quantity: qtyToTransfer,
            previous_stock: currentDepotStock,
            remaining_stock: newDepotStock,
            reference_id: request.request_no,
            user_name: fulfilled_by,
            notes: `Transferred ${qtyToTransfer} ${request.unit} from Central Depot to Pharmacy (Request: ${request.request_no}). Depot: ${currentDepotStock} -> ${newDepotStock}.`
          }
        })

        // 6. Update request status to FULFILLED
        const fulfilledRequest = await tx.pharmacyStockRequest.update({
          where: { id: request.id },
          data: {
            status: 'FULFILLED',
            quantity_approved: qtyToTransfer,
            approved_by: approved_by || fulfilled_by,
            fulfilled_by,
            fulfilled_at: new Date(),
            notes: `Stock transferred to Pharmacy by ${fulfilled_by} on ${todayStr}.`
          }
        })

        return {
          fulfilledRequest,
          transferredQty: qtyToTransfer,
          newDepotStock,
          newPharmacyStock: (Number(med.quantity) || 0) + qtyToTransfer
        }
      })

      return NextResponse.json({
        success: true,
        message: `✓ Successfully transferred ${result.transferredQty} ${request.unit} of '${request.item_name}' to Pharmacy. Central Depot remaining: ${result.newDepotStock}.`,
        data: result
      })
    }

    return NextResponse.json({ success: false, error: 'Invalid action specified.' }, { status: 400 })
  } catch (error: any) {
    console.error('Update pharmacy stock request error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
