export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'
import { checkPaymentSourceBalance, normalizePaymentSource } from '@/lib/paymentSourceService'

export async function POST(req: Request) {
  try {
    const user = await requireAdmin(req)
    const body = await req.json()

    const {
      employee_id,
      employeeId,
      salary_month,
      salaryMonth,
      basic_salary,
      basicSalary,
      allowance,
      bonus,
      deduction,
      payment_method,
      paymentMethod,
      payment_date,
      paymentDate,
      reference_no,
      referenceNo,
      notes,
      attachment_url,
      attachmentUrl,
      attachment_name,
      attachmentName
    } = body

    const empId = parseInt(String(employee_id ?? employeeId), 10)
    if (isNaN(empId)) {
      return NextResponse.json({ detail: 'Valid Employee ID is required.' }, { status: 400 })
    }

    const cleanMonth = String(salary_month || salaryMonth || '').trim()
    if (!cleanMonth) {
      return NextResponse.json({ detail: 'Salary month is required (e.g. September 2026).' }, { status: 400 })
    }

    // Month Validation: Prevent disbursement for future months
    const monthParts = cleanMonth.split(/\s+/)
    if (monthParts.length >= 2) {
      const parsedMonthDate = new Date(`${monthParts[0]} 1, ${monthParts[1]}`)
      if (!isNaN(parsedMonthDate.getTime())) {
        const now = new Date()
        const currentMonthDate = new Date(now.getFullYear(), now.getMonth(), 1)
        if (parsedMonthDate.getTime() > currentMonthDate.getTime()) {
          return NextResponse.json(
            { detail: `Validation Error: Salary disbursement cannot be processed for future months (${cleanMonth}).` },
            { status: 400 }
          )
        }
      }
    }

    // 1. Verify Employee & ensure account is active
    const employee = await prisma.user.findUnique({
      where: { id: empId }
    })
    if (!employee) {
      return NextResponse.json({ detail: 'Selected employee does not exist.' }, { status: 404 })
    }

    const isInactiveStatus = ['inactive', 'disabled', 'suspended', 'locked', 'terminated'].includes(
      String(employee.status || '').toLowerCase()
    )
    if (!employee.is_active || isInactiveStatus) {
      return NextResponse.json(
        { detail: `Cannot disburse salary: Employee account is currently ${employee.status || 'Inactive'}.` },
        { status: 400 }
      )
    }

    // 2. Check for Duplicate Paid Salary
    const existingExpense = await prisma.expense.findFirst({
      where: {
        category: 'Staff Salaries',
        employee_id: empId,
        salary_month: cleanMonth,
        is_void: false
      }
    })

    if (existingExpense && existingExpense.payment_status === 'Paid') {
      return NextResponse.json({
        detail: `Salary for ${employee.full_name} for ${cleanMonth} has already been paid in full. Transaction: #${existingExpense.transaction_id || existingExpense.expense_no}`,
        existingExpense
      }, { status: 409 })
    }

    // 3. Server-side Salary Calculation
    const b = Math.max(0, Number(basic_salary ?? basicSalary ?? employee.base_salary ?? 0))
    const a = Math.max(0, Number(allowance ?? 0))
    const bon = Math.max(0, Number(bonus ?? 0))
    const ded = Math.max(0, Number(deduction ?? 0))

    if (b <= 0) {
      return NextResponse.json({ detail: 'Basic salary must be greater than zero.' }, { status: 400 })
    }

    const netSalary = Math.max(0, b + a + bon - ded)
    if (netSalary <= 0) {
      return NextResponse.json({ detail: 'Net salary must be greater than zero.' }, { status: 400 })
    }

    const rawSource = String(payment_method || paymentMethod || 'Cash').trim()
    const cleanSource = normalizePaymentSource(rawSource)

    // 4. Balance Safety Check
    const balanceCheck = await checkPaymentSourceBalance(cleanSource, netSalary)
    if (!balanceCheck.sufficient) {
      return NextResponse.json({
        detail: `Insufficient Funds in ${cleanSource}! Available: $${balanceCheck.available.toFixed(2)}, Required: $${balanceCheck.required.toFixed(2)}, Shortfall: $${balanceCheck.shortfall.toFixed(2)}.`,
        balanceCheck
      }, { status: 400 })
    }

    const resolvedDate = payment_date || paymentDate ? new Date(payment_date || paymentDate) : new Date()
    const cleanRef = reference_no || referenceNo ? String(reference_no || referenceNo).trim() : null
    const cleanNotes = notes ? String(notes).trim() : null

    // 5. Atomic Execution
    const result = await prisma.$transaction(async (tx) => {
      let expenseRecord

      if (existingExpense) {
        // Update existing pending expense
        expenseRecord = await tx.expense.update({
          where: { id: existingExpense.id },
          data: {
            title: `${cleanMonth} Salary - ${employee.full_name}`,
            amount: netSalary,
            expense_date: resolvedDate,
            basic_salary: b,
            allowance: a,
            bonus: bon,
            deduction: ded,
            net_salary: netSalary,
            payment_method: cleanSource,
            payment_status: 'Paid',
            payment_date: resolvedDate,
            reference_no: cleanRef,
            description: cleanNotes,
            attachment_url: attachment_url || attachmentUrl || existingExpense.attachment_url,
            attachment_name: attachment_name || attachmentName || existingExpense.attachment_name,
            updated_by_id: user.id,
            updated_by_name: user.full_name || user.email
          }
        })
      } else {
        // Create new paid expense
        const uniqueExpNo = `EXP-SAL-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`
        expenseRecord = await tx.expense.create({
          data: {
            expense_no: uniqueExpNo,
            category: 'Staff Salaries',
            title: `${cleanMonth} Salary - ${employee.full_name}`,
            description: cleanNotes,
            amount: netSalary,
            expense_date: resolvedDate,
            paid_to: employee.full_name,
            employee_id: employee.id,
            employee_name: employee.full_name,
            department: employee.department || 'Staff',
            salary_month: cleanMonth,
            basic_salary: b,
            allowance: a,
            bonus: bon,
            deduction: ded,
            net_salary: netSalary,
            payment_method: cleanSource,
            payment_status: 'Paid',
            payment_date: resolvedDate,
            reference_no: cleanRef,
            attachment_url: attachment_url || attachmentUrl || null,
            attachment_name: attachment_name || attachmentName || null,
            created_by_id: user.id,
            created_by_name: user.full_name || user.email
          }
        })
      }

      // Generate shared transaction number
      const txnNo = `TXN-SAL-${expenseRecord.id}-${Date.now().toString().slice(-4)}`

      // 6. Create FinanceTransaction
      await tx.financeTransaction.create({
        data: {
          transaction_no: txnNo,
          patient_id: `EMP-${employee.id}`,
          patient_name: employee.full_name,
          type: 'Staff Salary',
          action_performed: `Staff Salary Paid to ${employee.full_name} (${cleanMonth}) - $${netSalary.toFixed(2)}`,
          reference_no: cleanRef || expenseRecord.expense_no,
          debit: 0,
          credit: netSalary,
          net_amount: -netSalary,
          payment_method: cleanSource,
          staff_id: user.id,
          staff_name: user.full_name || user.email || 'Admin Staff',
          staff_role: String(user.role || 'ADMIN'),
          department: employee.department || 'Administration',
          notes: `Staff Salary disbursement for ${cleanMonth}. Paid from ${cleanSource}. Ref: ${cleanRef || 'N/A'}`
        }
      })

      // 7. Create Payment record in Payment Monitoring (with negative amount for outflow)
      const paymentRecord = await tx.payment.create({
        data: {
          patient_name: employee.full_name,
          patient_id: `EMP-${employee.id}`,
          service_type: 'Staff Salary',
          services_summary: `Staff Salary (${cleanMonth}) - ${employee.full_name} [${employee.department || 'Staff'}]`,
          subtotal: -netSalary,
          discount: 0,
          tax: 0,
          amount: -netSalary,
          payment_method: cleanSource,
          status: 'Paid',
          invoice_no: expenseRecord.expense_no,
          receipt_no: txnNo, // exact reference to same financial transaction
          reference_no: cleanRef,
          notes: cleanNotes || `Staff payroll payout for ${cleanMonth}`,
          department: employee.department || 'Administration',
          related_id: String(expenseRecord.id),
          received_by_id: user.id,
          received_by_name: user.full_name || user.email,
          received_by_role: String(user.role || 'ADMIN')
        }
      })

      // 8. Link transaction_id and payment_id to Expense record
      const finalExpense = await tx.expense.update({
        where: { id: expenseRecord.id },
        data: {
          transaction_id: txnNo,
          payment_id: paymentRecord.id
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

      // 9. Audit Log
      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'PAY_STAFF_SALARY',
          entity: 'Expense',
          entity_id: String(finalExpense.id),
          details: `Admin paid ${cleanMonth} Salary to ${employee.full_name}: $${netSalary.toFixed(2)} from ${cleanSource}. Txn: #${txnNo}`
        }
      })

      return {
        expense: finalExpense,
        transactionNo: txnNo,
        paymentId: paymentRecord.id,
        previousBalance: balanceCheck.available,
        newBalance: balanceCheck.available - netSalary
      }
    })

    return NextResponse.json({
      message: 'Staff salary has been paid successfully.',
      ...result
    }, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Pay salary error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
