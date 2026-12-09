export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const supplierId = searchParams.get('supplier_id')
    const status = searchParams.get('status') // 'ALL', 'UNPAID', 'PARTIALLY PAID', 'OVERDUE'
    const todayStr = new Date().toISOString().split('T')[0]

    const where: any = {}

    if (supplierId) {
      where.supplier_id = Number(supplierId)
    }

    // Fetch POs with credit/debt
    const debtPOs = await prisma.inventoryPurchaseOrder.findMany({
      where: {
        ...where,
        OR: [
          { debt_balance: { gt: 0 } },
          { payment_status: { in: ['UNPAID', 'PARTIALLY PAID', 'CREDIT', 'OVERDUE'] } }
        ]
      },
      include: {
        supplier: true,
        items: true,
        payments: {
          orderBy: { created_at: 'desc' }
        }
      },
      orderBy: { created_at: 'desc' }
    })

    // Fetch all supplier payments
    const payments = await prisma.supplierPayment.findMany({
      orderBy: { created_at: 'desc' },
      take: 50
    })

    // Group by supplier
    const supplierSummaryMap = new Map<string, any>()

    for (const po of debtPOs) {
      const supKey = po.supplier_name || 'Unknown Supplier'
      if (!supplierSummaryMap.has(supKey)) {
        supplierSummaryMap.set(supKey, {
          supplier_id: po.supplier_id,
          supplier_name: supKey,
          phone: po.supplier?.phone || 'N/A',
          email: po.supplier?.email || 'N/A',
          total_orders: 0,
          total_invoiced: 0,
          total_paid: 0,
          total_debt: 0,
          pending_pos_count: 0,
          overdue_pos_count: 0
        })
      }

      const sup = supplierSummaryMap.get(supKey)
      sup.total_orders += 1
      sup.total_invoiced += Number(po.total_amount) || 0
      sup.total_paid += Number(po.amount_paid) || 0
      sup.total_debt += Number(po.debt_balance) || 0
      if (po.payment_status !== 'PAID') sup.pending_pos_count += 1
      if (po.due_date && po.due_date < todayStr && (Number(po.debt_balance) || 0) > 0) {
        sup.overdue_pos_count += 1
      }
    }

    const suppliersSummary = Array.from(supplierSummaryMap.values())
    const totalOutstandingDebt = debtPOs.reduce((sum, po) => sum + (Number(po.debt_balance) || 0), 0)
    const totalAmountPaid = debtPOs.reduce((sum, po) => sum + (Number(po.amount_paid) || 0), 0)

    return NextResponse.json({
      success: true,
      data: {
        purchaseOrders: debtPOs.map(po => {
          const isOverdue = Boolean(po.due_date && po.due_date < todayStr && (Number(po.debt_balance) || 0) > 0)
          return {
            ...po,
            is_overdue: isOverdue,
            payment_status: isOverdue ? 'OVERDUE' : po.payment_status
          }
        }),
        suppliersSummary,
        recentPayments: payments,
        summary: {
          totalOutstandingDebt,
          totalAmountPaid,
          totalInvoicesWithDebt: debtPOs.length,
          totalSuppliersOwed: suppliersSummary.filter(s => s.total_debt > 0).length
        }
      }
    })
  } catch (error: any) {
    console.error('List supplier debts error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      po_id,
      po_number,
      supplier_name,
      supplier_id,
      amount,
      payment_method = 'Bank Transfer',
      payment_date = new Date().toISOString().split('T')[0],
      reference_no,
      paid_by = 'Admin / Finance Officer',
      notes = ''
    } = body

    const payAmount = Number(amount)
    if (!payAmount || payAmount <= 0) {
      return NextResponse.json({ success: false, error: 'Payment amount must be greater than zero.' }, { status: 400 })
    }

    let po = null
    if (po_id || po_number) {
      po = await prisma.inventoryPurchaseOrder.findFirst({
        where: {
          OR: [
            ...(po_id ? [{ id: po_id }] : []),
            ...(po_number ? [{ po_number }] : [])
          ]
        }
      })
    }

    if (!po) {
      return NextResponse.json({ success: false, error: 'Purchase Order to apply payment against was not found.' }, { status: 404 })
    }

    const currentPaid = Number(po.amount_paid) || 0
    const currentDebt = Number(po.debt_balance) || Math.max(0, (Number(po.total_amount) || 0) - currentPaid)

    if (payAmount > currentDebt && currentDebt > 0) {
      return NextResponse.json({
        success: false,
        error: `Payment amount ($${payAmount.toFixed(2)}) exceeds outstanding balance ($${currentDebt.toFixed(2)}).`
      }, { status: 400 })
    }

    const updatedPaid = currentPaid + payAmount
    const updatedDebt = Math.max(0, currentDebt - payAmount)
    const newPaymentStatus = updatedDebt === 0 ? 'PAID' : 'PARTIALLY PAID'
    const todayStr = payment_date || new Date().toISOString().split('T')[0]
    const payNo = `SPAY-${Date.now().toString().slice(-6)}`

    const result = await prisma.$transaction(async (tx) => {
      // Create payment record
      const paymentRecord = await tx.supplierPayment.create({
        data: {
          payment_no: payNo,
          po_id: po.id,
          supplier_id: po.supplier_id || (supplier_id ? Number(supplier_id) : null),
          supplier_name: po.supplier_name || supplier_name || 'Medical Supplier',
          amount: payAmount,
          payment_method,
          payment_date: todayStr,
          reference_no: reference_no || `Ref-${payNo}`,
          paid_by,
          notes: `Supplier payment of $${payAmount.toFixed(2)} recorded for ${po.po_number}. Remaining: $${updatedDebt.toFixed(2)}. ${notes}`
        }
      })

      // Update PO
      const updatedPO = await tx.inventoryPurchaseOrder.update({
        where: { id: po.id },
        data: {
          amount_paid: updatedPaid,
          debt_balance: updatedDebt,
          payment_status: newPaymentStatus
        }
      })

      // Log transaction
      await tx.inventoryTransaction.create({
        data: {
          transaction_id: `TXN-PAY-${Date.now().toString().slice(-6)}`,
          medicine_name: `Payment for ${po.po_number}`,
          transaction_type: 'PAYMENT',
          quantity: 0,
          previous_stock: 0,
          remaining_stock: 0,
          reference_id: payNo,
          user_name: paid_by,
          notes: `Paid $${payAmount.toFixed(2)} to ${po.supplier_name} for ${po.po_number}. Remaining balance: $${updatedDebt.toFixed(2)}.`
        }
      })

      return { paymentRecord, updatedPO }
    })

    return NextResponse.json({
      success: true,
      message: `✓ Payment of $${payAmount.toFixed(2)} recorded successfully for ${po.po_number}. New debt balance: $${updatedDebt.toFixed(2)}.`,
      data: result
    })
  } catch (error: any) {
    console.error('Record supplier payment error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
