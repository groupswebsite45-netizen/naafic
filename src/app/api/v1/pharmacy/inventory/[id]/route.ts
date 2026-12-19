export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole } from '@/lib/userIsolation'
import { validateFutureExpiryDate } from '@/lib/validation'

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const currentUser = await getCurrentUser(req).catch(() => null)
    const isAdmin = Boolean(currentUser && isAdminRole(currentUser))
    const medId = Number(params.id)
    if (isNaN(medId)) {
      return NextResponse.json({ detail: 'Invalid medicine ID' }, { status: 400 })
    }

    const todayStr = new Date().toISOString().split('T')[0]

    const medicine = await prisma.medicine.findUnique({
      where: { id: medId }
    })

    if (!medicine) {
      return NextResponse.json({ detail: 'Medicine not found' }, { status: 404 })
    }

    // Fetch batches for this medicine
    const batches = await prisma.medicineBatch.findMany({
      where: {
        OR: [
          { medicine_id: medicine.id },
          { medicine_name: medicine.name }
        ]
      },
      orderBy: { expiry_date: 'asc' }
    })

    // Fetch transaction history
    const transactions = await prisma.inventoryTransaction.findMany({
      where: {
        OR: [
          { medicine_id: medicine.id },
          { medicine_name: medicine.name }
        ]
      },
      orderBy: { created_at: 'desc' }
    })

    const totalStock = batches.length > 0
      ? batches.reduce((sum, b) => sum + b.quantity, 0)
      : medicine.quantity

    const validStock = batches.length > 0
      ? batches.filter(b => b.expiry_date >= todayStr).reduce((sum, b) => sum + b.quantity, 0)
      : medicine.quantity

    return NextResponse.json({
      ...medicine,
      purchase_price: isAdmin ? medicine.purchase_price : null,
      cost_hidden: !isAdmin,
      price_locked: true,
      total_stock: totalStock,
      valid_stock: validStock,
      batches: isAdmin ? batches : batches.map((b) => ({ ...b, purchase_price: null, cost_hidden: true })),
      transactions
    })
  } catch (err: any) {
    console.error('Get medicine details error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const medId = Number(params.id)
    if (isNaN(medId)) {
      return NextResponse.json({ detail: 'Invalid medicine ID' }, { status: 400 })
    }

    const body = await req.json()
    const {
      name,
      generic_name,
      brand,
      strength,
      dosage_form,
      category,
      min_threshold,
      supplier,
      purchase_price,
      selling_price,
      barcode,
      expiry_date,
      status
    } = body

    let validatedExpiry: string | undefined = undefined
    if (expiry_date !== undefined && expiry_date !== null && String(expiry_date).trim() !== '') {
      const expRes = validateFutureExpiryDate(expiry_date, false, 'Medicine expiry date')
      if (!expRes.valid) {
        return NextResponse.json({ detail: expRes.error, error: expRes.error }, { status: 400 })
      }
      validatedExpiry = expRes.value
    }

    const currentUser = await getCurrentUser(req).catch(() => null)
    const isAdmin = Boolean(currentUser && isAdminRole(currentUser))
    const existingMed = await prisma.medicine.findUnique({ where: { id: medId } })
    if (!existingMed) {
      return NextResponse.json({ detail: 'Medicine not found' }, { status: 404 })
    }

    if (!isAdmin) {
      const triedSellingChange =
        selling_price !== undefined &&
        Math.abs(Number(selling_price) - Number(existingMed.selling_price || 0)) > 0.001
      const triedPurchaseChange =
        purchase_price !== undefined &&
        Math.abs(Number(purchase_price) - Number(existingMed.purchase_price || 0)) > 0.001
      if (triedSellingChange || triedPurchaseChange) {
        return NextResponse.json(
          { detail: 'Forbidden: Only Hospital Administration can set or modify medicine purchase/selling prices.' },
          { status: 403 }
        )
      }
    }

    const updated = await prisma.medicine.update({
      where: { id: medId },
      data: {
        ...(name && { name }),
        ...(generic_name !== undefined && { generic_name }),
        ...(brand !== undefined && { brand }),
        ...(strength !== undefined && { strength }),
        ...(dosage_form && { dosage_form }),
        ...(category && { category }),
        ...(min_threshold !== undefined && { min_threshold: Number(min_threshold) }),
        ...(supplier !== undefined && { supplier }),
        ...(isAdmin && purchase_price !== undefined && { purchase_price: Number(purchase_price) }),
        ...(isAdmin && selling_price !== undefined && { selling_price: Number(selling_price) }),
        ...(barcode !== undefined && { barcode }),
        ...(validatedExpiry !== undefined && { expiry_date: validatedExpiry }),
        ...(status && { status })
      }
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    console.error('Update medicine error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const currentUser = await getCurrentUser(req).catch(() => null)
    if (!currentUser || !isAdminRole(currentUser)) {
      return NextResponse.json(
        { detail: 'Forbidden: Only Hospital Administration can delete medicines from the hospital formulary.' },
        { status: 403 }
      )
    }
    const medId = Number(params.id)
    if (isNaN(medId)) {
      return NextResponse.json({ detail: 'Invalid medicine ID' }, { status: 400 })
    }

    const medicine = await prisma.medicine.findUnique({
      where: { id: medId }
    })

    if (!medicine) {
      return NextResponse.json({ detail: 'Medicine not found' }, { status: 404 })
    }

    // Delete associated batches and inventory transactions
    await prisma.medicineBatch.deleteMany({
      where: {
        OR: [
          { medicine_id: medId },
          { medicine_name: medicine.name }
        ]
      }
    })

    await prisma.inventoryTransaction.deleteMany({
      where: {
        OR: [
          { medicine_id: medId },
          { medicine_name: medicine.name }
        ]
      }
    })

    // Delete the medicine master
    await prisma.medicine.delete({
      where: { id: medId }
    })

    return NextResponse.json({
      message: `Medicine '${medicine.name}' and its batches deleted successfully.`,
      id: medId
    })
  } catch (err: any) {
    console.error('Delete medicine error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const medId = Number(params.id)
    if (isNaN(medId)) {
      return NextResponse.json({ detail: 'Invalid medicine ID' }, { status: 400 })
    }

    const body = await req.json()
    const { action, quantity, notes } = body

    if (action !== 'REDUCE_STOCK') {
      return NextResponse.json({ detail: 'Unknown action' }, { status: 400 })
    }

    const qtyToReduce = Number(quantity)
    if (!qtyToReduce || qtyToReduce <= 0) {
      return NextResponse.json({ detail: 'Invalid quantity' }, { status: 400 })
    }

    const medicine = await prisma.medicine.findUnique({ where: { id: medId } })
    if (!medicine) {
      return NextResponse.json({ detail: 'Medicine not found' }, { status: 404 })
    }

    const todayStr = new Date().toISOString().split('T')[0]

    // Deduct from FIFO batches (earliest expiry first, non-expired only)
    const batches = await prisma.medicineBatch.findMany({
      where: {
        OR: [{ medicine_id: medId }, { medicine_name: medicine.name }],
        expiry_date: { gte: todayStr }
      },
      orderBy: { expiry_date: 'asc' }
    })

    let remaining = qtyToReduce
    for (const batch of batches) {
      if (remaining <= 0) break
      const deduct = Math.min(batch.quantity, remaining)
      await prisma.medicineBatch.update({
        where: { id: batch.id },
        data: { quantity: batch.quantity - deduct }
      })
      remaining -= deduct
    }

    // If batches didn't cover it, deduct from medicine master quantity directly
    const newQty = Math.max(0, medicine.quantity - qtyToReduce)
    const newStatus = newQty <= 0 ? 'Out of Stock' : newQty <= medicine.min_threshold ? 'Low Stock' : 'In Stock'

    const updated = await prisma.medicine.update({
      where: { id: medId },
      data: { quantity: newQty, status: newStatus }
    })

    // Log inventory transaction
    await prisma.inventoryTransaction.create({
      data: {
        transaction_id: `TXN-${Date.now().toString().slice(-6)}`,
        medicine_id: medId,
        medicine_name: medicine.name,
        transaction_type: 'STOCK_OUT',
        quantity: qtyToReduce,
        previous_stock: medicine.quantity,
        remaining_stock: newQty,
        user_name: 'Pharmacy Staff',
        notes: notes || `Stock reduced by ${qtyToReduce} units (debt issue)`
      }
    })

    return NextResponse.json({
      success: true,
      medicine: updated,
      previous_stock: medicine.quantity,
      reduced_by: qtyToReduce,
      new_stock: newQty
    })
  } catch (err: any) {
    console.error('Reduce stock error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
