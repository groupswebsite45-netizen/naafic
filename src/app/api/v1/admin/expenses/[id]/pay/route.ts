export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'
import { checkPaymentSourceBalance, normalizePaymentSource } from '@/lib/paymentSourceService'

export async function POST(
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
      where: { id: expenseId },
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

    if (!expense) {
      return NextResponse.json({ detail: 'Expense record not found' }, { status: 404 })
    }

    if (expense.is_void) {
      return NextResponse.json({ detail: 'Cannot pay a voided expense record.' }, { status: 400 })
    }

    if (expense.payment_status === 'Paid') {
      return NextResponse.json({
        detail: `Expense #${expense.expense_no} is already paid.`,
        expense
      }, { status: 400 })
    }

    let body: any = {}
    try {
      body = await req.json()
    } catch {
      // Body may be empty if default settings are used
    }

    const rawSource = String(body.payment_method || body.paymentMethod || expense.payment_method || 'Cash').trim()
    const cleanSource = normalizePaymentSource(rawSource)
    const cleanRef = body.reference_no || body.referenceNo ? String(body.reference_no || body.referenceNo).trim() : expense.reference_no
    const cleanNotes = body.notes ? String(body.notes).trim() : null
    const paymentDate = body.payment_date || body.paymentDate ? new Date(body.payment_date || body.paymentDate) : new Date()

    // 1. Balance Safety Check
    const balanceCheck = await checkPaymentSourceBalance(cleanSource, expense.amount)
    if (!balanceCheck.sufficient) {
      return NextResponse.json({
        detail: `Insufficient Funds in ${cleanSource}! Available: $${balanceCheck.available.toFixed(2)}, Required: $${balanceCheck.required.toFixed(2)}, Shortfall: $${balanceCheck.shortfall.toFixed(2)}. Please choose another payment source or top up the account.`,
        balanceCheck
      }, { status: 400 })
    }

    // 2. Atomic Transaction: FinanceTransaction + Payment + Expense Update + AuditLog
    const result = await prisma.$transaction(async (tx) => {
      const txnNo = `TXN-EXP-${expense.id}-${Date.now().toString().slice(-4)}`
      const isSalary = expense.category === 'Staff Salaries'
      const serviceType = isSalary ? 'Staff Salary' : 'Expense'

      // A. Create FinanceTransaction
      const financeTxn = await tx.financeTransaction.create({
        data: {
          transaction_no: txnNo,
          patient_id: expense.employee_id ? `EMP-${expense.employee_id}` : null,
          patient_name: expense.paid_to,
          type: serviceType,
          action_performed: `${serviceType} Paid: ${expense.title} - $${expense.amount.toFixed(2)}`,
          reference_no: cleanRef || expense.expense_no,
          debit: 0,
          credit: expense.amount,
          net_amount: -expense.amount,
          payment_method: cleanSource,
          staff_id: user.id,
          staff_name: user.full_name || user.email || 'Admin Staff',
          staff_role: String(user.role || 'ADMIN'),
          department: expense.department || 'Administration',
          notes: cleanNotes || `Paid pending ${expense.category} expense #${expense.expense_no} via ${cleanSource}. Paid to ${expense.paid_to}.`
        }
      })

      // B. Create Payment (Outflow record for Payment Monitoring)
      const paymentRecord = await tx.payment.create({
        data: {
          patient_name: expense.paid_to,
          patient_id: expense.employee_id ? `EMP-${expense.employee_id}` : 'HOSPITAL-EXPENSE',
          service_type: serviceType,
          services_summary: `${serviceType} - ${expense.title} [${expense.category}]`,
          subtotal: -expense.amount,
          discount: 0,
          tax: 0,
          amount: -expense.amount, // Negative for outflow
          payment_method: cleanSource,
          status: 'Paid',
          invoice_no: expense.expense_no,
          receipt_no: txnNo,
          reference_no: cleanRef || expense.reference_no,
          notes: cleanNotes || `Expense paid: ${expense.title} (${expense.category}) via ${cleanSource}`,
          department: expense.department || 'Administration',
          related_id: String(expense.id),
          received_by_id: user.id,
          received_by_name: user.full_name || user.email,
          received_by_role: String(user.role || 'ADMIN')
        }
      })

      // C. Update Expense
      const updatedExpense = await tx.expense.update({
        where: { id: expense.id },
        data: {
          payment_status: 'Paid',
          payment_date: paymentDate,
          payment_method: cleanSource,
          reference_no: cleanRef,
          transaction_id: txnNo,
          payment_id: paymentRecord.id,
          updated_by_id: user.id,
          updated_by_name: user.full_name || user.email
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

      // D. Create AuditLog
      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'PAY_EXPENSE',
          entity: 'Expense',
          entity_id: String(expense.id),
          details: `Admin paid pending ${expense.category} #${expense.expense_no} ($${expense.amount.toFixed(2)}) using ${cleanSource}. Ref: ${cleanRef || 'N/A'}`
        }
      })

      return {
        expense: updatedExpense,
        financeTxn,
        paymentRecord
      }
    })

    return NextResponse.json({
      message: `Expense #${expense.expense_no} paid successfully via ${cleanSource}.`,
      expense: result.expense,
      transaction_no: result.financeTxn.transaction_no,
      payment_id: result.paymentRecord.id
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Pay expense error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
