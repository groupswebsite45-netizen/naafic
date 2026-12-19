export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole } from '@/lib/userIsolation'
import { validateFutureExpiryDate, getLocalIsoDate } from '@/lib/validation'

function normalizeMedicineKey(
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
  return `${normName}|${normGeneric}|${normStrength}|${normForm}`
}

function parseMeta(notes?: string | null): Record<string, any> {
  if (!notes) return {}
  try {
    if (notes.startsWith('{') || notes.includes('{"')) {
      return JSON.parse(notes)
    }
  } catch {}
  return { text_notes: notes }
}

// GET /api/v1/pharmacy/purchases
// Returns Admin Supplier Boonos & Opening Stock Vouchers.
// Security: Cost/Purchase prices & totals are ONLY returned to Admin; Pharmacists see Approved Selling Price (Locked).
export async function GET(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser(request).catch(() => null)
    const isAdmin = Boolean(currentUser && isAdminRole(currentUser))

    const { searchParams } = new URL(request.url)
    const searchQuery = searchParams.get('search') || ''
    const statusFilter = searchParams.get('status') || ''
    const voucherTypeFilter = searchParams.get('voucher_type') || ''

    const pos = await prisma.inventoryPurchaseOrder.findMany({
      include: {
        supplier: true,
        items: true,
      },
      orderBy: { created_at: 'desc' },
    })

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
        selling_price: true,
      },
    })

    const medMapByName = new Map<string, any>()
    const medMapById = new Map<number, any>()
    medicines.forEach((m) => {
      medMapByName.set(m.name.toLowerCase().trim(), m)
      medMapById.set(m.id, m)
    })

    const enrichedPOs = pos.map((po) => {
      const meta = parseMeta(po.notes)
      const voucherType: 'SUPPLIER_INVOICE' | 'OPENING_STOCK' =
        meta.voucher_type === 'OPENING_STOCK' || (po.po_number || '').startsWith('OPENING-')
          ? 'OPENING_STOCK'
          : 'SUPPLIER_INVOICE'

      const itemsMetaMap: Record<string, any> = meta.items_meta || {}

      const items = po.items.map((item) => {
        const med =
          (item.item_id ? medMapById.get(item.item_id) : null) ||
          medMapByName.get(item.item_name.toLowerCase().trim()) ||
          null
        const itemMeta = itemsMetaMap[item.id] || itemsMetaMap[item.item_name.toLowerCase().trim()] || {}
        const orderedQty = Number(item.quantity_ordered) || 0
        const receivedQty = Number(item.quantity_received) || 0
        const varianceQty =
          po.status === 'Received' || po.status === 'Received with Variance' || po.status === 'Completed'
            ? receivedQty - orderedQty
            : 0
        const sellingPrice = Number(item.selling_price || med?.selling_price || 0)
        const costPrice = Number(item.unit_price || 0)
        const rawPack = itemMeta.packaging || null
        const unitsPerBox = Number(rawPack?.units_per_box || 1)
        const boxesPerCarton = Number(rawPack?.boxes_per_carton || 1)
        const cartons = Number(rawPack?.cartons || 0)
        const totalBoxes = Number(rawPack?.total_boxes || 0)
        const packMode = rawPack?.pack_mode || 'UNIT_ONLY'
        const sellPerBox = unitsPerBox > 1 ? Number((sellingPrice * unitsPerBox).toFixed(2)) : sellingPrice
        const packSummary =
          packMode === 'CARTON_BOX_UNIT'
            ? `${cartons} Ctn × ${boxesPerCarton} Box × ${unitsPerBox} Xabo = ${orderedQty} Xabo`
            : packMode === 'BOX_UNIT'
              ? `${totalBoxes} Box × ${unitsPerBox} Xabo = ${orderedQty} Xabo`
              : `${orderedQty} Xabo (Units)`

        return {
          ...item,
          unit_price: isAdmin ? costPrice : null,
          total_cost: isAdmin ? Number(item.total || costPrice * orderedQty) : null,
          selling_price: sellingPrice,
          selling_price_per_box: sellPerBox,
          price_locked: true,
          generic_name: itemMeta.generic_name || med?.generic_name || '',
          strength: itemMeta.strength || med?.strength || 'Standard',
          dosage_form: itemMeta.dosage_form || med?.dosage_form || 'Tablet',
          category: item.category || med?.category || 'General',
          current_stock: med?.quantity ?? null,
          variance_qty: varianceQty,
          packaging: {
            pack_mode: packMode,
            cartons,
            boxes_per_carton: boxesPerCarton,
            units_per_box: unitsPerBox,
            total_boxes: totalBoxes,
            total_units: orderedQty,
            pack_summary: packSummary,
            sell_basis: rawPack?.sell_basis || 'UNIT',
            selling_price_per_unit: sellingPrice,
            selling_price_per_box: sellPerBox,
            ...(isAdmin
              ? {
                  cost_basis: rawPack?.cost_basis || 'UNIT',
                  cost_input: Number(rawPack?.cost_input ?? costPrice),
                  cost_per_unit: costPrice,
                  cost_per_box: Number((costPrice * unitsPerBox).toFixed(2)),
                  cost_per_carton: Number((costPrice * unitsPerBox * boxesPerCarton).toFixed(2)),
                }
              : {}),
          },
        }
      })

      const firstItem: any = items[0] || {}
      const totalOrdered = items.reduce((sum, i) => sum + (Number(i.quantity_ordered) || 0), 0)
      const totalReceived = items.reduce((sum, i) => sum + (Number(i.quantity_received) || 0), 0)
      const isDone = po.status === 'Received' || po.status === 'Received with Variance' || po.status === 'Completed'
      const totalVariance = isDone ? totalReceived - totalOrdered : 0
      const hasVariance = isDone && totalVariance !== 0

      const projectedRevenue = items.reduce(
        (sum, i) => sum + (Number(i.selling_price) || 0) * (Number(i.quantity_ordered) || 0),
        0
      )
      const costTotal = Number(po.total_amount) || 0

      return {
        id: po.id,
        po_number: po.po_number,
        invoice_no: po.invoice_no || `INV-${po.po_number}`,
        voucher_type: voucherType,
        invoice_photo: meta.invoice_photo || null,
        supplier_id: po.supplier_id,
        supplier_name: po.supplier_name,
        order_date: po.order_date,
        expected_delivery: po.expected_delivery || 'N/A',
        created_by: po.created_by || 'Admin / Procurement',
        status: po.status,
        total_amount: isAdmin ? costTotal : null,
        amount_paid: isAdmin ? Number(po.amount_paid) || 0 : null,
        debt_balance: isAdmin ? Number(po.debt_balance) || 0 : null,
        projected_revenue: isAdmin ? Number(projectedRevenue.toFixed(2)) : null,
        projected_profit: isAdmin ? Number((projectedRevenue - costTotal).toFixed(2)) : null,
        cost_hidden: !isAdmin,
        price_locked: true,
        created_at: po.created_at,
        updated_at: po.updated_at,
        notes: meta.text_notes !== undefined ? meta.text_notes : '',
        received_by: meta.received_by || null,
        received_time: meta.received_time || null,
        received_date: po.received_date || meta.received_date || null,
        department: meta.department || (isDone ? 'Pharmacy' : null),
        rejected_by: meta.rejected_by || null,
        rejected_date: meta.rejected_date || null,
        reject_reason: meta.reject_reason || null,
        has_variance: hasVariance,
        total_variance: totalVariance,
        variance_details: meta.variance_details || [],
        items,
        medicine_name: items.map((i) => i.item_name).join(', ') || 'Various Medicines',
        generic_name: items
          .map((i) => i.generic_name)
          .filter((g) => g && g !== 'N/A')
          .join(', '),
        strength: firstItem.strength || 'Standard',
        dosage_form: firstItem.dosage_form || 'Tablet',
        requested_quantity: totalOrdered,
        received_quantity: totalReceived,
        purchase_cost: isAdmin ? (items.length === 1 ? firstItem.unit_price || 0 : costTotal) : null,
        selling_price: firstItem.selling_price || 0,
        batch_number: items.map((i) => i.batch_number).filter(Boolean).join(', ') || 'Pending Pharmacy Entry',
        expiry_date: firstItem.expiry_date || 'Pending',
      }
    })

    let filtered = enrichedPOs
    if (voucherTypeFilter && voucherTypeFilter !== 'ALL') {
      filtered = filtered.filter((p) => p.voucher_type === voucherTypeFilter)
    }
    if (statusFilter && statusFilter !== 'All' && statusFilter !== 'ALL') {
      filtered = filtered.filter((p) => p.status.toLowerCase() === statusFilter.toLowerCase())
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      filtered = filtered.filter(
        (p) =>
          p.po_number.toLowerCase().includes(q) ||
          (p.invoice_no && p.invoice_no.toLowerCase().includes(q)) ||
          p.supplier_name.toLowerCase().includes(q) ||
          p.medicine_name.toLowerCase().includes(q) ||
          (p.generic_name && p.generic_name.toLowerCase().includes(q)) ||
          p.created_by.toLowerCase().includes(q) ||
          (p.batch_number && p.batch_number.toLowerCase().includes(q))
      )
    }

    const pendingPOs = enrichedPOs.filter((p) => p.status === 'Pending' || p.status === 'Delivered')
    const receivedPOs = enrichedPOs.filter(
      (p) => p.status === 'Received' || p.status === 'Received with Variance' || p.status === 'Completed'
    )
    const variancePOs = enrichedPOs.filter((p) => p.has_variance)
    const rejectedPOs = enrichedPOs.filter((p) => p.status === 'Rejected')
    const totalSpend = isAdmin ? receivedPOs.reduce((sum, p) => sum + (Number(p.total_amount) || 0), 0) : null

    return NextResponse.json({
      success: true,
      is_admin: isAdmin,
      purchases: filtered,
      purchase_orders: filtered,
      summary: {
        total_purchases_count: enrichedPOs.length,
        total_pending: pendingPOs.length,
        total_received: receivedPOs.length,
        total_with_variance: variancePOs.length,
        total_rejected: rejectedPOs.length,
        total_supplier_boonos: enrichedPOs.filter((p) => p.voucher_type === 'SUPPLIER_INVOICE').length,
        total_opening_stock: enrichedPOs.filter((p) => p.voucher_type === 'OPENING_STOCK').length,
        total_spend: totalSpend,
      },
    })
  } catch (error: any) {
    console.error('Error fetching pharmacy supplier purchases:', error)
    return NextResponse.json({ error: 'Failed to fetch purchases', detail: error.message }, { status: 500 })
  }
}

// POST /api/v1/pharmacy/purchases
// Actions:
// 1. "create_voucher" (ADMIN ONLY) — Register Supplier Boono OR Opening Stock voucher with locked selling prices
// 2. "approve_receive" / "receive" (PHARMACIST / ADMIN) — Receive voucher into Pharmacy stock (Batch + Expiry + Qty), enforce price lock & audit variance
// 3. "reject" — Reject a pending voucher with reason
export async function POST(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser(request).catch(() => null)
    const isAdmin = Boolean(currentUser && isAdminRole(currentUser))

    const body = await request.json()
    const { action, po_id, id, reason } = body
    const actorName = currentUser?.full_name || body.received_by || body.created_by || 'Staff Member'

    // =========================================================================
    // ACTION 0: ADMIN CREATE VOUCHER (SUPPLIER BOONO OR OPENING STOCK)
    // =========================================================================
    if (action === 'create_voucher') {
      if (!isAdmin) {
        return NextResponse.json(
          {
            success: false,
            error: 'Forbidden: Only Hospital Administration can register Supplier Boonos or Opening Stock vouchers.',
          },
          { status: 403 }
        )
      }

      const voucherType: 'SUPPLIER_INVOICE' | 'OPENING_STOCK' =
        body.voucher_type === 'OPENING_STOCK' ? 'OPENING_STOCK' : 'SUPPLIER_INVOICE'

      const rawItems = Array.isArray(body.items) ? body.items : []
      if (rawItems.length === 0) {
        return NextResponse.json(
          { success: false, error: 'At least one medicine item is required on the voucher.' },
          { status: 400 }
        )
      }

      const supplierName =
        voucherType === 'OPENING_STOCK'
          ? String(body.supplier_name || 'Opening Stock (Existing Shelf Inventory)').trim()
          : String(body.supplier_name || '').trim()

      if (voucherType === 'SUPPLIER_INVOICE' && !supplierName) {
        return NextResponse.json(
          { success: false, error: 'Supplier name is required for a Supplier Boono.' },
          { status: 400 }
        )
      }

      const todayStr = getLocalIsoDate(0)
      const dateCompact = todayStr.replace(/-/g, '')
      const suffix = Math.floor(100 + Math.random() * 900)
      const poNumber =
        voucherType === 'OPENING_STOCK'
          ? `OPENING-${dateCompact}-${suffix}`
          : `BOONO-${dateCompact}-${suffix}`

      const invoiceNo =
        String(body.invoice_no || '').trim() ||
        (voucherType === 'OPENING_STOCK' ? poNumber : `INV-${dateCompact}-${suffix}`)

      // Validate items & compute Multi-Unit Packaging (Carton -> Box -> Xabo)
      const sanitizedItems: Array<{
        item_name: string
        generic_name: string
        strength: string
        dosage_form: string
        category: string
        quantity_ordered: number
        unit_price: number
        selling_price: number
        total_cost: number
        packaging: {
          pack_mode: 'CARTON_BOX_UNIT' | 'BOX_UNIT' | 'UNIT_ONLY'
          cartons: number
          boxes_per_carton: number
          units_per_box: number
          total_boxes: number
          total_units: number
          cost_basis: 'CARTON' | 'BOX' | 'UNIT'
          cost_input: number
          sell_basis: 'UNIT' | 'BOX'
          sell_input: number
        }
      }> = []

      for (const it of rawItems) {
        const itemName = String(it.item_name || it.name || '').trim()
        const packMode: 'CARTON_BOX_UNIT' | 'BOX_UNIT' | 'UNIT_ONLY' =
          it.pack_mode === 'CARTON_BOX_UNIT' || it.pack_mode === 'BOX_UNIT' ? it.pack_mode : 'UNIT_ONLY'

        const cartons = packMode === 'CARTON_BOX_UNIT' ? Math.max(1, Math.floor(Number(it.cartons) || 1)) : 0
        const boxesPerCarton =
          packMode === 'CARTON_BOX_UNIT'
            ? Math.max(1, Math.floor(Number(it.boxes_per_carton) || 1))
            : packMode === 'BOX_UNIT'
              ? Math.max(1, Math.floor(Number(it.boxes_per_carton ?? it.boxes) || 1))
              : 0
        const unitsPerBox =
          packMode === 'UNIT_ONLY' ? 1 : Math.max(1, Math.floor(Number(it.units_per_box) || 1))

        const totalBoxes =
          packMode === 'CARTON_BOX_UNIT'
            ? cartons * boxesPerCarton
            : packMode === 'BOX_UNIT'
              ? boxesPerCarton
              : 0

        const computedQty =
          packMode === 'CARTON_BOX_UNIT'
            ? cartons * boxesPerCarton * unitsPerBox
            : packMode === 'BOX_UNIT'
              ? boxesPerCarton * unitsPerBox
              : Math.floor(Number(it.quantity_ordered ?? it.quantity) || 0)

        const qty = computedQty

        const costBasis: 'CARTON' | 'BOX' | 'UNIT' =
          it.cost_basis === 'CARTON' || it.cost_basis === 'BOX' ? it.cost_basis : 'UNIT'
        const rawCostInput = Number(it.cost_input ?? it.unit_price ?? it.purchase_price ?? 0)
        const costPerUnit =
          costBasis === 'CARTON' && packMode === 'CARTON_BOX_UNIT'
            ? rawCostInput / Math.max(1, boxesPerCarton * unitsPerBox)
            : costBasis === 'BOX' && packMode !== 'UNIT_ONLY'
              ? rawCostInput / Math.max(1, unitsPerBox)
              : rawCostInput

        const sellBasis: 'UNIT' | 'BOX' =
          it.sell_basis === 'BOX' && packMode !== 'UNIT_ONLY' ? 'BOX' : 'UNIT'
        const rawSellInput = Number(it.sell_input ?? it.selling_price ?? 0)
        const sellPerUnit =
          sellBasis === 'BOX' && packMode !== 'UNIT_ONLY'
            ? rawSellInput / Math.max(1, unitsPerBox)
            : rawSellInput

        if (!itemName || itemName.length < 2) {
          return NextResponse.json({ success: false, error: 'Every row must have a valid medicine name.' }, { status: 400 })
        }
        if (qty <= 0) {
          return NextResponse.json(
            { success: false, error: `Quantity for "${itemName}" must be greater than 0.` },
            { status: 400 }
          )
        }
        if (sellPerUnit <= 0) {
          return NextResponse.json(
            { success: false, error: `Approved Selling Price for "${itemName}" must be greater than $0.` },
            { status: 400 }
          )
        }
        if (voucherType === 'SUPPLIER_INVOICE' && costPerUnit < 0) {
          return NextResponse.json(
            { success: false, error: `Cost Price for "${itemName}" cannot be negative.` },
            { status: 400 }
          )
        }

        const cleanCostPerUnit = Number(Math.max(0, costPerUnit).toFixed(4))
        const cleanSellPerUnit = Number(sellPerUnit.toFixed(4))
        const lineTotalCost = Number((Math.max(0, costPerUnit) * qty).toFixed(2))

        sanitizedItems.push({
          item_name: itemName,
          generic_name: String(it.generic_name || '').trim(),
          strength: String(it.strength || 'Standard').trim(),
          dosage_form: String(it.dosage_form || 'Tablet').trim(),
          category: String(it.category || 'General').trim(),
          quantity_ordered: qty,
          unit_price: cleanCostPerUnit,
          selling_price: cleanSellPerUnit,
          total_cost: lineTotalCost,
          packaging: {
            pack_mode: packMode,
            cartons,
            boxes_per_carton: boxesPerCarton,
            units_per_box: unitsPerBox,
            total_boxes: totalBoxes,
            total_units: qty,
            cost_basis: costBasis,
            cost_input: Number(Math.max(0, rawCostInput).toFixed(2)),
            sell_basis: sellBasis,
            sell_input: Number(Math.max(0, rawSellInput).toFixed(2)),
          },
        })
      }

      const totalCostAmount = Number(sanitizedItems.reduce((s, i) => s + i.total_cost, 0).toFixed(2))
      const amountPaid =
        voucherType === 'OPENING_STOCK'
          ? totalCostAmount
          : Math.min(totalCostAmount, Math.max(0, Number(body.amount_paid ?? totalCostAmount)))
      const debtBalance = Number(Math.max(0, totalCostAmount - amountPaid).toFixed(2))

      // Validate optional invoice photo size (~2.5MB base64 cap)
      let invoicePhoto: string | null = null
      if (body.invoice_photo && typeof body.invoice_photo === 'string') {
        if (body.invoice_photo.length > 3_500_000) {
          return NextResponse.json(
            { success: false, error: 'Invoice photo is too large. Please upload an image under 2MB.' },
            { status: 400 }
          )
        }
        invoicePhoto = body.invoice_photo
      }

      const itemsMeta: Record<string, any> = {}
      sanitizedItems.forEach((i) => {
        itemsMeta[i.item_name.toLowerCase()] = {
          generic_name: i.generic_name,
          strength: i.strength,
          dosage_form: i.dosage_form,
          packaging: i.packaging,
        }
      })

      const voucherMeta = {
        voucher_type: voucherType,
        invoice_photo: invoicePhoto,
        items_meta: itemsMeta,
        text_notes: String(body.notes || '').trim(),
        created_by_id: currentUser?.id || null,
      }

      const createdPO = await prisma.inventoryPurchaseOrder.create({
        data: {
          po_number: poNumber,
          invoice_no: invoiceNo,
          supplier_name: supplierName,
          order_date: String(body.order_date || todayStr),
          expected_delivery: todayStr,
          status: 'Pending',
          total_amount: totalCostAmount,
          amount_paid: amountPaid,
          debt_balance: debtBalance,
          created_by: actorName,
          notes: JSON.stringify(voucherMeta),
          items: {
            create: sanitizedItems.map((it) => ({
              item_name: it.item_name,
              category: it.category,
              quantity_ordered: it.quantity_ordered,
              quantity_received: 0,
              quantity: it.quantity_ordered,
              unit: it.dosage_form || 'Units',
              unit_price: it.unit_price,
              selling_price: it.selling_price,
              total: it.total_cost,
              status: 'Pending',
            })),
          },
        },
        include: { items: true },
      })

      return NextResponse.json(
        {
          success: true,
          message:
            voucherType === 'OPENING_STOCK'
              ? `Opening Stock voucher ${poNumber} created and sent to Pharmacy for Batch/Expiry registration.`
              : `Supplier Boono ${invoiceNo} (${poNumber}) created and sent to Pharmacy for receiving.`,
          voucher: createdPO,
        },
        { status: 201 }
      )
    }

    const targetPOId = po_id || id

    // =========================================================================
    // ACTION 1: PHARMACY RECEIVE VOUCHER INTO STOCK (LOCKED PRICE + VARIANCE AUDIT)
    // =========================================================================
    if (action === 'approve_receive' || action === 'receive') {
      if (!targetPOId) {
        return NextResponse.json({ success: false, error: 'Voucher ID (po_id) is required.' }, { status: 400 })
      }

      const po = await prisma.inventoryPurchaseOrder.findFirst({
        where: {
          OR: [{ id: String(targetPOId) }, { po_number: String(targetPOId) }],
        },
        include: {
          items: true,
          supplier: true,
        },
      })

      if (!po) {
        return NextResponse.json({ success: false, error: 'Voucher / Purchase Order not found.' }, { status: 404 })
      }

      if (po.status === 'Received' || po.status === 'Received with Variance' || po.status === 'Completed') {
        return NextResponse.json(
          { success: false, error: `Voucher ${po.po_number} has already been received into Pharmacy inventory.` },
          { status: 400 }
        )
      }

      if (po.status === 'Rejected') {
        return NextResponse.json(
          { success: false, error: `Voucher ${po.po_number} was rejected and cannot be received.` },
          { status: 400 }
        )
      }

      const existingMeta = parseMeta(po.notes)
      const voucherType: 'SUPPLIER_INVOICE' | 'OPENING_STOCK' =
        existingMeta.voucher_type === 'OPENING_STOCK' || po.po_number.startsWith('OPENING-')
          ? 'OPENING_STOCK'
          : 'SUPPLIER_INVOICE'
      const itemsMetaMap: Record<string, any> = existingMeta.items_meta || {}

      // Optional per-item receiving entries sent by Pharmacy UI
      const incomingItems: Array<{
        item_id?: string
        item_name?: string
        quantity_received?: number
        batch_number?: string
        expiry_date?: string
      }> = Array.isArray(body.items) ? body.items : []

      const incomingById = new Map<string, any>()
      incomingItems.forEach((entry) => {
        if (entry.item_id) incomingById.set(String(entry.item_id), entry)
        if (entry.item_name) incomingById.set(entry.item_name.toLowerCase().trim(), entry)
      })

      const todayStr = getLocalIsoDate(0)
      const defaultFutureExpiry = getLocalIsoDate(365)
      const nowTimeStr = new Date().toLocaleTimeString('en-US', { hour12: false })

      // Pre-validate every item before touching DB
      const preparedItems = []
      for (const item of po.items) {
        const override =
          incomingById.get(String(item.id)) || incomingById.get(item.item_name.toLowerCase().trim()) || null

        const orderedQty = Number(item.quantity_ordered) || 0
        const receivedQty =
          override && override.quantity_received !== undefined && override.quantity_received !== ''
            ? Math.floor(Number(override.quantity_received))
            : orderedQty

        if (isNaN(receivedQty) || receivedQty < 0) {
          return NextResponse.json(
            { success: false, error: `Received quantity for "${item.item_name}" cannot be negative.` },
            { status: 400 }
          )
        }
        if (receivedQty > orderedQty) {
          return NextResponse.json(
            {
              success: false,
              error: `Cannot receive ${receivedQty} units of "${item.item_name}" — Admin Boono only authorizes ${orderedQty} units.`,
            },
            { status: 400 }
          )
        }

        const rawBatch = String(override?.batch_number || item.batch_number || '').trim()
        const batchNo = rawBatch || `BAT-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`

        const rawExpiry = String(override?.expiry_date || item.expiry_date || defaultFutureExpiry).trim()
        if (receivedQty > 0) {
          const expRes = validateFutureExpiryDate(rawExpiry, false, `Expiry date for ${item.item_name}`)
          if (!expRes.valid) {
            return NextResponse.json({ success: false, error: expRes.error, detail: expRes.error }, { status: 400 })
          }
          preparedItems.push({
            item,
            orderedQty,
            receivedQty,
            batchNo,
            expiryDate: expRes.value,
          })
        } else {
          preparedItems.push({
            item,
            orderedQty,
            receivedQty: 0,
            batchNo,
            expiryDate: rawExpiry || defaultFutureExpiry,
          })
        }
      }

      const result = await prisma.$transaction(async (tx) => {
        const updatedItemsResult: any[] = []
        const varianceDetails: Array<{
          item_name: string
          ordered: number
          received: number
          variance: number
        }> = []

        for (const prep of preparedItems) {
          const { item, orderedQty, receivedQty, batchNo, expiryDate } = prep
          const medName = item.item_name.trim()
          const itemMeta = itemsMetaMap[item.id] || itemsMetaMap[medName.toLowerCase()] || {}
          const genericName = itemMeta.generic_name || ''
          const strength = itemMeta.strength || 'Standard'
          const dosageForm = itemMeta.dosage_form || 'Tablet'
          const category = item.category || 'General'

          // LOCKED PRICES FROM ADMIN BOONO — Pharmacist CANNOT alter these!
          const lockedCostPrice = Number(item.unit_price) || 0
          const lockedSellingPrice = Number(item.selling_price) || 0

          let linkedMedicineId: number | null = item.item_id || null

          if (receivedQty > 0) {
            const normKey = normalizeMedicineKey(medName, genericName, strength, dosageForm)

            // 1. Locate existing Medicine or create new master record with Admin's locked prices
            let med =
              (linkedMedicineId ? await tx.medicine.findUnique({ where: { id: linkedMedicineId } }) : null) ||
              (await tx.medicine.findFirst({
                where: {
                  OR: [
                    { normalized_key: normKey },
                    { name: { equals: medName } },
                  ],
                },
              }))

            if (!med) {
              const medCode = `MED-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`
              med = await tx.medicine.create({
                data: {
                  medicine_id: medCode,
                  normalized_key: normKey,
                  name: medName,
                  generic_name: genericName || null,
                  strength,
                  dosage_form: dosageForm,
                  category,
                  batch_no: batchNo,
                  quantity: 0,
                  min_threshold: 15,
                  expiry_date: expiryDate,
                  supplier: po.supplier_name,
                  purchase_price: lockedCostPrice,
                  selling_price: lockedSellingPrice,
                  status: 'In Stock',
                },
              })
            } else {
              // Sync Admin's latest approved prices onto Medicine master
              med = await tx.medicine.update({
                where: { id: med.id },
                data: {
                  purchase_price: lockedCostPrice > 0 ? lockedCostPrice : med.purchase_price,
                  selling_price: lockedSellingPrice > 0 ? lockedSellingPrice : med.selling_price,
                  supplier: po.supplier_name || med.supplier,
                  batch_no: batchNo,
                  expiry_date: expiryDate,
                },
              })
            }

            linkedMedicineId = med.id

            // 2. Create or increment MedicineBatch (FEFO-ready)
            const existingBatch = await tx.medicineBatch.findFirst({
              where: {
                medicine_id: med.id,
                batch_number: batchNo,
                expiry_date: expiryDate,
              },
            })

            let batchRecord: any
            if (existingBatch) {
              batchRecord = await tx.medicineBatch.update({
                where: { id: existingBatch.id },
                data: {
                  quantity: existingBatch.quantity + receivedQty,
                  initial_quantity: existingBatch.initial_quantity + receivedQty,
                  purchase_price: lockedCostPrice > 0 ? lockedCostPrice : existingBatch.purchase_price,
                  selling_price: lockedSellingPrice > 0 ? lockedSellingPrice : existingBatch.selling_price,
                  supplier: po.supplier_name,
                  status: 'Active',
                },
              })
            } else {
              const batchId = `BAT-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`
              batchRecord = await tx.medicineBatch.create({
                data: {
                  batch_id: batchId,
                  medicine_id: med.id,
                  medicine_name: med.name,
                  batch_number: batchNo,
                  quantity: receivedQty,
                  initial_quantity: receivedQty,
                  expiry_date: expiryDate,
                  supplier: po.supplier_name,
                  purchase_price: lockedCostPrice,
                  selling_price: lockedSellingPrice,
                  purchase_date: po.order_date || todayStr,
                  received_date: todayStr,
                  notes:
                    voucherType === 'OPENING_STOCK'
                      ? `Opening Stock (${po.po_number}) registered by ${actorName}`
                      : `Received from Boono ${po.invoice_no || po.po_number} by ${actorName}`,
                  status: 'Active',
                },
              })
            }

            // 3. Recompute total Medicine stock from batches
            const allMedBatches = await tx.medicineBatch.findMany({
              where: {
                OR: [{ medicine_id: med.id }, { medicine_name: med.name }],
              },
            })
            const newTotalQty = allMedBatches.reduce((sum, b) => sum + Math.max(0, b.quantity), 0)
            const newStatus =
              newTotalQty <= 0 ? 'Out of Stock' : newTotalQty <= (med.min_threshold || 15) ? 'Low Stock' : 'In Stock'

            await tx.medicine.update({
              where: { id: med.id },
              data: {
                quantity: newTotalQty,
                status: newStatus,
              },
            })

            // 4. Write InventoryTransaction audit log
            await tx.inventoryTransaction.create({
              data: {
                transaction_id: `TXN-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`,
                medicine_id: med.id,
                medicine_name: med.name,
                batch_id: batchRecord.batch_id,
                batch_number: batchNo,
                transaction_type: voucherType === 'OPENING_STOCK' ? 'Opening Stock' : 'Stock In (Boono)',
                quantity: receivedQty,
                previous_stock: med.quantity,
                remaining_stock: newTotalQty,
                user_name: actorName,
                reference_id: po.invoice_no || po.po_number,
                notes:
                  voucherType === 'OPENING_STOCK'
                    ? `Opening Stock Voucher ${po.po_number} (Locked Sell: $${lockedSellingPrice.toFixed(2)})`
                    : `Supplier Boono ${po.invoice_no || po.po_number} (Locked Sell: $${lockedSellingPrice.toFixed(2)})`,
              },
            })
          }

          // Update PO line item
          await tx.inventoryPurchaseOrderItem.update({
            where: { id: item.id },
            data: {
              item_id: linkedMedicineId,
              quantity_received: receivedQty,
              status: receivedQty === orderedQty ? 'Received' : 'Shortage',
              batch_number: batchNo,
              expiry_date: expiryDate,
            },
          })

          if (receivedQty !== orderedQty) {
            varianceDetails.push({
              item_name: medName,
              ordered: orderedQty,
              received: receivedQty,
              variance: receivedQty - orderedQty,
            })
          }

          updatedItemsResult.push({
            medicine_id: linkedMedicineId,
            medicine_name: medName,
            quantity_ordered: orderedQty,
            quantity_received: receivedQty,
            variance: receivedQty - orderedQty,
            batch_number: batchNo,
            expiry_date: expiryDate,
            selling_price: lockedSellingPrice,
            status: receivedQty === orderedQty ? 'Received' : 'Shortage',
          })
        }

        const hasVariance = varianceDetails.length > 0
        const finalStatus = hasVariance ? 'Received with Variance' : 'Received'

        // 5. If shortage/variance detected, create an Admin Audit Alert automatically!
        if (hasVariance) {
          const summaryMsg = varianceDetails
            .map((v) => `${v.item_name}: Boono ${v.ordered} vs Pharmacy Received ${v.received} (${v.variance})`)
            .join('; ')
          await tx.pharmacyAlert.create({
            data: {
              alert_id: `VAR-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
              medicine_name: varianceDetails.map((v) => v.item_name).join(', ').slice(0, 240),
              alert_type: 'Stock Variance',
              severity: 'HIGH',
              message: `Discrepancy on ${po.invoice_no || po.po_number} received by ${actorName}: ${summaryMsg}`,
              is_read: false,
            },
          })
        }

        const finalMeta = {
          ...existingMeta,
          received_by: actorName,
          received_time: nowTimeStr,
          received_date: todayStr,
          department: 'Pharmacy',
          variance_details: varianceDetails,
          text_notes: existingMeta.text_notes || '',
        }

        const updatedPO = await tx.inventoryPurchaseOrder.update({
          where: { id: po.id },
          data: {
            status: finalStatus,
            received_date: todayStr,
            notes: JSON.stringify(finalMeta),
          },
        })

        return { updatedPO, updatedItemsResult, hasVariance, varianceDetails }
      })

      return NextResponse.json({
        success: true,
        message: result.hasVariance
          ? `Voucher ${po.po_number} received into Pharmacy stock with a quantity variance alert sent to Admin.`
          : `Voucher ${po.po_number} successfully received into Pharmacy Formulary & Batches with Admin's locked selling prices!`,
        data: result,
      })
    }

    // =========================================================================
    // ACTION 2: REJECT VOUCHER
    // =========================================================================
    if (action === 'reject') {
      if (!targetPOId) {
        return NextResponse.json({ success: false, error: 'Voucher ID (po_id) is required.' }, { status: 400 })
      }
      if (!reason || !String(reason).trim()) {
        return NextResponse.json({ success: false, error: 'Rejection reason is required.' }, { status: 400 })
      }

      const po = await prisma.inventoryPurchaseOrder.findFirst({
        where: {
          OR: [{ id: String(targetPOId) }, { po_number: String(targetPOId) }],
        },
      })

      if (!po) {
        return NextResponse.json({ success: false, error: 'Voucher not found.' }, { status: 404 })
      }

      if (po.status === 'Received' || po.status === 'Received with Variance' || po.status === 'Completed') {
        return NextResponse.json(
          { success: false, error: 'Cannot reject a voucher that has already been received.' },
          { status: 400 }
        )
      }

      const todayStr = getLocalIsoDate(0)
      const nowTimeStr = new Date().toLocaleTimeString('en-US', { hour12: false })
      const existingMeta = parseMeta(po.notes)

      const finalMeta = {
        ...existingMeta,
        rejected_by: actorName,
        rejected_date: `${todayStr} ${nowTimeStr}`,
        reject_reason: String(reason).trim(),
        text_notes: existingMeta.text_notes || '',
      }

      const updated = await prisma.inventoryPurchaseOrder.update({
        where: { id: po.id },
        data: {
          status: 'Rejected',
          notes: JSON.stringify(finalMeta),
        },
      })

      return NextResponse.json({
        success: true,
        message: `Voucher ${po.po_number} rejected. Admin has been notified.`,
        data: updated,
      })
    }

    return NextResponse.json(
      {
        error: 'Invalid action',
        detail: 'Supported actions: "create_voucher" (Admin), "approve_receive", or "reject".',
      },
      { status: 400 }
    )
  } catch (error: any) {
    console.error('Error processing pharmacy purchase action:', error)
    return NextResponse.json({ error: 'Failed to process action', detail: error.message }, { status: 500 })
  }
}
