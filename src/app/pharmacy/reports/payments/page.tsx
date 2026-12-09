'use client'

import React, { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import UserAvatar from '@/components/UserAvatar'
import PortalPrivacyGuard from '@/components/PortalPrivacyGuard'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import { printPharmacyReceiptPure } from '@/lib/pharmacyReceiptPrint'
import {
  Printer, Receipt, Check, Building2, Sparkles, X, FileText,
  CreditCard, Calendar, Clock, User, Stethoscope, Pill
} from 'lucide-react'

export interface PaymentTransaction {
  id: number
  transaction_id: string
  invoice_no: string
  rx_id: string
  customer_name: string
  customer_id: string
  patient_name?: string
  patient_id?: string
  doctor_name: string
  pharmacist: string
  payment_method: string
  transaction_type: string
  amount: number
  paid_amount: number
  discount: number
  tax: number
  total: number
  payment_date: string
  payment_time: string
  status: string
  receipt_no: string
  items?: Array<{
    name?: string
    medicine_name?: string
    quantity?: number
    unit_price?: number
    price?: number
    subtotal?: number
    discount?: number
    tax?: number
  }>
  notes?: string
}

export default function PharmacyPaymentReportsPage() {
  const { user } = useAuth()
  const router = useRouter()

  // Default date range: 1st of current month to today
  const now = new Date()
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0]
  const todayStr = now.toISOString().split('T')[0]

  // Filter States
  const [fromDate, setFromDate] = useState<string>(firstDayOfMonth)
  const [toDate, setToDate] = useState<string>(todayStr)
  const [paymentMethod, setPaymentMethod] = useState<string>('ALL')
  const [customerQuery, setCustomerQuery] = useState<string>('')
  const [invoiceQuery, setInvoiceQuery] = useState<string>('')
  const [transactionQuery, setTransactionQuery] = useState<string>('')
  const [doctorQuery, setDoctorQuery] = useState<string>('')
  const [pharmacistQuery, setPharmacistQuery] = useState<string>('')
  const [paymentStatus, setPaymentStatus] = useState<string>('ALL')

  // Table In-Memory Filter & Sorting States
  const [tableSearch, setTableSearch] = useState<string>('')
  const [sortField, setSortField] = useState<keyof PaymentTransaction>('payment_date')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(20)

  // Data & Modal States
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const [selectedTransaction, setSelectedTransaction] = useState<PaymentTransaction | null>(null)
  const [showReceiptModal, setShowReceiptModal] = useState<boolean>(false)

  // Fetch Report Data
  const fetchReportData = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (fromDate) params.append('from', fromDate)
      if (toDate) params.append('to', toDate)
      if (paymentMethod && paymentMethod !== 'ALL') params.append('payment_method', paymentMethod)
      if (customerQuery) params.append('customer', customerQuery)
      if (invoiceQuery) params.append('invoice_no', invoiceQuery)
      if (transactionQuery) params.append('transaction_id', transactionQuery)
      if (doctorQuery) params.append('doctor', doctorQuery)
      if (pharmacistQuery) params.append('pharmacist', pharmacistQuery)
      if (paymentStatus && paymentStatus !== 'ALL') params.append('status', paymentStatus)
      params.append('limit', '1000')

      const res = await fetch(`/api/v1/pharmacy/payments?${params.toString()}`)
      const data = await res.json()
      if (data.success && Array.isArray(data.payments)) {
        setTransactions(data.payments)
      } else {
        setTransactions([])
      }
    } catch (err) {
      console.error('Failed to load pharmacy payment report:', err)
      setTransactions([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReportData()
  }, [])

  const handleResetFilters = () => {
    setFromDate(firstDayOfMonth)
    setToDate(todayStr)
    setPaymentMethod('ALL')
    setCustomerQuery('')
    setInvoiceQuery('')
    setTransactionQuery('')
    setDoctorQuery('')
    setPharmacistQuery('')
    setPaymentStatus('ALL')
    setTableSearch('')
    setCurrentPage(1)
    setTimeout(() => {
      fetchReportData()
    }, 50)
  }

  // Filtered & Sorted Transactions
  const processedTransactions = useMemo(() => {
    let list = [...transactions]

    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase()
      list = list.filter(t =>
        t.transaction_id.toLowerCase().includes(q) ||
        t.invoice_no.toLowerCase().includes(q) ||
        t.rx_id.toLowerCase().includes(q) ||
        t.customer_name.toLowerCase().includes(q) ||
        t.customer_id.toLowerCase().includes(q) ||
        t.doctor_name.toLowerCase().includes(q) ||
        t.pharmacist.toLowerCase().includes(q) ||
        t.payment_method.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q)
      )
    }

    list.sort((a, b) => {
      let valA: any = a[sortField]
      let valB: any = b[sortField]

      if (sortField === 'payment_date') {
        valA = `${a.payment_date} ${a.payment_time}`
        valB = `${b.payment_date} ${b.payment_time}`
      }

      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortOrder === 'asc' ? valA - valB : valB - valA
      }
      valA = String(valA || '').toLowerCase()
      valB = String(valB || '').toLowerCase()
      return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA)
    })

    return list
  }, [transactions, tableSearch, sortField, sortOrder])

  // Pagination
  const totalPages = Math.ceil(processedTransactions.length / pageSize) || 1
  const paginatedTransactions = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return processedTransactions.slice(start, start + pageSize)
  }, [processedTransactions, currentPage, pageSize])

  // Summary Metrics
  const summaryMetrics = useMemo(() => {
    const totalTxns = processedTransactions.length
    let totalRev = 0
    let cashPay = 0
    let mobilePay = 0
    let cardPay = 0
    let debtAmount = 0

    processedTransactions.forEach(t => {
      const paid = Number(t.paid_amount || t.amount || 0)
      const tot = Number(t.total || t.amount || 0)
      totalRev += paid

      const method = (t.payment_method || '').toLowerCase()
      if (method.includes('cash')) {
        cashPay += paid
      } else if (method.includes('mobile') || method.includes('evc') || method.includes('zaad') || method.includes('sahal')) {
        mobilePay += paid
      } else if (method.includes('card') || method.includes('visa') || method.includes('master')) {
        cardPay += paid
      }

      if ((t.status || '').toLowerCase().includes('debt') || (t.status || '').toLowerCase().includes('credit') || t.status === 'Partial') {
        debtAmount += Math.max(0, tot - paid)
      }
    })

    const avgVal = totalTxns > 0 ? totalRev / totalTxns : 0

    return {
      totalTransactions: totalTxns,
      totalRevenue: totalRev,
      cashPayments: cashPay,
      mobileMoney: mobilePay,
      cardPayments: cardPay,
      outstandingDebt: debtAmount,
      averageTransactionValue: avgVal
    }
  }, [processedTransactions])

  // Toggle Sorting
  const handleSort = (field: keyof PaymentTransaction) => {
    if (sortField === field) {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortOrder('asc')
    }
  }

  // Export to Excel (CSV)
  const handleExportExcel = () => {
    if (processedTransactions.length === 0) {
      alert('No transaction records available to export.')
      return
    }

    const headers = [
      'Transaction ID',
      'Invoice No',
      'RX ID',
      'Customer Name',
      'Customer ID',
      'Doctor',
      'Pharmacist',
      'Payment Method',
      'Transaction Type',
      'Amount Paid',
      'Discount',
      'Tax',
      'Total Amount',
      'Payment Date',
      'Payment Time',
      'Status',
      'Receipt No'
    ]

    const csvRows = [headers.join(',')]

    processedTransactions.forEach(t => {
      const row = [
        `"${t.transaction_id}"`,
        `"${t.invoice_no}"`,
        `"${t.rx_id}"`,
        `"${t.customer_name.replace(/"/g, '""')}"`,
        `"${t.customer_id}"`,
        `"${t.doctor_name.replace(/"/g, '""')}"`,
        `"${t.pharmacist.replace(/"/g, '""')}"`,
        `"${t.payment_method}"`,
        `"${t.transaction_type}"`,
        Number(t.paid_amount || 0).toFixed(2),
        Number(t.discount || 0).toFixed(2),
        Number(t.tax || 0).toFixed(2),
        Number(t.total || 0).toFixed(2),
        `"${t.payment_date}"`,
        `"${t.payment_time}"`,
        `"${t.status}"`,
        `"${t.receipt_no}"`
      ]
      csvRows.push(row.join(','))
    })

    const csvContent = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csvRows.join('\n'))
    const link = document.createElement('a')
    link.setAttribute('href', csvContent)
    link.setAttribute('download', `Pharmacy_Payment_Report_${fromDate}_to_${toDate}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Print Report Handler
  const handlePrintReport = () => {
    window.print()
  }

  // Pure Pharmacy Receipt Print Handler (Isolates print with official logo & zero background bleeding)
  const handlePrintReceiptDirect = (tx: PaymentTransaction) => {
    printPharmacyReceiptPure({
      invoice_no: tx.invoice_no || tx.transaction_id,
      receipt_no: tx.receipt_no,
      date: tx.payment_date ? `${tx.payment_date} ${tx.payment_time || ''}` : new Date(),
      customer_name: tx.customer_name,
      patient_name: tx.patient_name || tx.customer_name,
      customer_id: tx.customer_id,
      patient_id: tx.patient_id || tx.customer_id,
      doctor_name: tx.doctor_name,
      pharmacist_name: tx.pharmacist,
      cashier: tx.pharmacist,
      prescription_id: tx.rx_id,
      payment_method: tx.payment_method,
      amount: Number(tx.paid_amount || tx.amount || 0),
      total_amount: Number(tx.total || 0),
      subtotal: Number(tx.amount || tx.total || 0),
      discount: Number(tx.discount || 0),
      tax: Number(tx.tax || 0),
      remaining_balance: Math.max(0, Number(tx.total || 0) - Number(tx.paid_amount || 0)),
      items: Array.isArray(tx.items) && tx.items.length > 0
        ? tx.items.map(it => ({
            medication: it.medicine_name || it.name || 'Prescription Medicine',
            medicine_name: it.medicine_name || it.name,
            quantity: Number(it.quantity || 1),
            quantity_dispensed: Number(it.quantity || 1),
            unit_price: Number(it.unit_price || it.price || 0),
            subtotal: Number(it.subtotal || (Number(it.quantity || 1) * Number(it.unit_price || it.price || 0)))
          }))
        : [{
            medication: tx.transaction_type || 'Prescription Dispensation & Medication Payment',
            quantity_dispensed: 1,
            unit_price: Number(tx.total || 0),
            subtotal: Number(tx.total || 0)
          }]
    })
  }

  return (
    <PortalPrivacyGuard allowedRoles={['PHARMACIST', 'ADMIN']} portalName="Pharmacy & Dispensary">
      <div className="min-h-screen bg-slate-50 flex flex-col text-slate-800 antialiased font-sans">
        <AdminViewOnlyBanner portalName="Pharmacy & Dispensary" />

        {/* ─────────────────────────────────────────────────────────────
            1. PAGE HEADER
        ────────────────────────────────────────────────────────────── */}
        <header className="bg-white border-b border-slate-200/80 sticky top-0 z-30 shadow-2xs print:hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link
                href="/pharmacy/dashboard?tab=payments"
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                title="Back to Pharmacy Payments"
              >
                ←
              </Link>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl">📊</span>
                  <h1 className="text-base font-black text-slate-900 tracking-tight">
                    Pharmacy Payment Reports
                  </h1>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
                    Financial Audit
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Comprehensive date-range billing audits, revenue analytics, receipts &amp; transaction ledgers
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-slate-500 font-semibold hidden md:inline">
                Period: <strong className="text-slate-800">{fromDate}</strong> to <strong className="text-slate-800">{toDate}</strong>
              </span>
              <UserAvatar />
            </div>
          </div>
        </header>

        {/* Print Header (Visible only when printed) */}
        <div className="hidden print:block p-6 border-b border-slate-300">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-black text-slate-900">HOSPITAL MANAGEMENT SYSTEM</h1>
              <h2 className="text-base font-bold text-slate-700">Central Pharmacy Payment &amp; Revenue Audit Report</h2>
              <p className="text-xs text-slate-500">Report Range: {fromDate} through {toDate}</p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <p>Generated: {new Date().toLocaleString()}</p>
              <p>Audited by: {user?.full_name || 'Staff Pharmacist'}</p>
            </div>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            MAIN REPORT CONTAINER
        ────────────────────────────────────────────────────────────── */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
          
          {/* ─────────────────────────────────────────────────────────────
              2. FILTER SECTION
          ────────────────────────────────────────────────────────────── */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4 print:hidden">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-base">🔍</span>
                <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                  Report Search &amp; Filter Controls
                </h3>
              </div>
              <span className="text-[11px] text-slate-400 font-medium">Filter payments across all dimensions</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 text-xs">
              
              {/* From Date */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={e => setFromDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#0091EA] outline-none"
                />
              </div>

              {/* To Date */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={e => setToDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#0091EA] outline-none"
                />
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={e => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#0091EA] outline-none"
                >
                  <option value="ALL">All Payment Methods</option>
                  <option value="Cash">Cash</option>
                  <option value="Mobile Money">Mobile Money (EVC / Zaad / Sahal)</option>
                  <option value="Credit / Account">Credit / Account Debt</option>
                  <option value="Card">Debit / Credit Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>

              {/* Payment Status */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Payment Status
                </label>
                <select
                  value={paymentStatus}
                  onChange={e => setPaymentStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#0091EA] outline-none"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Paid">Paid / Settled</option>
                  <option value="Partial">Partial Payment</option>
                  <option value="Pending">Pending Approval</option>
                  <option value="Credit / Debt">Credit / Debt Account</option>
                </select>
              </div>

              {/* Customer Search */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Customer / Patient
                </label>
                <input
                  type="text"
                  placeholder="Patient Name or ID..."
                  value={customerQuery}
                  onChange={e => setCustomerQuery(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#0091EA] outline-none"
                />
              </div>

              {/* Invoice Number */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Invoice Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. INV-1002, DEBT-101"
                  value={invoiceQuery}
                  onChange={e => setInvoiceQuery(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#0091EA] outline-none"
                />
              </div>

              {/* Transaction Number */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Transaction Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. TXN-000123"
                  value={transactionQuery}
                  onChange={e => setTransactionQuery(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#0091EA] outline-none"
                />
              </div>

              {/* Doctor */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Prescribing Doctor
                </label>
                <input
                  type="text"
                  placeholder="Doctor Name..."
                  value={doctorQuery}
                  onChange={e => setDoctorQuery(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#0091EA] outline-none"
                />
              </div>

              {/* Pharmacist */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Pharmacist / Cashier
                </label>
                <input
                  type="text"
                  placeholder="Staff Pharmacist..."
                  value={pharmacistQuery}
                  onChange={e => setPharmacistQuery(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#0091EA] outline-none"
                />
              </div>

            </div>

            {/* Filter Action Buttons */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchReportData}
                  disabled={loading}
                  className="px-5 py-2 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] active:scale-95 text-white font-black text-xs shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <span>{loading ? 'Searching...' : '🔍 Search'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer"
                >
                  ↺ Reset
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-black text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Export records to CSV / Excel spreadsheet"
                >
                  <span>📥</span>
                  <span>Export Excel</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintReport}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-black text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Export clean PDF report via browser"
                >
                  <span>📄</span>
                  <span>Export PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintReport}
                  className="px-4 py-2 rounded-xl bg-[#0D4ED8] hover:bg-blue-800 text-white font-black text-xs shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <span>🖨️</span>
                  <span>Print Report</span>
                </button>
              </div>
            </div>

          </div>

          {/* ─────────────────────────────────────────────────────────────
              3. REPORT SUMMARY
          ────────────────────────────────────────────────────────────── */}
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <h3 className="text-xs font-black text-slate-400 uppercase tracking-wider">
                Financial Report Summary ({fromDate} to {toDate})
              </h3>
              <span className="text-[11px] font-bold text-slate-500">
                Audited Transactions: <strong className="text-slate-900">{summaryMetrics.totalTransactions}</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
              
              {/* 1. Total Transactions */}
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Total Txns</p>
                <h4 className="text-xl font-black text-slate-900 mt-1">{summaryMetrics.totalTransactions}</h4>
                <span className="text-[10px] text-slate-500 font-semibold">Processed count</span>
              </div>

              {/* 2. Total Revenue */}
              <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200 shadow-xs">
                <p className="text-[10px] font-extrabold text-emerald-800 uppercase tracking-wider">Total Revenue</p>
                <h4 className="text-xl font-black text-emerald-700 font-mono mt-1">
                  ${summaryMetrics.totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </h4>
                <span className="text-[10px] text-emerald-700 font-semibold">Net collections</span>
              </div>

              {/* 3. Cash Payments */}
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Cash Payments</p>
                <h4 className="text-xl font-black text-slate-900 font-mono mt-1">
                  ${summaryMetrics.cashPayments.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </h4>
                <span className="text-[10px] text-slate-500 font-semibold">Physical cash</span>
              </div>

              {/* 4. Mobile Money */}
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Mobile Money</p>
                <h4 className="text-xl font-black text-teal-700 font-mono mt-1">
                  ${summaryMetrics.mobileMoney.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </h4>
                <span className="text-[10px] text-teal-700 font-semibold">EVC / Zaad / Sahal</span>
              </div>

              {/* 5. Card Payments */}
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Card Payments</p>
                <h4 className="text-xl font-black text-indigo-700 font-mono mt-1">
                  ${summaryMetrics.cardPayments.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </h4>
                <span className="text-[10px] text-indigo-700 font-semibold">Debit &amp; Credit</span>
              </div>

              {/* 6. Outstanding Debt */}
              <div className="bg-rose-50/70 p-3.5 rounded-2xl border border-rose-200 shadow-xs">
                <p className="text-[10px] font-extrabold text-rose-800 uppercase tracking-wider">Outstanding Debt</p>
                <h4 className="text-xl font-black text-rose-600 font-mono mt-1">
                  ${summaryMetrics.outstandingDebt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </h4>
                <span className="text-[10px] text-rose-700 font-semibold">Unsettled credit</span>
              </div>

              {/* 7. Average Transaction Value */}
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Average Sale</p>
                <h4 className="text-xl font-black text-[#0091EA] font-mono mt-1">
                  ${summaryMetrics.averageTransactionValue.toFixed(2)}
                </h4>
                <span className="text-[10px] text-slate-500 font-semibold">Per receipt average</span>
              </div>

            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              4. TRANSACTION TABLE
          ────────────────────────────────────────────────────────────── */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            
            {/* Table Header Bar with Live Table Search & Page Controls */}
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900">Payment Audit Transactions</h3>
                <p className="text-xs text-slate-500 font-medium">Click column header to sort ascending/descending</p>
              </div>

              <div className="flex items-center gap-3 print:hidden">
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">🔍</span>
                  <input
                    type="text"
                    placeholder="Search visible results..."
                    value={tableSearch}
                    onChange={e => {
                      setTableSearch(e.target.value)
                      setCurrentPage(1)
                    }}
                    className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-xs text-slate-800 outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>

                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <span>Show:</span>
                  <select
                    value={pageSize}
                    onChange={e => {
                      setPageSize(Number(e.target.value))
                      setCurrentPage(1)
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 outline-none"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 border-collapse">
                <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200 select-none">
                  <tr>
                    <th onClick={() => handleSort('transaction_id')} className="py-3.5 px-3 cursor-pointer hover:bg-slate-100">
                      Transaction ID {sortField === 'transaction_id' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th onClick={() => handleSort('invoice_no')} className="hidden md:table-cell py-3.5 px-3 cursor-pointer hover:bg-slate-100">
                      Invoice No {sortField === 'invoice_no' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="hidden md:table-cell py-3.5 px-3">RX ID</th>
                    <th onClick={() => handleSort('customer_name')} className="py-3.5 px-3 cursor-pointer hover:bg-slate-100">
                      Customer {sortField === 'customer_name' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="hidden md:table-cell py-3.5 px-3">Doctor</th>
                    <th className="hidden md:table-cell py-3.5 px-3">Pharmacist</th>
                    <th onClick={() => handleSort('payment_method')} className="hidden md:table-cell py-3.5 px-3 cursor-pointer hover:bg-slate-100">
                      Method {sortField === 'payment_method' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="hidden md:table-cell py-3.5 px-3">Type</th>
                    <th onClick={() => handleSort('paid_amount')} className="hidden md:table-cell py-3.5 px-3 cursor-pointer hover:bg-slate-100 text-right">
                      Paid {sortField === 'paid_amount' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="hidden md:table-cell py-3.5 px-2 text-right">Discount</th>
                    <th className="hidden md:table-cell py-3.5 px-2 text-right">Tax</th>
                    <th onClick={() => handleSort('total')} className="hidden md:table-cell py-3.5 px-3 cursor-pointer hover:bg-slate-100 text-right">
                      Total {sortField === 'total' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th onClick={() => handleSort('payment_date')} className="hidden md:table-cell py-3.5 px-3 cursor-pointer hover:bg-slate-100">
                      Date &amp; Time {sortField === 'payment_date' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th onClick={() => handleSort('status')} className="hidden md:table-cell py-3.5 px-3 cursor-pointer hover:bg-slate-100">
                      Status {sortField === 'status' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="hidden md:table-cell py-3.5 px-3">Receipt</th>
                    <th className="py-3.5 px-3 text-right print:hidden">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {loading ? (
                    <tr>
                      <td colSpan={16} className="py-12 text-center text-slate-400">
                        <div className="w-8 h-8 border-3 border-[#0091EA] border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                        <p className="text-xs font-bold">Querying financial records...</p>
                      </td>
                    </tr>
                  ) : paginatedTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={16} className="py-12 text-center text-slate-400">
                        <p className="text-sm font-black text-slate-500">No payment transactions found.</p>
                        <p className="text-xs mt-1">Try adjusting your date range or search query.</p>
                      </td>
                    </tr>
                  ) : (
                    paginatedTransactions.map(tx => (
                      <tr key={tx.id} className="hover:bg-sky-50/30 transition-colors">
                        <td className="py-3 px-3 font-mono font-bold text-[#0D4ED8] text-xs">
                          {tx.transaction_id}
                        </td>
                        <td className="hidden md:table-cell py-3 px-3 font-mono font-semibold text-slate-700">
                          {tx.invoice_no}
                        </td>
                        <td className="hidden md:table-cell py-3 px-3 font-mono text-slate-500 text-[11px]">
                          {tx.rx_id}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900 text-xs">{tx.customer_name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{tx.customer_id}</div>
                        </td>
                        <td className="hidden md:table-cell py-3 px-3 text-slate-600 text-xs truncate max-w-[120px]">
                          {tx.doctor_name}
                        </td>
                        <td className="hidden md:table-cell py-3 px-3 text-slate-600 text-xs truncate max-w-[120px]">
                          {tx.pharmacist}
                        </td>
                        <td className="hidden md:table-cell py-3 px-3">
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-800">
                            {tx.payment_method}
                          </span>
                        </td>
                        <td className="hidden md:table-cell py-3 px-3 text-[11px] text-slate-500">
                          {tx.transaction_type}
                        </td>
                        <td className="hidden md:table-cell py-3 px-3 text-right font-mono font-black text-emerald-700">
                          ${Number(tx.paid_amount || 0).toFixed(2)}
                        </td>
                        <td className="hidden md:table-cell py-3 px-2 text-right font-mono text-slate-400 text-[11px]">
                          ${Number(tx.discount || 0).toFixed(2)}
                        </td>
                        <td className="hidden md:table-cell py-3 px-2 text-right font-mono text-slate-400 text-[11px]">
                          ${Number(tx.tax || 0).toFixed(2)}
                        </td>
                        <td className="hidden md:table-cell py-3 px-3 text-right font-mono font-bold text-slate-900">
                          ${Number(tx.total || 0).toFixed(2)}
                        </td>
                        <td className="hidden md:table-cell py-3 px-3 text-[11px]">
                          <div className="font-semibold text-slate-800">{tx.payment_date}</div>
                          <div className="text-slate-400 font-mono text-[10px]">{tx.payment_time}</div>
                        </td>
                        <td className="hidden md:table-cell py-3 px-3">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border ${
                            tx.status.toLowerCase() === 'paid'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : tx.status.toLowerCase().includes('partial')
                              ? 'bg-amber-50 text-amber-800 border-amber-300'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}>
                            {tx.status}
                          </span>
                        </td>
                        <td className="hidden md:table-cell py-3 px-3 font-mono text-slate-500 text-[11px]">
                          {tx.receipt_no}
                        </td>
                        <td className="py-3 px-3 text-right print:hidden">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTransaction(tx)
                                setShowReceiptModal(false)
                              }}
                              className="px-2 sm:px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0091EA] font-extrabold text-[10px] sm:text-[11px] transition-colors cursor-pointer border border-sky-200"
                              title="View full transaction breakdown"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTransaction(tx)
                                setShowReceiptModal(true)
                              }}
                              className="hidden sm:inline-block px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition-colors cursor-pointer"
                              title="Print customer transaction receipt"
                            >
                              Print Receipt
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 print:hidden">
              <span className="text-xs text-slate-500 font-medium">
                Showing {processedTransactions.length > 0 ? (currentPage - 1) * pageSize + 1 : 0} to {Math.min(currentPage * pageSize, processedTransactions.length)} of {processedTransactions.length} records
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700 cursor-pointer disabled:cursor-not-allowed"
                >
                  ← Previous
                </button>
                <span className="text-xs font-bold text-slate-600 px-2">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next →
                </button>
              </div>
            </div>

          </div>

        </main>

        {/* ─────────────────────────────────────────────────────────────
            5. TRANSACTION DETAILS MODAL & RECEIPT PRINT MODAL
        ────────────────────────────────────────────────────────────── */}
        {selectedTransaction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto print:p-0 print:bg-white">
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/90 max-w-2xl w-full overflow-hidden animate-scale-up my-auto flex flex-col max-h-[92vh]">
              
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-white/10 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#0091EA] to-indigo-600 text-white flex items-center justify-center font-bold text-base shadow-lg shadow-sky-500/25 border border-sky-400/30 shrink-0">
                    <Receipt className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-white">
                      {showReceiptModal ? 'Official Pharmacy Payment Receipt' : 'Transaction Audit Breakdown'}
                    </h3>
                    <p className="text-[11px] text-slate-300 font-mono">
                      {selectedTransaction.transaction_id} • Invoice #{selectedTransaction.invoice_no}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedTransaction(null)}
                  className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center font-black text-xs cursor-pointer transition-all border border-white/10 hover:rotate-90"
                  title="Close Modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Printable Modal Body */}
              <div id="printable-receipt-content" className="p-5 sm:p-6 space-y-4 text-xs overflow-y-auto custom-scrollbar">
                
                {/* Official Hospital Branding Header with Logo */}
                <div className="text-center pb-4 border-b border-slate-200 flex flex-col items-center">
                  <div className="mb-2">
                    <img
                      src="/naafic-logo.png"
                      alt="NAAFIC Hospital Logo"
                      className="h-12 sm:h-14 w-auto object-contain mx-auto"
                      onError={(e) => {
                        (e.currentTarget as HTMLElement).style.display = 'none'
                        const fb = document.getElementById('receipt-modal-logo-fallback')
                        if (fb) fb.style.display = 'inline-flex'
                      }}
                    />
                    <div id="receipt-modal-logo-fallback" className="hidden w-11 h-11 rounded-xl bg-[#D90B6F] text-white items-center justify-center font-black text-lg mx-auto">
                      ✚
                    </div>
                  </div>
                  <h4 className="text-sm sm:text-base font-black text-slate-900 tracking-wide uppercase">
                    NAAFIC SPECIALIST HOSPITAL
                  </h4>
                  <p className="text-[11px] text-slate-600 font-semibold">Central Pharmacy &amp; Clinical Dispensary</p>
                  <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-black uppercase tracking-wider mt-1.5">
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Official Clinical Receipt #{selectedTransaction.receipt_no || selectedTransaction.invoice_no}</span>
                  </div>
                </div>

                {/* 2-Column Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-slate-50 via-sky-50/30 to-slate-50 border border-slate-200/90">
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-500" />
                      <span>Customer / Patient</span>
                    </span>
                    <p className="text-xs sm:text-sm font-black text-slate-900">{selectedTransaction.customer_name}</p>
                    <p className="text-[11px] text-slate-500 font-mono font-bold">ID: {selectedTransaction.customer_id}</p>
                  </div>
                  <div className="space-y-1 sm:border-l sm:border-slate-200 sm:pl-3">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                      <span>Prescription Reference</span>
                    </span>
                    <p className="text-xs font-bold text-slate-900">RX ID: <span className="font-mono text-[#0091EA] font-black">{selectedTransaction.rx_id}</span></p>
                    <p className="text-[11px] text-slate-600 font-medium">Doctor: <span className="font-bold text-slate-800">{selectedTransaction.doctor_name}</span></p>
                  </div>
                </div>

                {/* Medicines Table */}
                <div>
                  <h5 className="text-[10.5px] font-black text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Pill className="w-3.5 h-3.5 text-[#0091EA]" />
                    <span>Itemized Medicines &amp; Services</span>
                  </h5>
                  <div className="border border-slate-200/90 rounded-2xl overflow-hidden bg-white shadow-2xs">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-black border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">Medicine / Item</th>
                          <th className="py-2.5 px-2 text-center">Qty</th>
                          <th className="py-2.5 px-2 text-right">Unit Price</th>
                          <th className="py-2.5 px-3 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {Array.isArray(selectedTransaction.items) && selectedTransaction.items.length > 0 ? (
                          selectedTransaction.items.map((it, idx) => {
                            const name = it.medicine_name || it.name || 'Medication'
                            const qty = Number(it.quantity || 1)
                            const price = Number(it.unit_price || it.price || 0)
                            const sub = Number(it.subtotal || qty * price)
                            return (
                              <tr key={idx} className="hover:bg-slate-50/50">
                                <td className="py-2.5 px-3 font-bold text-slate-800">{name}</td>
                                <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-700">{qty}</td>
                                <td className="py-2.5 px-2 text-right font-mono text-slate-600">${price.toFixed(2)}</td>
                                <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900">${sub.toFixed(2)}</td>
                              </tr>
                            )
                          })
                        ) : (
                          <tr>
                            <td className="py-2.5 px-3 font-bold text-slate-800">{selectedTransaction.transaction_type}</td>
                            <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-700">1</td>
                            <td className="py-2.5 px-2 text-right font-mono text-slate-600">${Number(selectedTransaction.total || 0).toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900">${Number(selectedTransaction.total || 0).toFixed(2)}</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Financial Breakdown */}
                <div className="flex justify-end pt-1">
                  <div className="w-72 space-y-1.5 text-xs p-3 rounded-2xl bg-gradient-to-br from-slate-50 to-indigo-50/30 border border-slate-200/90 shadow-2xs">
                    <div className="flex justify-between text-slate-500 font-medium">
                      <span>Subtotal</span>
                      <span className="font-mono font-bold text-slate-700">${Number(selectedTransaction.amount || 0).toFixed(2)}</span>
                    </div>
                    {Number(selectedTransaction.discount || 0) > 0 && (
                      <div className="flex justify-between text-rose-600 font-medium">
                        <span>Discount</span>
                        <span className="font-mono font-bold">-${Number(selectedTransaction.discount || 0).toFixed(2)}</span>
                      </div>
                    )}
                    {Number(selectedTransaction.tax || 0) > 0 && (
                      <div className="flex justify-between text-slate-500 font-medium">
                        <span>Tax / VAT</span>
                        <span className="font-mono font-bold text-slate-700">+${Number(selectedTransaction.tax || 0).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-black text-slate-900 pt-1.5 border-t border-slate-200">
                      <span>Grand Total</span>
                      <span className="font-mono">${Number(selectedTransaction.total || 0).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-xs font-black text-emerald-700 pt-1">
                      <span>Amount Paid</span>
                      <span className="font-mono">${Number(selectedTransaction.paid_amount || 0).toFixed(2)}</span>
                    </div>
                    {Number(selectedTransaction.total || 0) > Number(selectedTransaction.paid_amount || 0) && (
                      <div className="flex justify-between text-xs font-black text-rose-600 pt-1 border-t border-rose-100">
                        <span>Remaining Balance</span>
                        <span className="font-mono">${(Number(selectedTransaction.total || 0) - Number(selectedTransaction.paid_amount || 0)).toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Transaction Footer Info */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-500">
                  <div>
                    <span className="font-black uppercase text-slate-400 block text-[9px]">Method</span>
                    <span className="font-bold text-slate-800">{selectedTransaction.payment_method}</span>
                  </div>
                  <div>
                    <span className="font-black uppercase text-slate-400 block text-[9px]">Cashier / Pharmacist</span>
                    <span className="font-bold text-slate-800">{selectedTransaction.pharmacist}</span>
                  </div>
                  <div>
                    <span className="font-black uppercase text-slate-400 block text-[9px]">Payment Date</span>
                    <span className="font-bold text-slate-800">{selectedTransaction.payment_date}</span>
                  </div>
                  <div>
                    <span className="font-black uppercase text-slate-400 block text-[9px]">Payment Time</span>
                    <span className="font-bold text-slate-800">{selectedTransaction.payment_time}</span>
                  </div>
                </div>

              </div>

              {/* Modal Actions */}
              <div className="p-4 border-t border-slate-200 bg-gradient-to-r from-slate-50 via-slate-100/60 to-slate-50 flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedTransaction(null)}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer shadow-2xs transition-all active:scale-95"
                >
                  Close
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrintReceiptDirect(selectedTransaction)}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0091EA] via-blue-600 to-indigo-700 hover:from-blue-600 hover:to-indigo-800 text-white font-black text-xs shadow-md shadow-blue-500/25 flex items-center gap-2 cursor-pointer transition-all active:scale-95"
                  >
                    <Printer className="w-4 h-4 text-white" />
                    <span>Print Receipt</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

      </div>
    </PortalPrivacyGuard>
  )
}
