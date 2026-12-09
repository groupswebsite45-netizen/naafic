export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'
import { EXACT_EXPENSE_CATEGORIES, VALID_PAYMENT_STATUSES } from '@/lib/expenseConstants'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    await requireAdmin(req)
    const resolvedParams = await Promise.resolve(params)
    const expenseId = parseInt(resolvedParams.id, 10)
    if (isNaN(expenseId)) {
      return NextResponse.json({ detail: 'Invalid expense ID' }, { status: 400 })
    }

    const expense = await prisma.expense.findUnique({
      where: { id: expenseId },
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
    })

    if (!expense) {
      return NextResponse.json({ detail: 'Expense not found' }, { status: 404 })
    }

    // Retrieve related audit logs for this expense
    const auditLogs = await prisma.auditLog.findMany({
      where: {
        entity: 'Expense',
        entity_id: String(expenseId)
      },
      orderBy: { created_at: 'desc' },
      take: 20
    })

    return NextResponse.json({
      expense,
      auditLogs
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Get expense error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireAdmin(req)
    const resolvedParams = await Promise.resolve(params)
    const expenseId = parseInt(resolvedParams.id, 10)
    if (isNaN(expenseId)) {
      return NextResponse.json({ detail: 'Invalid expense ID' }, { status: 400 })
    }

    const currentExpense = await prisma.expense.findUnique({
      where: { id: expenseId }
    })

    if (!currentExpense) {
      return NextResponse.json({ detail: 'Expense record not found' }, { status: 404 })
    }

    if (currentExpense.is_void) {
      return NextResponse.json({ detail: 'Cannot modify a voided financial expense record.' }, { status: 400 })
    }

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

    const updateData: any = {
      updated_by_id: user.id,
      updated_by_name: user.full_name || user.email
    }

    const targetCategory = category !== undefined ? String(category).trim() : currentExpense.category
    if (category !== undefined && !EXACT_EXPENSE_CATEGORIES.includes(targetCategory as any)) {
      return NextResponse.json({ detail: `Invalid category. Must be one of: ${EXACT_EXPENSE_CATEGORIES.join(', ')}` }, { status: 400 })
    }
    updateData.category = targetCategory

    if (sub_category !== undefined || subCategory !== undefined) {
      updateData.sub_category = (sub_category || subCategory) ? String(sub_category || subCategory).trim() : null
    }

    if (title !== undefined) {
      const t = String(title).trim()
      if (!t) return NextResponse.json({ detail: 'Title is required' }, { status: 400 })
      updateData.title = t
    }

    if (description !== undefined) {
      updateData.description = description ? String(description).trim() : null
    }

    if (paid_to !== undefined || paidTo !== undefined) {
      const p = String(paid_to || paidTo || '').trim()
      if (!p) return NextResponse.json({ detail: 'Paid To is required' }, { status: 400 })
      updateData.paid_to = p
    }

    if (expense_date !== undefined || expenseDate !== undefined) {
      const d = new Date(expense_date || expenseDate)
      if (isNaN(d.getTime())) return NextResponse.json({ detail: 'Invalid expense date' }, { status: 400 })
      updateData.expense_date = d
    }

    if (payment_method !== undefined || paymentMethod !== undefined) {
      updateData.payment_method = String(payment_method || paymentMethod).trim()
    }

    if (reference_no !== undefined || referenceNo !== undefined) {
      updateData.reference_no = reference_no || referenceNo ? String(reference_no || referenceNo).trim() : null
    }

    if (attachment_url !== undefined || attachmentUrl !== undefined) {
      updateData.attachment_url = attachment_url || attachmentUrl ? String(attachment_url || attachmentUrl).trim() : null
    }

    if (attachment_name !== undefined || attachmentName !== undefined) {
      updateData.attachment_name = attachment_name || attachmentName ? String(attachment_name || attachmentName).trim() : null
    }

    // Salary-specific updates
    let finalAmount = currentExpense.amount
    if (targetCategory === 'Staff Salaries') {
      const targetEmpId = employee_id !== undefined || employeeId !== undefined
        ? parseInt(String(employee_id ?? employeeId), 10)
        : currentExpense.employee_id

      const targetMonth = salary_month !== undefined || salaryMonth !== undefined
        ? String(salary_month || salaryMonth || '').trim()
        : currentExpense.salary_month

      if (!targetEmpId) {
        return NextResponse.json({ detail: 'Employee is required for Staff Salaries' }, { status: 400 })
      }
      if (!targetMonth) {
        return NextResponse.json({ detail: 'Salary month is required for Staff Salaries' }, { status: 400 })
      }

      // If employee or month changed, check duplicate
      if (targetEmpId !== currentExpense.employee_id || targetMonth !== currentExpense.salary_month) {
        const dup = await prisma.expense.findFirst({
          where: {
            id: { not: expenseId },
            category: 'Staff Salaries',
            employee_id: targetEmpId,
            salary_month: targetMonth,
            is_void: false
          }
        })
        if (dup) {
          return NextResponse.json({
            detail: `Salary for this employee and month (${targetMonth}) already exists in Expense #${dup.expense_no}.`
          }, { status: 409 })
        }
      }

      const emp = await prisma.user.findUnique({ where: { id: targetEmpId } })
      if (!emp) return NextResponse.json({ detail: 'Selected employee not found' }, { status: 404 })

      updateData.employee_id = targetEmpId
      updateData.employee_name = emp.full_name
      updateData.department = emp.department || 'Administration'
      updateData.salary_month = targetMonth

      const b = basic_salary !== undefined || basicSalary !== undefined ? Math.max(0, Number(basic_salary ?? basicSalary)) : (currentExpense.basic_salary || 0)
      const a = allowance !== undefined ? Math.max(0, Number(allowance)) : (currentExpense.allowance || 0)
      const bon = bonus !== undefined ? Math.max(0, Number(bonus)) : (currentExpense.bonus || 0)
      const ded = deduction !== undefined ? Math.max(0, Number(deduction)) : (currentExpense.deduction || 0)

      const net = Math.max(0, b + a + bon - ded)
      updateData.basic_salary = b
      updateData.allowance = a
      updateData.bonus = bon
      updateData.deduction = ded
      updateData.net_salary = net
      finalAmount = net
      updateData.amount = net
    } else if (amount !== undefined) {
      const parsedAmt = Number(amount)
      if (isNaN(parsedAmt) || parsedAmt <= 0) {
        return NextResponse.json({ detail: 'Amount must be greater than 0' }, { status: 400 })
      }
      finalAmount = parsedAmt
      updateData.amount = parsedAmt
    }

    // Payment Status Transition (Pending -> Paid or Paid -> Pending)
    const newStatus = payment_status !== undefined || paymentStatus !== undefined
      ? String(payment_status || paymentStatus).trim()
      : currentExpense.payment_status

    const wasPending = currentExpense.payment_status === 'Pending'
    const isNowPaid = newStatus === 'Paid'

    if (VALID_PAYMENT_STATUSES.includes(newStatus as any)) {
      updateData.payment_status = newStatus
      if (isNowPaid && !currentExpense.payment_date) {
        updateData.payment_date = new Date()
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const exp = await tx.expense.update({
        where: { id: expenseId },
        data: updateData,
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

      // If transition from Pending to Paid, post financial transaction
      if (wasPending && isNowPaid) {
        try {
          await tx.financeTransaction.create({
            data: {
              transaction_no: `TXN-EXP-${exp.id}-${Date.now().toString().slice(-4)}`,
              patient_id: exp.employee_id ? `EMP-${exp.employee_id}` : null,
              patient_name: exp.paid_to,
              type: 'EXPENSE_PAYMENT',
              action_performed: `Expense Paid: ${exp.title} (${exp.category}) - $${finalAmount.toFixed(2)}`,
              reference_no: exp.reference_no || exp.expense_no,
              debit: 0,
              credit: finalAmount,
              net_amount: -finalAmount,
              payment_method: exp.payment_method,
              staff_id: user.id,
              staff_name: user.full_name || user.email || 'Admin Staff',
              staff_role: String(user.role || 'ADMIN'),
              department: exp.department || 'Administration',
              notes: `Status changed to Paid. Paid to ${exp.paid_to}. Expense #${exp.expense_no}`
            }
          })
        } catch (txnErr) {
          console.warn('FinanceTransaction write warning on status transition:', txnErr)
        }
      }

      // Audit Log
      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'UPDATE_EXPENSE',
          entity: 'Expense',
          entity_id: String(expenseId),
          details: `Admin updated ${exp.category} expense #${exp.expense_no}. Amount: $${exp.amount.toFixed(2)}, Status: ${exp.payment_status}`
        }
      })

      return exp
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Update expense error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireAdmin(req)
    const resolvedParams = await Promise.resolve(params)
    const expenseId = parseInt(resolvedParams.id, 10)
    if (isNaN(expenseId)) {
      return NextResponse.json({ detail: 'Invalid expense ID' }, { status: 400 })
    }

    const expense = await prisma.expense.findUnique({
      where: { id: expenseId }
    })

    if (!expense) {
      return NextResponse.json({ detail: 'Expense not found' }, { status: 404 })
    }

    if (expense.is_void) {
      return NextResponse.json({ detail: 'This expense record is already voided.' }, { status: 400 })
    }

    let voidReason = 'Voided by Administrator'
    try {
      const body = await req.json()
      if (body.reason && String(body.reason).trim()) {
        voidReason = String(body.reason).trim()
      }
    } catch {
      const { searchParams } = new URL(req.url)
      const reasonParam = searchParams.get('reason')
      if (reasonParam && reasonParam.trim()) {
        voidReason = reasonParam.trim()
      }
    }

    await prisma.$transaction(async (tx) => {
      // Soft-delete / Void
      await tx.expense.update({
        where: { id: expenseId },
        data: {
          is_void: true,
          void_reason: voidReason,
          voided_at: new Date(),
          voided_by: user.full_name || user.email
        }
      })

      // If it was Paid, reverse the ledger entry in FinanceTransaction and update Payment Monitoring
      if (expense.payment_status === 'Paid') {
        try {
          await tx.financeTransaction.create({
            data: {
              transaction_no: `TXN-VOID-EXP-${expense.id}-${Date.now().toString().slice(-4)}`,
              patient_id: expense.employee_id ? `EMP-${expense.employee_id}` : null,
              patient_name: expense.paid_to,
              type: 'EXPENSE_VOID',
              action_performed: `Reversed Voided Expense: #${expense.expense_no} - $${expense.amount.toFixed(2)}`,
              reference_no: expense.reference_no || expense.expense_no,
              debit: expense.amount, // Reverses the prior credit outflow
              credit: 0,
              net_amount: expense.amount,
              payment_method: expense.payment_method,
              staff_id: user.id,
              staff_name: user.full_name || user.email || 'Admin Staff',
              staff_role: String(user.role || 'ADMIN'),
              department: expense.department || 'Administration',
              notes: `Void Reason: ${voidReason}. Original Expense #${expense.expense_no}`
            }
          })
        } catch (txnErr) {
          console.warn('FinanceTransaction ledger void write warning:', txnErr)
        }

        try {
          if (expense.payment_id) {
            await tx.payment.update({
              where: { id: expense.payment_id },
              data: { status: 'Voided' }
            })
          } else {
            await tx.payment.updateMany({
              where: {
                OR: [
                  { invoice_no: expense.expense_no },
                  { related_id: String(expense.id), service_type: { in: ['Hospital Expense', 'Expense', 'Staff Salary'] } }
                ]
              },
              data: { status: 'Voided' }
            })
          }
        } catch (payVoidErr) {
          console.warn('Payment record void sync warning:', payVoidErr)
        }
      }

      // Record in AuditLog
      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'VOID_EXPENSE',
          entity: 'Expense',
          entity_id: String(expenseId),
          details: `Admin voided ${expense.category} expense #${expense.expense_no} ($${expense.amount.toFixed(2)}). Reason: ${voidReason}`
        }
      })
    })

    return NextResponse.json({
      message: 'Expense has been voided successfully. Audit trail and transaction history preserved.',
      expenseId
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Void expense error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
