export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'

import {
  EXACT_EXPENSE_CATEGORIES,
  OTHER_EXPENSE_SUBCATEGORIES,
  MAINTENANCE_SUBCATEGORIES,
  VALID_PAYMENT_STATUSES
} from '@/lib/expenseConstants'

// Helper to compute date range filter
function parseDateFilter(preset?: string | null, customStart?: string | null, customEnd?: string | null) {
  const now = new Date()
  if (preset === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0)
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
    return { gte: start, lte: end }
  }
  if (preset === 'this_week') {
    const day = now.getDay()
    const diff = now.getDate() - day + (day === 0 ? -6 : 1) // Monday as first day
    const start = new Date(now.getFullYear(), now.getMonth(), diff, 0, 0, 0)
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
    return { gte: start, lte: end }
  }
  if (preset === 'this_month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0)
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
    return { gte: start, lte: end }
  }
  if (preset === 'last_month') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0)
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999)
    return { gte: start, lte: end }
  }
  if (preset === 'custom' || (customStart && customEnd)) {
    const gte = customStart ? new Date(`${customStart}T00:00:00`) : undefined
    const lte = customEnd ? new Date(`${customEnd}T23:59:59.999`) : undefined
    if (gte || lte) {
      return { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) }
    }
  }
  return undefined
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req)
    const { searchParams } = new URL(req.url)

    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)))
    const skip = (page - 1) * limit

    const search = searchParams.get('search')?.trim()
    const category = searchParams.get('category')?.trim()
    const subCategory = searchParams.get('sub_category')?.trim()
    const paymentStatus = (searchParams.get('payment_status') || searchParams.get('status'))?.trim()
    const paymentMethod = (searchParams.get('payment_method') || searchParams.get('method'))?.trim()
    const datePreset = searchParams.get('date_preset')?.trim()
    const startDate = searchParams.get('start_date')?.trim()
    const endDate = searchParams.get('end_date')?.trim()
    const includeVoid = searchParams.get('include_void') === 'true'

    const where: any = {}

    if (!includeVoid) {
      where.is_void = false
    }

    if (category && category !== 'ALL') {
      where.category = category
    }

    if (subCategory && subCategory !== 'ALL') {
      where.sub_category = subCategory
    }

    if (paymentStatus && paymentStatus !== 'ALL') {
      where.payment_status = paymentStatus
    }

    if (paymentMethod && paymentMethod !== 'ALL') {
      where.payment_method = paymentMethod
    }

    const dateFilter = parseDateFilter(datePreset, startDate, endDate)
    if (dateFilter) {
      where.expense_date = dateFilter
    }

    if (search) {
      where.OR = [
        { expense_no: { contains: search } },
        { title: { contains: search } },
        { description: { contains: search } },
        { paid_to: { contains: search } },
        { employee_name: { contains: search } },
        { reference_no: { contains: search } }
      ]
    }

    // Execute queries in parallel
    const [expenses, totalCount, allFilteredExpenses] = await Promise.all([
      prisma.expense.findMany({
        where,
        skip,
        take: limit,
        orderBy: { expense_date: 'desc' },
        include: {
          employee: {
            select: {
              id: true,
              full_name: true,
              email: true,
              role: true,
              department: true,
              phone: true
            }
          }
        }
      }),
      prisma.expense.count({ where }),
      prisma.expense.findMany({
        where,
        select: {
          amount: true,
          category: true,
          payment_status: true,
          is_void: true
        }
      })
    ])

    // Calculate aggregated metrics from the filtered set
    let totalExpenses = 0
    let staffSalaries = 0
    let rent = 0
    let utilities = 0 // Electricity + Water + Internet
    let electricity = 0
    let water = 0
    let internet = 0
    let maintenance = 0
    let otherExpenses = 0
    let totalPaid = 0
    let totalPending = 0

    for (const exp of allFilteredExpenses) {
      if (exp.is_void) continue
      const amt = Number(exp.amount) || 0
      totalExpenses += amt

      if (exp.payment_status === 'Paid') {
        totalPaid += amt
      } else {
        totalPending += amt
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
          break
        case 'Other Expenses':
          otherExpenses += amt
          break
      }
    }

    // Query hospital revenue for the matching date filter
    const paymentWhere: any = {
      is_void: false,
      status: { in: ['Paid', 'PAID', 'Completed', 'COMPLETED'] },
      amount: { gt: 0 }
    }
    if (dateFilter) {
      paymentWhere.created_at = dateFilter
    }

    const [revenueAggregate, allTimeRevenueAggregate, allTimeExpenseAggregate] = await Promise.all([
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: paymentWhere
      }),
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          is_void: false,
          status: { in: ['Paid', 'PAID', 'Completed', 'COMPLETED'] },
          amount: { gt: 0 }
        }
      }),
      prisma.expense.aggregate({
        _sum: { amount: true },
        where: {
          is_void: false,
          payment_status: 'Paid'
        }
      })
    ])

    const totalRevenue = Math.round((Number(revenueAggregate._sum.amount) || 0) * 100) / 100
    const allTimeRevenue = Math.round((Number(allTimeRevenueAggregate._sum.amount) || 0) * 100) / 100
    const allTimeExpenses = Math.round((Number(allTimeExpenseAggregate._sum.amount) || 0) * 100) / 100
    const allTimeNetProfit = Math.round((allTimeRevenue - allTimeExpenses) * 100) / 100
    const netProfit = Math.round((totalRevenue - totalPaid) * 100) / 100
    const profitMargin = totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0

    return NextResponse.json({
      expenses,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit)
      },
      summary: {
        totalRevenue,
        allTimeRevenue,
        allTimeExpenses,
        allTimeNetProfit,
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
        totalPending
      }
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('List expenses error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAdmin(req)
    const body = await req.json()

    const {
      category,
      sub_category,
      subCategory,
      title,
      description,
      amount,
      expense_date,
      expenseDate,
      paid_to,
      paidTo,
      payment_method,
      paymentMethod,
      payment_status,
      paymentStatus,
      reference_no,
      referenceNo,
      attachment_url,
      attachmentUrl,
      attachment_name,
      attachmentName,
      // Salary specific fields
      employee_id,
      employeeId,
      salary_month,
      salaryMonth,
      basic_salary,
      basicSalary,
      allowance,
      bonus,
      deduction
    } = body

    // 1. Validate Category
    const cleanCategory = String(category || '').trim()
    if (!cleanCategory || !EXACT_EXPENSE_CATEGORIES.includes(cleanCategory as any)) {
      return NextResponse.json({
        detail: `Category must be one of: ${EXACT_EXPENSE_CATEGORIES.join(', ')}`
      }, { status: 400 })
    }

    const cleanSubCategory = (sub_category || subCategory) ? String(sub_category || subCategory).trim() : null
    const cleanTitle = String(title || '').trim()
    if (!cleanTitle) {
      return NextResponse.json({ detail: 'Expense title is required.' }, { status: 400 })
    }

    const cleanPaidTo = String(paid_to || paidTo || '').trim()
    if (!cleanPaidTo) {
      return NextResponse.json({ detail: 'Paid To is required.' }, { status: 400 })
    }

    const rawDateStr = expense_date || expenseDate
    if (!rawDateStr) {
      return NextResponse.json({ detail: 'Expense date is required.' }, { status: 400 })
    }
    const resolvedDate = new Date(rawDateStr)
    if (isNaN(resolvedDate.getTime())) {
      return NextResponse.json({ detail: 'Invalid expense date.' }, { status: 400 })
    }

    const rawMethod = String(payment_method || paymentMethod || 'Cash').trim()
    const rawStatus = String(payment_status || paymentStatus || 'Paid').trim()
    const cleanStatus = VALID_PAYMENT_STATUSES.includes(rawStatus as any) ? rawStatus : 'Paid'

    // 2. Staff Salary Validation & Calculation
    let finalAmount = 0
    let cleanEmployeeId: number | null = null
    let cleanEmployeeName: string | null = null
    let cleanDepartment: string | null = null
    let cleanSalaryMonth: string | null = null
    let cleanBasic = 0
    let cleanAllowance = 0
    let cleanBonus = 0
    let cleanDeduction = 0
    let cleanNetSalary = 0

    if (cleanCategory === 'Staff Salaries') {
      const rawEmpId = employee_id ?? employeeId
      if (!rawEmpId) {
        return NextResponse.json({ detail: 'Employee is required for Staff Salaries.' }, { status: 400 })
      }
      cleanEmployeeId = parseInt(String(rawEmpId), 10)
      if (isNaN(cleanEmployeeId)) {
        return NextResponse.json({ detail: 'Invalid employee ID.' }, { status: 400 })
      }

      const emp = await prisma.user.findUnique({
        where: { id: cleanEmployeeId }
      })
      if (!emp) {
        return NextResponse.json({ detail: 'Selected employee does not exist.' }, { status: 404 })
      }
      cleanEmployeeName = emp.full_name
      cleanDepartment = emp.department || 'Administration'

      cleanSalaryMonth = String(salary_month || salaryMonth || '').trim()
      if (!cleanSalaryMonth) {
        return NextResponse.json({ detail: 'Salary month is required for Staff Salaries (e.g. September 2026).' }, { status: 400 })
      }

      // Check for duplicate salary for this employee + month
      const existingSalary = await prisma.expense.findFirst({
        where: {
          category: 'Staff Salaries',
          employee_id: cleanEmployeeId,
          salary_month: cleanSalaryMonth,
          is_void: false
        }
      })
      if (existingSalary) {
        return NextResponse.json({
          detail: `Salary for this employee and month (${cleanSalaryMonth}) has already been recorded in Expense #${existingSalary.expense_no}.`
        }, { status: 409 })
      }

      cleanBasic = Math.max(0, Number(basic_salary ?? basicSalary ?? 0))
      cleanAllowance = Math.max(0, Number(allowance ?? 0))
      cleanBonus = Math.max(0, Number(bonus ?? 0))
      cleanDeduction = Math.max(0, Number(deduction ?? 0))

      if (cleanBasic <= 0) {
        return NextResponse.json({ detail: 'Basic salary must be greater than zero.' }, { status: 400 })
      }

      // Net Salary Server Recalculation: Basic + Allowance + Bonus - Deduction
      cleanNetSalary = Math.max(0, cleanBasic + cleanAllowance + cleanBonus - cleanDeduction)
      finalAmount = cleanNetSalary
    } else {
      const parsedAmount = Number(amount)
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return NextResponse.json({ detail: 'Amount must be greater than 0.' }, { status: 400 })
      }
      finalAmount = parsedAmount
    }

    const uniqueExpNo = `EXP-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`

    // 3. Database Execution inside atomic transaction
    const newExpense = await prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          expense_no: uniqueExpNo,
          category: cleanCategory,
          sub_category: cleanSubCategory,
          title: cleanTitle,
          description: description ? String(description).trim() : null,
          amount: finalAmount,
          expense_date: resolvedDate,
          paid_to: cleanPaidTo,
          employee_id: cleanEmployeeId,
          employee_name: cleanEmployeeName,
          department: cleanDepartment,
          salary_month: cleanSalaryMonth,
          basic_salary: cleanBasic,
          allowance: cleanAllowance,
          bonus: cleanBonus,
          deduction: cleanDeduction,
          net_salary: cleanNetSalary,
          payment_method: rawMethod,
          payment_status: cleanStatus,
          payment_date: cleanStatus === 'Paid' ? resolvedDate : null,
          reference_no: reference_no || referenceNo ? String(reference_no || referenceNo).trim() : null,
          attachment_url: attachment_url || attachmentUrl ? String(attachment_url || attachmentUrl).trim() : null,
          attachment_name: attachment_name || attachmentName ? String(attachment_name || attachmentName).trim() : null,
          created_by_id: user.id,
          created_by_name: user.full_name || user.email
        },
        include: {
          employee: {
            select: {
              id: true,
              full_name: true,
              email: true,
              role: true,
              department: true
            }
          }
        }
      })

      // If Paid, create Financial Ledger Outflow in FinanceTransaction and Payment Monitoring
      if (cleanStatus === 'Paid') {
        const txnNo = `TXN-EXP-${expense.id}-${Date.now().toString().slice(-4)}`
        try {
          await tx.financeTransaction.create({
            data: {
              transaction_no: txnNo,
              patient_id: cleanEmployeeId ? `EMP-${cleanEmployeeId}` : null,
              patient_name: cleanPaidTo,
              type: cleanCategory === 'Staff Salaries' ? 'SALARY_PAYMENT' : 'EXPENSE_PAYMENT',
              action_performed: `Expense Paid: ${expense.title} (${expense.category}${expense.sub_category ? ' - ' + expense.sub_category : ''}) - $${finalAmount.toFixed(2)}`,
              reference_no: expense.reference_no || expense.expense_no,
              debit: 0,
              credit: finalAmount,
              net_amount: -finalAmount,
              payment_method: rawMethod,
              staff_id: user.id,
              staff_name: user.full_name || user.email || 'Admin Staff',
              staff_role: String(user.role || 'ADMIN'),
              department: expense.department || 'Administration',
              notes: `Paid to ${cleanPaidTo}. Expense #${expense.expense_no}. ${expense.description || ''}`.trim()
            }
          })
        } catch (txnErr) {
          console.warn('FinanceTransaction ledger write warning:', txnErr)
        }

        try {
          const serviceType = cleanCategory === 'Staff Salaries' ? 'Staff Salary' : 'Hospital Expense'
          const paymentRecord = await tx.payment.create({
            data: {
              patient_name: cleanPaidTo,
              patient_id: cleanEmployeeId ? `EMP-${cleanEmployeeId}` : 'HOSPITAL-EXPENSE',
              service_type: serviceType,
              services_summary: `${serviceType} - ${expense.title} [${expense.category}]`,
              subtotal: -finalAmount,
              discount: 0,
              tax: 0,
              amount: -finalAmount, // Negative for outflow in Payment Monitoring
              payment_method: rawMethod,
              status: 'Paid',
              invoice_no: expense.expense_no,
              receipt_no: txnNo,
              reference_no: expense.reference_no,
              notes: `Expense recorded: ${expense.title} (${expense.category}) via ${rawMethod}`,
              department: expense.department || 'Administration',
              related_id: String(expense.id),
              received_by_id: user.id,
              received_by_name: user.full_name || user.email,
              received_by_role: String(user.role || 'ADMIN')
            }
          })

          await tx.expense.update({
            where: { id: expense.id },
            data: {
              payment_id: paymentRecord.id,
              transaction_id: txnNo
            }
          })
        } catch (payErr) {
          console.warn('Payment monitoring outflow record creation warning:', payErr)
        }
      }

      // Audit Log
      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'CREATE_EXPENSE',
          entity: 'Expense',
          entity_id: String(expense.id),
          details: `Admin recorded ${expense.category} expense #${expense.expense_no} for $${finalAmount.toFixed(2)} (${cleanStatus}) paid to "${cleanPaidTo}"`
        }
      })

      return expense
    })

    return NextResponse.json(newExpense, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Create expense error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
