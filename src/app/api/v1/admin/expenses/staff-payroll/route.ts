export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'

export async function GET(req: Request) {
  try {
    await requireAdmin(req)
    const { searchParams } = new URL(req.url)

    const now = new Date()
    const defaultMonth = now.toLocaleString('en-US', { month: 'long', year: 'numeric' })
    const salaryMonth = searchParams.get('salary_month')?.trim() || defaultMonth
    const departmentFilter = searchParams.get('department')?.trim()
    const statusFilter = searchParams.get('status')?.trim()?.toUpperCase()
    const search = searchParams.get('search')?.trim().toLowerCase()

    // 1. Fetch active staff users (strictly excluding any inactive, locked, disabled or terminated accounts)
    const userWhere: any = {
      is_active: true,
      status: { notIn: ['Inactive', 'inactive', 'Disabled', 'disabled', 'Suspended', 'suspended', 'Locked', 'locked', 'Terminated', 'terminated'] },
      role: { not: 'PATIENT' as any }
    }

    if (departmentFilter && departmentFilter !== 'ALL') {
      userWhere.department = { contains: departmentFilter }
    }

    if (search) {
      userWhere.OR = [
        { full_name: { contains: search } },
        { email: { contains: search } },
        { department: { contains: search } },
        { phone: { contains: search } },
        { role: { contains: search } }
      ]
      const numId = parseInt(search, 10)
      if (!isNaN(numId)) {
        userWhere.OR.push({ id: numId })
      }
    }

    const staffUsers = await prisma.user.findMany({
      where: userWhere,
      select: {
        id: true,
        full_name: true,
        email: true,
        role: true,
        department: true,
        phone: true,
        avatar_url: true,
        status: true,
        base_salary: true,
        created_at: true
      },
      orderBy: { full_name: 'asc' }
    })

    // 2. Fetch all salary expenses for the target month
    const staffIds = staffUsers.map(s => s.id)
    const monthExpenses = await prisma.expense.findMany({
      where: {
        category: 'Staff Salaries',
        salary_month: salaryMonth,
        is_void: false,
        employee_id: { in: staffIds }
      }
    })

    const expenseMap = new Map<number, typeof monthExpenses[0]>()
    for (const exp of monthExpenses) {
      if (exp.employee_id) {
        expenseMap.set(exp.employee_id, exp)
      }
    }

    // 3. Fetch last paid dates for staff
    const lastPaidExpenses = await prisma.expense.findMany({
      where: {
        category: 'Staff Salaries',
        payment_status: 'Paid',
        is_void: false,
        employee_id: { in: staffIds }
      },
      orderBy: { expense_date: 'desc' },
      distinct: ['employee_id'],
      select: {
        employee_id: true,
        expense_date: true,
        amount: true,
        salary_month: true
      }
    })

    const lastPaidMap = new Map<number, typeof lastPaidExpenses[0]>()
    for (const lp of lastPaidExpenses) {
      if (lp.employee_id) {
        lastPaidMap.set(lp.employee_id, lp)
      }
    }

    // Default base salaries by role if not explicitly configured on user
    const getDefaultBaseSalary = (role: string) => {
      const r = role.toUpperCase()
      if (r === 'DOCTOR') return 2500.00
      if (r === 'SUPER_ADMIN' || r === 'ADMIN') return 2000.00
      if (r === 'PHARMACIST') return 1200.00
      if (r === 'LAB_TECHNICIAN') return 1000.00
      if (r === 'RADIOLOGIST') return 1400.00
      if (r === 'NURSE') return 800.00
      if (r === 'ACCOUNTANT') return 1100.00
      if (r === 'RECEPTIONIST') return 600.00
      return 700.00
    }

    // 4. Build staff list with current month status
    let totalPayrollBudget = 0
    let paidTotalAmount = 0
    let pendingTotalAmount = 0
    let paidStaffCount = 0
    let pendingStaffCount = 0

    const staffPayrollList = staffUsers.map(staff => {
      const currentMonthExp = expenseMap.get(staff.id)
      const lastPaid = lastPaidMap.get(staff.id)

      const isPaid = currentMonthExp?.payment_status === 'Paid'
      const isPending = !isPaid

      const resolvedBase = staff.base_salary && staff.base_salary > 0
        ? staff.base_salary
        : (currentMonthExp?.basic_salary && currentMonthExp.basic_salary > 0
          ? currentMonthExp.basic_salary
          : getDefaultBaseSalary(String(staff.role)))

      const netSalary = currentMonthExp
        ? currentMonthExp.amount
        : resolvedBase

      totalPayrollBudget += netSalary
      if (isPaid) {
        paidStaffCount += 1
        paidTotalAmount += netSalary
      } else {
        pendingStaffCount += 1
        pendingTotalAmount += netSalary
      }

      return {
        id: staff.id,
        fullName: staff.full_name,
        full_name: staff.full_name,
        email: staff.email,
        role: staff.role,
        department: staff.department || 'Administration',
        phone: staff.phone || '+252 61 555 0000',
        avatarUrl: staff.avatar_url,
        avatar_url: staff.avatar_url,
        baseSalary: resolvedBase,
        base_salary: resolvedBase,
        status: isPaid ? 'Paid' : 'Pending',
        isPaid,
        is_paid: isPaid,
        salaryMonth,
        salary_month: salaryMonth,
        currentExpense: currentMonthExp || null,
        expense_record: currentMonthExp ? {
          id: currentMonthExp.id,
          expense_no: currentMonthExp.expense_no,
          amount: currentMonthExp.amount,
          payment_status: currentMonthExp.payment_status,
          payment_date: currentMonthExp.payment_date ? currentMonthExp.payment_date.toISOString() : null,
          payment_method: currentMonthExp.payment_method,
          reference_no: currentMonthExp.reference_no
        } : null,
        netSalary,
        net_salary: netSalary,
        lastPaid: lastPaid
          ? {
              date: lastPaid.expense_date,
              amount: lastPaid.amount,
              month: lastPaid.salary_month
            }
          : null
      }
    })

    // Filter by status if requested
    const filteredList = staffPayrollList.filter(item => {
      if (statusFilter === 'PAID') return item.isPaid
      if (statusFilter === 'PENDING') return !item.isPaid
      return true
    })

    // Get distinct departments (excluding inactive staff)
    const allStaffDepartments = await prisma.user.findMany({
      where: {
        is_active: true,
        status: { notIn: ['Inactive', 'inactive', 'Disabled', 'disabled', 'Suspended', 'suspended', 'Locked', 'locked', 'Terminated', 'terminated'] },
        role: { not: 'PATIENT' as any }
      },
      select: { department: true },
      distinct: ['department']
    })
    const departments = allStaffDepartments
      .map(d => d.department || 'Administration')
      .filter((v, i, a) => a.indexOf(v) === i)

    return NextResponse.json({
      salaryMonth,
      summary: {
        totalStaff: staffUsers.length,
        total_staff: staffUsers.length,
        paidStaffCount,
        paid_count: paidStaffCount,
        pendingStaffCount,
        pending_count: pendingStaffCount,
        totalPayrollBudget: Number(totalPayrollBudget.toFixed(2)),
        estimated_monthly_budget: Number(totalPayrollBudget.toFixed(2)),
        paidTotalAmount: Number(paidTotalAmount.toFixed(2)),
        total_paid_amount: Number(paidTotalAmount.toFixed(2)),
        pendingTotalAmount: Number(pendingTotalAmount.toFixed(2)),
        total_pending_amount: Number(pendingTotalAmount.toFixed(2))
      },
      departments,
      staff: filteredList
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Staff payroll error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
