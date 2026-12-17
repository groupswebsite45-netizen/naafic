export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateQuantity, validateAmount } from '@/lib/validation'
import { getCurrentUser, forbidAdminMutation } from '@/lib/auth'
import { getNormalizedRole } from '@/lib/userIsolation'

// GET /api/v1/pharmacy/sales - Retrieve sales history
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const searchQuery = searchParams.get('search') || ''
    const customerTypeFilter = searchParams.get('customer_type') // 'ALL', 'REGISTERED', 'WALK_IN'

    // Fetch payment transactions for Pharmacy where service_type is POS_SALE or Pharmacy department
    let sales = await prisma.payment.findMany({
      where: {
        department: 'Pharmacy',
        OR: [
          { service_type: 'POS_SALE' },
          { service_type: 'OTC_SALE' },
          { service_type: 'PRESCRIPTION_BILLING' }
        ]
      },
      orderBy: { created_at: 'desc' },
      take: 100
    })

    if (sales.length === 0) {
      sales = await prisma.payment.findMany({
        where: { department: 'Pharmacy' },
        orderBy: { created_at: 'desc' },
        take: 100
      })
    }

    let parsedSales = sales.map(s => {
      let meta: any = {}
      try {
        if (s.items_json) {
          const parsed = JSON.parse(s.items_json)
          meta = Array.isArray(parsed) ? { items: parsed } : parsed
        }
      } catch (e) {
        meta = {}
      }

      const isRegistered = Boolean(s.patient_id && s.patient_id !== 'OTC-GUEST' && s.patient_id !== 'WALK-IN' && s.patient_id !== 'CUST-WALKIN' && !s.patient_id.startsWith('OTC'))
      const customerType = meta.customer_type || (isRegistered ? 'REGISTERED' : 'WALK_IN')

      return {
        id: s.id,
        invoice_no: s.invoice_no || `INV-${s.id}`,
        created_at: s.created_at,
        sale_date: s.created_at,
        cashier: s.doctor_name || meta.cashier || 'Staff Pharmacist',
        customer_type: customerType,
        customer_name: s.patient_name || 'Walk-in Customer',
        customer_id: s.patient_id || 'WALK-IN',
        customer_phone: meta.customer_phone || meta.phone || 'N/A',
        customer_address: meta.customer_address || meta.address || 'N/A',
        customer_gender: meta.customer_gender || meta.gender || '',
        items: meta.items || [],
        services_summary: s.services_summary || 'Pharmacy POS Sale',
        subtotal: s.subtotal || s.amount,
        discount: s.discount || 0,
        tax: s.tax || 0,
        total: s.amount,
        amount: s.amount,
        payment_method: s.payment_method || 'Cash',
        payment_status: s.status || 'Paid',
        status: s.status || 'Paid',
        receipt_no: s.receipt_no || s.invoice_no,
        notes: meta.notes || ''
      }
    })

    if (customerTypeFilter && customerTypeFilter !== 'ALL') {
      parsedSales = parsedSales.filter(s => s.customer_type === customerTypeFilter)
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      parsedSales = parsedSales.filter(s =>
        (s.invoice_no || '').toLowerCase().includes(q) ||
        (s.customer_name || '').toLowerCase().includes(q) ||
        (s.customer_id || '').toLowerCase().includes(q) ||
        (s.customer_phone || '').toLowerCase().includes(q) ||
        (s.services_summary || '').toLowerCase().includes(q) ||
        (s.cashier || '').toLowerCase().includes(q)
      )
    }

    const totalRevenue = parsedSales.reduce((sum, s) => sum + (Number(s.amount) || 0), 0)
    const totalTransactions = parsedSales.length

    return NextResponse.json({
      success: true,
      data: parsedSales,
      sales: parsedSales,
      summary: {
        total_revenue: totalRevenue,
        total_transactions: totalTransactions,
        registered_sales_count: parsedSales.filter(s => s.customer_type === 'REGISTERED').length,
        walkin_sales_count: parsedSales.filter(s => s.customer_type === 'WALK_IN').length,
        average_basket: totalTransactions > 0 ? (totalRevenue / totalTransactions).toFixed(2) : 0
      }
    })
  } catch (error: any) {
    console.error('Error fetching pharmacy sales:', error)
    return NextResponse.json({ error: 'Failed to fetch sales history', detail: error.message }, { status: 500 })
  }
}

// POST /api/v1/pharmacy/sales - Process a complete sale with strict stock validation & deduction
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
          error: 'Only Pharmacy staff can process OTC / POS medicine sales.',
          detail: 'Only Pharmacy staff can process OTC / POS medicine sales.'
        },
        { status: 403 }
      )
    }

    const body = await request.json()
    const {
      customer_type = 'WALK_IN', // 'REGISTERED' or 'WALK_IN'
      patient_name,
      customer_name,
      patient_id,
      customer_phone,
      customer_address,
      customer_gender,
      cashier_name,
      pharmacist_name,
      items,
      subtotal,
      discount = 0,
      tax = 0,
      total_amount,
      paid_amount,
      is_debt = false,
      due_date,
      payment_method = 'Cash',
      payment_status = 'Paid',
      status = 'Paid',
      notes = ''
    } = body

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Cart is empty. At least one medicine item is required.' }, { status: 400 })
    }
    for (const item of items) {
      const qRes = validateQuantity(item.quantity, 'Item quantity')
      if (!qRes.valid) return NextResponse.json({ error: qRes.error }, { status: 400 })
      const uRes = validateAmount(item.unit_price ?? 0, 'Unit price', 0)
      if (!uRes.valid) return NextResponse.json({ error: uRes.error }, { status: 400 })
    }
    const discRes = validateAmount(discount ?? 0, 'Discount', 0)
    if (!discRes.valid) return NextResponse.json({ error: discRes.error }, { status: 400 })
    const taxRes = validateAmount(tax ?? 0, 'Tax', 0)
    if (!taxRes.valid) return NextResponse.json({ error: taxRes.error }, { status: 400 })

    const isRegistered = customer_type === 'REGISTERED' || Boolean(patient_id && patient_id !== 'WALK-IN' && patient_id !== 'OTC-GUEST' && patient_id !== 'CUST-WALKIN')
    const finalCustomerType = isRegistered ? 'REGISTERED' : 'WALK_IN'
    const buyerName = customer_name || patient_name || (isRegistered ? 'Registered Customer' : 'Walk-in Customer')
    const buyerId = isRegistered ? (patient_id || `CUST-${Date.now().toString().slice(-6)}`) : 'WALK-IN'
    const seller = currentUser.full_name || currentUser.email || cashier_name || pharmacist_name || 'Pharmacy Staff'
    const invoiceNo = `INV-POS-${Date.now().toString().slice(-6)}`
    const servicesSummaryCheck = items.map((i: any) => `${i.name || i.medicine_name} (x${i.quantity || 1})`).join(', ').slice(0, 490)
    const totalNumCheck = Number(total_amount !== undefined ? total_amount : (Number(subtotal || 0) - Number(discount || 0) + Number(tax || 0)))

    // Rapid double-click guard: prevent accidental duplicate POS checkout within 15 seconds
    const recentPosDuplicate = await prisma.payment.findFirst({
      where: {
        department: 'Pharmacy',
        service_type: 'POS_SALE',
        NOT: { is_void: true },
        patient_id: buyerId,
        patient_name: buyerName,
        services_summary: servicesSummaryCheck,
        amount: { gte: totalNumCheck - 0.01, lte: totalNumCheck + 0.01 },
        created_at: { gte: new Date(Date.now() - 15 * 1000) }
      },
      orderBy: { id: 'desc' }
    })
    if (recentPosDuplicate) {
      return NextResponse.json(
        {
          code: 'DUPLICATE_PAYMENT',
          error: `Duplicate sale blocked: an identical POS sale ($${totalNumCheck.toFixed(2)}) for ${buyerName} was already processed moments ago (${recentPosDuplicate.invoice_no}).`,
          detail: `Duplicate sale blocked: an identical POS sale ($${totalNumCheck.toFixed(2)}) for ${buyerName} was already processed moments ago (${recentPosDuplicate.invoice_no}).`
        },
        { status: 409 }
      )
    }

    // Step 1: Pre-validate ALL items stock before touching database (Prevent negative inventory)
    for (const item of items) {
      const qtyNeeded = Number(item.quantity) || 1
      const medId = item.id || item.medicine_id
      const medName = item.name || item.medicine_name

      let medicine = null
      if (medId) {
        medicine = await prisma.medicine.findUnique({ where: { id: Number(medId) } })
      }
      if (!medicine && medName) {
        medicine = await prisma.medicine.findFirst({
          where: {
            OR: [
              { name: medName },
              { normalized_key: medName.toLowerCase().replace(/[^a-z0-9]/g, '') }
            ]
          }
        })
      }

      if (!medicine) {
        return NextResponse.json({
          error: `Medicine '${medName || medId}' not found in pharmacy catalog.`
        }, { status: 404 })
      }

      const availableStock = medicine.quantity || 0
      if (availableStock < qtyNeeded) {
        return NextResponse.json({
          error: `🚫 INSUFFICIENT STOCK: Cannot sell ${qtyNeeded} unit(s) of '${medicine.name}'. Only ${availableStock} unit(s) available in inventory.`
        }, { status: 400 })
      }
    }

    // Step 2: Atomic Transaction for Stock Deduction, Inventory Logging, and Payment Creation
    const result = await prisma.$transaction(async (tx) => {
      // 1. Deduct Stock for each medicine
      for (const item of items) {
        const qtyToDeduct = Number(item.quantity) || 1
        const medId = item.id || item.medicine_id
        const medName = item.name || item.medicine_name

        let medicine = null
        if (medId) {
          medicine = await tx.medicine.findUnique({ where: { id: Number(medId) } })
        }
        if (!medicine && medName) {
          medicine = await tx.medicine.findFirst({
            where: {
              OR: [
                { name: medName },
                { normalized_key: medName.toLowerCase().replace(/[^a-z0-9]/g, '') }
              ]
            }
          })
        }

        if (medicine) {
          const currentQty = medicine.quantity || 0
          const newQty = Math.max(0, currentQty - qtyToDeduct)
          const newStatus = newQty === 0 ? 'Out of Stock' : (newQty <= (medicine.min_threshold || 20) ? 'Low Stock' : 'In Stock')

          await tx.medicine.update({
            where: { id: medicine.id },
            data: {
              quantity: newQty,
              status: newStatus
            }
          })

          // Deduct from specific batch if specified, or deduct from FEFO batch
          let batchUsed = null
          if (item.batch_number) {
            batchUsed = await tx.medicineBatch.findFirst({
              where: {
                batch_number: String(item.batch_number),
                medicine_name: medicine.name
              }
            })
          }
          if (!batchUsed) {
            const todayIso = new Date().toISOString().split('T')[0]
            batchUsed = await tx.medicineBatch.findFirst({
              where: {
                medicine_name: medicine.name,
                quantity: { gt: 0 },
                expiry_date: { gt: todayIso },
                status: { not: 'Expired' }
              },
              orderBy: { expiry_date: 'asc' }
            })
          }

          if (batchUsed) {
            const newBatchQty = Math.max(0, batchUsed.quantity - qtyToDeduct)
            await tx.medicineBatch.update({
              where: { id: batchUsed.id },
              data: {
                quantity: newBatchQty,
                status: newBatchQty <= 0 ? 'Depleted' : batchUsed.status
              }
            })
          }

          // Log Inventory Transaction (SALE)
          await tx.inventoryTransaction.create({
            data: {
              transaction_id: `TXN-POS-${Date.now()}-${medicine.id}`,
              medicine_id: medicine.id,
              medicine_name: medicine.name,
              batch_number: batchUsed?.batch_number || medicine.batch_no || 'POS-BATCH',
              transaction_type: 'SALE',
              quantity: qtyToDeduct,
              previous_stock: currentQty,
              remaining_stock: newQty,
              reference_id: invoiceNo,
              user_name: seller,
              notes: `POS Direct Sale to ${buyerName} (${finalCustomerType})`
            }
          })

          // Generate alert if stock is now depleted or low (collision-free alert_id for multi-item carts)
          const uniqueAlertSuffix = `${Date.now().toString().slice(-6)}-${medicine.id}-${Math.floor(Math.random() * 900 + 100)}`
          if (newQty <= 0) {
            await tx.pharmacyAlert.create({
              data: {
                alert_id: `ALT-${uniqueAlertSuffix}`,
                alert_type: 'OUT_OF_STOCK',
                medicine_name: medicine.name,
                message: `${medicine.name} is now OUT OF STOCK (0 units remaining).`,
                severity: 'CRITICAL'
              }
            })
          } else if (newQty <= (medicine.min_threshold || 20)) {
            await tx.pharmacyAlert.create({
              data: {
                alert_id: `ALT-${uniqueAlertSuffix}`,
                alert_type: 'LOW_STOCK',
                medicine_name: medicine.name,
                message: `${medicine.name} stock is LOW (${newQty} units remaining).`,
                severity: 'WARNING'
              }
            })
          }
        }
      }

      // 2. Prepare structured metadata (supports both Paid POS sales and Registered Customer Credit/Debt sales)
      const totalNum = Number(total_amount !== undefined ? total_amount : (Number(subtotal || 0) - Number(discount || 0) + Number(tax || 0)))
      const isCreditSale =
        Boolean(is_debt) ||
        payment_method === 'Credit / Debt' ||
        payment_method === 'Credit / Account' ||
        payment_method === 'Debt'

      if (isCreditSale && finalCustomerType !== 'REGISTERED') {
        throw new Response(
          JSON.stringify({ error: 'Credit / Debt (Dayn) sales are only allowed for Registered customers.' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        )
      }

      const upfrontPaid = isCreditSale
        ? Math.min(totalNum, Math.max(0, Number(paid_amount || 0)))
        : totalNum
      const remainingDebt = isCreditSale
        ? Math.max(0, Number((totalNum - upfrontPaid).toFixed(2)))
        : 0
      const isActualDebt = isCreditSale && remainingDebt > 0
      const defaultDueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      const resolvedDueDate = (due_date && String(due_date).trim()) || defaultDueDate
      const finalStatus = isActualDebt
        ? (upfrontPaid > 0 ? 'Partially Paid' : 'Unpaid')
        : (payment_status || status || 'Paid')
      const finalPaymentMethod = isActualDebt ? 'Credit / Debt' : (payment_method || 'Cash')

      const saleMeta = {
        customer_type: finalCustomerType,
        customer_name: buyerName,
        customer_id: buyerId,
        customer_phone: customer_phone || 'N/A',
        phone: customer_phone || 'N/A',
        customer_address: customer_address || 'N/A',
        customer_gender: customer_gender || '',
        cashier: seller,
        items: items,
        discount: Number(discount) || 0,
        tax: Number(tax) || 0,
        total_amount: totalNum,
        paid_amount: upfrontPaid,
        remaining_balance: remainingDebt,
        is_debt: isActualDebt,
        debt_issued: isActualDebt,
        due_date: isActualDebt ? resolvedDueDate : undefined,
        notes: notes || (isActualDebt ? `POS Credit/Debt (Dayn) sale by ${seller}` : `POS Sale by ${seller}`)
      }

      // 3. Create official Payment / Debt Record
      const payment = await tx.payment.create({
        data: {
          patient_name: buyerName,
          patient_id: buyerId,
          doctor_name: seller,
          department: 'Pharmacy',
          invoice_no: isActualDebt ? invoiceNo.replace(/^INV-POS-/, 'DEBT-POS-') : invoiceNo,
          service_type: isActualDebt ? 'PHARMACY_DEBT' : 'POS_SALE',
          services_summary: items.map((i: any) => `${i.name || i.medicine_name} (x${i.quantity || 1})`).join(', ').slice(0, 490),
          items_json: JSON.stringify(saleMeta),
          amount: totalNum,
          subtotal: isActualDebt ? upfrontPaid : Number(subtotal || totalNum),
          discount: Number(discount) || 0,
          tax: Number(tax) || 0,
          payment_method: finalPaymentMethod,
          status: finalStatus,
          receipt_no: isActualDebt ? invoiceNo.replace(/^INV-POS-/, 'DEBT-POS-') : invoiceNo,
          created_by_id: currentUser.id,
          received_by_id: currentUser.id,
          received_by_name: seller,
          received_by_role: 'PHARMACIST'
        }
      })

      // Only log cash/paid finance transaction for money actually received today (never log unpaid debt as cash revenue)
      const cashReceivedNow = isActualDebt ? upfrontPaid : totalNum
      if (cashReceivedNow > 0) {
        await tx.financeTransaction.create({
          data: {
            transaction_no: `TXN-POS-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`,
            patient_id: buyerId || null,
            patient_name: buyerName,
            type: 'PAYMENT_RECEIVED',
            action_performed: isActualDebt
              ? `Pharmacy POS Partial Down-Payment ($${cashReceivedNow.toFixed(2)} of $${totalNum.toFixed(2)})`
              : `Pharmacy OTC/POS Sale ($${totalNum.toFixed(2)})`,
            reference_no: payment.invoice_no || invoiceNo,
            debit: cashReceivedNow,
            credit: 0,
            net_amount: cashReceivedNow,
            payment_method: payment_method === 'Credit / Debt' ? 'Cash' : (payment_method || 'Cash'),
            staff_name: seller,
            staff_role: 'PHARMACIST',
            department: 'Pharmacy',
            notes: `${(payment.services_summary || 'Pharmacy POS Sale').slice(0, 240)} [${payment.invoice_no || invoiceNo}]`
          }
        }).catch(() => {})
      }

      return { payment, invoiceNo: payment.invoice_no || invoiceNo, buyerName, buyerId, seller, totalNum, isActualDebt, upfrontPaid, remainingDebt }
    })

    return NextResponse.json({
      success: true,
      message: `Sale completed successfully! Invoice #${result.invoiceNo}`,
      data: {
        id: result.payment.id,
        invoice_no: result.invoiceNo,
        customer_name: result.buyerName,
        customer_type: finalCustomerType,
        total: result.totalNum,
        payment_method: payment_method,
        status: result.payment.status,
        created_at: result.payment.created_at
      },
      sale: {
        id: result.payment.id,
        invoice_no: result.invoiceNo,
        customer_name: result.buyerName,
        customer_id: result.buyerId,
        customer_type: finalCustomerType,
        cashier: result.seller,
        items: items,
        subtotal: subtotal,
        discount: discount,
        tax: tax,
        total: result.totalNum,
        amount: result.totalNum,
        payment_method: payment_method,
        status: result.payment.status,
        receipt_no: result.invoiceNo,
        created_at: result.payment.created_at
      }
    })
  } catch (error: any) {
    if (error instanceof Response) return error
    console.error('Error processing pharmacy sale:', error)
    return NextResponse.json({ error: 'Failed to process sale', detail: error.message }, { status: 500 })
  }
}
