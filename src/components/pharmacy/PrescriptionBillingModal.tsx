'use client'

import React, { useState, useMemo } from 'react'
import UniversalPrintModal from '@/components/printing/UniversalPrintModal'
import { printPharmacyReceiptPure } from '@/lib/pharmacyReceiptPrint'
import { fetchAndPrintPatientTakeHomePacket } from '@/lib/patientTakeHomePrint'
import { Receipt, Check, CreditCard, Clock, Pill, AlertTriangle, Printer, FileText, History, X, CheckCircle2 } from 'lucide-react'

interface PrescriptionBillingModalProps {
  prescription: any | null
  medicines: any[]
  pharmacyPaymentsList: any[]
  onClose: () => void
  onRecordPayment: (prescription: any) => void
  onPrintReceipt?: (receiptData: any) => void
}

export default function PrescriptionBillingModal({
  prescription,
  medicines,
  pharmacyPaymentsList,
  onClose,
  onRecordPayment,
  onPrintReceipt
}: PrescriptionBillingModalProps) {
  const [activeViewMode, setActiveViewMode] = useState<'details' | 'invoice_preview'>('details')

  // Single Source of Truth: Match action form data exactly
  const financials = useMemo(() => {
    if (!prescription) return { totalAmt: 0, paidAmt: 0, remainingBal: 0, dispensedAmt: 0, remainingAmt: 0, items: [] }

    const rx = prescription
    let items: any[] = []

    if (rx.items && rx.items.length > 0) {
      items = rx.items.map((it: any) => {
        const qty = Number(it.quantity || 1)
        const uPrice = Number(it.unit_price) > 0 ? Number(it.unit_price) : 0.50
        const subtotal = Number(it.total_price !== undefined ? it.total_price : (qty * uPrice).toFixed(2))
        const dispensed = Number(it.dispensed_quantity !== undefined ? it.dispensed_quantity : (rx.dispensed_quantity || 0))
        return {
          id: it.id || Math.random(),
          medicine_name: it.medicine_name || it.medication || 'Medication Item',
          strength: it.strength || '',
          dosage_form: it.dosage_form || 'Unit',
          quantity: qty,
          dispensed_quantity: dispensed,
          unit_price: uPrice,
          subtotal: subtotal,
          instructions: it.dosage_instructions || it.instructions || ''
        }
      })
    } else {
      const fallbackQty = Number(rx.total_quantity || rx.quantity || 1)
      const fallbackTotal = Number(rx.total_amount || 0)
      const fallbackUnit = fallbackTotal > 0 ? Number((fallbackTotal / fallbackQty).toFixed(2)) : 0.50
      items = [{
        id: rx.id,
        medicine_name: rx.medication || 'Prescribed Medicine',
        strength: rx.strength || '',
        dosage_form: rx.dosage_form || 'Dose',
        quantity: fallbackQty,
        dispensed_quantity: Number(rx.dispensed_quantity || 0),
        unit_price: fallbackUnit,
        subtotal: fallbackTotal > 0 ? fallbackTotal : Number((fallbackQty * fallbackUnit).toFixed(2)),
        instructions: rx.dosage_instructions || ''
      }]
    }

    const itemsSum = items.reduce((sum: number, it: any) => sum + it.subtotal, 0)
    const totalAmt = Number(rx.total_amount !== undefined && Number(rx.total_amount) > 0 ? rx.total_amount : (itemsSum > 0 ? itemsSum : 0))
    const dispensedAmt = Number(rx.dispensed_amount !== undefined ? rx.dispensed_amount : items.reduce((s: number, it: any) => s + ((it.dispensed_quantity || 0) * (it.unit_price || 0)), 0))
    const remainingAmt = Number(rx.remaining_amount !== undefined ? rx.remaining_amount : items.reduce((s: number, it: any) => s + (Math.max(0, it.quantity - (it.dispensed_quantity || 0)) * (it.unit_price || 0)), 0))

    const isPrePaid = Boolean((rx.payment_status || '').toUpperCase() === 'PAID')

    const rawPaid = Number(rx.paid_amount !== undefined ? rx.paid_amount : 0)
    const paidAmt = isPrePaid && rawPaid <= 0 ? dispensedAmt : (rawPaid > 0 ? rawPaid : dispensedAmt)
    const remainingBal = Number(rx.remaining_balance !== undefined ? rx.remaining_balance : (isPrePaid && rawPaid >= totalAmt ? 0 : Math.max(0, Number((totalAmt - paidAmt).toFixed(2)))))

    return { totalAmt, paidAmt, remainingBal, dispensedAmt, remainingAmt, items }
  }, [prescription])

  // Extract payment transactions
  const transactions = useMemo(() => {
    if (!prescription) return []
    const rx = prescription
    const rxCode = String(rx.prescription_id || `RX-${rx.id}`).trim().toLowerCase()
    const rxNum = String(rx.id).trim().toLowerCase()

    const matching = pharmacyPaymentsList.filter(p => {
      const pRxId = String(p.rx_id || '').trim().toLowerCase()
      if (pRxId && (pRxId === rxCode || pRxId === rxNum || pRxId === `rx-${rxNum}`)) return true
      if (p.invoice_no && (p.invoice_no.toLowerCase() === rxCode || p.invoice_no.toLowerCase() === `inv-${rxNum}`)) return true
      if (p.notes && p.notes.toLowerCase().includes(rxCode)) return true
      return false
    })

    if (matching.length > 0) return matching

    // Read directly from dispensing_history on the prescription object
    if (Array.isArray(rx.dispensing_history) && rx.dispensing_history.length > 0) {
      return rx.dispensing_history.map((h: any, idx: number) => ({
        id: `${rx.id}-hist-${idx}`,
        transaction_id: h.invoice_no || h.reference_no || `TXN-${String(rx.id).padStart(5, '0')}-V${h.visit || idx + 1}`,
        payment_date: (h.payment_date || h.date) ? String(h.payment_date || h.date).split('T')[0] : (rx.created_at ? String(rx.created_at).split('T')[0] : '—'),
        payment_method: h.payment_method || rx.payment_method || 'Cash Counter',
        amount_paid: Number(h.paid_amount !== undefined ? h.paid_amount : (h.payment_amount || 0)),
        collected_by: h.pharmacist || rx.pharmacist_name || 'Pharmacy Cashier',
        status: (h.remaining_quantity === 0 && h.remaining_balance === 0) ? 'Completed' : 'Partially Paid',
        dispensed_quantity: h.dispensed_today || h.quantity || 0,
        remaining_balance: h.remaining_balance !== undefined ? h.remaining_balance : 0
      }))
    }

    // Fallback if prescription has recorded paid_amount
    const paid = Number(rx.paid_amount || 0)
    if (paid > 0) {
      return [{
        id: rx.id,
        transaction_id: rx.transaction_id || `TXN-${String(rx.id).padStart(6, '0')}`,
        payment_date: rx.payment_date || (rx.updated_at ? String(rx.updated_at).split('T')[0] : (rx.created_at ? String(rx.created_at).split('T')[0] : new Date().toISOString().split('T')[0])),
        payment_method: rx.payment_method || 'Cash Counter',
        amount_paid: paid,
        collected_by: rx.cashier_name || rx.pharmacist_name || 'Pharmacy Cashier',
        status: (rx.payment_status === 'Paid' || rx.status === 'Completed') ? 'Completed' : (rx.payment_status || 'Paid')
      }]
    }

    return []
  }, [prescription, pharmacyPaymentsList])

  const [showPrintModal, setShowPrintModal] = useState(false)

  if (!prescription) return null

  const rx = prescription
  const rxIdDisplay = rx.prescription_id || `RX-${rx.id}`
  const isPaid = financials.remainingBal <= 0 && financials.paidAmt > 0
  const isPartial = financials.paidAmt > 0 && financials.remainingBal > 0
  const isUnpaid = financials.paidAmt <= 0
  const paymentStatus = isPaid ? 'Paid' : isPartial ? 'Partial' : 'Unpaid'
  const payPct = financials.totalAmt > 0 ? Math.min(100, Math.round((financials.paidAmt / financials.totalAmt) * 100)) : 0

  const prescribedUnits = (rx.items && rx.items.length > 0)
    ? rx.items.reduce((sum: number, it: any) => sum + Number(it.quantity || 1), 0)
    : Number(rx.total_quantity || rx.quantity || 1)
  const dispensedUnits = Number(rx.dispensed_quantity || 0)
  const progressPct = prescribedUnits > 0 ? Math.min(100, Math.round((dispensedUnits / prescribedUnits) * 100)) : 0
  const isDispenseCompleted = prescribedUnits > 0 && dispensedUnits >= prescribedUnits
  const isPartialDispensed = dispensedUnits > 0 && dispensedUnits < prescribedUnits

  const generatePrintableContentHtml = () => {
    return `
      <!-- Financial Summary Cards -->
      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px;">
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; text-align: center;">
          <span style="font-size: 8pt; font-weight: 800; color: #64748b; text-transform: uppercase;">Total Cost</span>
          <div style="font-size: 13pt; font-weight: 900; color: #0f172a; margin-top: 2px;">$${financials.totalAmt.toFixed(2)}</div>
          <span style="font-size: 7.5pt; color: #64748b;">Prescription Value</span>
        </div>
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 10px; text-align: center;">
          <span style="font-size: 8pt; font-weight: 800; color: #166534; text-transform: uppercase;">Amount Paid</span>
          <div style="font-size: 13pt; font-weight: 900; color: #15803d; margin-top: 2px;">$${financials.paidAmt.toFixed(2)}</div>
          <span style="font-size: 7.5pt; color: #166534;">${payPct}% Settled</span>
        </div>
        <div style="background: ${financials.remainingBal > 0 ? '#fff1f2' : '#f0fdf4'}; border: 1px solid ${financials.remainingBal > 0 ? '#fecdd3' : '#bbf7d0'}; border-radius: 8px; padding: 10px; text-align: center;">
          <span style="font-size: 8pt; font-weight: 800; color: ${financials.remainingBal > 0 ? '#9f1239' : '#166534'}; text-transform: uppercase;">Remaining Balance</span>
          <div style="font-size: 13pt; font-weight: 900; color: ${financials.remainingBal > 0 ? '#be123c' : '#15803d'}; margin-top: 2px;">$${financials.remainingBal.toFixed(2)}</div>
          <span style="font-size: 7.5pt; color: ${financials.remainingBal > 0 ? '#be123c' : '#15803d'};">${financials.remainingBal > 0 ? 'Payment Due' : 'Fully Settled ✓'}</span>
        </div>
        <div style="background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 8px; padding: 10px; text-align: center;">
          <span style="font-size: 8pt; font-weight: 800; color: #0369a1; text-transform: uppercase;">Dispensed Units</span>
          <div style="font-size: 13pt; font-weight: 900; color: #0284c7; margin-top: 2px;">${dispensedUnits} / ${prescribedUnits}</div>
          <span style="font-size: 7.5pt; color: #0369a1;">${progressPct}% Fulfilled</span>
        </div>
      </div>

      <!-- Prescribed Medicines Table -->
      <div class="print-card">
        <div class="print-card-title">Itemized Medication &amp; Dosage Regimen</div>
        <table class="print-table">
          <thead>
            <tr>
              <th>Medicine Name &amp; Strength</th>
              <th style="text-align: center;">Prescribed</th>
              <th style="text-align: center;">Dispensed</th>
              <th style="text-align: right;">Unit Price</th>
              <th style="text-align: right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${financials.items.map((it: any) => `
              <tr>
                <td>
                  <strong>${it.medicine_name}</strong>
                  ${it.strength || it.dosage_form ? `<div style="font-size: 8pt; color: #64748b;">${it.strength ? `${it.strength} • ` : ''}${it.dosage_form}</div>` : ''}
                  ${it.instructions ? `<div style="font-size: 7.5pt; color: #0284c7; font-style: italic;">${it.instructions}</div>` : ''}
                </td>
                <td style="text-align: center; font-weight: 700;">${it.quantity} units</td>
                <td style="text-align: center; font-weight: 800; color: #0284c7;">${it.dispensed_quantity || (isDispenseCompleted ? it.quantity : 0)} units</td>
                <td style="text-align: right; font-family: monospace;">$${Number(it.unit_price).toFixed(2)}</td>
                <td style="text-align: right; font-weight: 800; font-family: monospace;">$${Number(it.subtotal).toFixed(2)}</td>
              </tr>
            `).join('')}
          </tbody>
          <tfoot>
            <tr style="background: #f8fafc; font-weight: 800;">
              <td colspan="4" style="text-align: right; text-transform: uppercase; font-size: 8pt; color: #64748b;">Grand Total Prescription Value:</td>
              <td style="text-align: right; font-size: 10pt; font-family: monospace; color: #0f172a;">$${financials.totalAmt.toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- Transaction History Table -->
      <div class="print-card">
        <div class="print-card-title">Payment &amp; Dispensing Audit Ledger</div>
        <table class="print-table">
          <thead>
            <tr>
              <th>Transaction ID</th>
              <th>Date</th>
              <th>Payment Method</th>
              <th style="text-align: right;">Amount Paid</th>
              <th>Pharmacist</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${transactions.length === 0 ? `
              <tr>
                <td colspan="6" style="text-align: center; color: #94a3b8; padding: 12px;">No payment transactions recorded yet.</td>
              </tr>
            ` : transactions.map((txn: any) => `
              <tr>
                <td style="font-family: monospace; font-weight: 700; color: #0284c7;">${txn.transaction_id || `TXN-${txn.id}`}</td>
                <td>${txn.payment_date || '—'}</td>
                <td>${txn.payment_method || 'Counter Payment'}</td>
                <td style="text-align: right; font-weight: 800; font-family: monospace; color: #166534;">$${Number(txn.amount_paid !== undefined ? txn.amount_paid : (txn.amount || 0)).toFixed(2)}</td>
                <td>${txn.collected_by || 'Staff Pharmacist'}</td>
                <td><span class="badge ${txn.status === 'Completed' ? 'badge-green' : 'badge-amber'}">${txn.status || 'Paid'}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `
  }

  const handlePrint = () => {
    setShowPrintModal(true)
  }

  const handlePrintReceipt = () => {
    const receiptData = {
      invoice_no: `INV-${rxIdDisplay}`,
      receipt_no: `REC-${rxIdDisplay}`,
      prescription_id: rx.id || rx.prescription_id,
      prescription_number: rxIdDisplay,
      rx_number: rxIdDisplay,
      patient_name: rx.patient_name,
      patient_id: rx.patient_id ? String(rx.patient_id) : undefined,
      doctor_name: rx.doctor_name,
      pharmacist_name: rx.pharmacist_name || 'Chief Pharmacist',
      cashier: rx.pharmacist_name || 'Chief Pharmacist',
      date: new Date(),
      payment_method: transactions[0]?.payment_method || 'Cash',
      amount: financials.paidAmt,
      total_amount: financials.totalAmt,
      subtotal: financials.totalAmt,
      remaining_balance: financials.remainingBal,
      status: financials.remainingBal <= 0 ? 'Paid' : 'Partially Paid',
      payment_status: financials.remainingBal <= 0 ? 'Paid' : 'Partially Paid',
      reason: `Prescription Dispensation & Medication Billing (${rxIdDisplay})`,
      items: financials.items.map((it: any) => ({
        medication: it.medicine_name,
        name: it.medicine_name,
        medicine_name: it.medicine_name,
        strength: it.strength,
        dosage_form: it.dosage_form,
        quantity: Number(it.quantity || 1),
        quantity_dispensed: Number(it.dispensed_quantity || (isDispenseCompleted ? it.quantity : 0)),
        unit_price: Number(it.unit_price || 0),
        subtotal: Number(it.subtotal || 0),
        price: Number(it.unit_price || 0)
      }))
    }

    if (onPrintReceipt) {
      onPrintReceipt(receiptData)
    } else {
      printPharmacyReceiptPure(receiptData)
    }
  }

  const scrollToTransactions = () => {
    const el = document.getElementById('billing-transaction-history-section')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto font-poppins">
      <div className="bg-white rounded-3xl w-[98vw] max-w-5xl xl:max-w-6xl 2xl:max-w-7xl max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden text-slate-800 my-auto animate-in fade-in zoom-in-95 duration-200">
        
        {/* ================= 1. MODAL HEADER ================= */}
        <div className="p-4 sm:p-5 lg:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-700/60 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0091EA] via-sky-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-sky-500/20 shrink-0 border border-white/10">
              <Receipt className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-black tracking-tight text-white">
                  Prescription Billing &amp; Payment Details
                </h3>
                <span className="font-mono px-2.5 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-400/30 text-[11px] font-bold shadow-inner">
                  {rxIdDisplay}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Clinical dispensing ledger, itemized breakdown, and audit statement
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-2xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 border border-white/10 hover:scale-105 active:scale-95 shadow-sm"
            title="Close billing modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ================= MODAL SCROLLABLE BODY ================= */}
        <div className="p-6 overflow-y-auto space-y-6">

          {/* ================= 2. BILLING INFORMATION (METADATA) ================= */}
          <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200/70">
            <h4 className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2.5">
              Billing Information
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-white p-3 rounded-xl border border-slate-200/60 shadow-2xs">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                  RX ID
                </span>
                <span className="font-mono font-black text-[#0091EA] text-xs mt-0.5 block truncate">
                  {rxIdDisplay}
                </span>
              </div>

              <div className="bg-white p-3 rounded-xl border border-slate-200/60 shadow-2xs">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                  Patient Name
                </span>
                <span className="font-black text-slate-900 text-xs mt-0.5 block truncate">
                  {rx.patient_name}
                </span>
                <span className="text-[10px] text-slate-400 font-mono block truncate">
                  ID: {rx.patient_id}
                </span>
              </div>

              <div className="bg-white p-3 rounded-xl border border-slate-200/60 shadow-2xs">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                  Prescribing Doctor
                </span>
                <span className="font-bold text-slate-800 text-xs mt-0.5 block truncate">
                  {rx.doctor_name || 'Dr. Medical Staff'}
                </span>
                <span className="text-[10px] text-slate-400 block truncate">
                  Attending Physician
                </span>
              </div>

              <div className="bg-white p-3 rounded-xl border border-slate-200/60 shadow-2xs">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                  Dispensing Pharmacist
                </span>
                <span className="font-bold text-slate-800 text-xs mt-0.5 block truncate">
                  {rx.pharmacist_name || rx.cashier_name || 'Chief Pharmacist'}
                </span>
                <span className="text-[10px] text-slate-400 block truncate">
                  Pharmacy Counter
                </span>
              </div>
            </div>
          </div>

          {/* ================= 3. PAYMENT & DISPENSING SUMMARY ================= */}
          <div className="space-y-3">
            <h4 className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Payment &amp; Fulfillment Summary
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Total Amount
                </span>
                <span className="font-mono font-black text-slate-900 text-base block mt-0.5">
                  ${financials.totalAmt.toFixed(2)}
                </span>
                <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                  Prescription Value
                </span>
              </div>

              <div className="p-3.5 bg-emerald-50/70 rounded-2xl border border-emerald-200">
                <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
                  Amount Paid
                </span>
                <span className="font-mono font-black text-emerald-700 text-base block mt-0.5">
                  ${financials.paidAmt.toFixed(2)}
                </span>
                <span className="text-[10px] text-emerald-600 font-medium block mt-0.5">
                  Collected to Date
                </span>
              </div>

              <div className={`p-3.5 rounded-2xl border ${
                financials.remainingBal > 0 
                  ? 'bg-rose-50/70 border-rose-200' 
                  : 'bg-emerald-50/70 border-emerald-200'
              }`}>
                <span className={`text-[10px] font-bold uppercase tracking-wider block ${
                  financials.remainingBal > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}>
                  Remaining Balance
                </span>
                <span className={`font-mono font-black text-base block mt-0.5 ${
                  financials.remainingBal > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}>
                  ${financials.remainingBal.toFixed(2)}
                </span>
                <span className={`text-[10px] font-medium block mt-0.5 ${
                  financials.remainingBal > 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}>
                  {financials.remainingBal > 0 ? (
                    'Payment Due'
                  ) : (
                    <span className="inline-flex items-center gap-1 font-bold">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>Zero Balance</span>
                    </span>
                  )}
                </span>
              </div>

              <div className="p-3.5 bg-sky-50/70 rounded-2xl border border-sky-200">
                <span className="text-[10px] font-bold text-[#0091EA] uppercase tracking-wider block">
                  Dispensing Progress
                </span>
                <span className="font-mono font-black text-[#0091EA] text-base block mt-0.5">
                  {dispensedUnits}/{prescribedUnits} units
                </span>
                <span className="text-[10px] text-sky-700 font-bold block mt-0.5">
                  {progressPct}% Dispensed
                </span>
              </div>

              <div className="p-3.5 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-center items-center">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Payment Status
                </span>
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black mt-1.5 ${
                  isPaid
                    ? 'bg-emerald-100 text-emerald-800'
                    : isPartial
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-blue-100 text-blue-800'
                }`}>
                  {isPaid ? <Check className="w-3 h-3" /> : isPartial ? <CreditCard className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                  <span>{paymentStatus}</span>
                </span>
              </div>
            </div>

            {/* Dual Progress Bars: Payment Settlement & Dispensing Fulfillment */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 bg-slate-50/90 rounded-2xl border border-slate-200/80 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                    Payment Settlement
                  </span>
                  <span className="font-mono font-black text-amber-600">
                    {payPct}% Paid (${financials.paidAmt.toFixed(2)} / ${financials.totalAmt.toFixed(2)})
                  </span>
                </div>
                <div className="w-full bg-slate-200/80 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all duration-500"
                    style={{ width: `${payPct}%` }}
                  />
                </div>
              </div>

              <div className="p-3.5 bg-slate-50/90 rounded-2xl border border-slate-200/80 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <Pill className="w-3.5 h-3.5 text-slate-500" />
                    Dispensing Fulfillment
                  </span>
                  <span className="font-mono font-black text-emerald-600">
                    {progressPct}% ({dispensedUnits}/{prescribedUnits} units)
                  </span>
                </div>
                <div className="w-full bg-slate-200/80 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ================= 4. MEDICINE BILLING TABLE ================= */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Medicine Billing &amp; Dispensation
              </h4>
              <span className="text-[11px] font-bold text-slate-500">
                {financials.items.length} {financials.items.length === 1 ? 'Medication' : 'Medications'} • {dispensedUnits}/{prescribedUnits} units dispensed
              </span>
            </div>

            <div className="border border-slate-200/80 rounded-2xl overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs text-slate-700 border-collapse">
                <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Medicine</th>
                    <th className="py-3 px-4 text-center">Prescribed</th>
                    <th className="py-3 px-4 text-center">Dispensed</th>
                    <th className="py-3 px-4 text-right">Unit Price</th>
                    <th className="py-3 px-4 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {financials.items.map((it: any, idx: number) => {
                    const itemDispensed = Number(it.dispensed_quantity !== undefined ? it.dispensed_quantity : (isDispenseCompleted ? it.quantity : 0))
                    return (
                      <tr key={it.id || idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{it.medicine_name}</div>
                          {(it.strength || it.dosage_form) && (
                            <div className="text-[10px] text-slate-400 font-medium">
                              {it.strength ? `${it.strength} • ` : ''}{it.dosage_form}
                            </div>
                          )}
                          {it.instructions && (
                            <div className="text-[10px] text-sky-700 font-medium italic mt-0.5">
                              {it.instructions}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-800">
                          {it.quantity} units
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-sky-700">
                          {itemDispensed} units
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-700">
                          ${Number(it.unit_price).toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black text-slate-900">
                          ${Number(it.subtotal).toFixed(2)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot className="bg-slate-50/70 border-t border-slate-200 font-bold">
                  <tr>
                    <td colSpan={4} className="py-2.5 px-4 text-right text-xs uppercase tracking-wider text-slate-500">
                      Total Prescription Cost:
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-black text-slate-900 text-sm">
                      ${financials.totalAmt.toFixed(2)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* ================= 5. OUTSTANDING BALANCE NOTICE (IF BALANCE > 0) ================= */}
          {financials.remainingBal > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50/80 border border-rose-200/90 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="text-xs font-black text-rose-800">
                    Outstanding Balance
                  </span>
                </div>
                <span className="font-mono font-black text-rose-700 text-sm">
                  ${financials.remainingBal.toFixed(2)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1 border-t border-rose-200/60">
                <div>
                  <span className="text-slate-500 font-medium">Next Due Date: </span>
                  <span className="font-bold text-slate-800">Due Upon Medication Dispensing</span>
                </div>
                <div>
                  <span className="text-slate-500 font-medium">Partial Payments Made: </span>
                  <span className="font-bold text-emerald-700">
                    {transactions.length} recorded (${financials.paidAmt.toFixed(2)} collected)
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ================= 6. TRANSACTION HISTORY ================= */}
          <div id="billing-transaction-history-section" className="space-y-2.5 scroll-mt-6">
            <div className="flex items-center justify-between">
              <h4 className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Transaction History
              </h4>
              <span className="text-[11px] font-bold text-slate-500">
                {transactions.length} {transactions.length === 1 ? 'Transaction' : 'Transactions'}
              </span>
            </div>

            <div className="border border-slate-200/80 rounded-2xl overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs text-slate-700 border-collapse">
                <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">Transaction ID</th>
                    <th className="py-3 px-4 whitespace-nowrap">Payment Date</th>
                    <th className="py-3 px-4 whitespace-nowrap">Payment Method</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Amount Paid</th>
                    <th className="py-3 px-4 whitespace-nowrap">Collected By</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                        No payment transactions recorded yet for this prescription.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((txn: any, idx: number) => (
                      <tr key={txn.id || idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-[#0091EA] whitespace-nowrap">
                          {txn.transaction_id || `TXN-${String(txn.id).padStart(6, '0')}`}
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {txn.payment_date || txn.date || (txn.created_at ? String(txn.created_at).split('T')[0] : '—')}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/60 text-xs">
                            {txn.payment_method || 'Counter Payment'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black text-emerald-700 whitespace-nowrap">
                          ${Number(txn.amount_paid !== undefined ? txn.amount_paid : (txn.amount || 0)).toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {txn.collected_by || txn.cashier || txn.pharmacist || 'Staff Cashier'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                            {txn.status || 'Completed'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>

        {/* ================= 7. MODAL FOOTER ACTIONS ================= */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintReceipt}
              className="px-3.5 py-2 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white border border-[#0091EA] text-xs font-bold shadow-md shadow-[#0091EA]/20 flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Receipt</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>View Invoice</span>
            </button>

            <button
              type="button"
              onClick={scrollToTransactions}
              className="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0091EA] border border-sky-200 text-xs font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <History className="w-3.5 h-3.5" />
              <span>Payment History</span>
            </button>

            <button
              type="button"
              onClick={() => fetchAndPrintPatientTakeHomePacket({
                patientId: rx.patient_id,
                patientName: rx.patient_name,
                prescriptionId: rx.id,
                fallbackRx: rx
              })}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Print patient take-home packet: Doctor Prescription + Lab Results + Radiology Report"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Rx + Lab + Rad</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
            >
              Close
            </button>

            {financials.remainingBal > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onRecordPayment(rx)
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md shadow-emerald-600/25 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 active:scale-95"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Record Payment (${financials.remainingBal.toFixed(2)})</span>
              </button>
            )}
          </div>
        </div>

      </div>

      {showPrintModal && (
        <UniversalPrintModal
          isOpen={showPrintModal}
          onClose={() => setShowPrintModal(false)}
          options={{
            title: 'Prescription Itemized Invoice & Statement',
            documentType: 'INVOICE',
            referenceNo: rxIdDisplay,
            patientName: rx.patient_name,
            patientId: rx.patient_id,
            doctorName: rx.doctor_name,
            department: 'Pharmacy Services',
            printedBy: rx.pharmacist_name || 'Chief Pharmacist',
            contentHtml: generatePrintableContentHtml()
          }}
        />
      )}
    </div>
  )
}
