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
    const rawId = params.id
    const itemId = parseInt(rawId, 10)

    const item = await prisma.inventoryItem.findFirst({
      where: {
        OR: [
          ...(isNaN(itemId) ? [] : [{ id: itemId }]),
          { item_code: rawId }
        ]
      },
      include: {
        category: true,
        supplier: true,
        stock_ins: {
          orderBy: { created_at: 'desc' }
        },
        stock_outs: {
          orderBy: { created_at: 'desc' }
        },
        adjustments: {
          orderBy: { created_at: 'desc' }
        }
      }
    })

    if (!item) {
      return NextResponse.json({ success: false, error: 'Item not found' }, { status: 404 })
    }

    // Fetch related purchase order items
    const poItems = await prisma.inventoryPurchaseOrderItem.findMany({
      where: {
        OR: [
          { item_id: item.id },
          { item_name: item.name }
        ]
      },
      include: {
        po: true
      },
      orderBy: { id: 'desc' }
    })

    // Fetch related pharmacy dispensing records if item is a medicine
    const dispensingRecords = await prisma.dispensingRecord.findMany({
      where: {
        OR: [
          { medicine_name: item.name },
          ...(item.generic_name ? [{ medicine_name: item.generic_name }] : []),
          { medicine_name: { contains: item.name } }
        ]
      },
      orderBy: { dispensed_at: 'desc' },
      take: 50
    })

    // Fetch related inventory transactions
    const transactions = await prisma.inventoryTransaction.findMany({
      where: {
        OR: [
          { medicine_name: item.name },
          { reference_id: item.item_code }
        ]
      },
      orderBy: { created_at: 'desc' },
      take: 50
    })

    // Fetch pharmacy batches for this item
    const batches = await prisma.medicineBatch.findMany({
      where: {
        OR: [
          { medicine_name: item.name },
          ...(item.generic_name ? [{ medicine_name: item.generic_name }] : [])
        ]
      },
      orderBy: { expiry_date: 'asc' }
    })

    // Fetch matching Pharmacy Medicine master to check Pharmacy-specific stock
    const pharmacyMed = await prisma.medicine.findFirst({
      where: {
        OR: [
          { name: item.name },
          ...(item.generic_name ? [{ name: item.generic_name }] : []),
          ...(item.generic_name ? [{ generic_name: item.generic_name }] : [])
        ]
      }
    })

    // Compute aggregated lifecycle figures from real transactions
    const totalOrderedFromPOs = poItems.reduce((sum, p) => sum + (Number(p.quantity_ordered || p.quantity) || 0), 0)
    const totalReceivedFromPOs = poItems.reduce((sum, p) => sum + (Number(p.quantity_received) || 0), 0)
    const totalStockInQty = item.stock_ins.reduce((sum, si) => sum + (Number(si.quantity) || 0), 0)
    const totalPurchased = Math.max(totalOrderedFromPOs, totalStockInQty)
    const totalReceived = totalStockInQty > 0 ? totalStockInQty : totalReceivedFromPOs

    // Departmental transfers
    const pharmacyTransfers = item.stock_outs.filter(so => so.department.toLowerCase().includes('pharmacy'))
    const totalTransferredToPharmacy = pharmacyTransfers.reduce((sum, so) => sum + (Number(so.quantity) || 0), 0)

    // Other departments transfers
    const otherTransfers = item.stock_outs.filter(so => !so.department.toLowerCase().includes('pharmacy'))
    const totalIssuedOtherDepts = otherTransfers.reduce((sum, so) => sum + (Number(so.quantity) || 0), 0)

    // Dispensed / Sold
    const totalDispensedToPatients = dispensingRecords.reduce((sum, dr) => sum + (Number(dr.quantity) || 0), 0)
    const posSalesTransactions = transactions.filter(t => t.transaction_type === 'POS_SALE' || t.transaction_type === 'SALE')
    const totalSoldPOS = posSalesTransactions.reduce((sum, t) => sum + (Number(t.quantity) || 0), 0)
    const totalDispensedAndSold = totalDispensedToPatients + totalSoldPOS

    // Adjustments
    const damagedQty = item.adjustments.filter(a => a.reason === 'Damaged').reduce((sum, a) => sum + Math.abs(Number(a.adjustment) || 0), 0)
    const expiredQty = item.adjustments.filter(a => a.reason === 'Expired').reduce((sum, a) => sum + Math.abs(Number(a.adjustment) || 0), 0)

    // Stock quantities
    const centralDepotStock = Number(item.quantity) || 0
    const pharmacyAvailableStock = pharmacyMed ? (Number(pharmacyMed.quantity) || 0) : batches.reduce((sum, b) => sum + (Number(b.quantity) || 0), 0)
    const totalHospitalStock = centralDepotStock + (item.item_type === 'Medicine' ? pharmacyAvailableStock : 0)

    const todayStr = new Date().toISOString().split('T')[0]
    let computedStatus = 'In Stock'
    if (item.expiry_date && item.expiry_date < todayStr) {
      computedStatus = 'Expired'
    } else if (centralDepotStock <= 0 && pharmacyAvailableStock <= 0) {
      computedStatus = 'Out of Stock'
    } else if (centralDepotStock <= (Number(item.min_stock) || 0)) {
      computedStatus = 'Low Stock'
    }

    return NextResponse.json({
      success: true,
      data: {
        item: {
          ...item,
          status: computedStatus
        },
        lifecycle: {
          totalPurchased,
          totalReceived,
          totalTransferredToPharmacy,
          totalIssuedOtherDepts,
          totalDispensedToPatients,
          totalSoldPOS,
          totalDispensedAndSold,
          damagedQty,
          expiredQty,
          centralDepotStock,
          pharmacyAvailableStock,
          totalHospitalStock,
          unitCost: item.purchase_price,
          unitSelling: item.selling_price || item.purchase_price,
          totalDepotValue: centralDepotStock * item.purchase_price,
          totalHospitalValue: totalHospitalStock * item.purchase_price
        },
        purchaseOrders: poItems.map(p => ({
          id: p.id,
          po_id: p.po_id,
          po_number: p.po?.po_number,
          order_date: p.po?.order_date,
          supplier_name: p.po?.supplier_name,
          quantity_ordered: p.quantity_ordered || p.quantity,
          quantity_received: p.quantity_received || 0,
          quantity_damaged: p.quantity_damaged || 0,
          unit_price: p.unit_price,
          total: p.total,
          status: p.status || p.po?.status
        })),
        stockIns: item.stock_ins,
        stockOuts: item.stock_outs,
        adjustments: item.adjustments,
        dispensingRecords: dispensingRecords.slice(0, 25),
        transactions: transactions.slice(0, 25),
        batches
      }
    })
  } catch (error: any) {
    console.error('Get item details error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const rawId = params.id
    const itemId = parseInt(rawId, 10)
    const body = await req.json()

    const item = await prisma.inventoryItem.findFirst({
      where: {
        OR: [
          ...(isNaN(itemId) ? [] : [{ id: itemId }]),
          { item_code: rawId }
        ]
      }
    })

    if (!item) {
      return NextResponse.json({ success: false, error: 'Item not found' }, { status: 404 })
    }

    const {
      name,
      generic_name,
      brand,
      category_name,
      category_id,
      item_type,
      description,
      unit,
      min_stock,
      reorder_level,
      purchase_price,
      selling_price,
      supplier_name,
      supplier_id,
      batch_number,
      mfg_date,
      expiry_date,
      location
    } = body

    const resolvedType = String(item_type !== undefined ? item_type : item.item_type || '').toLowerCase()
    let validatedExpiry = expiry_date
    if (expiry_date !== undefined && expiry_date !== null && String(expiry_date).trim() !== '' && resolvedType !== 'equipment') {
      const expRes = validateFutureExpiryDate(expiry_date, false, 'Item expiry date')
      if (!expRes.valid) {
        return NextResponse.json({ success: false, error: expRes.error, detail: expRes.error }, { status: 400 })
      }
      validatedExpiry = expRes.value
    }

    const updated = await prisma.inventoryItem.update({
      where: { id: item.id },
      data: {
        name: name !== undefined ? name.trim() : item.name,
        generic_name: generic_name !== undefined ? generic_name?.trim() : item.generic_name,
        brand: brand !== undefined ? brand?.trim() : item.brand,
        category_id: category_id !== undefined ? (category_id ? Number(category_id) : null) : item.category_id,
        category_name: category_name !== undefined ? category_name : item.category_name,
        item_type: item_type !== undefined ? item_type : item.item_type,
        description: description !== undefined ? description : item.description,
        unit: unit !== undefined ? unit : item.unit,
        min_stock: min_stock !== undefined ? Math.max(0, Number(min_stock)) : item.min_stock,
        reorder_level: reorder_level !== undefined ? Math.max(0, Number(reorder_level)) : item.reorder_level,
        purchase_price: purchase_price !== undefined ? Math.max(0, Number(purchase_price)) : item.purchase_price,
        selling_price: selling_price !== undefined ? Math.max(0, Number(selling_price)) : item.selling_price,
        supplier_id: supplier_id !== undefined ? (supplier_id ? Number(supplier_id) : null) : item.supplier_id,
        supplier_name: supplier_name !== undefined ? supplier_name?.trim() : item.supplier_name,
        batch_number: batch_number !== undefined ? batch_number?.trim() : item.batch_number,
        mfg_date: mfg_date !== undefined ? mfg_date : item.mfg_date,
        expiry_date: validatedExpiry !== undefined ? validatedExpiry : item.expiry_date,
        location: location !== undefined ? location?.trim() : item.location
      }
    })

    return NextResponse.json({
      success: true,
      message: `Item '${updated.name}' updated successfully.`,
      data: updated
    })
  } catch (error: any) {
    console.error('Update inventory item error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const rawId = params.id
    const itemId = parseInt(rawId, 10)

    const item = await prisma.inventoryItem.findFirst({
      where: {
        OR: [
          ...(isNaN(itemId) ? [] : [{ id: itemId }]),
          { item_code: rawId }
        ]
      }
    })

    if (!item) {
      return NextResponse.json({ success: false, error: 'Item not found' }, { status: 404 })
    }

    await prisma.inventoryItem.delete({
      where: { id: item.id }
    })

    return NextResponse.json({
      success: true,
      message: `Item '${item.name}' deleted successfully.`
    })
  } catch (error: any) {
    console.error('Delete inventory item error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
