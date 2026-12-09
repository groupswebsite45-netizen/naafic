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
      employee_ids,
      employeeIds,
      salary_month,
      salaryMonth,
      payment_method,
      paymentMethod,
      reference_no,
      referenceNo,
      notes
    } = body

    const rawIds = employee_ids || employeeIds
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return NextResponse.json({ detail: 'Please select at least one employee for bulk payroll.' }, { status: 400 })
    }

    const cleanMonth = String(salary_month || salaryMonth || '').trim()
    if (!cleanMonth) {
      return NextResponse.json({ detail: 'Salary month is required.' }, { status: 400 })
    }

    // Month Validation: Prevent bulk disbursement for future months
    const monthParts = cleanMonth.split(/\s+/)
    if (monthParts.length >= 2) {
      const parsedMonthDate = new Date(`${monthParts[0]} 1, ${monthParts[1]}`)
      if (!isNaN(parsedMonthDate.getTime())) {
        const now = new Date()
        const currentMonthDate = new Date(now.getFullYear(), now.getMonth(), 1)
        if (parsedMonthDate.getTime() > currentMonthDate.getTime()) {
          return NextResponse.json(
            { detail: `Validation Error: Cannot disburse bulk payroll for future months (${cleanMonth}).` },
            { status: 400 }
          )
        }
      }
    }

    const cleanSource = normalizePaymentSource(payment_method || paymentMethod || 'Cash')

    // 1. Fetch eligible active employees (excluding inactive/suspended/disabled/terminated)
    const employees = await prisma.user.findMany({
      where: {
        id: { in: rawIds.map(Number) },
        is_active: true,
        status: { notIn: ['Inactive', 'inactive', 'Disabled', 'disabled', 'Suspended', 'suspended', 'Locked', 'locked', 'Terminated', 'terminated'] },
        role: { not: 'PATIENT' as any }
      }
    })

    if (employees.length === 0) {
      return NextResponse.json({ detail: 'No matching active employees found.' }, { status: 404 })
    }

    // 2. Fetch existing paid expenses for target month to filter out already-paid staff
    const existingPaid = await prisma.expense.findMany({
      where: {
        category: 'Staff Salaries',
        salary_month: cleanMonth,
        payment_status: 'Paid',
        is_void: false,
        employee_id: { in: employees.map(e => e.id) }
      },
      select: { employee_id: true }
    })
    const paidSet = new Set(existingPaid.map(e => e.employee_id))

    const payableEmployees = employees.filter(e => !paidSet.has(e.id))
    if (payableEmployees.length === 0) {
      return NextResponse.json({
        detail: `All selected employees have already been paid for ${cleanMonth}.`
      }, { status: 400 })
    }

    // 3. Compute total payroll required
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

    let totalPayrollAmount = 0
    const employeeSalaries = payableEmployees.map(emp => {
      const base = emp.base_salary && emp.base_salary > 0 ? emp.base_salary : getDefaultBaseSalary(String(emp.role))
      totalPayrollAmount += base
      return {
        emp,
        amount: base
      }
    })

    // 4. Verify Payment Source Balance
    const balanceCheck = await checkPaymentSourceBalance(cleanSource, totalPayrollAmount)
    if (!balanceCheck.sufficient) {
      return NextResponse.json({
        detail: `Insufficient Funds in ${cleanSource}! Total required: $${totalPayrollAmount.toFixed(2)}, Available: $${balanceCheck.available.toFixed(2)}, Shortfall: $${balanceCheck.shortfall.toFixed(2)}.`,
        balanceCheck
      }, { status: 400 })
    }

    // 5. Generate Batch Reference
    const batchRef = `BATCH-PAYROLL-${cleanMonth.replace(/\s+/g, '')}-${Date.now().toString().slice(-4)}`
    const now = new Date()

    // 6. Atomic Execution with extended timeout for large payroll batches
    const processedTransactions = await prisma.$transaction(async (tx) => {
      const createdTxns = []

      for (const item of employeeSalaries) {
        const { emp, amount } = item
        const uniqueExpNo = `EXP-SAL-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`

        // Check if there is an existing pending expense for this employee + month
        const pendingExp = await tx.expense.findFirst({
          where: {
            category: 'Staff Salaries',
            employee_id: emp.id,
            salary_month: cleanMonth,
            is_void: false
          }
        })

        let expenseRecord
        if (pendingExp) {
          expenseRecord = await tx.expense.update({
            where: { id: pendingExp.id },
            data: {
              amount,
              basic_salary: amount,
              net_salary: amount,
              payment_status: 'Paid',
              payment_method: cleanSource,
              payment_date: now,
              batch_ref: batchRef,
              updated_by_id: user.id,
              updated_by_name: user.full_name || user.email
            }
          })
        } else {
          expenseRecord = await tx.expense.create({
            data: {
              expense_no: uniqueExpNo,
              category: 'Staff Salaries',
              title: `${cleanMonth} Salary - ${emp.full_name}`,
              amount,
              expense_date: now,
              paid_to: emp.full_name,
              employee_id: emp.id,
              employee_name: emp.full_name,
              department: emp.department || 'Staff',
              salary_month: cleanMonth,
              basic_salary: amount,
              allowance: 0,
              bonus: 0,
              deduction: 0,
              net_salary: amount,
              payment_method: cleanSource,
              payment_status: 'Paid',
              payment_date: now,
              batch_ref: batchRef,
              reference_no: reference_no || referenceNo || batchRef,
              description: notes || `Bulk payroll disbursement (${batchRef})`,
              created_by_id: user.id,
              created_by_name: user.full_name || user.email
            }
          })
        }

        const txnNo = `TXN-SAL-${expenseRecord.id}-${Date.now().toString().slice(-4)}`

        // Finance Transaction
        await tx.financeTransaction.create({
          data: {
            transaction_no: txnNo,
            patient_id: `EMP-${emp.id}`,
            patient_name: emp.full_name,
            type: 'Staff Salary',
            action_performed: `Bulk Staff Salary: ${emp.full_name} (${cleanMonth}) - $${amount.toFixed(2)} [${batchRef}]`,
            reference_no: batchRef,
            debit: 0,
            credit: amount,
            net_amount: -amount,
            payment_method: cleanSource,
            staff_id: user.id,
            staff_name: user.full_name || user.email,
            staff_role: String(user.role || 'ADMIN'),
            department: emp.department || 'Administration',
            notes: `Bulk payroll batch ${batchRef}`
          }
        })

        // Payment Monitoring Record
        const paymentRecord = await tx.payment.create({
          data: {
            patient_name: emp.full_name,
            patient_id: `EMP-${emp.id}`,
            service_type: 'Staff Salary',
            services_summary: `Staff Salary (${cleanMonth}) - ${emp.full_name} [Batch: ${batchRef}]`,
            subtotal: -amount,
            amount: -amount,
            payment_method: cleanSource,
            status: 'Paid',
            invoice_no: expenseRecord.expense_no,
            receipt_no: txnNo,
            reference_no: batchRef,
            department: emp.department || 'Administration',
            related_id: String(expenseRecord.id),
            received_by_id: user.id,
            received_by_name: user.full_name || user.email,
            received_by_role: String(user.role || 'ADMIN')
          }
        })

        // Update Expense with link
        await tx.expense.update({
          where: { id: expenseRecord.id },
          data: {
            transaction_id: txnNo,
            payment_id: paymentRecord.id
          }
        })

        createdTxns.push({
          employeeName: emp.full_name,
          amount,
          transactionNo: txnNo,
          expenseNo: expenseRecord.expense_no
        })
      }

      // Single Audit Log entry for the entire batch
      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'BULK_STAFF_PAYROLL',
          entity: 'Expense',
          entity_id: batchRef,
          details: `Admin processed bulk salary payroll [${batchRef}] for ${createdTxns.length} staff members ($${totalPayrollAmount.toFixed(2)}) from ${cleanSource}.`
        }
      })

      return createdTxns
    }, {
      maxWait: 20000,
      timeout: 120000
    })

    return NextResponse.json({
      message: `Bulk payroll for ${processedTransactions.length} employees processed successfully.`,
      batchRef,
      paymentSource: cleanSource,
      totalAmount: totalPayrollAmount,
      transactions: processedTransactions
    }, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Bulk payroll error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
