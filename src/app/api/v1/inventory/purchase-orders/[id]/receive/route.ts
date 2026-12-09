export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { validateFutureExpiryDate, getLocalIsoDate } from '@/lib/validation'

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = params.id
    const currentUser = await getCurrentUser(req).catch(() => null)
    const isAdmin = currentUser?.role === 'ADMIN'
    const body = await req.json()
    const {
      received_items, // array of { id, quantity_received, quantity_damaged, batch_number, expiry_date, location, unit_price, selling_price }
      received_date = new Date().toISOString().split('T')[0],
      received_by = 'Admin / Depot Mgr',
      supplier_invoice,
      location = 'Central Depot Shelf A-01',
      notes = ''
    } = body

    const po = await prisma.inventoryPurchaseOrder.findFirst({
      where: {
        OR: [
          { id },
          { po_number: id }
        ]
      },
      include: {
        items: true,
        supplier: true
      }
    })

    if (!po) {
      return NextResponse.json({ success: false, error: 'Purchase Order not found' }, { status: 404 })
    }

    if (po.status === 'Cancelled') {
      return NextResponse.json({ success: false, error: 'Cannot receive goods on a Cancelled Purchase Order.' }, { status: 400 })
    }

    if (!received_items || !Array.isArray(received_items) || received_items.length === 0) {
      return NextResponse.json({ success: false, error: 'Please provide received items confirmation data.' }, { status: 400 })
    }

    // STRICTLY REJECT ANY PAST OR EXPIRED EXPIRY DATE ON RECEIVING STOCK
    for (const recItem of received_items) {
      const poItem = po.items.find(pi => pi.id === Number(recItem.id))
      const rawExp = recItem.expiry_date || poItem?.expiry_date || ''
      if (rawExp && String(rawExp).trim() !== '') {
        const expRes = validateFutureExpiryDate(rawExp, false, `Expiry date for ${poItem?.item_name || 'received item'}`)
        if (!expRes.valid) {
          return NextResponse.json({ success: false, error: expRes.error, detail: expRes.error }, { status: 400 })
        }
      }
    }

    const todayStr = getLocalIsoDate(0)
    const grnNo = `GRN-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`

    const result = await prisma.$transaction(async (tx) => {
      let totalUnitsActuallyReceived = 0
      let totalUnitsDamaged = 0

      for (const recItem of received_items) {
        const poItem = po.items.find(pi => pi.id === Number(recItem.id))
        if (!poItem) continue

        const qtyActuallyReceived = Math.max(0, Number(recItem.quantity_received) || 0)
        const qtyDamaged = Math.max(0, Number(recItem.quantity_damaged) || 0)
        const batchNo = (recItem.batch_number || poItem.batch_number || `BAT-${Date.now().toString().slice(-4)}`).trim()
        const expiryDate = recItem.expiry_date || poItem.expiry_date || '2028-12-31'
        const itemLocation = recItem.location || location || 'Central Depot'
        // Strict Governance: Only ADMIN can set/override purchase or selling prices; Pharmacy strictly inherits Admin's PO prices
        const unitCost = (isAdmin && Number(recItem.unit_price) > 0) ? Number(recItem.unit_price) : (Number(poItem.unit_price) || 0)
        const sellingPrice = (isAdmin && Number(recItem.selling_price) > 0)
          ? Number(recItem.selling_price)
          : (Number(poItem.selling_price) > 0 ? Number(poItem.selling_price) : Number(poItem.unit_price || 0))

        totalUnitsActuallyReceived += qtyActuallyReceived
        totalUnitsDamaged += qtyDamaged

        // 1. Update PO Line Item
        const prevReceived = Number(poItem.quantity_received) || 0
        const updatedReceived = prevReceived + qtyActuallyReceived
        const isItemFullyReceived = updatedReceived >= poItem.quantity_ordered

        await tx.inventoryPurchaseOrderItem.update({
          where: { id: poItem.id },
          data: {
            quantity_received: updatedReceived,
            quantity_damaged: (Number(poItem.quantity_damaged) || 0) + qtyDamaged,
            batch_number: batchNo,
            expiry_date: expiryDate,
            status: isItemFullyReceived ? 'Received' : (updatedReceived > 0 ? 'Partially Received' : 'Pending')
          }
        })

        // 2. Only actual received quantity enters inventory
        if (qtyActuallyReceived > 0) {
          // Find or create InventoryItem
          let invItem = null
          if (poItem.item_id) {
            invItem = await tx.inventoryItem.findUnique({ where: { id: poItem.item_id } })
          }
          if (!invItem) {
            invItem = await tx.inventoryItem.findFirst({
              where: { name: poItem.item_name }
            })
          }

          let prevStock = 0
          let newStock = qtyActuallyReceived

          if (invItem) {
            prevStock = Number(invItem.quantity) || 0
            newStock = prevStock + qtyActuallyReceived

            let itemStatus = 'In Stock'
            if (expiryDate && expiryDate < todayStr) {
              itemStatus = 'Expired'
            } else if (newStock <= 0) {
              itemStatus = 'Out of Stock'
            } else if (newStock <= (Number(invItem.min_stock) || 0)) {
              itemStatus = 'Low Stock'
            }

            await tx.inventoryItem.update({
              where: { id: invItem.id },
              data: {
                quantity: newStock,
                batch_number: batchNo,
                expiry_date: expiryDate,
                purchase_price: unitCost,
                selling_price: sellingPrice,
                supplier_name: po.supplier_name,
                supplier_id: po.supplier_id,
                location: itemLocation,
                status: itemStatus
              }
            })
          } else {
            // Create new inventory item
            const isMedicine = poItem.category === 'Medicines' || poItem.category === 'Medicine'
            invItem = await tx.inventoryItem.create({
              data: {
                item_code: `ITM-${Date.now().toString().slice(-6)}`,
                name: poItem.item_name,
                category_name: poItem.category || 'General',
                item_type: isMedicine ? 'Medicine' : 'Consumable',
                unit: poItem.unit,
                quantity: qtyActuallyReceived,
                min_stock: 10,
                purchase_price: unitCost,
                selling_price: sellingPrice,
                supplier_id: po.supplier_id,
                supplier_name: po.supplier_name,
                batch_number: batchNo,
                expiry_date: expiryDate,
                location: itemLocation,
                status: 'In Stock'
              }
            })
          }

          // 3. Store into Pharmacy Inventory (Medicine & MedicineBatch) upon receipt confirmation
          try {
            let pharmMed = await tx.medicine.findFirst({
              where: {
                OR: [
                  { name: poItem.item_name },
                  ...(poItem.item_id ? [{ id: Number(poItem.item_id) }] : [])
                ]
              }
            })

            if (pharmMed) {
              const newMedQty = (Number(pharmMed.quantity) || 0) + qtyActuallyReceived
              await tx.medicine.update({
                where: { id: pharmMed.id },
                data: {
                  quantity: newMedQty,
                  batch_no: batchNo,
                  expiry_date: expiryDate,
                  purchase_price: unitCost > 0 ? unitCost : pharmMed.purchase_price,
                  selling_price: sellingPrice > 0 ? sellingPrice : pharmMed.selling_price,
                  supplier: po.supplier_name || pharmMed.supplier,
                  status: newMedQty <= 0 ? 'Out of Stock' : (newMedQty <= (pharmMed.min_threshold || 20) ? 'Low Stock' : 'In Stock')
                }
              })
            } else {
              const normKey = `${poItem.item_name.trim().toLowerCase()}|||tablet`
              pharmMed = await tx.medicine.create({
                data: {
                  medicine_id: `MED-${Date.now().toString().slice(-6)}-${poItem.id}`,
                  normalized_key: normKey,
                  name: poItem.item_name.trim(),
                  dosage_form: 'Tablet',
                  category: poItem.category || 'Medicines',
                  quantity: qtyActuallyReceived,
                  min_threshold: 20,
                  batch_no: batchNo,
                  expiry_date: expiryDate,
                  purchase_price: unitCost,
                  selling_price: sellingPrice,
                  supplier: po.supplier_name,
                  status: 'In Stock'
                }
              })
            }

            // Auto-fulfill any pending/approved Pharmacy Reorder Requests for this medicine
            await tx.pharmacyStockRequest.updateMany({
              where: {
                item_name: poItem.item_name.trim(),
                status: { in: ['PENDING', 'APPROVED'] }
              },
              data: {
                status: 'FULFILLED',
                fulfilled_by: received_by,
                fulfilled_at: new Date()
              }
            }).catch(() => {})

            await tx.medicineBatch.create({
              data: {
                batch_id: `BAT-${Date.now().toString().slice(-6)}-${poItem.id}`,
                medicine_id: pharmMed.id,
                medicine_name: poItem.item_name,
                batch_number: batchNo,
                quantity: qtyActuallyReceived,
                initial_quantity: qtyActuallyReceived,
                expiry_date: expiryDate,
                supplier: po.supplier_name,
                purchase_price: unitCost,
                selling_price: sellingPrice,
                purchase_date: po.order_date || todayStr,
                received_date: received_date || todayStr,
                status: 'Active'
              }
            })
          } catch (mErr) {
            console.error('Error updating pharmacy inventory batch on receive:', mErr)
          }

          // 4. Create InventoryStockIn record (Goods Receipt Note)
          await tx.inventoryStockIn.create({
            data: {
              ref_no: grnNo,
              item_id: invItem.id,
              item_name: poItem.item_name,
              quantity: qtyActuallyReceived,
              unit: poItem.unit,
              supplier_id: po.supplier_id,
              supplier_name: po.supplier_name,
              batch_number: batchNo,
              purchase_price: unitCost,
              expiry_date: expiryDate,
              location: itemLocation,
              received_by,
              date_received: received_date || todayStr,
              notes: `PO ${po.po_number} delivery. Invoice: ${supplier_invoice || 'N/A'}. Damaged: ${qtyDamaged}. ${notes}`
            }
          })

          // 5. Create InventoryTransaction audit record
          await tx.inventoryTransaction.create({
            data: {
              transaction_id: `TXN-REC-${Date.now().toString().slice(-6)}-${poItem.id}`,
              medicine_name: poItem.item_name,
              batch_number: batchNo,
              transaction_type: 'RECEIVE',
              quantity: qtyActuallyReceived,
              previous_stock: prevStock,
              remaining_stock: newStock,
              reference_id: grnNo,
              user_name: received_by,
              notes: `Received ${qtyActuallyReceived} ${poItem.unit} from PO ${po.po_number} (${po.supplier_name}). Damaged: ${qtyDamaged} ${poItem.unit}.`
            }
          })
        }
      }

      // 6. Recalculate and update Overall PO Status
      const refreshedItems = await tx.inventoryPurchaseOrderItem.findMany({
        where: { po_id: po.id }
      })

      const allFullyReceived = refreshedItems.every(i => (Number(i.quantity_received) || 0) >= i.quantity_ordered)
      const anyReceived = refreshedItems.some(i => (Number(i.quantity_received) || 0) > 0)

      let newPOStatus = po.status
      if (allFullyReceived) {
        newPOStatus = 'Received'
      } else if (anyReceived) {
        newPOStatus = 'Partially Received'
      }

      const updatedPO = await tx.inventoryPurchaseOrder.update({
        where: { id: po.id },
        data: {
          status: newPOStatus,
          received_date: received_date || todayStr,
          invoice_no: supplier_invoice || po.invoice_no || `INV-${po.po_number}`
        },
        include: {
          items: true,
          supplier: true,
          payments: true
        }
      })

      return {
        updatedPO,
        grnNo,
        totalUnitsActuallyReceived,
        totalUnitsDamaged
      }
    })

    return NextResponse.json({
      success: true,
      message: `✓ Goods successfully received under GRN ${result.grnNo}. PO status: ${result.updatedPO.status}.`,
      data: result.updatedPO,
      grn_no: result.grnNo,
      units_received: result.totalUnitsActuallyReceived,
      units_damaged: result.totalUnitsDamaged
    })
  } catch (error: any) {
    console.error('Receive purchase order error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
