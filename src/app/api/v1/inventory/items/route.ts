export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateNonNumericText, validateAmount, validateFutureExpiryDate, getLocalIsoDate } from '@/lib/validation'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const category = searchParams.get('category')
    const itemType = searchParams.get('item_type')
    const status = searchParams.get('status')
    const search = searchParams.get('search')
    const expiryFilter = searchParams.get('expiry') // 'all', 'expired', '7', '30', '90'

    const todayStr = getLocalIsoDate(0)
    const in30DaysStr = getLocalIsoDate(30)
    const todayMidnight = new Date(`${todayStr}T00:00:00`).getTime()

    const where: any = {}

    if (category && category !== 'All' && category !== 'ALL') {
      where.category_name = category
    }

    if (itemType && itemType !== 'All' && itemType !== 'ALL') {
      where.item_type = itemType
    }

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { item_code: { contains: search } },
        { generic_name: { contains: search } },
        { brand: { contains: search } },
        { supplier_name: { contains: search } },
        { batch_number: { contains: search } },
        { location: { contains: search } }
      ]
    }

    const items = await prisma.inventoryItem.findMany({
      where,
      include: {
        category: true,
        supplier: true
      },
      orderBy: { name: 'asc' }
    })

    // Calculate real status based on quantity and expiry
    let filteredItems = items.map(item => {
      const q = Number(item.quantity) || 0
      const min = Number(item.min_stock) || 0
      const exp = (item.expiry_date || '').trim().slice(0, 10)
      const isEquip = (item.item_type || '').toLowerCase() === 'equipment'
      let daysUntil: number | null = null
      if (!isEquip && /^\d{4}-\d{2}-\d{2}$/.test(exp)) {
        daysUntil = Math.round((new Date(`${exp}T00:00:00`).getTime() - todayMidnight) / 86400000)
      }
      const isExpired = !isEquip && exp !== '' && exp < todayStr
      const isExpiringSoon = !isEquip && !isExpired && exp !== '' && exp >= todayStr && exp <= in30DaysStr && q > 0

      let computedStatus = 'In Stock'
      if (isExpired) {
        computedStatus = 'Expired'
      } else if (q <= 0) {
        computedStatus = 'Out of Stock'
      } else if (isExpiringSoon) {
        computedStatus = 'Expiring Soon'
      } else if (q <= min) {
        computedStatus = 'Low Stock'
      }

      return {
        ...item,
        status: computedStatus,
        is_expired: isExpired,
        is_expiring_soon: isExpiringSoon,
        days_until_expiry: daysUntil
      }
    })

    if (status && status !== 'All' && status !== 'ALL') {
      const stLower = status.toLowerCase()
      if (stLower === 'expiring soon' || stLower === 'expiring_soon') {
        filteredItems = filteredItems.filter(item => item.is_expiring_soon)
      } else {
        filteredItems = filteredItems.filter(item => item.status.toLowerCase() === stLower)
      }
    }

    if (expiryFilter && expiryFilter !== 'all') {
      if (expiryFilter === 'expired') {
        filteredItems = filteredItems.filter(item => item.expiry_date && item.expiry_date < todayStr)
      } else {
        const days = parseInt(expiryFilter, 10)
        if (!isNaN(days)) {
          const targetDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
          filteredItems = filteredItems.filter(
            item => item.expiry_date && item.expiry_date >= todayStr && item.expiry_date <= targetDate
          )
        }
      }
    }

    return NextResponse.json({
      success: true,
      data: filteredItems,
      total: filteredItems.length
    })
  } catch (error: any) {
    console.error('List inventory items error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      name,
      generic_name,
      brand,
      item_code,
      sku,
      category_name,
      category_id,
      item_type,
      description,
      unit = 'Units',
      quantity = 0,
      min_stock = 10,
      reorder_level = 10,
      purchase_price = 0,
      selling_price = 0,
      supplier_name,
      supplier_id,
      batch_number,
      mfg_date,
      expiry_date,
      location,
      dosage_form = 'Tablet',
      strength
    } = body

    const nameRes = validateNonNumericText(name, 'Item name', 2, 150, true)
    if (!nameRes.valid) {
      return NextResponse.json({ success: false, error: nameRes.error }, { status: 400 })
    }
    if (Number(quantity) < 0 || !Number.isInteger(Number(quantity))) {
      return NextResponse.json({ success: false, error: 'Quantity must be a non-negative whole number.' }, { status: 400 })
    }
    if (Number(min_stock) < 0 || !Number.isInteger(Number(min_stock))) {
      return NextResponse.json({ success: false, error: 'Minimum stock must be a non-negative whole number.' }, { status: 400 })
    }
    const purchRes = validateAmount(purchase_price ?? 0, 'Purchase price', 0)
    if (!purchRes.valid) return NextResponse.json({ success: false, error: purchRes.error }, { status: 400 })
    const sellRes = validateAmount(selling_price ?? 0, 'Selling price', 0)
    if (!sellRes.valid) return NextResponse.json({ success: false, error: sellRes.error }, { status: 400 })

    const cleanCode = (item_code || sku || `ITM-${Date.now().toString().slice(-6)}`).trim()
    const cleanQty = Math.max(0, Number(quantity) || 0)
    const cleanMin = Math.max(0, Number(min_stock) || 0)
    const cleanReorder = Math.max(0, Number(reorder_level) || cleanMin)
    const cleanPurchPrice = purchRes.value
    const cleanSellPrice = sellRes.value
    const cleanCat = category_name || (item_type === 'Medicine' ? 'Medicines' : 'Other')
    const cleanType = item_type || (cleanCat === 'Medicines' ? 'Medicine' : 'Other')

    const todayStr = getLocalIsoDate(0)
    const isEquipmentItem = String(cleanType || '').toLowerCase() === 'equipment'
    let validatedExpiry: string | null = expiry_date ? String(expiry_date).trim() : null
    if (validatedExpiry && !isEquipmentItem) {
      const expRes = validateFutureExpiryDate(validatedExpiry, false, 'Item expiry date')
      if (!expRes.valid) {
        return NextResponse.json({ success: false, error: expRes.error, detail: expRes.error }, { status: 400 })
      }
      validatedExpiry = expRes.value
    }

    let initialStatus = 'In Stock'
    if (cleanQty <= 0) {
      initialStatus = 'Out of Stock'
    } else if (cleanQty <= cleanMin) {
      initialStatus = 'Low Stock'
    }

    const result = await prisma.$transaction(async (tx) => {
      // Create Inventory Item
      const newItem = await tx.inventoryItem.create({
        data: {
          item_code: cleanCode,
          name: name.trim(),
          generic_name: generic_name?.trim() || null,
          brand: brand?.trim() || null,
          category_id: category_id ? Number(category_id) : null,
          category_name: cleanCat,
          item_type: cleanType,
          description: description?.trim() || null,
          unit,
          quantity: cleanQty,
          min_stock: cleanMin,
          reorder_level: cleanReorder,
          purchase_price: cleanPurchPrice,
          selling_price: cleanSellPrice,
          supplier_id: supplier_id ? Number(supplier_id) : null,
          supplier_name: supplier_name?.trim() || null,
          batch_number: batch_number?.trim() || null,
          mfg_date: mfg_date || null,
          expiry_date: validatedExpiry,
          location: location?.trim() || null,
          status: initialStatus
        }
      })

      // If item is a Medicine, also sync with Pharmacy's `Medicine` and `MedicineBatch` tables
      if (cleanType === 'Medicine' || cleanCat === 'Medicines') {
        const normKey = `${name.trim().toLowerCase()}|${(generic_name || '').trim().toLowerCase()}|${(strength || '').trim().toLowerCase()}|${(dosage_form || 'tablet').trim().toLowerCase()}`
        
        let med = await tx.medicine.findFirst({
          where: {
            OR: [
              { name: name.trim() },
              { normalized_key: normKey }
            ]
          }
        })

        if (!med) {
          med = await tx.medicine.create({
            data: {
              medicine_id: `MED-${Date.now().toString().slice(-6)}`,
              name: name.trim(),
              generic_name: generic_name?.trim() || null,
              brand: brand?.trim() || null,
              strength: strength?.trim() || null,
              dosage_form: dosage_form || 'Tablet',
              category: 'General',
              batch_no: batch_number?.trim() || null,
              quantity: cleanQty,
              min_threshold: cleanMin,
              expiry_date: validatedExpiry,
              supplier: supplier_name?.trim() || null,
              purchase_price: cleanPurchPrice,
              selling_price: cleanSellPrice,
              normalized_key: normKey,
              status: initialStatus
            }
          })
        }

        // If batch provided and quantity > 0, create batch
        if (cleanQty > 0) {
          const batchNo = batch_number?.trim() || `BAT-${Date.now().toString().slice(-4)}`
          await tx.medicineBatch.create({
            data: {
              batch_id: `BAT-${Date.now().toString().slice(-6)}`,
              medicine_id: med.id,
              medicine_name: med.name,
              batch_number: batchNo,
              quantity: cleanQty,
              initial_quantity: cleanQty,
              expiry_date: validatedExpiry || '2028-12-31',
              supplier: supplier_name?.trim() || null,
              purchase_price: cleanPurchPrice,
              selling_price: cleanSellPrice,
              received_date: todayStr,
              status: 'Active'
            }
          })
        }
      }

      // Log initial transaction if quantity > 0
      if (cleanQty > 0) {
        await tx.inventoryTransaction.create({
          data: {
            transaction_id: `TXN-INIT-${Date.now().toString().slice(-6)}`,
            medicine_name: name.trim(),
            batch_number: batch_number?.trim() || 'N/A',
            transaction_type: 'STOCK_IN',
            quantity: cleanQty,
            previous_stock: 0,
            remaining_stock: cleanQty,
            reference_id: cleanCode,
            user_name: 'Admin / Inventory Mgr',
            notes: `Initial stock registration: ${cleanQty} ${unit} at $${cleanPurchPrice} per unit.`
          }
        })
      }

      return newItem
    })

    return NextResponse.json({
      success: true,
      message: `Item '${result.name}' successfully registered in hospital inventory.`,
      data: result
    })
  } catch (error: any) {
    console.error('Create inventory item error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
