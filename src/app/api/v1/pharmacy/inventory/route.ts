export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole } from '@/lib/userIsolation'
import { validateNonNumericText, validateAmount, validateFutureExpiryDate, getLocalIsoDate } from '@/lib/validation'

function normalizeMedicineIdentity(
  name: string,
  genericName?: string | null,
  strength?: string | null,
  dosageForm?: string | null
) {
  const normName = (name || '').trim().toLowerCase().replace(/\s+/g, ' ')
  const normGeneric = (genericName || '').trim().toLowerCase().replace(/\s+/g, ' ')
  const normStrength = (strength || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/(\d+)\s*(mg|g|mcg|ml|iu|iu\/ml|%)/gi, '$1$2')
  const normForm = (dosageForm || 'tablet').trim().toLowerCase().replace(/\s+/g, ' ')

  return {
    normName,
    normGeneric,
    normStrength,
    normForm,
    normalizedKey: `${normName}|${normGeneric}|${normStrength}|${normForm}`
  }
}

export async function GET(req: Request) {
  try {
    const currentUser = await getCurrentUser(req).catch(() => null)
    const isAdmin = Boolean(currentUser && isAdminRole(currentUser))
    const { searchParams } = new URL(req.url)
    const category = searchParams.get('category')
    const status = searchParams.get('status')
    const search = searchParams.get('search')
    const checkDuplicate = searchParams.get('check_duplicate')
    const barcodeQuery = searchParams.get('barcode')

    const todayStr = new Date().toISOString().split('T')[0]

    // ── Barcode lookup: called by scanner to check local inventory first ──
    if (barcodeQuery) {
      const match = await prisma.medicine.findFirst({
        where: { barcode: barcodeQuery.trim() }
      })
      if (match) {
        const batches = await prisma.medicineBatch.findMany({
          where: {
            OR: [{ medicine_id: match.id }, { medicine_name: match.name }]
          },
          orderBy: { expiry_date: 'asc' }
        })
        return NextResponse.json({ found: true, medicine: { ...match, batches } })
      }
      return NextResponse.json({ found: false, medicine: null })
    }

    // Quick duplicate check lookup during user input
    if (checkDuplicate === 'true') {
      const name = searchParams.get('name') || ''
      const generic = searchParams.get('generic_name') || ''
      const strength = searchParams.get('strength') || ''
      const form = searchParams.get('dosage_form') || 'Tablet'

      if (!name) {
        return NextResponse.json({ exists: false, match: null })
      }

      const { normalizedKey, normName, normStrength, normForm } = normalizeMedicineIdentity(name, generic, strength, form)

      // Search by normalized_key or matching fields
      const existing = await prisma.medicine.findFirst({
        where: {
          OR: [
            { normalized_key: normalizedKey },
            {
              AND: [
                { name: { equals: name.trim() } },
                { strength: { equals: strength?.trim() || undefined } },
                { dosage_form: { equals: form.trim() } }
              ]
            }
          ]
        }
      })

      if (existing) {
        // Fetch batches for this existing medicine
        const batches = await prisma.medicineBatch.findMany({
          where: {
            OR: [
              { medicine_id: existing.id },
              { medicine_name: existing.name }
            ]
          },
          orderBy: { expiry_date: 'asc' }
        })

        return NextResponse.json({
          exists: true,
          match: { ...existing, batches }
        })
      }

      // Fallback check against in-memory medicines
      const allMeds = await prisma.medicine.findMany()
      const inMemoryMatch = allMeds.find(m => {
        const itemNorm = normalizeMedicineIdentity(m.name, m.generic_name, m.strength, m.dosage_form)
        return (
          itemNorm.normName === normName &&
          itemNorm.normForm === normForm &&
          (!normStrength || itemNorm.normStrength === normStrength)
        )
      })

      if (inMemoryMatch) {
        const batches = await prisma.medicineBatch.findMany({
          where: {
            OR: [
              { medicine_id: inMemoryMatch.id },
              { medicine_name: inMemoryMatch.name }
            ]
          },
          orderBy: { expiry_date: 'asc' }
        })
        return NextResponse.json({
          exists: true,
          match: { ...inMemoryMatch, batches }
        })
      }

      return NextResponse.json({
        exists: false,
        match: null
      })
    }

    const where: any = {}
    if (category && category !== 'ALL') where.category = category
    if (status && status !== 'ALL') where.status = status
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { generic_name: { contains: search } },
        { brand: { contains: search } },
        { strength: { contains: search } },
        { supplier: { contains: search } },
        { barcode: { contains: search } }
      ]
    }

    const medicines = await prisma.medicine.findMany({
      where,
      orderBy: { name: 'asc' }
    })

    // Fetch all active batches to aggregate stock & batches count
    const allBatches = await prisma.medicineBatch.findMany({
      orderBy: { expiry_date: 'asc' }
    })

    // Map each medicine master with real batches, available valid stock, and batch count
    const enrichedMedicines = medicines.map(med => {
      const medBatches = allBatches.filter(
        b => b.medicine_id === med.id || b.medicine_name.toLowerCase() === med.name.toLowerCase()
      )
      
      const totalStock = medBatches.length > 0
        ? medBatches.reduce((sum, b) => sum + b.quantity, 0)
        : med.quantity

      const validStock = medBatches.length > 0
        ? medBatches.filter(b => b.expiry_date >= todayStr).reduce((sum, b) => sum + b.quantity, 0)
        : med.quantity

      const calculatedStatus = validStock <= 0 
        ? 'Out of Stock' 
        : validStock <= med.min_threshold 
        ? 'Low Stock' 
        : 'In Stock'

      return {
        ...med,
        purchase_price: isAdmin ? med.purchase_price : null,
        cost_hidden: !isAdmin,
        price_locked: true,
        quantity: totalStock,
        valid_stock: validStock,
        batches_count: medBatches.length,
        batches: isAdmin ? medBatches : medBatches.map((b) => ({ ...b, purchase_price: null, cost_hidden: true })),
        status: calculatedStatus
      }
    })

    return NextResponse.json(enrichedMedicines)
  } catch (err: any) {
    console.error('List medicines error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const currentUser = await getCurrentUser(req).catch(() => null)
    const isAdmin = Boolean(currentUser && isAdminRole(currentUser))
    if (!isAdmin) {
      return NextResponse.json(
        { detail: 'Forbidden: Pharmacists cannot manually register medicines or add stock. Please submit a Reorder Request to Hospital Administration.' },
        { status: 403 }
      )
    }
    const body = await req.json()
    const { 
      name, 
      generic_name, 
      brand, 
      strength, 
      dosage_form, 
      category, 
      quantity, 
      min_threshold, 
      expiry_date, 
      batch_number,
      supplier, 
      purchase_date,
      purchase_price, 
      selling_price,
      barcode,
      image_url,
      allow_merge // If user explicitly confirms stock merge for duplicate
    } = body

    const medNameRes = validateNonNumericText(name, 'Medicine name', 2, 120, true)
    if (!medNameRes.valid) {
      return NextResponse.json({ detail: medNameRes.error }, { status: 400 })
    }

    if (quantity !== undefined && quantity !== null && String(quantity).trim() !== '') {
      const rawQty = Number(quantity)
      if (isNaN(rawQty) || !Number.isInteger(rawQty) || rawQty < 0) {
        return NextResponse.json({ detail: 'Stock quantity must be a non-negative whole number.' }, { status: 400 })
      }
    }
    if (min_threshold !== undefined && min_threshold !== null && String(min_threshold).trim() !== '') {
      const rawMin = Number(min_threshold)
      if (isNaN(rawMin) || !Number.isInteger(rawMin) || rawMin < 1) {
        return NextResponse.json({ detail: 'Minimum stock threshold must be at least 1.' }, { status: 400 })
      }
    }
    if (purchase_price !== undefined && purchase_price !== null && String(purchase_price).trim() !== '') {
      const pRes = validateAmount(purchase_price, 'Purchase price', 0)
      if (!pRes.valid) return NextResponse.json({ detail: pRes.error }, { status: 400 })
    }
    if (selling_price !== undefined && selling_price !== null && String(selling_price).trim() !== '') {
      const sRes = validateAmount(selling_price, 'Selling price', 0)
      if (!sRes.valid) return NextResponse.json({ detail: sRes.error }, { status: 400 })
    }

    const qtyToAdd = Math.max(0, Number(quantity) || 0)
    const minLevel = Number(min_threshold) || 20
    const formValue = dosage_form || 'Tablet'
    const catValue = category || 'General'
    const todayStr = getLocalIsoDate(0)
    if (expiry_date !== undefined && expiry_date !== null && String(expiry_date).trim() !== '') {
      const expRes = validateFutureExpiryDate(expiry_date, false, 'Medicine expiry date')
      if (!expRes.valid) {
        return NextResponse.json({ detail: expRes.error, error: expRes.error }, { status: 400 })
      }
    }
    const cleanExpiry = (expiry_date && String(expiry_date).trim())
      ? validateFutureExpiryDate(expiry_date, false, 'Medicine expiry date').value
      : '2028-12-31'
    const cleanBatch = batch_number?.trim() || `BAT-${Date.now().toString().slice(-4)}`

    // Step 1: Normalize identity
    const { normalizedKey, normName, normStrength, normForm } = normalizeMedicineIdentity(
      name,
      generic_name,
      strength,
      formValue
    )

    // Execute atomic transaction to prevent concurrent duplicate creations
    const result = await prisma.$transaction(async (tx) => {
      // Step 2: Search for existing medicine
      let existing = await tx.medicine.findFirst({
        where: {
          OR: [
            { normalized_key: normalizedKey },
            {
              AND: [
                { name: { equals: name.trim() } },
                { strength: { equals: strength?.trim() || undefined } },
                { dosage_form: { equals: formValue.trim() } }
              ]
            }
          ]
        }
      })

      // Fallback in-memory scan for legacy rows
      if (!existing) {
        const allMedicines = await tx.medicine.findMany()
        existing = allMedicines.find(m => {
          const mNorm = normalizeMedicineIdentity(m.name, m.generic_name, m.strength, m.dosage_form)
          return (
            mNorm.normName === normName &&
            mNorm.normForm === normForm &&
            (!normStrength || mNorm.normStrength === normStrength)
          )
        }) || null
      }

      // Step 3: If medicine already exists
      if (existing) {
        // If user did NOT explicitly confirm merge, return MEDICINE_ALREADY_EXISTS code
        if (allow_merge === false) {
          const existingBatches = await tx.medicineBatch.findMany({
            where: {
              OR: [
                { medicine_id: existing.id },
                { medicine_name: existing.name }
              ]
            }
          })
          return {
            success: false,
            code: 'MEDICINE_ALREADY_EXISTS',
            medicine: { ...existing, batches: existingBatches },
            message: `Medicine '${existing.name} (${existing.strength || ''} ${existing.dosage_form})' is already registered with ID ${existing.medicine_id || existing.id}. Total stock: ${existing.quantity}.`
          }
        }

        // Merge stock under existing medicine master
        const prevQuantity = existing.quantity
        const newQuantity = prevQuantity + qtyToAdd
        const updatedStatus = newQuantity <= 0 ? 'Out of Stock' : newQuantity <= existing.min_threshold ? 'Low Stock' : 'In Stock'

        // Update Master
        const updated = await tx.medicine.update({
          where: { id: existing.id },
          data: {
            normalized_key: normalizedKey,
            quantity: newQuantity,
            status: updatedStatus,
            min_threshold: minLevel > 0 ? minLevel : existing.min_threshold,
            barcode: barcode || existing.barcode,
            image_url: image_url || existing.image_url,
            supplier: supplier || existing.supplier,
            // Strict Governance: Only ADMIN can modify existing medicine purchase/selling prices
            purchase_price: isAdmin && purchase_price ? Number(purchase_price) : existing.purchase_price,
            selling_price: isAdmin && selling_price ? Number(selling_price) : existing.selling_price
          }
        })

        // Create or update batch
        const existingBatch = await tx.medicineBatch.findFirst({
          where: {
            medicine_name: existing.name,
            batch_number: cleanBatch
          }
        })

        let batchId = `BAT-${Date.now().toString().slice(-6)}`
        if (existingBatch && existingBatch.expiry_date === cleanExpiry) {
          batchId = existingBatch.batch_id
          await tx.medicineBatch.update({
            where: { id: existingBatch.id },
            data: {
              quantity: existingBatch.quantity + qtyToAdd,
              initial_quantity: existingBatch.initial_quantity + qtyToAdd
            }
          })
        } else {
          await tx.medicineBatch.create({
            data: {
              batch_id: batchId,
              medicine_id: existing.id,
              medicine_name: existing.name,
              batch_number: cleanBatch,
              quantity: qtyToAdd,
              initial_quantity: qtyToAdd,
              expiry_date: cleanExpiry,
              supplier: supplier || existing.supplier || 'Standard Supplier',
              purchase_price: Number(purchase_price) || existing.purchase_price || 0.0,
              selling_price: Number(selling_price) || existing.selling_price || 0.0,
              purchase_date: purchase_date || todayStr,
              received_date: todayStr,
              status: cleanExpiry < todayStr ? 'Expired' : 'Active'
            }
          })
        }

        // Log Stock Addition Transaction
        await tx.inventoryTransaction.create({
          data: {
            transaction_id: `TXN-${Date.now().toString().slice(-6)}`,
            medicine_id: existing.id,
            medicine_name: existing.name,
            batch_id: batchId,
            batch_number: cleanBatch,
            transaction_type: 'STOCK_IN',
            quantity: qtyToAdd,
            previous_stock: prevQuantity,
            remaining_stock: newQuantity,
            user_name: 'Pharmacy Staff',
            notes: `Stock batch ${cleanBatch} (+${qtyToAdd} units, Expiry: ${cleanExpiry}) added to existing medicine ${existing.name}`
          }
        })

        return {
          success: true,
          action: 'MERGED',
          medicine: updated,
          previous_quantity: prevQuantity,
          added_quantity: qtyToAdd,
          new_quantity: newQuantity,
          message: `✓ Stock added: '${existing.name} ${existing.strength || ''} ${existing.dosage_form}' (${prevQuantity} + ${qtyToAdd} = ${newQuantity} units)`
        }
      }

      // Step 4: Medicine does NOT exist -> CREATE ONE NEW MASTER + INITIAL BATCH
      const medId = `MED-${Date.now().toString().slice(-4)}`
      const newStatus = qtyToAdd <= 0 ? 'Out of Stock' : qtyToAdd <= minLevel ? 'Low Stock' : 'In Stock'

      const created = await tx.medicine.create({
        data: {
          medicine_id: medId,
          normalized_key: normalizedKey,
          barcode: barcode || null,
          image_url: image_url || null,
          name: name.trim(),
          generic_name: generic_name?.trim() || null,
          brand: brand?.trim() || null,
          strength: strength?.trim() || null,
          dosage_form: formValue.trim(),
          category: catValue.trim(),
          quantity: qtyToAdd,
          min_threshold: minLevel,
          expiry_date: cleanExpiry,
          supplier: supplier || 'General Supplier',
          purchase_price: Number(purchase_price) || 0.0,
          selling_price: Number(selling_price) || 0.0,
          status: newStatus
        }
      })

      // Create Initial Batch
      const batchId = `BAT-${Date.now().toString().slice(-6)}`
      await tx.medicineBatch.create({
        data: {
          batch_id: batchId,
          medicine_id: created.id,
          medicine_name: created.name,
          batch_number: cleanBatch,
          quantity: qtyToAdd,
          initial_quantity: qtyToAdd,
          expiry_date: cleanExpiry,
          supplier: supplier || created.supplier || 'Standard Supplier',
          purchase_price: Number(purchase_price) || 0.0,
          selling_price: Number(selling_price) || 0.0,
          purchase_date: purchase_date || todayStr,
          received_date: todayStr,
          status: cleanExpiry < todayStr ? 'Expired' : 'Active'
        }
      })

      // Log Initial Stock In
      await tx.inventoryTransaction.create({
        data: {
          transaction_id: `TXN-${Date.now().toString().slice(-6)}`,
          medicine_id: created.id,
          medicine_name: created.name,
          batch_id: batchId,
          batch_number: cleanBatch,
          transaction_type: 'STOCK_IN',
          quantity: qtyToAdd,
          previous_stock: 0,
          remaining_stock: qtyToAdd,
          user_name: 'Pharmacy Staff',
          notes: `Initial stock (+${qtyToAdd} units, Batch: ${cleanBatch}, Expiry: ${cleanExpiry}) registered for new formulary item ${created.name}`
        }
      })

      return {
        success: true,
        action: 'CREATED',
        medicine: created,
        previous_quantity: 0,
        added_quantity: qtyToAdd,
        new_quantity: qtyToAdd,
        message: `✓ Registered new medicine '${created.name} ${created.strength || ''} ${created.dosage_form}' with initial batch ${cleanBatch} (${qtyToAdd} units).`
      }
    })

    return NextResponse.json(result, { status: result.success ? (result.action === 'CREATED' ? 201 : 200) : 409 })

  } catch (err: any) {
    console.error('Create or merge medicine error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
