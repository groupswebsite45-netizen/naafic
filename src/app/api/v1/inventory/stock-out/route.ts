export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const department = searchParams.get('department')
    const search = searchParams.get('search')

    const where: any = {}
    if (department && department !== 'All' && department !== 'ALL') {
      where.department = department
    }
    if (search) {
      where.OR = [
        { ref_no: { contains: search } },
        { item_name: { contains: search } },
        { department: { contains: search } },
        { reason: { contains: search } },
        { issued_by: { contains: search } }
      ]
    }

    const stockOuts = await prisma.inventoryStockOut.findMany({
      where,
      include: {
        item: true
      },
      orderBy: { created_at: 'desc' }
    })

    return NextResponse.json({
      success: true,
      data: stockOuts
    })
  } catch (error: any) {
    console.error('List stock out error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      item_id,
      item_name,
      quantity,
      unit = 'Units',
      department = 'Pharmacy',
      reason = 'Department replenishment',
      issued_by = 'Admin / Depot Officer',
      date = new Date().toISOString().split('T')[0],
      notes = ''
    } = body

    const qty = Math.max(1, Number(quantity) || 1)
    const refNo = `ISS-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`
    const todayStr = date || new Date().toISOString().split('T')[0]

    const result = await prisma.$transaction(async (tx) => {
      // Find item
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

      const prevStock = Number(item.quantity) || 0
      if (prevStock < qty) {
        throw new Error(`🚫 INSUFFICIENT STOCK: Cannot issue ${qty} ${item.unit}. Only ${prevStock} ${item.unit} available in Central Depot.`)
      }

      const newStock = prevStock - qty
      let itemStatus = 'In Stock'
      if (newStock <= 0) {
        itemStatus = 'Out of Stock'
      } else if (newStock <= (Number(item.min_stock) || 0)) {
        itemStatus = 'Low Stock'
      }

      // Update InventoryItem
      await tx.inventoryItem.update({
        where: { id: item.id },
        data: {
          quantity: newStock,
          status: itemStatus
        }
      })

      // If transferred to Pharmacy, increase Pharmacy stock
      if (department.toLowerCase().includes('pharmacy') && (item.item_type === 'Medicine' || item.category_name === 'Medicines')) {
        let med = await tx.medicine.findFirst({
          where: {
            OR: [
              { name: item.name },
              { normalized_key: item.name.toLowerCase().replace(/[^a-z0-9]/g, '') }
            ]
          }
        })

        if (med) {
          await tx.medicine.update({
            where: { id: med.id },
            data: {
              quantity: { increment: qty },
              status: 'In Stock'
            }
          })
        }
      }

      // Create Stock Out record
      const stockOut = await tx.inventoryStockOut.create({
        data: {
          ref_no: refNo,
          item_id: item.id,
          item_name: item.name,
          quantity: qty,
          unit: item.unit || unit,
          department,
          reason,
          issued_by,
          date: todayStr,
          notes
        }
      })

      // Create Audit Log Transaction
      await tx.inventoryTransaction.create({
        data: {
          transaction_id: `TXN-OUT-${Date.now().toString().slice(-6)}`,
          medicine_name: item.name,
          batch_number: item.batch_number || 'N/A',
          transaction_type: department.toLowerCase().includes('pharmacy') ? 'TRANSFER_TO_PHARMACY' : 'STOCK_OUT',
          quantity: qty,
          previous_stock: prevStock,
          remaining_stock: newStock,
          reference_id: refNo,
          user_name: issued_by,
          notes: `Issued ${qty} ${item.unit} to ${department}. Reason: ${reason}. Depot stock: ${prevStock} -> ${newStock}.`
        }
      })

      return stockOut
    })

    return NextResponse.json({
      success: true,
      message: `✓ Stock issue recorded successfully (${refNo}).`,
      data: result
    })
  } catch (error: any) {
    console.error('Create stock out error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
