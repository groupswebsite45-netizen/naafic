'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useMemo } from 'react'
import {
  X,
  Users,
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  ShieldCheck,
  Building2,
  Phone,
  Wallet,
  CheckSquare,
  Square,
  Zap
} from 'lucide-react'

interface PendingStaffMember {
  id: number
  full_name: string
  role: string
  department: string
  base_salary?: number | null
  phone?: string | null
}

interface BulkPayrollModalProps {
  isOpen: boolean
  onClose: () => void
  salaryMonth: string
  pendingStaff: PendingStaffMember[]
  onSuccess: () => void
  showToast: (message: string, type?: 'success' | 'error' | 'warning') => void
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(val)
}

const PAYMENT_SOURCES = [
  'Bank Transfer',
  'Cash',
  'EVC Plus',
  'Zaad',
  'Sahal',
  'Mobile Money'
]

export default function BulkPayrollModal({
  isOpen,
  onClose,
  salaryMonth,
  pendingStaff,
  onSuccess,
  showToast
}: BulkPayrollModalProps) {
  const [selectedStaffIds, setSelectedStaffIds] = useState<number[]>([])
  const [paymentMethod, setPaymentMethod] = useState<string>('Bank Transfer')
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [notes, setNotes] = useState<string>('')
  const [balances, setBalances] = useState<Record<string, number>>({})
  const [loadingBalances, setLoadingBalances] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Default select all pending staff
  useEffect(() => {
    if (isOpen) {
      setSelectedStaffIds(pendingStaff.map(s => s.id))
      setNotes(`Bulk payroll processing for ${salaryMonth}`)
      fetchBalances()
    }
  }, [isOpen, pendingStaff, salaryMonth])

  const fetchBalances = async () => {
    try {
      setLoadingBalances(true)
      const token = typeof window !== 'undefined' ? getTabToken() : null
      const headers: Record<string, string> = {}
      if (token) headers['Authorization'] = `Bearer ${token}`
      const res = await fetch('/api/v1/admin/expenses/payment-sources', { headers })
      if (res.ok) {
        const data = await res.json()
        const map: Record<string, number> = {}
        if (Array.isArray(data.sources)) {
          data.sources.forEach((s: any) => {
            map[s.source] = s.balance
          })
        }
        setBalances(map)
      }
    } catch (err) {
      console.error('Error fetching source balances in BulkPayrollModal:', err)
    } finally {
      setLoadingBalances(false)
    }
  }

  const selectedStaffList = useMemo(() => {
    return pendingStaff.filter(s => selectedStaffIds.includes(s.id))
  }, [pendingStaff, selectedStaffIds])

  const totalRequired = useMemo(() => {
    return selectedStaffList.reduce((sum, s) => sum + (s.base_salary || 0), 0)
  }, [selectedStaffList])

  const selectedBalance = balances[paymentMethod] ?? 0
  const isSufficient = selectedBalance >= totalRequired
  const shortfall = totalRequired - selectedBalance

  if (!isOpen) return null

  const handleToggleStaff = (id: number) => {
    if (selectedStaffIds.includes(id)) {
      setSelectedStaffIds(prev => prev.filter(x => x !== id))
    } else {
      setSelectedStaffIds(prev => [...prev, id])
    }
  }

  const handleSelectAll = () => {
    if (selectedStaffIds.length === pendingStaff.length) {
      setSelectedStaffIds([])
    } else {
      setSelectedStaffIds(pendingStaff.map(s => s.id))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (selectedStaffIds.length === 0) {
      showToast('Please select at least one staff member.', 'error')
      return
    }

    if (totalRequired <= 0) {
      showToast('Total bulk payroll amount must be greater than zero.', 'error')
      return
    }

    if (!isSufficient) {
      showToast(
        `Insufficient funds in ${paymentMethod}! Available: ${formatCurrency(selectedBalance)}, Required: ${formatCurrency(totalRequired)}.`,
        'error'
      )
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/v1/admin/expenses/pay-bulk-salary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          salary_month: salaryMonth,
          payment_method: paymentMethod,
          payment_date: paymentDate,
          employee_ids: selectedStaffIds,
          notes: notes
        })
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to process bulk payroll')
      }

      showToast(
        data.message || `Processed bulk payroll for ${data.processedCount} staff members!`,
        'success'
      )
      onSuccess()
      onClose()
    } catch (err: any) {
      showToast(err.message || 'Bulk payroll processing failed', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-sm overflow-hidden">
      <div className="relative w-full max-w-2xl bg-[#091B33] border border-[#1E4378] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh] my-auto">
        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 bg-gradient-to-r from-[#0C1E3C] to-[#122C54] border-b border-[#1E4378]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-600/30 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                Bulk Payroll Batch Processor
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300">
                Disburse salaries for all pending employees for <span className="text-cyan-300 font-semibold">{salaryMonth}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#14315C] hover:bg-[#1E447E] text-slate-300 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1 overflow-hidden">
          {/* Scrollable Form Content */}
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4 custom-scrollbar">
          {/* Summary Banner */}
          <div className="bg-gradient-to-r from-[#0E2548] to-[#143460] border border-cyan-500/40 rounded-xl p-4 flex items-center justify-between flex-wrap gap-3">
            <div>
              <div className="text-xs text-slate-300 font-medium">Selected Staff for Payout</div>
              <div className="text-lg font-black text-white">
                {selectedStaffIds.length} of {pendingStaff.length} Employees
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-300 font-medium">Total Batch Amount</div>
              <div className="text-2xl font-black text-emerald-400">
                {formatCurrency(totalRequired)}
              </div>
            </div>
          </div>

          {/* Staff Selection List */}
          <div className="bg-[#07162B] border border-[#163765] rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between border-b border-[#163765] pb-2">
              <span className="text-xs font-bold text-slate-200">
                Pending Staff List ({pendingStaff.length})
              </span>
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1 cursor-pointer"
              >
                {selectedStaffIds.length === pendingStaff.length ? (
                  <>
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>Deselect All</span>
                  </>
                ) : (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    <span>Select All</span>
                  </>
                )}
              </button>
            </div>

            <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
              {pendingStaff.map((staff) => {
                const isSelected = selectedStaffIds.includes(staff.id)
                return (
                  <div
                    key={staff.id}
                    onClick={() => handleToggleStaff(staff.id)}
                    className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-[#122A4E] border-cyan-500/50 text-white'
                        : 'bg-[#091B33] border-[#163765] text-slate-400 opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="rounded border-[#1E457A] bg-[#0C1F3A] text-cyan-500 focus:ring-0"
                      />
                      <div>
                        <span className="font-bold text-white">{staff.full_name}</span>
                        <span className="text-slate-400 ml-2">({staff.department})</span>
                      </div>
                    </div>
                    <div className="font-bold text-emerald-400 font-mono">
                      {formatCurrency(staff.base_salary || 0)}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Payment Method / Source */}
          <div className="bg-[#07162B] border border-[#163765] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200">
                Payment Source Account <span className="text-rose-400">*</span>
              </label>
              <div className="text-xs">
                <span className="text-slate-400">Available: </span>
                <span className={`font-bold ${isSufficient ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {loadingBalances ? 'Checking...' : formatCurrency(selectedBalance)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PAYMENT_SOURCES.map((source) => {
                const bal = balances[source] ?? 0
                const selected = paymentMethod === source
                const hasEnough = bal >= totalRequired

                return (
                  <button
                    key={source}
                    type="button"
                    onClick={() => setPaymentMethod(source)}
                    className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      selected
                        ? 'bg-[#183B6D] border-cyan-400 shadow-md shadow-cyan-500/20'
                        : 'bg-[#0B1E38] hover:bg-[#10294C] border-[#1A3D6E]'
                    }`}
                  >
                    <span className="text-xs font-bold text-white truncate">{source}</span>
                    <span
                      className={`text-[11px] font-mono mt-1 ${
                        hasEnough ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatCurrency(bal)}
                    </span>
                  </button>
                )
              })}
            </div>

            {!isSufficient && (
              <div className="flex items-center gap-2 p-3 bg-rose-950/60 border border-rose-500/50 rounded-lg text-rose-200 text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                <div>
                  <span className="font-bold">Insufficient balance in {paymentMethod}! </span>
                  Shortfall: <span className="font-mono font-bold">{formatCurrency(shortfall)}</span>.
                  Please choose another payment account with sufficient liquid funds.
                </div>
              </div>
            )}
          </div>

          {/* Date and Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Disbursement Date
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 bg-[#0C1F3A] border border-[#1E457A] rounded-lg text-white font-semibold text-xs focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Batch Reference Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Bulk payout notes"
                className="w-full px-3 py-2 bg-[#0C1F3A] border border-[#1E457A] rounded-lg text-white text-xs focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>
        </div>

        {/* Pinned Action Footer */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#08172E] border-t border-[#1E4378]">
          <div className="text-xs text-slate-300">
            <span className="hidden sm:inline text-slate-400">Total: </span>
            <span className="font-mono font-bold text-emerald-400 text-sm sm:text-base">
              {formatCurrency(totalRequired)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-[#122A4E] hover:bg-[#183764] text-slate-300 text-xs font-semibold border border-[#1E4378] transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !isSufficient || selectedStaffIds.length === 0}
              className={`flex items-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-white text-xs font-bold shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                selectedStaffIds.length === pendingStaff.length
                  ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 shadow-emerald-600/30'
                  : 'bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 shadow-cyan-600/30'
              }`}
            >
              {selectedStaffIds.length === pendingStaff.length ? (
                <Zap className="w-4 h-4 shrink-0 fill-current text-white animate-pulse" />
              ) : (
                <ShieldCheck className="w-4 h-4 shrink-0" />
              )}
              <span>
                {submitting
                  ? 'Processing Bulk Batch...'
                  : selectedStaffIds.length === pendingStaff.length
                  ? `⚡ 1-Click Pay All (${selectedStaffIds.length} Staff) • ${formatCurrency(totalRequired)}`
                  : `Disburse ${selectedStaffIds.length} Salaries (${formatCurrency(totalRequired)})`}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  </div>
)
}
