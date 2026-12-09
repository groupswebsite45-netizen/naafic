'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect } from 'react'
import {
  X,
  Zap,
  Users,
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  ShieldCheck,
  Building2,
  Calendar,
  Wallet,
  ArrowRight
} from 'lucide-react'

interface PendingStaffMember {
  id: number
  full_name: string
  role: string
  department: string
  base_salary?: number | null
  phone?: string | null
}

interface QuickOneClickPayrollModalProps {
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
  'Mobile Money',
  'Credit Card'
]

export default function QuickOneClickPayrollModal({
  isOpen,
  onClose,
  salaryMonth,
  pendingStaff,
  onSuccess,
  showToast
}: QuickOneClickPayrollModalProps) {
  const [paymentMethod, setPaymentMethod] = useState<string>('Bank Transfer')
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [balances, setBalances] = useState<Record<string, number>>({})
  const [loadingBalances, setLoadingBalances] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const totalRequired = pendingStaff.reduce((sum, s) => sum + (s.base_salary || 0), 0)

  useEffect(() => {
    if (isOpen) {
      fetchBalances()
    }
  }, [isOpen])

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
        // Auto-select source with highest balance if default is low
        const sortedSources = [...PAYMENT_SOURCES].sort((a, b) => (map[b] || 0) - (map[a] || 0))
        if (sortedSources[0] && (map[paymentMethod] || 0) < totalRequired && (map[sortedSources[0]] || 0) >= totalRequired) {
          setPaymentMethod(sortedSources[0])
        }
      }
    } catch (err) {
      console.error('Error fetching source balances in QuickOneClickPayrollModal:', err)
    } finally {
      setLoadingBalances(false)
    }
  }

  if (!isOpen) return null

  const selectedBalance = balances[paymentMethod] ?? 0
  const isSufficient = selectedBalance >= totalRequired
  const shortfall = totalRequired - selectedBalance

  const handleOneClickPay = async () => {
    if (pendingStaff.length === 0) {
      showToast('No pending staff to disburse for this month.', 'warning')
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
          employee_ids: pendingStaff.map((s) => s.id),
          notes: `1-Click All Payroll Disbursed for ${salaryMonth} (${pendingStaff.length} Staff)`
        })
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to process 1-click all payroll')
      }

      showToast(
        data.message || `🎉 1-Click Payroll completed for all ${pendingStaff.length} staff members!`,
        'success'
      )
      onSuccess()
      onClose()
    } catch (err: any) {
      showToast(err.message || '1-Click payroll processing failed', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/85 backdrop-blur-sm overflow-hidden">
      <div className="relative w-full max-w-xl bg-[#091B33] border-2 border-emerald-500/50 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh] my-auto">
        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 bg-gradient-to-r from-[#0C2448] via-[#0D2D58] to-[#0A1D3A] border-b border-[#1E4378]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/30 shrink-0">
              <Zap className="w-6 h-6 fill-current text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-white tracking-wide">
                  1-Click All Staff Payroll
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  INSTANT BATCH
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300">
                Disburse salaries to all <span className="font-bold text-white">{pendingStaff.length}</span> pending staff for <span className="text-cyan-300 font-semibold">{salaryMonth}</span>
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

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 custom-scrollbar">
          {/* Main Action Banner */}
          <div className="bg-gradient-to-br from-[#0C294D] to-[#081B33] border border-emerald-500/40 rounded-xl p-4 sm:p-5 shadow-lg">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 block mb-0.5">
                  Total Payroll Payout Required
                </span>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                  {formatCurrency(totalRequired)}
                </div>
                <div className="text-xs text-slate-300 mt-1 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-cyan-400" />
                  <span>
                    Settles all <strong className="text-white">{pendingStaff.length}</strong> active employees in one single transaction.
                  </span>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Target Month</span>
                <span className="text-sm font-bold text-cyan-300 font-mono">{salaryMonth}</span>
              </div>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-200 mb-2 flex items-center justify-between">
              <span>Disbursement Payment Source:</span>
              <span className="text-[11px] font-normal text-slate-400">
                Selected Available: <strong className="text-emerald-400 font-mono">{formatCurrency(selectedBalance)}</strong>
              </span>
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PAYMENT_SOURCES.map((source) => {
                const isSelected = paymentMethod === source
                const bal = balances[source] ?? 0
                const hasSufficient = bal >= totalRequired

                return (
                  <button
                    key={source}
                    type="button"
                    onClick={() => setPaymentMethod(source)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer relative ${
                      isSelected
                        ? 'bg-[#12315E] border-cyan-400 text-white shadow-md shadow-cyan-500/20'
                        : 'bg-[#0A1C36] border-[#1C4275] text-slate-300 hover:bg-[#0E274A]'
                    }`}
                  >
                    <div className="text-xs font-bold truncate">{source}</div>
                    <div className="text-[11px] font-mono mt-0.5 text-emerald-400 font-semibold">
                      {formatCurrency(bal)}
                    </div>
                    {isSelected && (
                      <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Insufficient balance warning if needed */}
          {!isSufficient && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 flex items-start gap-2.5 text-xs text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-rose-300">Insufficient Funds in {paymentMethod}</strong>
                <span>
                  Shortfall of <strong className="font-mono text-white">{formatCurrency(shortfall)}</strong>. Please select another payment account with sufficient liquidity.
                </span>
              </div>
            </div>
          )}

          {/* Quick Details Grid */}
          <div className="grid grid-cols-2 gap-3 text-xs bg-[#08172E] p-3 rounded-xl border border-[#1A3D6E]">
            <div>
              <span className="text-slate-400 text-[10px] block">Payment Date:</span>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="mt-1 w-full bg-[#0C1F3A] border border-[#1E457A] rounded-lg px-2 py-1 text-white text-xs font-semibold focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <span className="text-slate-400 text-[10px] block">Execution Type:</span>
              <div className="mt-1 font-semibold text-white flex items-center gap-1.5 py-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Single Ledger Post</span>
              </div>
            </div>
          </div>
        </div>

        {/* Pinned Action Footer */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#08172E] border-t border-[#1E4378]">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2.5 rounded-xl bg-[#122A4E] hover:bg-[#183764] text-slate-300 text-xs font-semibold border border-[#1E4378] transition-all cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleOneClickPay}
            disabled={submitting || !isSufficient || pendingStaff.length === 0}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white text-xs sm:text-sm font-black shadow-xl shadow-emerald-600/30 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Zap className={`w-4 h-4 fill-current ${submitting ? 'animate-bounce' : ''}`} />
            <span>
              {submitting
                ? `Disbursing all ${pendingStaff.length} salaries...`
                : `⚡ Pay All ${pendingStaff.length} Staff (${formatCurrency(totalRequired)})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
