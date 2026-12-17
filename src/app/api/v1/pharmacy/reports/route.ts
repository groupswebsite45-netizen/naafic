export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const reportType = searchParams.get('type') || 'dispensing'

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const sevenDaysAgo = new Date(today)
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    const thirtyDaysAgo = new Date(today)
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    // Summary report or sales report calculating all required metrics
    if (reportType === 'sales' || reportType === 'summary' || reportType === 'financial') {
      // 1. Fetch all sales & payments
      const pharmacyPayments = await prisma.payment.findMany({
        where: { department: 'Pharmacy' },
        orderBy: { created_at: 'desc' }
      })

      // 2. Daily, Weekly, Monthly sales
      let dailySalesRevenue = 0
      let dailySalesCount = 0
      let weeklySalesRevenue = 0
      let weeklySalesCount = 0
      let monthlySalesRevenue = 0
      let monthlySalesCount = 0
      let totalSalesRevenue = 0

      for (const p of pharmacyPayments) {
        if ((p as any).is_void) continue
        const st = String(p.status || '').toLowerCase()
        const svc = String(p.service_type || '').toUpperCase()
        if (svc === 'PHARMACY_DEBT') continue
        if (!['paid', 'completed', 'partial', 'partially paid'].includes(st)) continue
        const amt = Number(p.amount || 0)
        if (amt <= 0) continue

        const pDate = new Date(p.created_at)
        totalSalesRevenue += amt

        if (pDate >= today) {
          dailySalesRevenue += amt
          dailySalesCount++
        }
        if (pDate >= sevenDaysAgo) {
          weeklySalesRevenue += amt
          weeklySalesCount++
        }
        if (pDate >= thirtyDaysAgo) {
          monthlySalesRevenue += amt
          monthlySalesCount++
        }
      }

      // 3. Purchases Calculations
      const purchases = await prisma.inventoryTransaction.findMany({
        where: {
          OR: [
            { transaction_type: 'PURCHASE' },
            { transaction_type: 'RECEIVE' },
            { transaction_type: 'STOCK_IN' }
          ]
        }
      })
      const totalPurchasedUnits = purchases.reduce((sum, p) => sum + p.quantity, 0)

      const batches = await prisma.medicineBatch.findMany()
      const totalPurchasesSpend = batches.reduce((sum, b) => sum + ((b.initial_quantity || b.quantity) * (b.purchase_price || 0)), 0)

      // 4. Top Selling Medicines
      const salesTxns = await prisma.inventoryTransaction.findMany({
        where: {
          OR: [
            { transaction_type: 'SALE' },
            { transaction_type: 'DISPENSE' }
          ]
        }
      })

      const medSalesMap: { [name: string]: { name: string; units_sold: number; transaction_count: number } } = {}
      for (const st of salesTxns) {
        const name = st.medicine_name
        if (!medSalesMap[name]) {
          medSalesMap[name] = { name, units_sold: 0, transaction_count: 0 }
        }
        medSalesMap[name].units_sold += st.quantity
        medSalesMap[name].transaction_count++
      }

      const topSellingMedicines = Object.values(medSalesMap)
        .sort((a, b) => b.units_sold - a.units_sold)
        .slice(0, 10)

      // 5. Low Stock Medicines
      const allMedicines = await prisma.medicine.findMany({
        orderBy: { quantity: 'asc' }
      })
      const lowStockMedicines = allMedicines.filter(m => m.quantity <= (m.min_threshold || 20))

      // 6. Outstanding & Collected Debts
      let totalOutstandingDebt = 0
      let totalCollectedDebt = 0
      let activeDebtorsCount = 0

      for (const p of pharmacyPayments) {
        const isExplicitDebt =
          p.service_type === 'PHARMACY_DEBT' ||
          (p.invoice_no || '').startsWith('DEBT-') ||
          p.payment_method === 'Credit / Account' ||
          p.payment_method === 'Credit / Debt' ||
          p.payment_method === 'Debt' ||
          (p.status || '').toLowerCase() === 'credit / debt'

        if (isExplicitDebt) {
          let meta: any = {}
          try {
            if (p.items_json) meta = JSON.parse(p.items_json)
          } catch (e) {
            meta = {}
          }
          const paid = Number(meta.paid_amount !== undefined ? meta.paid_amount : (p.status === 'Paid' ? p.amount : (p.subtotal || 0)))
          const rem = Math.max(0, Number(p.amount) - paid)

          totalCollectedDebt += paid
          if (rem > 0) {
            totalOutstandingDebt += rem
            activeDebtorsCount++
          }
        }
      }

      // 7. Pending Prescription Payments
      const allPrescriptions = await prisma.prescription.findMany()
      const pendingPrescriptions = allPrescriptions.filter(p => {
        const ps = String(p.payment_status || '').toUpperCase()
        const ds = String(p.dispense_status || '').toUpperCase()
        if (ps === 'PAID' || ps.includes('EXTERNAL') || ds === 'EXTERNAL_PHARMACY') return false
        return Math.max(0, Number(p.total_amount || 0) - Number(p.paid_amount || 0)) > 0.01
      })
      const pendingPrescriptionPaymentsCount = pendingPrescriptions.length
      const totalPrescriptionsCount = allPrescriptions.length

      return NextResponse.json({
        success: true,
        reportType,
        summary: {
          daily_sales_revenue: dailySalesRevenue,
          daily_sales_count: dailySalesCount,
          weekly_sales_revenue: weeklySalesRevenue,
          weekly_sales_count: weeklySalesCount,
          monthly_sales_revenue: monthlySalesRevenue,
          monthly_sales_count: monthlySalesCount,
          total_sales_revenue: totalSalesRevenue,
          total_purchases_spend: totalPurchasesSpend,
          total_purchased_units: totalPurchasedUnits,
          outstanding_debts: totalOutstandingDebt,
          collected_debt: totalCollectedDebt,
          active_debtors_count: activeDebtorsCount,
          pending_prescription_payments_count: pendingPrescriptionPaymentsCount,
          total_prescriptions_count: totalPrescriptionsCount,
          low_stock_count: lowStockMedicines.length
        },
        topSellingMedicines,
        lowStockMedicines: lowStockMedicines.slice(0, 15),
        recentPayments: pharmacyPayments.slice(0, 20)
      })
    }

    if (reportType === 'dispensing') {
      const records = await prisma.dispensingRecord.findMany({
        orderBy: { dispensed_at: 'desc' },
        take: 100
      })
      return NextResponse.json({ reportType, records })
    }

    if (reportType === 'inventory') {
      const medicines = await prisma.medicine.findMany({
        orderBy: { name: 'asc' }
      })
      const batches = await prisma.medicineBatch.findMany({
        orderBy: { expiry_date: 'asc' }
      })
      return NextResponse.json({ reportType, medicines, batches })
    }

    if (reportType === 'expiry') {
      const todayStr = new Date().toISOString().split('T')[0]
      const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      const in90Days = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

      const expiredBatches = await prisma.medicineBatch.findMany({
        where: { expiry_date: { lt: todayStr } },
        orderBy: { expiry_date: 'asc' }
      })

      const expiringSoonBatches = await prisma.medicineBatch.findMany({
        where: { expiry_date: { gte: todayStr, lte: in30Days } },
        orderBy: { expiry_date: 'asc' }
      })

      const expiringNext90Days = await prisma.medicineBatch.findMany({
        where: { expiry_date: { gt: in30Days, lte: in90Days } },
        orderBy: { expiry_date: 'asc' }
      })

      return NextResponse.json({
        reportType,
        expired: expiredBatches,
        expiringSoon: expiringSoonBatches,
        expiring90Days: expiringNext90Days
      })
    }

    if (reportType === 'stock_movement') {
      const transactions = await prisma.inventoryTransaction.findMany({
        orderBy: { created_at: 'desc' },
        take: 100
      })
      return NextResponse.json({ reportType, transactions })
    }

    if (reportType === 'prescriptions') {
      const prescriptions = await prisma.prescription.findMany({
        orderBy: { id: 'desc' },
        take: 100
      })
      return NextResponse.json({ reportType, prescriptions })
    }

    return NextResponse.json({ detail: 'Invalid report type requested.' }, { status: 400 })

  } catch (err: any) {
    console.error('Pharmacy reports error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
