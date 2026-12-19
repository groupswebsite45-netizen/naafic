export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole } from '@/lib/userIsolation'
import { validateFutureExpiryDate, getLocalIsoDate } from '@/lib/validation'

export async function GET(req: Request) {
  try {
    const currentUser = await getCurrentUser(req).catch(() => null)
    const isAdmin = Boolean(currentUser && isAdminRole(currentUser))
    const { searchParams } = new URL(req.url)
    const medicineName = searchParams.get('medicine_name')
    const medicineId = searchParams.get('medicine_id')
    const filter = searchParams.get('filter') // low, out, expiring_soon, expired
    const rawDays = parseInt(searchParams.get('days') || '30', 10)
    const windowDays = !isNaN(rawDays) && rawDays > 0 && rawDays <= 365 ? rawDays : 30

    const todayStr = getLocalIsoDate(0)
    const inWindowStr = getLocalIsoDate(windowDays)

    const where: any = {}
    if (medicineId) where.medicine_id = Number(medicineId)
    if (medicineName) where.medicine_name = { contains: medicineName }

    if (filter === 'low') {
      where.quantity = { gt: 0, lte: 25 }
    } else if (filter === 'out') {
      where.quantity = 0
    } else if (filter === 'expiring_soon') {
      where.quantity = { gt: 0 }
      where.expiry_date = { gte: todayStr, lte: inWindowStr }
    } else if (filter === 'expired') {
      where.expiry_date = { lt: todayStr }
    }

    const batches = await prisma.medicineBatch.findMany({
      where,
      orderBy: { expiry_date: 'asc' } // FEFO Order: Earliest expiry first
    })

    const todayMidnight = new Date(`${todayStr}T00:00:00`).getTime()
    const enriched = batches.map((b) => {
      const exp = (b.expiry_date || '').trim().slice(0, 10)
      let daysUntil: number | null = null
      if (/^\d{4}-\d{2}-\d{2}$/.test(exp)) {
        const expMidnight = new Date(`${exp}T00:00:00`).getTime()
        daysUntil = Math.round((expMidnight - todayMidnight) / 86400000)
      }
      const isExpired = exp !== '' && exp < todayStr
      const isExpiringSoon = !isExpired && exp !== '' && exp >= todayStr && exp <= inWindowStr && Number(b.quantity || 0) > 0
      const computedStatus = isExpired
        ? 'Expired'
        : isExpiringSoon
          ? 'Expiring Soon'
          : Number(b.quantity || 0) <= 0
            ? 'Depleted'
            : 'Active'
      return {
        ...b,
        purchase_price: isAdmin ? b.purchase_price : null,
        cost_hidden: !isAdmin,
        expiry_date: exp || b.expiry_date,
        days_until_expiry: daysUntil,
        is_expired: isExpired,
        is_expiring_soon: isExpiringSoon,
        computed_status: computedStatus
      }
    })

    return NextResponse.json(enriched)
  } catch (err: any) {
    console.error('List medicine batches error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const currentUser = await getCurrentUser(req).catch(() => null)
    if (!currentUser || !isAdminRole(currentUser)) {
      return NextResponse.json(
        {
          detail:
            'Forbidden: Pharmacists cannot add standalone batches directly. Please receive stock from an Admin Supplier Boono or Opening Stock voucher.',
        },
        { status: 403 }
      )
    }
    const body = await req.json()
    const {
      medicine_id,
      medicine_name,
      batch_number,
      quantity,
      expiry_date,
      supplier,
      purchase_date,
      purchase_price,
      selling_price,
      received_date
    } = body

    if ((!medicine_name && !medicine_id) || !batch_number || !expiry_date) {
      return NextResponse.json(
        { detail: 'Medicine, batch number, and expiry date are required.' },
        { status: 400 }
      )
    }

    const expRes = validateFutureExpiryDate(expiry_date, true, 'Batch expiry date')
    if (!expRes.valid) {
      return NextResponse.json({ detail: expRes.error, error: expRes.error }, { status: 400 })
    }

    const qty = Math.max(1, Number(quantity) || 1)
    const todayStr = getLocalIsoDate(0)
    const cleanBatchNum = batch_number.trim()
    const cleanExpiry = expRes.value
    const isExpired = false

    const result = await prisma.$transaction(async (tx) => {
      // 1. Locate Medicine Master Record
      let med = null
      if (medicine_id) {
        med = await tx.medicine.findUnique({ where: { id: Number(medicine_id) } })
      }
      if (!med && medicine_name) {
        med = await tx.medicine.findFirst({
          where: {
            OR: [
              { name: { equals: medicine_name.trim() } },
              { name: { contains: medicine_name.trim() } }
            ]
          }
        })
      }

      if (!med) {
        throw new Error('Selected medicine master record not found.')
      }

      const prevTotalStock = med.quantity

      // 2. Check if a batch with the same batch_number exists for this medicine
      const existingBatch = await tx.medicineBatch.findFirst({
        where: {
          medicine_name: med.name,
          batch_number: cleanBatchNum
        }
      })

      let batchRecord: any = null
      let actionType = 'NEW_BATCH'

      if (existingBatch && existingBatch.expiry_date === cleanExpiry) {
        // Same medicine + same batch + same expiry -> Increment existing batch quantity
        actionType = 'EXISTING_BATCH_INCREMENT'
        const prevBatchQty = existingBatch.quantity
        const newBatchQty = prevBatchQty + qty
        const updatedBatchStatus = isExpired ? 'Expired' : newBatchQty <= 0 ? 'Out of Stock' : 'Active'

        batchRecord = await tx.medicineBatch.update({
          where: { id: existingBatch.id },
          data: {
            quantity: newBatchQty,
            initial_quantity: existingBatch.initial_quantity + qty,
            purchase_price: purchase_price ? Number(purchase_price) : existingBatch.purchase_price,
            selling_price: selling_price ? Number(selling_price) : existingBatch.selling_price,
            supplier: supplier || existingBatch.supplier,
            status: updatedBatchStatus
          }
        })
      } else {
        // New batch or same batch with different expiry -> Create separate batch record
        actionType = 'NEW_BATCH'
        const batchId = `BAT-${Date.now().toString().slice(-6)}`
        const batchStatus = isExpired ? 'Expired' : 'Active'

        batchRecord = await tx.medicineBatch.create({
          data: {
            batch_id: batchId,
            medicine_id: med.id,
            medicine_name: med.name,
            batch_number: cleanBatchNum,
            quantity: qty,
            initial_quantity: qty,
            expiry_date: cleanExpiry,
            supplier: supplier || med.supplier || 'Standard Supplier',
            purchase_price: Number(purchase_price) || med.purchase_price || 0.0,
            selling_price: Number(selling_price) || med.selling_price || 0.0,
            purchase_date: purchase_date || todayStr,
            received_date: received_date || todayStr,
            status: batchStatus
          }
        })
      }

      // 3. Recalculate and update Medicine Master total stock
      const allMedBatches = await tx.medicineBatch.findMany({
        where: {
          OR: [
            { medicine_id: med.id },
            { medicine_name: med.name }
          ]
        }
      })
      const newTotalStock = allMedBatches.reduce((acc, b) => acc + b.quantity, 0)
      const newStatus = newTotalStock <= 0 ? 'Out of Stock' : newTotalStock <= med.min_threshold ? 'Low Stock' : 'In Stock'

      const updatedMed = await tx.medicine.update({
        where: { id: med.id },
        data: {
          quantity: newTotalStock,
          status: newStatus,
          supplier: supplier || med.supplier
        }
      })

      // 4. Create Audit Log Transaction
      await tx.inventoryTransaction.create({
        data: {
          transaction_id: `TXN-${Date.now().toString().slice(-6)}`,
          medicine_id: med.id,
          medicine_name: med.name,
          batch_id: batchRecord.batch_id,
          batch_number: cleanBatchNum,
          transaction_type: 'STOCK_IN',
          quantity: qty,
          previous_stock: prevTotalStock,
          remaining_stock: newTotalStock,
          user_name: 'Pharmacy Staff',
          notes: actionType === 'EXISTING_BATCH_INCREMENT'
            ? `Stock added (+${qty} units) to existing batch ${cleanBatchNum} (Expiry: ${cleanExpiry}) for ${med.name}`
            : `New stock batch ${cleanBatchNum} (+${qty} units, Expiry: ${cleanExpiry}) received for ${med.name}`
        }
      })

      return {
        success: true,
        action: actionType,
        medicine: updatedMed,
        batch: batchRecord,
        previous_total_stock: prevTotalStock,
        added_quantity: qty,
        new_total_stock: newTotalStock,
        message: actionType === 'EXISTING_BATCH_INCREMENT'
          ? `✓ Added +${qty} units to existing Batch ${cleanBatchNum} for '${med.name}' (Total Stock: ${prevTotalStock} → ${newTotalStock})`
          : `✓ Created new Batch ${cleanBatchNum} with ${qty} units for '${med.name}' (Expiry: ${cleanExpiry})`
      }
    })

    return NextResponse.json(result, { status: 201 })
  } catch (err: any) {
    console.error('Receive stock error:', err)
    return NextResponse.json({ detail: err.message || 'Server error receiving stock' }, { status: 500 })
  }
}
