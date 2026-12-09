export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'

export async function GET(req: Request) {
  try {
    await requireAdmin(req)
    const { searchParams } = new URL(req.url)
    const period = searchParams.get('period') || 'ALL' // 'ALL' | 'YEAR' | 'MONTH'

    const now = new Date()
    let dateWhere: any = {}

    if (period === 'YEAR') {
      const startOfYear = new Date(now.getFullYear(), 0, 1)
      dateWhere = { expense_date: { gte: startOfYear } }
    } else if (period === 'MONTH') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
      dateWhere = { expense_date: { gte: startOfMonth } }
    }

    const expenses = await prisma.expense.findMany({
      where: {
        is_void: false,
        ...dateWhere
      },
      select: {
        id: true,
        category: true,
        sub_category: true,
        amount: true,
        expense_date: true,
        payment_status: true,
        payment_method: true
      },
      orderBy: { expense_date: 'asc' }
    })

    let totalExpenses = 0
    let staffSalaries = 0
    let rent = 0
    let utilities = 0
    let electricity = 0
    let water = 0
    let internet = 0
    let maintenance = 0
    let otherExpenses = 0
    let totalPaid = 0
    let totalPending = 0

    const categoryMap: Record<string, { total: number; count: number }> = {
      'Staff Salaries': { total: 0, count: 0 },
      'Rent': { total: 0, count: 0 },
      'Electricity': { total: 0, count: 0 },
      'Water': { total: 0, count: 0 },
      'Internet': { total: 0, count: 0 },
      'Maintenance & Repairs': { total: 0, count: 0 },
      'Other Expenses': { total: 0, count: 0 }
    }

    const otherSubMap: Record<string, { total: number; count: number }> = {
      'Medical / Office Supplies': { total: 0, count: 0 },
      'Transportation': { total: 0, count: 0 },
      'Communication': { total: 0, count: 0 },
      'Food & Refreshments': { total: 0, count: 0 },
      'Cleaning': { total: 0, count: 0 },
      'Other': { total: 0, count: 0 }
    }

    const maintenanceSubMap: Record<string, { total: number; count: number }> = {}

    // Track monthly trends over the last 6 months
    const monthlyMap = new Map<string, { month: string; label: string; total: number; salaries: number; operational: number }>()
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const label = d.toLocaleString('en-US', { month: 'short', year: 'numeric' })
      monthlyMap.set(key, { month: key, label, total: 0, salaries: 0, operational: 0 })
    }

    for (const exp of expenses) {
      const amt = Number(exp.amount) || 0
      totalExpenses += amt

      if (exp.payment_status === 'Paid') {
        totalPaid += amt
      } else {
        totalPending += amt
      }

      if (categoryMap[exp.category]) {
        categoryMap[exp.category].total += amt
        categoryMap[exp.category].count += 1
      }

      switch (exp.category) {
        case 'Staff Salaries':
          staffSalaries += amt
          break
        case 'Rent':
          rent += amt
          break
        case 'Electricity':
          electricity += amt
          utilities += amt
          break
        case 'Water':
          water += amt
          utilities += amt
          break
        case 'Internet':
          internet += amt
          utilities += amt
          break
        case 'Maintenance & Repairs':
          maintenance += amt
          if (exp.sub_category) {
            maintenanceSubMap[exp.sub_category] = maintenanceSubMap[exp.sub_category] || { total: 0, count: 0 }
            maintenanceSubMap[exp.sub_category].total += amt
            maintenanceSubMap[exp.sub_category].count += 1
          }
          break
        case 'Other Expenses':
          otherExpenses += amt
          const subKey = exp.sub_category && otherSubMap[exp.sub_category] ? exp.sub_category : 'Other'
          otherSubMap[subKey].total += amt
          otherSubMap[subKey].count += 1
          break
      }

      // Monthly breakdown
      const expDate = new Date(exp.expense_date)
      const monthKey = `${expDate.getFullYear()}-${String(expDate.getMonth() + 1).padStart(2, '0')}`
      const monthEntry = monthlyMap.get(monthKey)
      if (monthEntry) {
        monthEntry.total += amt
        if (exp.category === 'Staff Salaries') {
          monthEntry.salaries += amt
        } else {
          monthEntry.operational += amt
        }
      }
    }

    // Query live hospital revenue from payments for the matching period
    const revenueWhere: any = {
      is_void: false,
      status: { in: ['Paid', 'PAID', 'Completed', 'COMPLETED'] }
    }
    if (dateWhere.expense_date) {
      revenueWhere.created_at = dateWhere.expense_date
    }

    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())

    const [revenueAggregate, todayRevenueAggregate, totalAllTimeRevenueAggregate] = await Promise.all([
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: revenueWhere
      }),
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          is_void: false,
          status: { in: ['Paid', 'PAID', 'Completed', 'COMPLETED'] },
          created_at: { gte: todayStart }
        }
      }),
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          is_void: false,
          status: { in: ['Paid', 'PAID', 'Completed', 'COMPLETED'] }
        }
      })
    ])

    const totalRevenue = Number(revenueAggregate._sum.amount) || 0
    const todayRevenue = Number(todayRevenueAggregate._sum.amount) || 0
    const allTimeRevenue = Number(totalAllTimeRevenueAggregate._sum.amount) || 0
    const netProfit = totalRevenue - totalPaid
    const profitMargin = totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0

    const categoryBreakdown = Object.entries(categoryMap).map(([cat, data]) => ({
      category: cat,
      total: data.total,
      count: data.count,
      percentage: totalExpenses > 0 ? Number(((data.total / totalExpenses) * 100).toFixed(1)) : 0
    }))

    const otherSubCategoryBreakdown = Object.entries(otherSubMap).map(([sub, data]) => ({
      subCategory: sub,
      total: data.total,
      count: data.count,
      percentage: otherExpenses > 0 ? Number(((data.total / otherExpenses) * 100).toFixed(1)) : 0
    }))

    const maintenanceSubBreakdown = Object.entries(maintenanceSubMap).map(([sub, data]) => ({
      subCategory: sub,
      total: data.total,
      count: data.count,
      percentage: maintenance > 0 ? Number(((data.total / maintenance) * 100).toFixed(1)) : 0
    }))

    const monthlyTrends = Array.from(monthlyMap.values())

    return NextResponse.json({
      summary: {
        totalRevenue,
        todayRevenue,
        allTimeRevenue,
        netProfit,
        profitMargin,
        totalExpenses,
        staffSalaries,
        rent,
        utilities,
        electricity,
        water,
        internet,
        maintenance,
        otherExpenses,
        totalPaid,
        totalPending,
        count: expenses.length
      },
      categoryBreakdown,
      otherSubCategoryBreakdown,
      maintenanceSubBreakdown,
      monthlyTrends,
      comparison: {
        staffSalaries,
        operationalExpenses: totalExpenses - staffSalaries,
        totalRevenue,
        netProfit
      }
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Expense summary error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
