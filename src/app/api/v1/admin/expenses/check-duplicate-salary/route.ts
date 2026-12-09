export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'

export async function GET(req: Request) {
  try {
    await requireAdmin(req)
    const { searchParams } = new URL(req.url)
    const employeeId = parseInt(searchParams.get('employee_id') || '', 10)
    const salaryMonth = searchParams.get('salary_month')?.trim()
    const excludeId = searchParams.get('exclude_id') ? parseInt(searchParams.get('exclude_id') || '', 10) : null

    if (isNaN(employeeId) || !salaryMonth) {
      return NextResponse.json({ exists: false })
    }

    const where: any = {
      category: 'Staff Salaries',
      employee_id: employeeId,
      salary_month: salaryMonth,
      is_void: false
    }

    if (excludeId && !isNaN(excludeId)) {
      where.id = { not: excludeId }
    }

    const existingSalary = await prisma.expense.findFirst({
      where,
      select: {
        id: true,
        expense_no: true,
        amount: true,
        payment_status: true,
        expense_date: true,
        created_at: true
      }
    })

    return NextResponse.json({
      exists: !!existingSalary,
      existingExpense: existingSalary || null,
      message: existingSalary
        ? `Salary for this employee and month (${salaryMonth}) has already been recorded (Expense #${existingSalary.expense_no}).`
        : null
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Check duplicate salary error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
