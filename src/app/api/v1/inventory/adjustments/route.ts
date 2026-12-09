export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const reason = searchParams.get('reason')
    const search = searchParams.get('search')

    const where: any = {}
    if (reason && reason !== 'All' && reason !== 'ALL') {
      where.reason = reason
    }
    if (search) {
      where.OR = [
        { item_name: { contains: search } },
        { reason: { contains: search } },
        { adjusted_by: { contains: search } },
        { notes: { contains: search } }
      ]
    }

    const adjustments = await prisma.inventoryStockAdjustment.findMany({
      where,
      include: {
        item: true
      },
      orderBy: { created_at: 'desc' }
    })

    return NextResponse.json({
      success: true,
      data: adjustments
    })
  } catch (error: any) {
    console.error('List stock adjustments error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      item_id,
      item_name,
      actual_qty,
      adjustment, // can be positive or negative
      reason = 'Physical Count Correction', // Damaged, Expired, Lost, Physical Count Correction, Returned
      adjusted_by = 'Admin / QA Officer',
      date = new Date().toISOString().split('T')[0],
      notes = ''
    } = body

    const result = await prisma.$transaction(async (tx) => {
      let item = null
      if (item_id) {
        item = await tx.inventoryItem.findUnique({ where: { id: Number(item_id) } })
      }
      if (!item && item_name) {
        item = await tx.inventoryItem.findFirst({ where: { name: item_name.trim() } })
      }

      if (!item) {
        throw new Error(`Item '${item_name || item_id}' not found in inventory.`)
      }

      const currentQty = Number(item.quantity) || 0
      let finalActualQty = currentQty
      let finalAdj = 0

      if (actual_qty !== undefined) {
        finalActualQty = Math.max(0, Number(actual_qty))
        finalAdj = finalActualQty - currentQty
      } else if (adjustment !== undefined) {
        finalAdj = Number(adjustment)
        finalActualQty = Math.max(0, currentQty + finalAdj)
      }

      let itemStatus = 'In Stock'
      if (finalActualQty <= 0) {
        itemStatus = 'Out of Stock'
      } else if (finalActualQty <= (Number(item.min_stock) || 0)) {
        itemStatus = 'Low Stock'
      }

      // Update InventoryItem
      await tx.inventoryItem.update({
        where: { id: item.id },
        data: {
          quantity: finalActualQty,
          status: itemStatus
        }
      })

      // If item is a Medicine and adjusting for damaged/expired, also adjust Pharmacy master if needed
      if ((item.item_type === 'Medicine' || item.category_name === 'Medicines') && (reason === 'Damaged' || reason === 'Expired')) {
        let med = await tx.medicine.findFirst({
          where: {
            OR: [
              { name: item.name },
              { normalized_key: item.name.toLowerCase().replace(/[^a-z0-9]/g, '') }
            ]
          }
        })
        if (med && finalAdj < 0) {
          const medCurrent = Number(med.quantity) || 0
          const medNew = Math.max(0, medCurrent + finalAdj)
          await tx.medicine.update({
            where: { id: med.id },
            data: {
              quantity: medNew,
              status: medNew <= 0 ? 'Out of Stock' : (medNew <= med.min_threshold ? 'Low Stock' : 'In Stock')
            }
          })
        }
      }

      // Create Adjustment Record
      const adjRecord = await tx.inventoryStockAdjustment.create({
        data: {
          item_id: item.id,
          item_name: item.name,
          current_qty: currentQty,
          actual_qty: finalActualQty,
          adjustment: finalAdj,
          reason,
          adjusted_by,
          date: date || new Date().toISOString().split('T')[0],
          notes
        }
      })

      // Create Audit Log Transaction
      const typeMap: Record<string, string> = {
        'Damaged': 'ADJUSTMENT_DAMAGED',
        'Expired': 'ADJUSTMENT_EXPIRED',
        'Lost': 'ADJUSTMENT_LOST',
        'Returned': 'RETURN',
        'Physical Count Correction': 'ADJUSTMENT_COUNT'
      }

      await tx.inventoryTransaction.create({
        data: {
          transaction_id: `TXN-ADJ-${Date.now().toString().slice(-6)}`,
          medicine_name: item.name,
          batch_number: item.batch_number || 'N/A',
          transaction_type: typeMap[reason] || 'STOCK_ADJUSTMENT',
          quantity: Math.abs(finalAdj),
          previous_stock: currentQty,
          remaining_stock: finalActualQty,
          reference_id: `ADJ-${adjRecord.id}`,
          user_name: adjusted_by,
          notes: `Stock Adjustment (${reason}): ${finalAdj >= 0 ? `+${finalAdj}` : finalAdj} ${item.unit}. Stock: ${currentQty} -> ${finalActualQty}. ${notes}`
        }
      })

      return adjRecord
    })

    return NextResponse.json({
      success: true,
      message: `✓ Stock adjustment recorded successfully.`,
      data: result
    })
  } catch (error: any) {
    console.error('Create stock adjustment error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
