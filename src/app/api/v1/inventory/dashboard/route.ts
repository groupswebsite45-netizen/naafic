export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getLocalIsoDate } from '@/lib/validation'

export async function GET() {
  try {
    const todayStr = getLocalIsoDate(0)
    const in30Days = getLocalIsoDate(30)

    // Fetch all items from InventoryItem
    const [
      inventoryItems,
      medicines,
      purchaseOrders,
      pharmacyRequests,
      recentTransactions,
      stockIns,
      stockOuts,
      suppliers,
      supplierPayments
    ] = await Promise.all([
      prisma.inventoryItem.findMany({
        include: {
          category: true,
          supplier: true
        }
      }),
      prisma.medicine.findMany(),
      prisma.inventoryPurchaseOrder.findMany({
        include: { items: true },
        orderBy: { created_at: 'desc' }
      }),
      prisma.pharmacyStockRequest.findMany({
        orderBy: { created_at: 'desc' }
      }),
      prisma.inventoryTransaction.findMany({
        orderBy: { created_at: 'desc' },
        take: 15
      }),
      prisma.inventoryStockIn.findMany({
        orderBy: { created_at: 'desc' },
        take: 10
      }),
      prisma.inventoryStockOut.findMany({
        orderBy: { created_at: 'desc' },
        take: 10
      }),
      prisma.inventorySupplier.findMany(),
      prisma.supplierPayment.findMany()
    ])

    // Calculate core metrics
    const totalItems = inventoryItems.length
    const totalMedicines = medicines.length
    const totalStockQuantity = inventoryItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
    const totalInventoryValue = inventoryItems.reduce((sum, item) => sum + ((Number(item.quantity) || 0) * (Number(item.purchase_price) || 0)), 0)
    const totalSellingValue = inventoryItems.reduce((sum, item) => sum + ((Number(item.quantity) || 0) * (Number(item.selling_price || item.purchase_price) || 0)), 0)

    // Stock alert counts
    const lowStockItems = inventoryItems.filter(item => {
      const q = Number(item.quantity) || 0
      const min = Number(item.min_stock) || 0
      return q > 0 && q <= min
    })
    const outOfStockItems = inventoryItems.filter(item => (Number(item.quantity) || 0) <= 0)
    
    const nonEquip = inventoryItems.filter(item => (item.item_type || '').toLowerCase() !== 'equipment')
    const expiredItems = nonEquip.filter(item => item.expiry_date && item.expiry_date.slice(0, 10) < todayStr)
    const expiringSoonItems = nonEquip.filter(item => {
      const exp = (item.expiry_date || '').slice(0, 10)
      return exp !== '' && exp >= todayStr && exp <= in30Days && Number(item.quantity || 0) > 0
    })

    // Purchase Order metrics
    const pendingPOs = purchaseOrders.filter(po => po.status === 'Pending' || po.status === 'Ordered' || po.status === 'Approved')
    const partiallyReceivedPOs = purchaseOrders.filter(po => po.status === 'Partially Received')
    const totalPendingPOValue = pendingPOs.reduce((sum, po) => sum + (Number(po.total_amount) || 0), 0)

    // Supplier debt metrics
    const totalSupplierDebt = purchaseOrders.reduce((sum, po) => sum + (Number(po.debt_balance) || 0), 0)
    const totalSupplierPaid = purchaseOrders.reduce((sum, po) => sum + (Number(po.amount_paid) || 0), 0)

    // Pharmacy request metrics
    const pendingPharmacyRequests = pharmacyRequests.filter(req => req.status === 'PENDING')
    const approvedPharmacyRequests = pharmacyRequests.filter(req => req.status === 'APPROVED')

    return NextResponse.json({
      success: true,
      data: {
        summary: {
          totalItems,
          totalMedicines,
          totalStockQuantity,
          totalInventoryValue,
          totalSellingValue,
          lowStockCount: lowStockItems.length,
          outOfStockCount: outOfStockItems.length,
          expiredCount: expiredItems.length,
          expiringSoonCount: expiringSoonItems.length,
          pendingPOCount: pendingPOs.length,
          pendingPOValue: totalPendingPOValue,
          partiallyReceivedPOCount: partiallyReceivedPOs.length,
          totalSupplierDebt,
          totalSupplierPaid,
          pendingPharmacyRequestCount: pendingPharmacyRequests.length,
          suppliersCount: suppliers.length
        },
        lowStockItems: lowStockItems.slice(0, 8),
        outOfStockItems: outOfStockItems.slice(0, 8),
        expiringSoonItems: expiringSoonItems.slice(0, 8),
        pendingPOs: pendingPOs.slice(0, 5),
        partiallyReceivedPOs: partiallyReceivedPOs.slice(0, 5),
        pendingPharmacyRequests: pendingPharmacyRequests.slice(0, 5),
        recentTransactions,
        recentStockIns: stockIns,
        recentStockOuts: stockOuts
      }
    })
  } catch (error: any) {
    console.error('Inventory dashboard error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
