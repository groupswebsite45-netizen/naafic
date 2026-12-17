export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser, forbidAdminMutation } from '@/lib/auth'
import { isAdminRole, getNormalizedRole, getStaffNameVariants, getReceptionistOwnedPatientIds } from '@/lib/userIsolation'

function parseDurationDays(durationStr: string | null | undefined): number {
  if (!durationStr) return 7
  const match = durationStr.match(/(\d+)/)
  if (match) {
    const num = parseInt(match[1], 10)
    if (durationStr.toLowerCase().includes('month')) return num * 30
    if (durationStr.toLowerCase().includes('week')) return num * 7
    return num
  }
  return 7
}

function calculateExpectedCompletionDate(startDateStr: string | null | undefined, durationStr: string | null | undefined): string {
  const start = startDateStr ? new Date(startDateStr) : new Date()
  const days = parseDurationDays(durationStr)
  const completion = new Date(start.getTime() + days * 24 * 60 * 60 * 1000)
  return completion.toISOString().split('T')[0]
}

// GET /api/v1/pharmacy/payments - Retrieve all pharmacy payments across all sources
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser(request)
    const { searchParams } = new URL(request.url)
    const statusFilter = searchParams.get('status') || 'ALL' // 'ALL', 'UNPAID', 'PAID'
    const searchQuery = searchParams.get('search') || ''
    const sourceFilter = searchParams.get('source') // 'ALL', 'POS_SALE', 'PRESCRIPTION', 'DEBT'

    const rxWhere: any = {}
    let userPaymentScope: any = null
    if (user && !isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'PHARMACIST') {
        const variants = getStaffNameVariants(user)
        rxWhere.OR = [
          { dispensed_by: null },
          { dispensed_by: '' },
          ...(variants.length > 0 ? [{ dispensed_by: { in: variants } }] : [])
        ]
        userPaymentScope = {
          OR: [
            { received_by_id: user.id },
            ...(variants.length > 0 ? [{ received_by_name: { in: variants } }] : []),
            { status: 'Pending' }
          ]
        }
      } else if (role === 'RECEPTIONIST') {
        const ownedIds = await getReceptionistOwnedPatientIds(user.id)
        rxWhere.patient_id = { in: ownedIds.length > 0 ? ownedIds : ['__NONE__'] }
        userPaymentScope = {
          OR: [
            { received_by_id: user.id },
            { created_by_id: user.id },
            ...(ownedIds.length > 0 ? [{ patient_id: { in: ownedIds } }] : [])
          ]
        }
      } else if (role === 'DOCTOR') {
        const variants = getStaffNameVariants(user)
        rxWhere.OR = [
          { created_by_id: user.id },
          ...(variants.length > 0 ? [{ doctor_name: { in: variants } }] : [])
        ]
        userPaymentScope = { doctor_name: { in: variants.length > 0 ? variants : ['__NONE__'] } }
      }
    }

    // Fetch prescriptions for prescription billing queue (isolated per user)
    let prescriptions = await prisma.prescription.findMany({
      where: rxWhere,
      include: { items: true },
      orderBy: { created_at: 'desc' },
      take: 200
    })

    if (statusFilter === 'UNPAID') {
      prescriptions = prescriptions.filter(p => {
        const remainingBal = Math.max(0, (p.total_amount || 0) - (p.paid_amount || 0))
        return remainingBal > 0 || (p.payment_status !== 'Paid' && p.status !== 'Completed')
      })
    } else if (statusFilter === 'PAID') {
      prescriptions = prescriptions.filter(p => {
        const remainingBal = Math.max(0, (p.total_amount || 0) - (p.paid_amount || 0))
        return remainingBal <= 0 && (p.payment_status === 'Paid' || p.reception_verified)
      })
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      prescriptions = prescriptions.filter(p =>
        (p.patient_name || '').toLowerCase().includes(q) ||
        (p.patient_id || '').toLowerCase().includes(q) ||
        (p.medication || '').toLowerCase().includes(q) ||
        (p.prescription_id || '').toLowerCase().includes(q) ||
        (p.doctor_name || '').toLowerCase().includes(q)
      )
    }

    const fromDate = searchParams.get('from') || searchParams.get('fromDate')
    const toDate = searchParams.get('to') || searchParams.get('toDate')
    const paymentMethodFilter = searchParams.get('payment_method') || searchParams.get('method')
    const customerFilter = searchParams.get('customer') || searchParams.get('patient')
    const invoiceFilter = searchParams.get('invoice_no') || searchParams.get('invoice')
    const transactionFilter = searchParams.get('transaction_id') || searchParams.get('transaction_no')
    const doctorFilter = searchParams.get('doctor')
    const pharmacistFilter = searchParams.get('pharmacist')
    const limit = parseInt(searchParams.get('limit') || '1000', 10)

    // Fetch pharmacy payments scoped to current user workspace
    const paymentWhere: any = {
      department: 'Pharmacy',
      ...(userPaymentScope ? { AND: [userPaymentScope] } : {})
    }

    if (fromDate || toDate) {
      paymentWhere.created_at = {}
      if (fromDate) {
        paymentWhere.created_at.gte = new Date(fromDate + (fromDate.includes('T') ? '' : 'T00:00:00.000Z'))
      }
      if (toDate) {
        paymentWhere.created_at.lte = new Date(toDate + (toDate.includes('T') ? '' : 'T23:59:59.999Z'))
      }
    }

    const rawPayments = await prisma.payment.findMany({
      where: paymentWhere,
      orderBy: { created_at: 'desc' },
      take: limit
    })

    let allPayments = rawPayments.map(p => {
      let meta: any = {}
      try {
        if (p.items_json) {
          const parsed = JSON.parse(p.items_json)
          meta = Array.isArray(parsed) ? { items: parsed } : parsed
        }
      } catch (e) {
        meta = {}
      }

      let source = 'OTC Sale'
      let transactionType = 'Direct OTC Sale'
      if (p.service_type === 'PRESCRIPTION_BILLING') {
        source = 'Prescription Payment'
        transactionType = 'Prescription Dispensing'
      } else if (p.service_type === 'PHARMACY_DEBT') {
        source = 'Debt Payment'
        transactionType = 'Debt Installment Repayment'
      } else if (meta.customer_type === 'REGISTERED') {
        source = 'Registered Customer Sale'
        transactionType = 'Patient Account Sale'
      } else {
        source = 'OTC Walk-in Sale'
        transactionType = 'Direct OTC Sale'
      }

      const isPending = (p.status || '').toLowerCase() === 'pending'
      const approvedBy = isPending ? null : (p.received_by_name || meta.approved_by || meta.pharmacist || meta.cashier || 'Staff Pharmacist')
      const pDate = isPending ? null : new Date(p.created_at)
      const paymentDate = pDate ? pDate.toISOString().split('T')[0] : null
      const paymentTime = pDate ? pDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : null

      const totalAmt = Number(p.amount || 0)
      const paidAmt = isPending ? 0 : Number(meta.paid_amount !== undefined ? meta.paid_amount : (p.subtotal || p.amount))
      const remainingBal = Number(meta.outstanding_balance !== undefined ? meta.outstanding_balance : (meta.remaining_balance !== undefined ? meta.remaining_balance : Math.max(0, Number((totalAmt - paidAmt).toFixed(2)))))
      const discountAmt = Number(meta.discount || 0)
      const taxAmt = Number(meta.tax || 0)
      const rxId = meta.prescription_id || meta.prescriptionId || (p as any).reference_id || (p.invoice_no?.startsWith('RX-') ? p.invoice_no : 'N/A')

      return {
        id: p.id,
        transaction_id: `TXN-${String(p.id).padStart(6, '0')}`,
        invoice: p.invoice_no || `INV-${p.id}`,
        invoice_no: p.invoice_no || `INV-${p.id}`,
        rx_id: rxId,
        patient_name: p.patient_name || 'Walk-in Customer',
        patient_id: p.patient_id || 'N/A',
        customer_name: p.patient_name || 'Walk-in Customer',
        customer_id: p.patient_id || 'N/A',
        doctor_name: meta.doctor_name || p.doctor_name || 'Dr. Medical Staff',
        pharmacist: approvedBy,
        approved_by: approvedBy,
        amount: totalAmt,
        paid_amount: paidAmt,
        amount_paid: paidAmt,
        outstanding_balance: remainingBal,
        remaining_balance: remainingBal,
        discount: discountAmt,
        tax: taxAmt,
        total: totalAmt,
        payment_method: p.payment_method || 'Cash',
        transaction_type: transactionType,
        cashier: approvedBy,
        date: isPending ? null : p.created_at,
        created_at: p.created_at,
        payment_date: paymentDate,
        payment_time: paymentTime,
        status: p.status || 'Paid',
        source: source,
        service_type: p.service_type,
        services_summary: p.services_summary || 'Pharmacy Services & Medication',
        items: meta.items || [],
        receipt_no: p.receipt_no || p.invoice_no || `REC-${p.id}`
      }
    })

    if (sourceFilter && sourceFilter !== 'ALL') {
      allPayments = allPayments.filter(p => p.service_type === sourceFilter || p.source.toLowerCase().includes(sourceFilter.toLowerCase()))
    }
    if (paymentMethodFilter && paymentMethodFilter !== 'ALL') {
      allPayments = allPayments.filter(p => (p.payment_method || '').toLowerCase() === paymentMethodFilter.toLowerCase())
    }
    if (customerFilter) {
      const q = customerFilter.toLowerCase()
      allPayments = allPayments.filter(p => (p.customer_name || '').toLowerCase().includes(q) || (p.customer_id || '').toLowerCase().includes(q))
    }
    if (invoiceFilter) {
      const q = invoiceFilter.toLowerCase()
      allPayments = allPayments.filter(p => (p.invoice_no || '').toLowerCase().includes(q))
    }
    if (transactionFilter) {
      const q = transactionFilter.toLowerCase()
      allPayments = allPayments.filter(p => (p.transaction_id || '').toLowerCase().includes(q) || String(p.id).includes(q))
    }
    if (doctorFilter) {
      const q = doctorFilter.toLowerCase()
      allPayments = allPayments.filter(p => (p.doctor_name || '').toLowerCase().includes(q))
    }
    if (pharmacistFilter) {
      const q = pharmacistFilter.toLowerCase()
      allPayments = allPayments.filter(p => (p.pharmacist || '').toLowerCase().includes(q) || (p.cashier || '').toLowerCase().includes(q))
    }
    if (statusFilter && statusFilter !== 'ALL') {
      if (statusFilter === 'UNPAID') {
        allPayments = allPayments.filter(p => (p.status || '').toLowerCase() === 'pending' || (p.status || '').toLowerCase() === 'partial' || (p.status || '').toLowerCase() === 'partially paid' || Number(p.remaining_balance || 0) > 0)
      } else if (statusFilter === 'PAID') {
        allPayments = allPayments.filter(p => (p.status || '').toLowerCase() === 'paid' && Number(p.remaining_balance || 0) <= 0)
      } else {
        allPayments = allPayments.filter(p => (p.status || '').toLowerCase() === statusFilter.toLowerCase())
      }
    }

    const totalCollected = Number(
      allPayments
        .filter(p => {
          const st = String(p.status || '').toLowerCase()
          const svc = String(p.service_type || '').toUpperCase()
          if (svc === 'PHARMACY_DEBT') return false
          return ['paid', 'completed', 'partial', 'partially paid'].includes(st) && Number(p.amount || 0) > 0
        })
        .reduce((sum, p) => sum + Number(p.amount || 0), 0)
        .toFixed(2)
    )

    return NextResponse.json({
      success: true,
      data: prescriptions,
      prescriptions,
      payments: allPayments,
      summary: {
        total_prescriptions: prescriptions.length,
        unpaid_count: prescriptions.filter(p => p.payment_status !== 'Paid' && !p.reception_verified).length,
        paid_count: prescriptions.filter(p => p.payment_status === 'Paid' || p.reception_verified).length,
        total_payments_count: allPayments.length,
        total_collected: totalCollected
      }
    })
  } catch (error: any) {
    console.error('Error fetching pharmacy payments:', error)
    return NextResponse.json({ error: 'Failed to fetch pharmacy payments', detail: error.message }, { status: 500 })
  }
}

// POST /api/v1/pharmacy/payments - Prescription Payment Approval Workflow:
// Collects payment, creates Payment Ledger entry, and moves prescription to 'Active Medication' ready for dispensing.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      prescription_ids,
      prescription_id,
      patient_name,
      patient_id,
      doctor_name = 'Hospital Physician',
      pharmacist_name = 'Staff Pharmacist',
      total_amount,
      amount,
      paid_amount,
      payment_method = 'Cash',
      reference_no,
      items = [],
      notes = ''
    } = body

    const rxIds = prescription_ids || (prescription_id ? [prescription_id] : [])
    if (!rxIds || !Array.isArray(rxIds) || rxIds.length === 0) {
      return NextResponse.json({ error: 'At least one prescription ID is required for approval and payment' }, { status: 400 })
    }

    const currentUser = await getCurrentUser(request).catch(() => null)
    if (!currentUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }
    forbidAdminMutation(currentUser)
    if (getNormalizedRole(currentUser) !== 'PHARMACIST') {
      return NextResponse.json(
        {
          code: 'ROLE_SEPARATION_VIOLATION',
          error: 'Only Pharmacy staff can collect prescription medication payments.',
          detail: 'Only Pharmacy staff can collect prescription medication payments.'
        },
        { status: 403 }
      )
    }

    // Payment amount for this transaction
    const currentPaymentAmount = Number(paid_amount !== undefined ? paid_amount : (amount !== undefined ? amount : (total_amount || 0)))
    if (isNaN(currentPaymentAmount) || currentPaymentAmount < 0) {
      return NextResponse.json({ error: 'Payment amount must be a valid non-negative number' }, { status: 400 })
    }
    const invoiceNo = `INV-RX-${Date.now().toString().slice(-6)}`
    const pharmacist = currentUser.full_name || currentUser.email || 'Pharmacy Staff'
    const pharmacistRole = 'PHARMACIST'

    const numericRxIds = rxIds.map((id: any) => Number(id)).filter((n: number) => !isNaN(n) && n > 0)
    const stringRxIds = rxIds.map((id: any) => String(id).trim()).filter((s: string) => s.length > 0)
    if (numericRxIds.length === 0 && stringRxIds.length === 0) {
      return NextResponse.json({ error: 'Valid prescription ID(s) required' }, { status: 400 })
    }

    const rxLockKey = `rx_pay_${[...stringRxIds].sort().join('_').slice(0, 48)}`

    // 2. Atomic execution under MySQL advisory lock: Prevent concurrent double-charges
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(`SELECT GET_LOCK(?, 5)`, rxLockKey).catch(() => {})
      try {
        const whereOr: any[] = []
        if (numericRxIds.length > 0) whereOr.push({ id: { in: numericRxIds } })
        if (stringRxIds.length > 0) whereOr.push({ prescription_id: { in: stringRxIds } })

        const prescriptionsToApprove = await tx.prescription.findMany({
          where: { OR: whereOr },
          include: { items: true }
        })

        if (prescriptionsToApprove.length === 0) {
          return { errorStatus: 404, errorCode: 'NOT_FOUND', errorMessage: 'No matching prescriptions found' }
        }

        // Pre-validate every prescription for External Pharmacy, Already Paid, Prepaid Credit, and Overpayment
        let totalPrevRemaining = 0
        let totalPrevPaid = 0
        let totalCumulativeDispensedValueAfter = 0
        let totalRequestedDispenseQty = 0
        for (const rx of prescriptionsToApprove) {
          const rxDispUpper = String(rx.dispense_status || '').toUpperCase()
          const rxStatUpper = String(rx.status || '').toUpperCase()
          if (rxDispUpper === 'EXTERNAL_PHARMACY' || rxStatUpper === 'EXTERNAL PHARMACY') {
            return {
              errorStatus: 409,
              errorCode: 'EXTERNAL_PHARMACY',
              errorMessage: `Prescription ${rx.prescription_id || rx.id} is marked External Pharmacy and cannot be billed here.`
            }
          }

          let rxItemsTotal = 0
          if (rx.items && rx.items.length > 0) {
            rxItemsTotal = rx.items.reduce((s, it) => {
              const inputItem = items?.find((i: any) =>
                i.id === it.id ||
                (i.medication && i.medication.toLowerCase().trim() === it.medicine_name.toLowerCase().trim())
              )
              const uPrice = Number(inputItem?.unit_price) > 0 ? Number(inputItem.unit_price) : (Number(it.unit_price) > 0 ? Number(it.unit_price) : 0.50)
              const reqQty = inputItem && inputItem.quantity !== undefined ? Math.max(0, Number(inputItem.quantity) || 0) : 0
              const prevDisp = Number(it.dispensed_quantity) || 0
              const cappedReq = Math.min(Math.max(0, it.quantity - prevDisp), reqQty)
              totalRequestedDispenseQty += cappedReq
              totalCumulativeDispensedValueAfter += (prevDisp + cappedReq) * uPrice
              return s + (Number(it.quantity) * uPrice)
            }, 0)
          }
          const passedTotal = Number(total_amount) > 0 && prescriptionsToApprove.length === 1 ? Number(total_amount) : 0
          const dbTotal = Number(rx.total_amount) || 0
          let rxCalcTotal = passedTotal > 0 ? passedTotal : (rxItemsTotal > 0 ? rxItemsTotal : dbTotal)
          if (dbTotal > rxCalcTotal) rxCalcTotal = dbTotal
          rxCalcTotal = Number(rxCalcTotal.toFixed(2))

          const prevPaidCheck = Number(rx.paid_amount) || 0
          totalPrevPaid = Number((totalPrevPaid + prevPaidCheck).toFixed(2))
          const isAlreadyPaidCheck = (rx.payment_status || '').trim().toUpperCase() === 'PAID'
          const prevRemainingCheck = isAlreadyPaidCheck && prevPaidCheck >= rxCalcTotal - 0.01
            ? 0
            : Math.max(0, Number((rxCalcTotal - prevPaidCheck).toFixed(2)))
          totalPrevRemaining = Number((totalPrevRemaining + prevRemainingCheck).toFixed(2))
        }

        // Allow $0.00 dispensing ONLY if already fully paid OR existing prepaid credit already covers the units being dispensed today
        const prepaidCoversToday = totalRequestedDispenseQty > 0 && (totalPrevPaid + 0.01 >= Number(totalCumulativeDispensedValueAfter.toFixed(2)))
        if (currentPaymentAmount <= 0 && totalPrevRemaining > 0.005 && !prepaidCoversToday) {
          return {
            errorStatus: 400,
            errorCode: 'PAYMENT_REQUIRED',
            errorMessage: `Payment amount greater than $0.00 is required (remaining balance: $${totalPrevRemaining.toFixed(2)}). Cannot dispense unpaid units for $0.00.`
          }
        }
        if (currentPaymentAmount > 0 && totalPrevRemaining <= 0.005) {
          return {
            errorStatus: 409,
            errorCode: 'ALREADY_PAID',
            errorMessage: 'This prescription is already fully paid. Charging the patient a second time is blocked.'
          }
        }
        if (currentPaymentAmount > totalPrevRemaining + 0.02) {
          return {
            errorStatus: 400,
            errorCode: 'OVERPAYMENT_BLOCKED',
            errorMessage: `Payment amount ($${currentPaymentAmount.toFixed(2)}) exceeds the remaining prescription balance ($${totalPrevRemaining.toFixed(2)}).`
          }
        }

        const itemsList = []
        let grandTotalAmount = 0
        let grandPaidTotal = 0
        let grandRemainingBalance = 0
        let grandRemainingQty = 0
        let grandNewlyDispensed = 0

        let unallocatedPayment = currentPaymentAmount

        for (const rx of prescriptionsToApprove) {
        // Calculate true inventory total amount from passed total_amount (single-rx) or child items
        let rxTotalAmount = Number(total_amount) > 0 && prescriptionsToApprove.length === 1 ? Number(total_amount) : 0
        if (rxTotalAmount <= 0 && rx.items && rx.items.length > 0) {
          rxTotalAmount = rx.items.reduce((s, it) => {
            const inputItem = items?.find((i: any) => i.id === it.id)
            const uPrice = Number(inputItem?.unit_price) > 0 ? Number(inputItem.unit_price) : (Number(it.unit_price) > 0 ? Number(it.unit_price) : 0.50)
            return s + (Number(it.quantity) * uPrice)
          }, 0)
        }
        const dbTotalLoop = Number(rx.total_amount) || 0
        if (dbTotalLoop > rxTotalAmount) {
          rxTotalAmount = dbTotalLoop
        }
        rxTotalAmount = Number(rxTotalAmount.toFixed(2))

        const prevPaid = Number(rx.paid_amount) || 0
        const prevRem = Math.max(0, Number((rxTotalAmount - prevPaid).toFixed(2)))
        const allocatedForThisRx = prescriptionsToApprove.length === 1
          ? unallocatedPayment
          : Number(Math.min(unallocatedPayment, prevRem).toFixed(2))
        unallocatedPayment = Math.max(0, Number((unallocatedPayment - allocatedForThisRx).toFixed(2)))

        const isPrePaidRx = Boolean((rx.payment_status || '').toUpperCase() === 'PAID' && prevPaid >= rxTotalAmount - 0.01)
        const newPaidTotal = (isPrePaidRx && allocatedForThisRx === 0)
          ? (prevPaid > 0 ? prevPaid : rxTotalAmount)
          : Number((prevPaid + allocatedForThisRx).toFixed(2))
        const newRemainingBalance = Math.max(0, Number((rxTotalAmount - newPaidTotal).toFixed(2)))
        grandTotalAmount += rxTotalAmount
        grandPaidTotal += newPaidTotal
        grandRemainingBalance = Number((grandRemainingBalance + newRemainingBalance).toFixed(2))

        let existingMeta: any = {}
        try {
          if (rx.notes && (rx.notes.startsWith('{') || rx.notes.startsWith('['))) {
            existingMeta = JSON.parse(rx.notes)
          }
        } catch (e) {
          existingMeta = {}
        }

        const totalPrescriptionQty = (rx.items && rx.items.length > 0)
          ? rx.items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0)
          : (rx.quantity || (existingMeta.total_quantity !== undefined ? Number(existingMeta.total_quantity) : 1))
        const prevDispensedTotal = (rx.items && rx.items.length > 0)
          ? rx.items.reduce((sum, it) => sum + (Number(it.dispensed_quantity) || 0), 0)
          : (Number(rx.dispensed_quantity) || (existingMeta.dispensed_quantity !== undefined ? Number(existingMeta.dispensed_quantity) : 0))
        const existingHistory = Array.isArray(existingMeta.dispensing_history) ? existingMeta.dispensing_history : []

        let rxNewlyDispensedQty = 0

        // Process child items and inventory deduction
        if (rx.items && rx.items.length > 0) {
          for (const item of rx.items) {
            // Find if frontend specified quantity for this item
            const matchingInput = items.find((it: any) => 
              it.id === item.id || 
              (it.medication && it.medication.toLowerCase().trim() === item.medicine_name.toLowerCase().trim()) ||
              (it.name && it.name.toLowerCase().trim() === item.medicine_name.toLowerCase().trim())
            )

            let itemDispenseQty = 0
            if (matchingInput && matchingInput.quantity !== undefined) {
              itemDispenseQty = Number(matchingInput.quantity) || 0
            } else if (rx.items.length === 1) {
              // Single item: calculate affordable quantity from payment amount
              const uPrice = Number(item.unit_price) || 0.50
              itemDispenseQty = Math.floor(currentPaymentAmount / uPrice)
            }

            const currentItemDispensed = Number(item.dispensed_quantity) || 0
            const currentItemRemaining = Math.max(0, item.quantity - currentItemDispensed)
            // Cap at remaining quantity for this item
            itemDispenseQty = Math.min(currentItemRemaining, Math.max(0, itemDispenseQty))

            const updatedItemDispensed = currentItemDispensed + itemDispenseQty
            const isItemComplete = updatedItemDispensed >= item.quantity

            // Update PrescriptionItem
            await tx.prescriptionItem.update({
              where: { id: item.id },
              data: {
                dispensed_quantity: updatedItemDispensed,
                dispense_status: isItemComplete ? 'DISPENSED' : (updatedItemDispensed > 0 ? 'PARTIALLY_DISPENSED' : 'PENDING'),
                dispensed_at: itemDispenseQty > 0 ? new Date() : item.dispensed_at,
                dispensed_by: itemDispenseQty > 0 ? pharmacist : item.dispensed_by
              }
            })

            // Deduct inventory strictly by itemDispenseQty (ONLY what is actually dispensed today!)
            if (itemDispenseQty > 0) {
              const targetName = item.medicine_name.trim()
              const med = await tx.medicine.findFirst({
                where: {
                  OR: [
                    { name: targetName },
                    { generic_name: targetName },
                    { name: { contains: targetName } }
                  ]
                }
              })

              if (med) {
                const prevStock = Number(med.quantity) || 0
                const actualDeduct = Math.min(prevStock, itemDispenseQty)
                const remainingStock = Math.max(0, prevStock - actualDeduct)
                await tx.medicine.update({
                  where: { id: med.id },
                  data: {
                    quantity: remainingStock,
                    status: remainingStock <= 0 ? 'Out of Stock' : (remainingStock <= med.min_threshold ? 'Low Stock' : 'In Stock')
                  }
                })

                // Deduct from FEFO active batch
                const todayStr = new Date().toISOString().split('T')[0]
                const batch = await tx.medicineBatch.findFirst({
                  where: {
                    medicine_name: med.name,
                    quantity: { gt: 0 },
                    expiry_date: { gt: todayStr },
                    status: { not: 'Expired' }
                  },
                  orderBy: { expiry_date: 'asc' }
                })
                if (batch) {
                  const dec = Math.min(batch.quantity, actualDeduct)
                  await tx.medicineBatch.update({
                    where: { id: batch.id },
                    data: {
                      quantity: Math.max(0, batch.quantity - dec),
                      status: batch.quantity - dec <= 0 ? 'Depleted' : batch.status
                    }
                  })
                }

                // Log DispensingRecord & InventoryTransaction so Pharmacy Reports stay accurate
                const uniqueSuffix = `${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`
                const batchNoUsed = batch?.batch_number || med.batch_no || `BAT-${new Date().getFullYear()}`
                await tx.dispensingRecord.create({
                  data: {
                    dispense_id: `DSP-${uniqueSuffix}`,
                    prescription_id: rx.prescription_id || String(rx.id),
                    patient_id: rx.patient_id,
                    patient_name: rx.patient_name,
                    doctor_name: rx.doctor_name || 'Attending Physician',
                    medicine_name: med.name,
                    dosage: item.dose || rx.dosage || `${item.strength || ''} ${item.dosage_form || ''}`.trim() || null,
                    batch_number: batchNoUsed,
                    quantity: itemDispenseQty,
                    pharmacist_name: pharmacist,
                    reception_staff: rx.reception_staff || pharmacist,
                    status: isItemComplete ? 'Completed' : 'Partially Dispensed'
                  }
                }).catch(() => {})

                await tx.inventoryTransaction.create({
                  data: {
                    transaction_id: `TXN-DSP-${uniqueSuffix}`,
                    medicine_id: med.id,
                    medicine_name: med.name,
                    batch_id: batch?.batch_id || null,
                    batch_number: batchNoUsed,
                    transaction_type: 'DISPENSE',
                    quantity: actualDeduct,
                    previous_stock: prevStock,
                    remaining_stock: remainingStock,
                    reference_id: rx.prescription_id || invoiceNo,
                    user_name: pharmacist,
                    notes: `Dispensed ${itemDispenseQty} units for ${rx.patient_name} (${rx.prescription_id || `RX-${rx.id}`}) via ${payment_method || 'Cash'}`
                  }
                }).catch(() => {})
              }
            }

            rxNewlyDispensedQty += itemDispenseQty
            itemsList.push({
              id: item.id,
              medication: item.medicine_name,
              strength: item.strength || '',
              dosage_form: item.dosage_form,
              unit_price: item.unit_price,
              quantity_dispensed: itemDispenseQty,
              total_dispensed: updatedItemDispensed,
              remaining_quantity: Math.max(0, item.quantity - updatedItemDispensed),
              subtotal: Number((itemDispenseQty * item.unit_price).toFixed(2))
            })
          }
        } else {
          // Legacy prescription without child items table
          let singleDispenseQty = items[0]?.quantity !== undefined 
            ? Number(items[0].quantity) 
            : Math.floor(currentPaymentAmount / ((rx.total_amount || 25) / totalPrescriptionQty))
          
          singleDispenseQty = Math.min(Math.max(0, totalPrescriptionQty - prevDispensedTotal), Math.max(0, singleDispenseQty))
          rxNewlyDispensedQty = singleDispenseQty

          // Deduct from inventory
          if (singleDispenseQty > 0 && rx.medication) {
            const med = await tx.medicine.findFirst({
              where: {
                OR: [
                  { name: rx.medication.trim() },
                  { generic_name: rx.medication.trim() },
                  { name: { contains: rx.medication.trim() } }
                ]
              }
            })
            if (med) {
              await tx.medicine.update({
                where: { id: med.id },
                data: { quantity: { decrement: singleDispenseQty } }
              })
            }
          }

          itemsList.push({
            medication: rx.medication,
            quantity_dispensed: singleDispenseQty,
            subtotal: currentPaymentAmount
          })
        }

        grandNewlyDispensed += rxNewlyDispensedQty
        const newDispensedTotal = prevDispensedTotal + rxNewlyDispensedQty
        const newRemainingQty = Math.max(0, totalPrescriptionQty - newDispensedTotal)
        grandRemainingQty = newRemainingQty

        // Status determinations
        const isAllDispensed = totalPrescriptionQty > 0 && newRemainingQty === 0 && newDispensedTotal >= totalPrescriptionQty
        const isFullyPaid = newRemainingBalance <= 0
        const isFullyComplete = isAllDispensed
        const isPartiallyPaid = newRemainingBalance > 0 && newPaidTotal > 0
        const isPartiallyDispensed = newDispensedTotal > 0 && newRemainingQty > 0

        let finalStatus = 'Pending Payment'
        let finalPaymentStatus = 'Pending Payment'
        let finalDispenseStatus = 'PENDING'

        // Payment status
        if (isFullyPaid) {
          finalPaymentStatus = 'Paid'
        } else if (isPartiallyPaid) {
          finalPaymentStatus = 'Partially Paid'
        } else {
          finalPaymentStatus = 'Pending Payment'
        }

        // Dispense status & Overall status
        if (isAllDispensed) {
          finalStatus = 'Completed'
          finalDispenseStatus = 'COMPLETED'
        } else if (isPartiallyDispensed) {
          finalStatus = 'Partially Dispensed'
          finalDispenseStatus = 'PARTIALLY_DISPENSED'
        } else {
          finalDispenseStatus = 'PENDING'
          if (isFullyPaid) {
            finalStatus = 'Active Medication'
          } else if (isPartiallyPaid) {
            finalStatus = 'Partially Paid'
          } else {
            finalStatus = 'Pending Payment'
          }
        }

        // Add comprehensive section 10 audit log entry
        const visitNumber = existingHistory.length + 1
        const uPrice = itemsList[0]?.unit_price || Number((rxTotalAmount / (totalPrescriptionQty || 1)).toFixed(2))
        const historyEntry = {
          visit: visitNumber,
          date: new Date().toISOString(),
          payment_date: new Date().toISOString(),
          pharmacist: pharmacist,
          medicine: rx.medication || (itemsList[0]?.medication) || 'Prescribed Medicine',
          paid_amount: currentPaymentAmount,
          payment_amount: currentPaymentAmount,
          unit_price: uPrice,
          dispensed_today: rxNewlyDispensedQty,
          quantity: rxNewlyDispensedQty,
          already_dispensed: newDispensedTotal,
          remaining_quantity: newRemainingQty,
          remaining_balance: newRemainingBalance,
          payment_method: payment_method || 'Cash',
          reference_no: reference_no || invoiceNo,
          invoice_no: invoiceNo,
          notes: notes || `Payment #${visitNumber}: Paid $${currentPaymentAmount.toFixed(2)}, dispensed ${rxNewlyDispensedQty} units. Outstanding balance: $${newRemainingBalance.toFixed(2)}.`
        }
        const updatedHistory = [...existingHistory, historyEntry]

        const startDate = existingMeta.start_date || new Date().toISOString().split('T')[0]
        const expectedEnd = existingMeta.expected_completion_date || calculateExpectedCompletionDate(startDate, rx.duration || '7 Days')

        const metadata = {
          ...existingMeta,
          total_quantity: totalPrescriptionQty,
          dispensed_quantity: newDispensedTotal,
          remaining_quantity: newRemainingQty,
          paid_amount: newPaidTotal,
          remaining_balance: newRemainingBalance,
          start_date: startDate,
          expected_completion_date: expectedEnd,
          dispensing_history: updatedHistory,
          last_payment_at: new Date().toISOString(),
          payment_invoice: invoiceNo,
          approved_by: pharmacist,
          completion_date: isFullyComplete ? new Date().toISOString() : null
        }

        // Update Prescription record
        await tx.prescription.update({
          where: { id: rx.id },
          data: {
            total_amount: rxTotalAmount,
            paid_amount: newPaidTotal,
            dispensed_quantity: newDispensedTotal,
            payment_status: finalPaymentStatus,
            dispense_status: finalDispenseStatus,
            status: finalStatus,
            reception_verified: isFullyPaid,
            reception_stamped: isFullyPaid && isFullyComplete,
            reception_staff: pharmacist,
            reception_verified_at: new Date(),
            dispensed_by: rxNewlyDispensedQty > 0 ? pharmacist : rx.dispensed_by,
            dispensed_at: rxNewlyDispensedQty > 0 ? new Date() : rx.dispensed_at,
            notes: JSON.stringify(metadata)
          }
        })
      }

      // Create official Payment Record in Pharmacy Ledger
      const resolvedRxIds = prescriptionsToApprove.map(p => p.id)
      const isPaidInFull = grandRemainingBalance <= 0
      const paymentMeta = {
        prescription_ids: resolvedRxIds,
        cashier: pharmacist,
        customer_type: 'PRESCRIPTION_PATIENT',
        payment_amount: currentPaymentAmount,
        remaining_balance: grandRemainingBalance,
        dispensed_quantity: grandNewlyDispensed,
        remaining_quantity: grandRemainingQty,
        items: itemsList,
        notes: notes || `Prescription payment #${Date.now().toString().slice(-4)} approved by ${pharmacist}. Paid: $${currentPaymentAmount.toFixed(2)}, Remaining Balance: $${grandRemainingBalance.toFixed(2)}.`
      }

      // Settle any existing Pending payment created for these prescriptions to prevent duplicates
      const existingPendingPayment = await tx.payment.findFirst({
        where: {
          department: 'Pharmacy',
          service_type: 'PRESCRIPTION_BILLING',
          related_id: { in: resolvedRxIds.map(String) },
          status: 'Pending'
        }
      })

      let payment: any = null
      if (currentPaymentAmount > 0) {
        if (existingPendingPayment) {
          payment = await tx.payment.update({
            where: { id: existingPendingPayment.id },
            data: {
              patient_name: patient_name || prescriptionsToApprove[0].patient_name || existingPendingPayment.patient_name,
              patient_id: patient_id || prescriptionsToApprove[0].patient_id || existingPendingPayment.patient_id,
              doctor_name: doctor_name || prescriptionsToApprove[0].doctor_name || existingPendingPayment.doctor_name,
              invoice_no: invoiceNo,
              services_summary: prescriptionsToApprove.map(p => `${p.medication} (x${p.quantity || 1})`).join(', ').slice(0, 490),
              items_json: JSON.stringify(paymentMeta),
              amount: currentPaymentAmount,
              subtotal: currentPaymentAmount,
              discount: 0,
              tax: 0,
              payment_method: payment_method || 'Cash',
              status: 'Paid',
              receipt_no: invoiceNo,
              created_by_id: currentUser.id,
              received_by_name: pharmacist,
              received_by_role: pharmacistRole,
              received_by_id: currentUser.id
            }
          })
        } else {
          payment = await tx.payment.create({
            data: {
              patient_name: patient_name || prescriptionsToApprove[0].patient_name || 'Hospital Patient',
              patient_id: patient_id || prescriptionsToApprove[0].patient_id || 'PAT-000',
              doctor_name: doctor_name || prescriptionsToApprove[0].doctor_name || 'Hospital Doctor',
              department: 'Pharmacy',
              invoice_no: invoiceNo,
              service_type: 'PRESCRIPTION_BILLING',
              related_id: String(resolvedRxIds[0]),
              services_summary: prescriptionsToApprove.map(p => `${p.medication} (x${p.quantity || 1})`).join(', ').slice(0, 490),
              items_json: JSON.stringify(paymentMeta),
              amount: currentPaymentAmount,
              subtotal: currentPaymentAmount,
              discount: 0,
              tax: 0,
              payment_method: payment_method || 'Cash',
              status: 'Paid',
              receipt_no: invoiceNo,
              created_by_id: currentUser.id,
              received_by_name: pharmacist,
              received_by_role: pharmacistRole,
              received_by_id: currentUser.id
            }
          })
        }

        // Clean up any other duplicate pending payments for these prescription IDs
        await tx.payment.deleteMany({
          where: {
            id: { not: payment.id },
            department: 'Pharmacy',
            related_id: { in: rxIds.map(String) },
            status: 'Pending'
          }
        }).catch(() => {})

        // Sync FinanceTransaction so Admin Finance Ledger is 100% database-backed
        await tx.financeTransaction.create({
          data: {
            transaction_no: `TXN-RX-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`,
            patient_id: payment.patient_id || null,
            patient_name: payment.patient_name || 'Hospital Patient',
            type: 'PAYMENT_RECEIVED',
            action_performed: `Pharmacy Prescription Payment ($${currentPaymentAmount.toFixed(2)})`,
            reference_no: invoiceNo,
            debit: currentPaymentAmount,
            credit: 0,
            net_amount: currentPaymentAmount,
            payment_method: payment_method || 'Cash',
            staff_name: pharmacist,
            staff_role: pharmacistRole,
            department: 'Pharmacy',
            notes: `${(payment.services_summary || 'Prescription Medication').slice(0, 240)} [${invoiceNo}]`
          }
        }).catch(() => {})
      } else {
        // $0 dispense-only completion on an already-paid prescription: reuse existing paid payment record
        payment = await tx.payment.findFirst({
          where: {
            department: 'Pharmacy',
            related_id: { in: rxIds.map(String) },
            NOT: { is_void: true }
          },
          orderBy: { id: 'desc' }
        }) || {
          id: 0,
          patient_name: prescriptionsToApprove[0].patient_name,
          patient_id: prescriptionsToApprove[0].patient_id,
          payment_method: payment_method || 'Cash',
          status: 'Paid',
          receipt_no: invoiceNo,
          created_at: new Date()
        }
      }

      return {
        errorStatus: null,
        payment,
        invoiceNo: payment.invoice_no || invoiceNo,
        remainingBalance: grandRemainingBalance,
        remainingQuantity: grandRemainingQty,
        dispensedQuantity: grandNewlyDispensed,
        isPaidInFull
      }
      } finally {
        await tx.$queryRawUnsafe(`SELECT RELEASE_LOCK(?)`, rxLockKey).catch(() => {})
      }
    })

    if (result.errorStatus) {
      return NextResponse.json(
        { code: result.errorCode, error: result.errorMessage, detail: result.errorMessage },
        { status: result.errorStatus }
      )
    }

    return NextResponse.json({
      success: true,
      message: result.isPaidInFull 
        ? `✓ Payment of $${currentPaymentAmount.toFixed(2)} completed! Prescription is fully settled and dispensed.` 
        : `✓ Partial payment of $${currentPaymentAmount.toFixed(2)} recorded! Dispensed ${result.dispensedQuantity} units. Remaining balance: $${result.remainingBalance.toFixed(2)}.`,
      data: {
        id: result.payment.id,
        invoice_no: result.invoiceNo,
        patient_name: result.payment.patient_name,
        patient_id: result.payment.patient_id,
        amount: currentPaymentAmount,
        paid_amount: currentPaymentAmount,
        remaining_balance: result.remainingBalance,
        remaining_quantity: result.remainingQuantity,
        dispensed_quantity: result.dispensedQuantity,
        payment_method: result.payment.payment_method,
        status: result.payment.status,
        receipt_no: result.payment.receipt_no,
        created_at: result.payment.created_at
      },
      payment: result.payment
    })
  } catch (error: any) {
    if (error instanceof Response) return error
    console.error('Error approving prescription payment:', error)
    return NextResponse.json({ error: 'Failed to approve prescription payment', detail: error.message }, { status: 500 })
  }
}
