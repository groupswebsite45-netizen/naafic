export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    await requireAdmin(req)
    const resolvedParams = await Promise.resolve(params)
    const employeeId = parseInt(resolvedParams.id, 10)
    if (isNaN(employeeId)) {
      return NextResponse.json({ detail: 'Invalid employee ID' }, { status: 400 })
    }

    const employee = await prisma.user.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        full_name: true,
        email: true,
        role: true,
        department: true,
        phone: true,
        avatar_url: true,
        base_salary: true,
        status: true,
        created_at: true
      }
    })

    if (!employee) {
      return NextResponse.json({ detail: 'Employee not found' }, { status: 404 })
    }

    // Fetch all salary expenses for this employee
    const salaryExpenses = await prisma.expense.findMany({
      where: {
        employee_id: employeeId,
        category: 'Staff Salaries',
        is_void: false
      },
      orderBy: [
        { expense_date: 'desc' },
        { id: 'desc' }
      ]
    })

    const totalPaid = salaryExpenses
      .filter(e => e.payment_status === 'Paid')
      .reduce((acc, curr) => acc + curr.amount, 0)

    const totalPending = salaryExpenses
      .filter(e => e.payment_status === 'Pending')
      .reduce((acc, curr) => acc + curr.amount, 0)

    return NextResponse.json({
      employee,
      history: salaryExpenses,
      metrics: {
        total_records: salaryExpenses.length,
        total_paid: totalPaid,
        total_pending: totalPending,
        base_salary: employee.base_salary || 0
      }
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Staff salary history error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
