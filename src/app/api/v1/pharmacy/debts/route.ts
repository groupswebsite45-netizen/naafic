export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser, forbidAdminMutation } from '@/lib/auth'
import { getNormalizedRole } from '@/lib/userIsolation'

// Helper function to check and generate 3-day debt reminder notifications
async function checkAndTriggerDebtReminders(debts: any[]) {
  try {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const threeDaysLater = new Date(today)
    threeDaysLater.setDate(threeDaysLater.getDate() + 3)
    threeDaysLater.setHours(23, 59, 59, 999)

    for (const debt of debts) {
      if (debt.remaining_balance > 0 && debt.due_date) {
        const dueDate = new Date(debt.due_date)
        if (!isNaN(dueDate.getTime())) {
          dueDate.setHours(0, 0, 0, 0)
          // If due date is within 3 days (or overdue)
          if (dueDate <= threeDaysLater) {
            const diffTime = dueDate.getTime() - today.getTime()
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
            
            let reminderMessage = ''
            if (diffDays < 0) {
              reminderMessage = `Customer ${debt.patient_name} debt of $${debt.remaining_balance.toFixed(2)} is OVERDUE by ${Math.abs(diffDays)} day(s) (Due: ${debt.due_date}).`
            } else if (diffDays === 0) {
              reminderMessage = `Customer ${debt.patient_name} debt of $${debt.remaining_balance.toFixed(2)} is due TODAY (Invoice #${debt.invoice_no}).`
            } else {
              reminderMessage = `Customer ${debt.patient_name} debt of $${debt.remaining_balance.toFixed(2)} is due in ${diffDays} day(s) (Due: ${debt.due_date}).`
            }

            const accurateTitle = diffDays < 0
              ? 'Overdue Pharmacy Debt'
              : diffDays === 0
                ? 'Pharmacy Debt Due Today'
                : diffDays === 1
                  ? 'Pharmacy Debt Due Tomorrow'
                  : `Pharmacy Debt Reminder (Due in ${diffDays} Days)`

            // Update existing active debt reminder or create once (never spam duplicates every day)
            const existingNotif = await prisma.notification.findFirst({
              where: {
                related_entity: 'PHARMACY_DEBT',
                related_entity_id: String(debt.id),
                recipient_role: { not: 'DISMISSED' }
              },
              orderBy: { id: 'desc' }
            })

            if (existingNotif) {
              if (existingNotif.title !== accurateTitle || existingNotif.message !== reminderMessage) {
                await prisma.notification.update({
                  where: { id: existingNotif.id },
                  data: {
                    title: accurateTitle,
                    message: reminderMessage,
                    priority: diffDays <= 1 ? 'HIGH' : 'NORMAL'
                  }
                })
              }
            } else {
              await prisma.notification.create({
                data: {
                  title: accurateTitle,
                  message: reminderMessage,
                  type: 'DEBT_REMINDER',
                  priority: diffDays <= 1 ? 'HIGH' : 'NORMAL',
                  recipient_role: 'PHARMACIST',
                  related_entity: 'PHARMACY_DEBT',
                  related_entity_id: String(debt.id),
                  patient_id: debt.patient_id || null
                }
              })
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('Error checking debt reminder notifications:', err)
  }
}

// GET /api/v1/pharmacy/debts - Fetch all debt records and trigger automated due date reminders
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const searchQuery = searchParams.get('search') || ''
    const statusFilter = searchParams.get('status') || 'ALL' // 'ALL', 'UNPAID', 'PARTIAL', 'CLEARED'

    // Fetch all pharmacy payments that have debt or credit
    const allPharmacyRecords = await prisma.payment.findMany({
      where: {
        department: 'Pharmacy'
      },
      orderBy: { created_at: 'desc' }
    })

    // Filter genuine issued debt/credit records in Pharmacy
    // Prescriptions sent from Doctor or pending billings MUST NOT show as debt unless explicitly issued
    const allDebtPayments = allPharmacyRecords.filter(p => {
      let meta: any = {}
      try {
        if (p.items_json) {
          const parsed = JSON.parse(p.items_json)
          meta = Array.isArray(parsed) ? { items: parsed } : parsed
        }
      } catch (e) {}

      // 1. Exclude transaction repayment logs (repayments are sub-entries on the debt invoice)
      if (p.service_type === 'DEBT_REPAYMENT' || (p.invoice_no || '').startsWith('TX-')) {
        return false
      }

      // 2. Exclude standard doctor prescriptions and pending prescription billings unless explicitly issued as credit/debt
      const isPrescriptionBilling =
        p.service_type === 'PRESCRIPTION_BILLING' ||
        (p.invoice_no || '').startsWith('INV-RX-') ||
        meta.customer_type === 'PRESCRIPTION_PATIENT' ||
        p.payment_method === 'Pending'

      // Check if this record was explicitly issued as debt/credit
      const isExplicitIssuedDebt =
        p.service_type === 'PHARMACY_DEBT' ||
        (p.invoice_no || '').startsWith('DEBT-') ||
        p.payment_method === 'Credit / Account' ||
        p.payment_method === 'Credit / Debt' ||
        p.payment_method === 'Debt' ||
        (p.status || '').toLowerCase() === 'credit / debt' ||
        meta.is_debt === true ||
        meta.debt_issued === true ||
        meta.issued_as_debt === true

      if (isPrescriptionBilling) {
        // Prescription orders ONLY become debts if explicitly issued/checked out on Credit/Account
        return isExplicitIssuedDebt
      }

      return isExplicitIssuedDebt
    })

    const parsedRecords = allDebtPayments.map(p => {
      let meta: any = {}
      try {
        if (p.items_json) {
          const parsed = JSON.parse(p.items_json)
          meta = Array.isArray(parsed) ? { items: parsed } : parsed
        }
      } catch (e) {
        meta = {}
      }

      const totalAmount = Number(meta.total_amount || meta.total || meta.total_debt || p.amount || 0)
      const paidAmount = Number(meta.paid_amount !== undefined ? meta.paid_amount : (meta.payment_amount !== undefined ? meta.payment_amount : (p.status === 'Paid' ? totalAmount : (Number(p.subtotal) || 0))))
      const remainingBalance = Number(meta.remaining_balance !== undefined ? meta.remaining_balance : Math.max(0, totalAmount - paidAmount))

      let debtStatus = 'Unpaid'
      if (remainingBalance <= 0 || p.status === 'Paid') {
        debtStatus = 'Cleared'
      } else if (paidAmount > 0) {
        debtStatus = 'Partially Paid'
      }

      return {
        id: p.id,
        invoice_no: p.invoice_no || `DEBT-${p.id}`,
        patient_name: p.patient_name || 'Registered Customer',
        patient_id: p.patient_id || 'N/A',
        phone: meta.phone || meta.customer_phone || 'N/A',
        guarantor_name: meta.guarantor_name || '',
        guarantor_phone: meta.guarantor_phone || '',
        borrow_date: meta.borrow_date || p.created_at,
        due_date: meta.due_date || '',
        total_debt: totalAmount,
        amount: totalAmount,
        paid_amount: paidAmount,
        remaining_balance: remainingBalance,
        status: debtStatus,
        services_summary: p.services_summary || 'Medications on Credit',
        items: meta.items || [],
        payment_method: p.payment_method || 'Credit / Account',
        created_at: p.created_at,
        notes: meta.notes || '',
        repayments: meta.repayments || []
      }
    })

    // Filter to debt records by status
    let debtRecords = parsedRecords.filter(d => {
      if (statusFilter === 'UNPAID') return d.status === 'Unpaid'
      if (statusFilter === 'PARTIAL') return d.status === 'Partially Paid'
      if (statusFilter === 'CLEARED') return d.status === 'Cleared'
      return true
    })

    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      debtRecords = debtRecords.filter(d =>
        (d.patient_name || '').toLowerCase().includes(q) ||
        (d.patient_id || '').toLowerCase().includes(q) ||
        (d.invoice_no || '').toLowerCase().includes(q) ||
        (d.phone || '').toLowerCase().includes(q) ||
        (d.services_summary || '').toLowerCase().includes(q)
      )
    }

    // Trigger automated 3-day reminder notifications in background
    checkAndTriggerDebtReminders(debtRecords)

    const totalOutstanding = debtRecords.reduce((sum, d) => sum + d.remaining_balance, 0)
    const totalCollected = debtRecords.reduce((sum, d) => sum + d.paid_amount, 0)

    return NextResponse.json({
      success: true,
      summary: {
        total_outstanding: totalOutstanding,
        total_collected: totalCollected,
        active_debtors: debtRecords.filter(d => d.remaining_balance > 0).length,
        total_records: debtRecords.length
      },
      debts: debtRecords,
      data: debtRecords
    })
  } catch (error: any) {
    console.error('Error fetching pharmacy debts:', error)
    return NextResponse.json({ error: 'Failed to fetch debts', detail: error.message }, { status: 500 })
  }
}

// POST /api/v1/pharmacy/debts - Create debt (REGISTERED CUSTOMERS ONLY) or Record Repayment
export async function POST(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser(request).catch(() => null)
    if (!currentUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }
    forbidAdminMutation(currentUser)
    if (getNormalizedRole(currentUser) !== 'PHARMACIST') {
      return NextResponse.json(
        {
          code: 'ROLE_SEPARATION_VIOLATION',
          error: 'Only Pharmacy staff can manage pharmacy debts and repayments.',
          detail: 'Only Pharmacy staff can manage pharmacy debts and repayments.'
        },
        { status: 403 }
      )
    }
    const staffName = currentUser.full_name || currentUser.email || 'Pharmacy Staff'

    const body = await request.json()
    const { action } = body // 'RECORD_PAYMENT', 'repay', or 'CREATE_DEBT'

    // Customer Level Repayment Action
    if (action === 'RECORD_CUSTOMER_PAYMENT' || (action === 'RECORD_PAYMENT' && body.customer_id && !body.payment_id)) {
      const customerId = body.customer_id || body.patient_id
      const customerName = body.customer_name || body.patient_name || 'Customer'
      const paymentAmount = Number(body.payment_amount || body.installment_amount || body.amount || 0)
      const paymentMethod = body.payment_method || 'Cash'
      const paymentDate = body.payment_date || new Date().toISOString()
      const recordedBy = staffName
      const notes = body.notes || ''
      const referenceNo = body.reference_no || `REF-${Date.now().toString().slice(-6)}`
      const txId = `TX-${Date.now().toString().slice(-6)}`

      if (!customerId || paymentAmount <= 0) {
        return NextResponse.json({ error: 'Valid customer ID and payment amount are required' }, { status: 400 })
      }

      // Fetch all customer debt payments in pharmacy
      const allCustomerPayments = await prisma.payment.findMany({
        where: {
          department: 'Pharmacy',
          patient_id: customerId
        },
        orderBy: { created_at: 'asc' }
      })

      // Filter active debt records
      const customerDebts = allCustomerPayments.filter(p => {
        let meta: any = {}
        try {
          if (p.items_json) {
            const parsed = JSON.parse(p.items_json)
            meta = Array.isArray(parsed) ? { items: parsed } : parsed
          }
        } catch (e) {}

        const totalAmount = Number(p.amount || 0)
        const paidAmount = Number(meta.paid_amount !== undefined ? meta.paid_amount : (p.status === 'Paid' ? totalAmount : (p.subtotal || 0)))
        const isExplicitDebt =
          p.service_type === 'PHARMACY_DEBT' ||
          (p.invoice_no || '').startsWith('DEBT-') ||
          p.payment_method === 'Credit / Account' ||
          p.payment_method === 'Credit / Debt' ||
          p.payment_method === 'Debt' ||
          (p.status || '').toLowerCase() === 'credit / debt' ||
          meta.is_debt === true ||
          meta.debt_issued === true

        const remaining = Math.max(0, totalAmount - paidAmount)
        return isExplicitDebt && remaining > 0
      })

      const totalCustomerOutstanding = Number(
        customerDebts.reduce((sum, d) => {
          let m: any = {}
          try { if (d.items_json) { const p = JSON.parse(d.items_json); m = Array.isArray(p) ? { items: p } : p } } catch {}
          const tot = Number(d.amount || 0)
          const pd = Number(m.paid_amount !== undefined ? m.paid_amount : (d.status === 'Paid' ? tot : (d.subtotal || 0)))
          return sum + Math.max(0, tot - pd)
        }, 0).toFixed(2)
      )
      if (totalCustomerOutstanding <= 0.005) {
        return NextResponse.json(
          { code: 'ALREADY_PAID', error: 'This customer has no remaining unpaid pharmacy debt. Duplicate charge blocked.' },
          { status: 409 }
        )
      }
      if (paymentAmount > totalCustomerOutstanding + 0.01) {
        return NextResponse.json(
          { code: 'OVERPAYMENT_BLOCKED', error: `Repayment ($${paymentAmount.toFixed(2)}) exceeds total outstanding debt ($${totalCustomerOutstanding.toFixed(2)}).` },
          { status: 400 }
        )
      }

      // Distribute payment amount across unpaid debts from oldest to newest
      let remainingToDistribute = paymentAmount
      for (const debt of customerDebts) {
        if (remainingToDistribute <= 0) break

        let meta: any = {}
        try {
          if (debt.items_json) {
            const parsed = JSON.parse(debt.items_json)
            meta = Array.isArray(parsed) ? { items: parsed } : parsed
          }
        } catch (e) {
          meta = {}
        }

        const totalDebt = Number(debt.amount || 0)
        const currentPaid = Number(meta.paid_amount !== undefined ? meta.paid_amount : (debt.status === 'Paid' ? totalDebt : (debt.subtotal || 0)))
        const debtRemaining = Math.max(0, totalDebt - currentPaid)

        const allocation = Math.min(debtRemaining, remainingToDistribute)
        const newDebtPaid = currentPaid + allocation
        const newDebtRemaining = Math.max(0, totalDebt - newDebtPaid)
        remainingToDistribute -= allocation

        const repaymentEntry = {
          transaction_id: txId,
          amount: allocation,
          payment_method: paymentMethod,
          recorded_by: recordedBy,
          date: paymentDate,
          reference_no: referenceNo,
          notes: notes
        }

        const repayments = Array.isArray(meta.repayments) ? [...meta.repayments, repaymentEntry] : [repaymentEntry]
        meta.paid_amount = newDebtPaid
        meta.remaining_balance = newDebtRemaining
        meta.repayments = repayments

        await prisma.payment.update({
          where: { id: debt.id },
          data: {
            subtotal: newDebtPaid,
            status: newDebtRemaining <= 0 ? 'Paid' : 'Partial',
            items_json: JSON.stringify(meta)
          }
        })
      }

      // Create a NEW standalone Payment transaction record in database
      const paymentRecord = await prisma.payment.create({
        data: {
          invoice_no: txId,
          patient_id: customerId,
          patient_name: customerName,
          department: 'Pharmacy',
          service_type: 'DEBT_REPAYMENT',
          services_summary: `Debt Repayment - ${paymentMethod} (Ref: ${referenceNo})`,
          amount: paymentAmount,
          subtotal: paymentAmount,
          payment_method: paymentMethod,
          status: 'Paid',
          created_by_id: currentUser.id,
          received_by_id: currentUser.id,
          received_by_name: recordedBy,
          received_by_role: 'PHARMACIST',
          created_at: new Date(paymentDate),
          items_json: JSON.stringify({
            transaction_type: 'Payment',
            transaction_id: txId,
            customer_id: customerId,
            customer_name: customerName,
            payment_amount: paymentAmount,
            payment_method: paymentMethod,
            payment_date: paymentDate,
            cashier: recordedBy,
            reference_no: referenceNo,
            notes: notes
          })
        }
      })

      await prisma.financeTransaction.create({
        data: {
          transaction_no: `TXN-DEBT-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`,
          patient_id: String(customerId),
          patient_name: customerName,
          type: 'PAYMENT_RECEIVED',
          action_performed: `Pharmacy Debt Repayment ($${paymentAmount.toFixed(2)})`,
          reference_no: txId,
          debit: paymentAmount,
          credit: 0,
          net_amount: paymentAmount,
          payment_method: paymentMethod,
          staff_name: recordedBy,
          staff_role: 'PHARMACIST',
          department: 'Pharmacy',
          notes: `Debt Repayment - ${paymentMethod} (Ref: ${referenceNo})`
        }
      }).catch(() => {})

      return NextResponse.json({
        success: true,
        message: `✓ Payment of $${paymentAmount.toFixed(2)} processed successfully.`,
        transaction: {
          id: paymentRecord.id,
          transaction_id: txId,
          invoice_no: txId,
          customer_id: customerId,
          customer_name: customerName,
          amount: paymentAmount,
          payment_amount: paymentAmount,
          payment_method: paymentMethod,
          payment_date: paymentDate,
          cashier: recordedBy,
          reference_no: referenceNo,
          notes: notes,
          status: 'Paid',
          transaction_type: 'Payment'
        }
      })
    }

    // Repayment Action (Invoice specific)
    if (action === 'RECORD_PAYMENT' || action === 'repay') {
      const paymentId = body.payment_id || body.debt_id
      const installmentAmount = Number(body.installment_amount || body.amount || 0)
      const paymentMethod = body.payment_method || 'Cash'
      const recordedBy = staffName
      const notes = body.notes || ''
      const referenceNo = body.reference_no || `REF-${Date.now().toString().slice(-6)}`
      const txId = `TX-${Date.now().toString().slice(-6)}`

      if (!paymentId || installmentAmount <= 0) {
        return NextResponse.json({ error: 'Valid debt record ID and installment amount are required' }, { status: 400 })
      }

      const existing = await prisma.payment.findUnique({ where: { id: Number(paymentId) } })
      if (!existing) {
        return NextResponse.json({ error: 'Debt record not found' }, { status: 404 })
      }

      let meta: any = {}
      try {
        if (existing.items_json) {
          const parsed = JSON.parse(existing.items_json)
          meta = Array.isArray(parsed) ? { items: parsed } : parsed
        }
      } catch (e) {
        meta = {}
      }

      const currentPaid = Number(meta.paid_amount !== undefined ? meta.paid_amount : (existing.status === 'Paid' ? existing.amount : (existing.subtotal || 0)))
      const totalDebt = Number(existing.amount || 0)
      const currentRemaining = Math.max(0, Number((totalDebt - currentPaid).toFixed(2)))
      if (currentRemaining <= 0.005) {
        return NextResponse.json(
          { code: 'ALREADY_PAID', error: `Debt invoice #${existing.invoice_no || existing.id} is already fully cleared. Duplicate charge blocked.` },
          { status: 409 }
        )
      }
      if (installmentAmount > currentRemaining + 0.01) {
        return NextResponse.json(
          { code: 'OVERPAYMENT_BLOCKED', error: `Installment ($${installmentAmount.toFixed(2)}) exceeds remaining debt balance ($${currentRemaining.toFixed(2)}).` },
          { status: 400 }
        )
      }
      const newPaid = Number((currentPaid + installmentAmount).toFixed(2))
      const remaining = Math.max(0, Number((totalDebt - newPaid).toFixed(2)))
      const isCleared = remaining <= 0

      const repaymentEntry = {
        transaction_id: txId,
        amount: installmentAmount,
        payment_method: paymentMethod,
        recorded_by: recordedBy,
        date: new Date().toISOString(),
        reference_no: referenceNo,
        notes: notes
      }

      const repayments = Array.isArray(meta.repayments) ? [...meta.repayments, repaymentEntry] : [repaymentEntry]
      meta.paid_amount = newPaid
      meta.remaining_balance = remaining
      meta.repayments = repayments

      const updated = await prisma.payment.update({
        where: { id: existing.id },
        data: {
          subtotal: newPaid,
          status: isCleared ? 'Paid' : 'Partial',
          items_json: JSON.stringify(meta)
        }
      })

      // Also create a new Payment transaction record in database
      await prisma.payment.create({
        data: {
          invoice_no: txId,
          patient_id: existing.patient_id,
          patient_name: existing.patient_name,
          department: 'Pharmacy',
          service_type: 'DEBT_REPAYMENT',
          services_summary: `Debt Repayment - Invoice #${existing.invoice_no}`,
          amount: installmentAmount,
          subtotal: installmentAmount,
          payment_method: paymentMethod,
          status: 'Paid',
          created_by_id: currentUser.id,
          received_by_id: currentUser.id,
          received_by_name: recordedBy,
          received_by_role: 'PHARMACIST',
          items_json: JSON.stringify({
            transaction_type: 'Payment',
            transaction_id: txId,
            debt_invoice_no: existing.invoice_no,
            customer_id: existing.patient_id,
            customer_name: existing.patient_name,
            payment_amount: installmentAmount,
            payment_method: paymentMethod,
            payment_date: new Date().toISOString(),
            cashier: recordedBy,
            reference_no: referenceNo,
            notes: notes
          })
        }
      })

      await prisma.financeTransaction.create({
        data: {
          transaction_no: `TXN-DEBT-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`,
          patient_id: existing.patient_id || null,
          patient_name: existing.patient_name || 'Customer',
          type: 'PAYMENT_RECEIVED',
          action_performed: `Pharmacy Debt Repayment ($${installmentAmount.toFixed(2)})`,
          reference_no: txId,
          debit: installmentAmount,
          credit: 0,
          net_amount: installmentAmount,
          payment_method: paymentMethod,
          staff_name: recordedBy,
          staff_role: 'PHARMACIST',
          department: 'Pharmacy',
          notes: `Debt Repayment - Invoice #${existing.invoice_no} (Ref: ${referenceNo})`
        }
      }).catch(() => {})

      return NextResponse.json({
        success: true,
        message: isCleared ? 'Debt fully cleared and settled!' : `Repayment of $${installmentAmount.toFixed(2)} recorded successfully`,
        data: {
          id: updated.id,
          invoice_no: updated.invoice_no,
          patient_name: updated.patient_name,
          patient_id: updated.patient_id,
          total_debt: updated.amount,
          paid_amount: newPaid,
          remaining_balance: remaining,
          status: isCleared ? 'Cleared' : 'Partially Paid'
        },
        debt: {
          id: updated.id,
          invoice_no: updated.invoice_no,
          patient_name: updated.patient_name,
          patient_id: updated.patient_id,
          total_debt: updated.amount,
          paid_amount: newPaid,
          remaining_balance: remaining,
          status: isCleared ? 'Cleared' : 'Partially Paid'
        }
      })
    } else {
      // Create a new debt record: STRICT RULE: ALLOW ONLY REGISTERED CUSTOMERS
      const {
        customer_id,
        patient_id,
        patient_name,
        customer_name,
        phone,
        customer_phone,
        initial_deposit = 0,
        items = [],
        items_summary,
        borrow_date,
        due_date,
        guarantor_name,
        guarantor_phone,
        notes
      } = body

      const amount = Number(body.amount || body.total_amount || body.debt_amount || 0)
      const finalCustomerId = patient_id || customer_id
      const finalCustomerName = patient_name || customer_name

      // Validation: Disallow walk-in or empty customers (Credit/Debt requires a customer account)
      const custIdUpper = String(finalCustomerId || '').trim().toUpperCase()
      if (!finalCustomerId || !finalCustomerName || custIdUpper.includes('WALK') || custIdUpper === 'OTC-GUEST' || custIdUpper === 'ANONYMOUS') {
        return NextResponse.json({
          error: '🚫 ACCESS DENIED: Debt & Credit can ONLY be issued to registered customers. Please select an existing customer or register them first.'
        }, { status: 400 })
      }

      if (amount <= 0) {
        return NextResponse.json({ error: 'Customer name and valid debt amount are required' }, { status: 400 })
      }

      // Check if patient/customer exists in database
      const existingPatient = await prisma.patient.findFirst({
        where: {
          OR: [
            { patient_id: String(finalCustomerId) },
            ...(isNaN(Number(finalCustomerId)) ? [] : [{ id: Number(finalCustomerId) }]),
            { full_name: String(finalCustomerName) }
          ]
        }
      })

      const totalAmount = Number(amount)
      const initialPaid = Number(initial_deposit || 0)
      const remaining = Math.max(0, totalAmount - initialPaid)
      const isPaidInFull = remaining <= 0
      const invoiceNo = `DEBT-RX-${Date.now().toString().slice(-6)}`
      const borrowDateStr = borrow_date || new Date().toISOString().split('T')[0]

      const meta = {
        customer_id: finalCustomerId,
        phone: phone || customer_phone || existingPatient?.phone || 'N/A',
        guarantor_name: guarantor_name || '',
        guarantor_phone: guarantor_phone || '',
        borrow_date: borrowDateStr,
        due_date: isPaidInFull ? 'Paid' : (due_date || ''),
        items: items || [],
        paid_amount: initialPaid,
        remaining_balance: remaining,
        notes: notes || '',
        repayments: []
      }

      const debt = await prisma.payment.create({
        data: {
          patient_name: finalCustomerName,
          patient_id: String(finalCustomerId),
          department: 'Pharmacy',
          invoice_no: invoiceNo,
          service_type: 'PHARMACY_DEBT',
          services_summary: items_summary || (items.length > 0 ? items.map((i: any) => `${i.name || i.medicine_name} (x${i.quantity || 1})`).join(', ').slice(0, 490) : 'Medications on Credit'),
          items_json: JSON.stringify(meta),
          amount: totalAmount,
          subtotal: initialPaid,
          status: isPaidInFull ? 'Paid' : (initialPaid > 0 ? 'Partial' : 'Credit / Debt'),
          payment_method: 'Credit / Account',
          receipt_no: invoiceNo,
          created_by_id: currentUser.id,
          received_by_id: currentUser.id,
          received_by_name: staffName,
          received_by_role: 'PHARMACIST'
        }
      })

      return NextResponse.json({
        success: true,
        message: `Debt record #${invoiceNo} created for ${finalCustomerName}`,
        data: {
          id: debt.id,
          invoice_no: debt.invoice_no,
          patient_name: debt.patient_name,
          patient_id: debt.patient_id,
          total_debt: debt.amount,
          paid_amount: initialPaid,
          remaining_balance: remaining,
          borrow_date: borrowDateStr,
          due_date: due_date || '',
          status: isPaidInFull ? 'Cleared' : (initialPaid > 0 ? 'Partially Paid' : 'Unpaid')
        },
        debt: {
          id: debt.id,
          invoice_no: debt.invoice_no,
          patient_name: debt.patient_name,
          patient_id: debt.patient_id,
          total_debt: debt.amount,
          paid_amount: initialPaid,
          remaining_balance: remaining,
          borrow_date: borrowDateStr,
          due_date: due_date || '',
          status: isPaidInFull ? 'Cleared' : (initialPaid > 0 ? 'Partially Paid' : 'Unpaid')
        }
      })
    }
  } catch (error: any) {
    if (error instanceof Response) return error
    console.error('Error processing pharmacy debt:', error)
    return NextResponse.json({ error: 'Failed to process debt transaction', detail: error.message }, { status: 500 })
  }
}

// PUT /api/v1/pharmacy/debts - Record repayment installment
export async function PUT(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser(request).catch(() => null)
    if (!currentUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }
    forbidAdminMutation(currentUser)
    if (getNormalizedRole(currentUser) !== 'PHARMACIST') {
      return NextResponse.json(
        { code: 'ROLE_SEPARATION_VIOLATION', error: 'Only Pharmacy staff can record pharmacy debt repayments.' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const paymentId = body.payment_id || body.debt_id || body.id
    const installmentAmount = Number(body.installment_amount || body.amount || 0)
    const paymentMethod = body.payment_method || 'Cash'
    const recordedBy = currentUser.full_name || currentUser.email || 'Pharmacy Staff'
    const notes = body.notes || ''

    if (!paymentId || installmentAmount <= 0) {
      return NextResponse.json({ error: 'Valid debt record ID and installment amount are required' }, { status: 400 })
    }

    const existing = await prisma.payment.findUnique({ where: { id: Number(paymentId) } })
    if (!existing) {
      return NextResponse.json({ error: 'Debt record not found' }, { status: 404 })
    }

    let meta: any = {}
    try {
      if (existing.items_json) {
        const parsed = JSON.parse(existing.items_json)
        meta = Array.isArray(parsed) ? { items: parsed } : parsed
      }
    } catch (e) {
      meta = {}
    }

    const currentPaid = Number(meta.paid_amount !== undefined ? meta.paid_amount : (existing.status === 'Paid' ? existing.amount : (existing.subtotal || 0)))
    const totalDebt = Number(existing.amount || 0)
    const currentRemaining = Math.max(0, Number((totalDebt - currentPaid).toFixed(2)))
    if (currentRemaining <= 0.005) {
      return NextResponse.json(
        { code: 'ALREADY_PAID', error: `Debt invoice #${existing.invoice_no || existing.id} is already cleared. Duplicate charge blocked.` },
        { status: 409 }
      )
    }
    if (installmentAmount > currentRemaining + 0.01) {
      return NextResponse.json(
        { code: 'OVERPAYMENT_BLOCKED', error: `Installment ($${installmentAmount.toFixed(2)}) exceeds remaining debt balance ($${currentRemaining.toFixed(2)}).` },
        { status: 400 }
      )
    }
    const newPaid = Number((currentPaid + installmentAmount).toFixed(2))
    const remaining = Math.max(0, Number((totalDebt - newPaid).toFixed(2)))
    const isCleared = remaining <= 0

    const repaymentEntry = {
      amount: installmentAmount,
      payment_method: paymentMethod,
      recorded_by: recordedBy,
      date: new Date().toISOString(),
      notes: notes
    }

    const repayments = Array.isArray(meta.repayments) ? [...meta.repayments, repaymentEntry] : [repaymentEntry]
    meta.paid_amount = newPaid
    meta.remaining_balance = remaining
    meta.repayments = repayments

    const updated = await prisma.payment.update({
      where: { id: existing.id },
      data: {
        subtotal: newPaid,
        status: isCleared ? 'Paid' : 'Partial',
        items_json: JSON.stringify(meta)
      }
    })

    return NextResponse.json({
      success: true,
      message: isCleared ? 'Debt fully cleared and settled!' : `Repayment of $${installmentAmount.toFixed(2)} recorded successfully`,
      data: {
        id: updated.id,
        invoice_no: updated.invoice_no,
        patient_name: updated.patient_name,
        patient_id: updated.patient_id,
        total_debt: updated.amount,
        paid_amount: newPaid,
        remaining_balance: remaining,
        status: isCleared ? 'Cleared' : 'Partially Paid'
      },
      debt: {
        id: updated.id,
        invoice_no: updated.invoice_no,
        patient_name: updated.patient_name,
        patient_id: updated.patient_id,
        total_debt: updated.amount,
        paid_amount: newPaid,
        remaining_balance: remaining,
        status: isCleared ? 'Cleared' : 'Partially Paid'
      }
    })
  } catch (error: any) {
    if (error instanceof Response) return error
    console.error('Error processing debt repayment:', error)
    return NextResponse.json({ error: 'Failed to process debt repayment', detail: error.message }, { status: 500 })
  }
}

// PATCH /api/v1/pharmacy/debts - Update Debt Invoice or Payment Transaction
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    if (action === 'UPDATE_DEBT') {
      const debtId = body.id || body.debt_id
      const invoiceNo = body.invoice_no

      let existing: any = null
      if (debtId && !isNaN(Number(debtId))) {
        existing = await prisma.payment.findUnique({ where: { id: Number(debtId) } })
      }
      if (!existing && invoiceNo) {
        existing = await prisma.payment.findFirst({ where: { invoice_no: invoiceNo, department: 'Pharmacy' } })
      }

      if (!existing) {
        return NextResponse.json({ error: 'Debt invoice record not found' }, { status: 404 })
      }

      let meta: any = {}
      try {
        if (existing.items_json) {
          const parsed = JSON.parse(existing.items_json)
          meta = Array.isArray(parsed) ? { items: parsed } : parsed
        }
      } catch (e) {
        meta = {}
      }

      const totalDebt = body.amount !== undefined ? Number(body.amount) : Number(existing.amount || 0)
      const paidAmount = body.paid_amount !== undefined ? Number(body.paid_amount) : Number(meta.paid_amount || existing.subtotal || 0)
      const remaining = Math.max(0, totalDebt - paidAmount)
      const isCleared = remaining <= 0

      if (body.borrow_date) meta.borrow_date = body.borrow_date
      if (body.due_date !== undefined) meta.due_date = isCleared ? 'Paid' : body.due_date
      if (body.notes !== undefined) meta.notes = body.notes
      if (body.items_summary !== undefined) meta.items_summary = body.items_summary

      meta.paid_amount = paidAmount
      meta.remaining_balance = remaining

      const updated = await prisma.payment.update({
        where: { id: existing.id },
        data: {
          amount: totalDebt,
          subtotal: paidAmount,
          status: isCleared ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Credit / Debt'),
          created_at: body.borrow_date ? new Date(body.borrow_date) : existing.created_at,
          services_summary: body.items_summary || existing.services_summary,
          items_json: JSON.stringify(meta)
        }
      })

      return NextResponse.json({
        success: true,
        message: `Debt invoice #${updated.invoice_no} updated successfully`,
        data: updated
      })
    }

    if (action === 'UPDATE_PAYMENT') {
      const paymentId = body.id || body.payment_id
      const invoiceNo = body.invoice_no || body.ref_no

      // Find standalone payment record if exists
      let paymentRecord: any = null
      if (paymentId && !isNaN(Number(paymentId))) {
        paymentRecord = await prisma.payment.findUnique({ where: { id: Number(paymentId) } })
      }
      if (!paymentRecord && invoiceNo) {
        paymentRecord = await prisma.payment.findFirst({ where: { invoice_no: invoiceNo, department: 'Pharmacy' } })
      }

      const newAmount = body.amount !== undefined ? Number(body.amount) : undefined
      const newMethod = body.payment_method
      const newCashier = body.cashier
      const newRefNo = body.reference_no
      const newNotes = body.notes
      const newDate = body.date

      if (paymentRecord) {
        let meta: any = {}
        try {
          if (paymentRecord.items_json) {
            const parsed = JSON.parse(paymentRecord.items_json)
            meta = Array.isArray(parsed) ? {} : parsed
          }
        } catch (e) {
          meta = {}
        }

        if (newAmount !== undefined) meta.payment_amount = newAmount
        if (newMethod) meta.payment_method = newMethod
        if (newCashier) meta.cashier = newCashier
        if (newRefNo) meta.reference_no = newRefNo
        if (newNotes !== undefined) meta.notes = newNotes
        if (newDate) meta.payment_date = newDate

        await prisma.payment.update({
          where: { id: paymentRecord.id },
          data: {
            amount: newAmount !== undefined ? newAmount : paymentRecord.amount,
            subtotal: newAmount !== undefined ? newAmount : paymentRecord.subtotal,
            payment_method: newMethod || paymentRecord.payment_method,
            created_at: newDate ? new Date(newDate) : paymentRecord.created_at,
            items_json: JSON.stringify(meta)
          }
        })
      }

      // Also find if any debt record contains this repayment in meta.repayments and update it
      const targetTxId = invoiceNo || (paymentRecord ? paymentRecord.invoice_no : null)
      if (targetTxId) {
        const allDebts = await prisma.payment.findMany({
          where: {
            department: 'Pharmacy'
          }
        })

        for (const d of allDebts) {
          if (!d.items_json) continue
          try {
            const parsedMeta = JSON.parse(d.items_json)
            if (Array.isArray(parsedMeta.repayments)) {
              let changed = false
              parsedMeta.repayments = parsedMeta.repayments.map((rep: any) => {
                const repTx = rep.transaction_id || rep.reference_no
                if (repTx === targetTxId || repTx === invoiceNo || (newRefNo && rep.reference_no === newRefNo)) {
                  changed = true
                  return {
                    ...rep,
                    amount: newAmount !== undefined ? newAmount : rep.amount,
                    payment_method: newMethod || rep.payment_method,
                    recorded_by: newCashier || rep.recorded_by,
                    cashier: newCashier || rep.cashier,
                    reference_no: newRefNo || rep.reference_no,
                    notes: newNotes !== undefined ? newNotes : rep.notes,
                    date: newDate || rep.date
                  }
                }
                return rep
              })

              if (changed) {
                // recalculate debt paid_amount and remaining_balance
                const totalRepayments = parsedMeta.repayments.reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0)
                parsedMeta.paid_amount = totalRepayments
                const totalDebtAmt = Number(d.amount || 0)
                const newRem = Math.max(0, totalDebtAmt - totalRepayments)
                parsedMeta.remaining_balance = newRem

                await prisma.payment.update({
                  where: { id: d.id },
                  data: {
                    subtotal: totalRepayments,
                    status: newRem <= 0 ? 'Paid' : 'Partial',
                    items_json: JSON.stringify(parsedMeta)
                  }
                })
              }
            }
          } catch (err) {}
        }
      }

      return NextResponse.json({
        success: true,
        message: 'Payment transaction updated successfully'
      })
    }

    return NextResponse.json({ error: 'Invalid action specified' }, { status: 400 })
  } catch (error: any) {
    console.error('Error updating pharmacy debt/payment:', error)
    return NextResponse.json({ error: 'Failed to update record', detail: error.message }, { status: 500 })
  }
}

// DELETE /api/v1/pharmacy/debts - Delete or cancel a debt invoice
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id') || searchParams.get('debt_id')
    if (!id || isNaN(Number(id))) {
      return NextResponse.json({ error: 'Valid debt record ID is required' }, { status: 400 })
    }

    await prisma.payment.delete({
      where: { id: Number(id) }
    })

    return NextResponse.json({ success: true, message: `Debt record #${id} deleted successfully` })
  } catch (error: any) {
    console.error('Error deleting pharmacy debt:', error)
    return NextResponse.json({ error: 'Failed to delete debt record', detail: error.message }, { status: 500 })
  }
}


