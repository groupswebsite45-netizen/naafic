export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateFutureExpiryDate, getLocalIsoDate } from '@/lib/validation'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search')

    const where: any = {}
    if (search) {
      where.OR = [
        { ref_no: { contains: search } },
        { item_name: { contains: search } },
        { supplier_name: { contains: search } },
        { batch_number: { contains: search } },
        { received_by: { contains: search } }
      ]
    }

    const stockIns = await prisma.inventoryStockIn.findMany({
      where,
      include: {
        item: true,
        supplier: true
      },
      orderBy: { created_at: 'desc' }
    })

    return NextResponse.json({
      success: true,
      data: stockIns
    })
  } catch (error: any) {
    console.error('List stock in error:', error)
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
      supplier_id,
      supplier_name,
      batch_number,
      purchase_price = 0,
      expiry_date,
      location = 'Central Depot Shelf A-01',
      received_by = 'Admin / Depot Officer',
      date_received = new Date().toISOString().split('T')[0],
      notes = ''
    } = body

    let cleanExpiryDate: string | null = expiry_date ? String(expiry_date).trim() : null
    if (cleanExpiryDate) {
      const expRes = validateFutureExpiryDate(cleanExpiryDate, false, 'Stock-in expiry date')
      if (!expRes.valid) {
        return NextResponse.json({ success: false, error: expRes.error, detail: expRes.error }, { status: 400 })
      }
      cleanExpiryDate = expRes.value
    }

    const qty = Math.max(1, Number(quantity) || 1)
    const refNo = `GRN-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`
    const batchNo = batch_number?.trim() || `BAT-${Date.now().toString().slice(-4)}`
    const todayStr = date_received || getLocalIsoDate(0)

    const result = await prisma.$transaction(async (tx) => {
      // Find or create item
      let item = null
      if (item_id) {
        item = await tx.inventoryItem.findUnique({ where: { id: Number(item_id) } })
      }
      if (!item && item_name) {
        item = await tx.inventoryItem.findFirst({ where: { name: item_name.trim() } })
      }

      let prevStock = 0
      let newStock = qty

      if (item) {
        prevStock = Number(item.quantity) || 0
        newStock = prevStock + qty

        let itemStatus = 'In Stock'
        if (expiry_date && expiry_date < todayStr) {
          itemStatus = 'Expired'
        } else if (newStock <= 0) {
          itemStatus = 'Out of Stock'
        } else if (newStock <= (Number(item.min_stock) || 0)) {
          itemStatus = 'Low Stock'
        }

        await tx.inventoryItem.update({
          where: { id: item.id },
          data: {
            quantity: newStock,
            batch_number: batchNo,
            expiry_date: expiry_date || item.expiry_date,
            purchase_price: Number(purchase_price) || item.purchase_price,
            location: location || item.location,
            status: itemStatus
          }
        })
      } else {
        item = await tx.inventoryItem.create({
          data: {
            item_code: `ITM-${Date.now().toString().slice(-6)}`,
            name: (item_name || 'Hospital Supply Item').trim(),
            category_name: 'General',
            item_type: 'Consumable',
            unit,
            quantity: qty,
            min_stock: 10,
            purchase_price: Number(purchase_price) || 0,
            supplier_id: supplier_id ? Number(supplier_id) : null,
            supplier_name: supplier_name?.trim() || null,
            batch_number: batchNo,
            expiry_date: expiry_date || null,
            location,
            status: 'In Stock'
          }
        })
      }

      // If item is a Medicine, also create/sync with Pharmacy catalog
      if (item.item_type === 'Medicine' || item.category_name === 'Medicines') {
        let med = await tx.medicine.findFirst({
          where: {
            OR: [
              { name: item.name },
              { normalized_key: item.name.toLowerCase().replace(/[^a-z0-9]/g, '') }
            ]
          }
        })

        if (!med) {
          med = await tx.medicine.create({
            data: {
              medicine_id: `MED-${Date.now().toString().slice(-6)}`,
              name: item.name,
              dosage_form: 'Tablet',
              category: 'General',
              batch_no: batchNo,
              quantity: qty,
              min_threshold: 20,
              expiry_date: expiry_date || null,
              supplier: supplier_name?.trim() || item.supplier_name,
              purchase_price: Number(purchase_price) || 0,
              selling_price: (Number(purchase_price) || 0) * 1.3,
              status: 'In Stock'
            }
          })
        }

        await tx.medicineBatch.create({
          data: {
            batch_id: `BAT-${Date.now().toString().slice(-6)}`,
            medicine_id: med.id,
            medicine_name: med.name,
            batch_number: batchNo,
            quantity: qty,
            initial_quantity: qty,
            expiry_date: expiry_date || '2028-12-31',
            supplier: supplier_name?.trim() || item.supplier_name,
            purchase_price: Number(purchase_price) || 0,
            selling_price: (Number(purchase_price) || 0) * 1.3,
            received_date: todayStr,
            status: 'Active',
            notes: `Direct stock-in via GRN ${refNo}`
          }
        })
      }

      // Create Stock In Record
      const stockIn = await tx.inventoryStockIn.create({
        data: {
          ref_no: refNo,
          item_id: item.id,
          item_name: item.name,
          quantity: qty,
          unit,
          supplier_id: supplier_id ? Number(supplier_id) : null,
          supplier_name: supplier_name?.trim() || item.supplier_name,
          batch_number: batchNo,
          purchase_price: Number(purchase_price) || 0,
          expiry_date: expiry_date || null,
          location,
          received_by,
          date_received: todayStr,
          notes
        }
      })

      // Create Audit Log Transaction
      await tx.inventoryTransaction.create({
        data: {
          transaction_id: `TXN-IN-${Date.now().toString().slice(-6)}`,
          medicine_name: item.name,
          batch_number: batchNo,
          transaction_type: 'STOCK_IN',
          quantity: qty,
          previous_stock: prevStock,
          remaining_stock: newStock,
          reference_id: refNo,
          user_name: received_by,
          notes: `Stock In: Received ${qty} ${unit} under ${refNo}. Stock: ${prevStock} -> ${newStock}. ${notes}`
        }
      })

      return stockIn
    })

    return NextResponse.json({
      success: true,
      message: `✓ Stock In recorded successfully (${refNo}).`,
      data: result
    })
  } catch (error: any) {
    console.error('Create stock in error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
