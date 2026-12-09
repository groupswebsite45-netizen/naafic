export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'

export async function POST(req: Request) {
  try {
    const adminUser = await requireAdmin(req)
    const body = await req.json()

    const { employee_id, employeeId, base_salary, baseSalary, reason, salary_month, salaryMonth } = body

    const empId = parseInt(String(employee_id ?? employeeId), 10)
    if (isNaN(empId)) {
      return NextResponse.json({ detail: 'Valid Employee ID is required.' }, { status: 400 })
    }

    const rawSalary = base_salary !== undefined ? base_salary : baseSalary
    const newSalary = parseFloat(String(rawSalary))
    if (isNaN(newSalary) || newSalary < 0) {
      return NextResponse.json({ detail: 'Base salary must be a positive number or zero.' }, { status: 400 })
    }

    // 1. Fetch employee
    const employee = await prisma.user.findUnique({
      where: { id: empId }
    })

    if (!employee) {
      return NextResponse.json({ detail: 'Employee not found.' }, { status: 404 })
    }

    const oldSalary = employee.base_salary || 0

    // 2. Update employee's base salary in users table
    const updatedEmployee = await prisma.user.update({
      where: { id: empId },
      data: {
        base_salary: newSalary
      }
    })

    // 3. If there is an unpaid/pending expense for this employee in the current/specified month, update it too
    const currentMonth = salary_month || salaryMonth
    if (currentMonth) {
      const pendingExp = await prisma.expense.findFirst({
        where: {
          category: 'Staff Salaries',
          employee_id: empId,
          salary_month: currentMonth,
          payment_status: { not: 'Paid' },
          is_void: false
        }
      })

      if (pendingExp) {
        const allowance = pendingExp.allowance || 0
        const bonus = pendingExp.bonus || 0
        const deduction = pendingExp.deduction || 0
        const updatedNet = Math.max(0, newSalary + allowance + bonus - deduction)

        await prisma.expense.update({
          where: { id: pendingExp.id },
          data: {
            basic_salary: newSalary,
            amount: updatedNet,
            net_salary: updatedNet,
            updated_by_id: adminUser.id,
            updated_by_name: adminUser.full_name || adminUser.email
          }
        })
      }
    }

    // 4. Audit Log
    await prisma.auditLog.create({
      data: {
        user_name: adminUser.full_name || adminUser.email,
        user_role: String(adminUser.role || 'ADMIN'),
        action: 'UPDATE_STAFF_BASE_SALARY',
        entity: 'User',
        entity_id: String(empId),
        details: `Updated base salary for ${employee.full_name} (ID: ${empId}) from $${oldSalary.toFixed(2)} to $${newSalary.toFixed(2)}.${reason ? ` Reason: ${reason}` : ''}`
      }
    })

    return NextResponse.json({
      success: true,
      message: `Base salary for ${employee.full_name} updated to $${newSalary.toFixed(2)}.`,
      employee_id: empId,
      base_salary: newSalary,
      previous_salary: oldSalary
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Update salary error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
