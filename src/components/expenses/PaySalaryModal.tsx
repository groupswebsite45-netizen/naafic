'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect } from 'react'
import {
  X,
  DollarSign,
  UserCheck,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  CreditCard,
  FileText,
  ShieldCheck,
  Building2,
  Calculator,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ChevronDown
} from 'lucide-react'

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

const parseSalaryMonth = (str: string) => {
  if (!str) {
    const d = new Date()
    return { month: MONTH_NAMES[d.getMonth()], year: d.getFullYear() }
  }
  const parts = str.trim().split(/\s+/)
  if (parts.length >= 2) {
    const m = parts[0]
    const y = parseInt(parts[1], 10)
    if (MONTH_NAMES.includes(m) && !isNaN(y)) {
      return { month: m, year: y }
    }
  }
  const d = new Date(str)
  if (!isNaN(d.getTime())) {
    return { month: MONTH_NAMES[d.getMonth()], year: d.getFullYear() }
  }
  const now = new Date()
  return { month: MONTH_NAMES[now.getMonth()], year: now.getFullYear() }
}

const toMonthInputValue = (str: string) => {
  const { month, year } = parseSalaryMonth(str)
  const idx = MONTH_NAMES.indexOf(month)
  const mStr = String(idx + 1).padStart(2, '0')
  return `${year}-${mStr}`
}

const fromMonthInputValue = (val: string) => {
  if (!val) {
    const d = new Date()
    return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
  }
  const [y, m] = val.split('-')
  const monthIdx = parseInt(m, 10) - 1
  if (monthIdx >= 0 && monthIdx < 12) {
    return `${MONTH_NAMES[monthIdx]} ${y}`
  }
  const d = new Date()
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
}

interface StaffEmployee {
  id: number
  full_name: string
  email: string
  role: string
  department: string
  phone?: string | null
  base_salary?: number | null
  status?: string
}

interface PaySalaryModalProps {
  isOpen: boolean
  onClose: () => void
  employee: StaffEmployee | null
  salaryMonth: string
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
  'Cash',
  'Bank Transfer',
  'EVC Plus',
  'Zaad',
  'Sahal',
  'Mobile Money',
  'Credit Card'
]

export default function PaySalaryModal({
  isOpen,
  onClose,
  employee,
  salaryMonth,
  onSuccess,
  showToast
}: PaySalaryModalProps) {
  const [activeSalaryMonth, setActiveSalaryMonth] = useState<string>(salaryMonth)
  const [basicSalary, setBasicSalary] = useState<string>('')
  const [allowance, setAllowance] = useState<string>('0')
  const [bonus, setBonus] = useState<string>('0')
  const [deduction, setDeduction] = useState<string>('0')
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash')
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [referenceNo, setReferenceNo] = useState<string>('')
  const [notes, setNotes] = useState<string>('')

  const [balances, setBalances] = useState<Record<string, number>>({})
  const [loadingBalances, setLoadingBalances] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Initialize values when employee or salaryMonth changes
  useEffect(() => {
    if (salaryMonth) {
      setActiveSalaryMonth(salaryMonth)
    }
  }, [salaryMonth])

  useEffect(() => {
    if (employee) {
      setBasicSalary(String(employee.base_salary || 0))
      setAllowance('0')
      setBonus('0')
      setDeduction('0')
      setReferenceNo(`SAL-${activeSalaryMonth.replace(/\s+/g, '')}-${employee.id}-${Date.now().toString().slice(-4)}`)
      setNotes(`Staff Salary for ${activeSalaryMonth} - ${employee.full_name}`)
    }
  }, [employee, activeSalaryMonth])

  // Fetch Payment Source balances when modal opens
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
      }
    } catch (err) {
      console.error('Error fetching source balances in PaySalaryModal:', err)
    } finally {
      setLoadingBalances(false)
    }
  }

  if (!isOpen || !employee) return null

  const b = Math.max(0, parseFloat(basicSalary) || 0)
  const a = Math.max(0, parseFloat(allowance) || 0)
  const bon = Math.max(0, parseFloat(bonus) || 0)
  const ded = Math.max(0, parseFloat(deduction) || 0)
  const netSalary = Math.max(0, b + a + bon - ded)

  const selectedBalance = balances[paymentMethod] ?? 0
  const isSufficient = selectedBalance >= netSalary
  const shortfall = netSalary - selectedBalance

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (b <= 0) {
      showToast('Basic salary must be greater than zero.', 'error')
      return
    }

    if (netSalary <= 0) {
      showToast('Net Salary must be greater than zero.', 'error')
      return
    }

    if (!isSufficient) {
      showToast(
        `Insufficient funds in ${paymentMethod}! Available: ${formatCurrency(selectedBalance)}, Required: ${formatCurrency(netSalary)}.`,
        'error'
      )
      return
    }

    const { month: smMonth, year: smYear } = parseSalaryMonth(activeSalaryMonth)
    const now = new Date()
    const isFutureMonth =
      smYear > now.getFullYear() ||
      (smYear === now.getFullYear() && MONTH_NAMES.indexOf(smMonth) > now.getMonth())
    if (isFutureMonth) {
      showToast(`Cannot disburse salary for future month (${activeSalaryMonth}).`, 'error')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/v1/admin/expenses/pay-salary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: employee.id,
          salary_month: activeSalaryMonth,
          basic_salary: b,
          allowance: a,
          bonus: bon,
          deduction: ded,
          payment_method: paymentMethod,
          payment_date: paymentDate,
          reference_no: referenceNo,
          notes: notes
        })
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to process salary payment')
      }

      showToast(data.message || `Salary paid successfully to ${employee.full_name}!`, 'success')
      onSuccess()
      onClose()
    } catch (err: any) {
      showToast(err.message || 'Payment processing failed', 'error')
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
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-600/30 shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                Disburse Staff Salary
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300">
                Month: <span className="font-semibold text-cyan-300">{activeSalaryMonth}</span> • Single Transaction Ledger Posting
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1 overflow-hidden">
          {/* Scrollable Form Content */}
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4 custom-scrollbar">
            {/* Employee Summary Card */}
            <div className="bg-[#0C1E38] border border-[#1A3F73] rounded-xl p-3.5 flex items-start sm:items-center justify-between flex-col sm:flex-row gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-white text-sm shadow-md shrink-0">
                  {employee.full_name?.charAt(0)?.toUpperCase() || 'S'}
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-white">{employee.full_name}</div>
                  <div className="text-[11px] sm:text-xs text-slate-400">
                    {employee.role} • <span className="text-cyan-400">{employee.department}</span>
                  </div>
                  {employee.phone && (
                    <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5">{employee.phone}</div>
                  )}
                </div>
              </div>

              <div className="sm:text-right">
                <div className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-medium">Standard Base Salary</div>
                <div className="text-xs sm:text-sm font-bold text-emerald-400">
                  {formatCurrency(employee.base_salary || 0)}
                </div>
              </div>
            </div>

            {/* Salary Breakdown Inputs */}
            <div className="bg-[#07162B] border border-[#163765] rounded-xl p-3 sm:p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-cyan-300 uppercase tracking-wider mb-1">
                <Calculator className="w-3.5 h-3.5 text-cyan-400" />
                <span>Salary Calculator Breakdown</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                {/* Basic Salary */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Basic Salary ($) <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={basicSalary}
                    onChange={(e) => setBasicSalary(e.target.value)}
                    required
                    className="w-full px-2.5 sm:px-3 py-2 bg-[#0C1F3A] border border-[#1E457A] rounded-lg text-white font-semibold text-xs focus:outline-none focus:border-cyan-400"
                  />
                </div>

                {/* Allowance */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Allowance ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={allowance}
                    onChange={(e) => setAllowance(e.target.value)}
                    className="w-full px-2.5 sm:px-3 py-2 bg-[#0C1F3A] border border-[#1E457A] rounded-lg text-white font-semibold text-xs focus:outline-none focus:border-cyan-400"
                  />
                </div>

                {/* Bonus */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Bonus ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={bonus}
                    onChange={(e) => setBonus(e.target.value)}
                    className="w-full px-2.5 sm:px-3 py-2 bg-[#0C1F3A] border border-[#1E457A] rounded-lg text-white font-semibold text-xs focus:outline-none focus:border-cyan-400"
                  />
                </div>

                {/* Deductions */}
                <div>
                  <label className="block text-[11px] font-semibold text-rose-300 mb-1">
                    Deductions ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={deduction}
                    onChange={(e) => setDeduction(e.target.value)}
                    className="w-full px-2.5 sm:px-3 py-2 bg-[#0C1F3A] border border-rose-800/60 rounded-lg text-rose-300 font-semibold text-xs focus:outline-none focus:border-rose-400"
                  />
                </div>
              </div>

              {/* Computed Net Salary Banner */}
              <div className="mt-3 p-3 rounded-lg bg-gradient-to-r from-[#102B52] to-[#143463] border border-cyan-500/40 flex items-start sm:items-center justify-between flex-col sm:flex-row gap-2">
                <div>
                  <span className="text-xs text-slate-300 font-medium">Final Computed Net Salary:</span>
                  <div className="text-[11px] text-cyan-300/80 font-mono mt-0.5">
                    ${b.toFixed(2)} + ${a.toFixed(2)} + ${bon.toFixed(2)} - ${ded.toFixed(2)}
                  </div>
                </div>
                <div className="text-lg sm:text-xl font-black text-emerald-400 tracking-tight">
                  {formatCurrency(netSalary)}
                </div>
              </div>
            </div>

            {/* Payment Source Selection & Live Balance Guard */}
            <div className="bg-[#07162B] border border-[#163765] rounded-xl p-3 sm:p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="text-xs font-bold text-slate-200">
                  Disbursement Payment Source <span className="text-rose-400">*</span>
                </label>
                <div className="text-xs">
                  <span className="text-slate-400">Available: </span>
                  <span className={`font-bold ${isSufficient ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {loadingBalances ? 'Checking...' : formatCurrency(selectedBalance)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {PAYMENT_SOURCES.map((source) => {
                  const bal = balances[source] ?? 0
                  const selected = paymentMethod === source
                  const hasEnough = bal >= netSalary

                  return (
                    <button
                      key={source}
                      type="button"
                      onClick={() => setPaymentMethod(source)}
                      className={`p-2 sm:p-2.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between ${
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

              {/* Insufficient Funds Warning */}
              {!isSufficient && (
                <div className="flex items-center gap-2 p-3 bg-rose-950/60 border border-rose-500/50 rounded-lg text-rose-200 text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                  <div>
                    <span className="font-bold">Insufficient funds in {paymentMethod}! </span>
                    Shortfall: <span className="font-mono font-bold">{formatCurrency(shortfall)}</span>.
                    Please select another account with sufficient funds.
                  </div>
                </div>
              )}
            </div>

            {/* Dynamic Salary Month with Full Validation */}
            <div className="bg-[#0C1F3A] border border-[#1E457A] rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between min-h-[22px]">
                <div className="flex items-center gap-1.5">
                  <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wide">
                    Salary Month <span className="text-cyan-400">*</span>
                  </label>
                  {(() => {
                    const { month, year } = parseSalaryMonth(activeSalaryMonth)
                    const now = new Date()
                    const isCurrent = year === now.getFullYear() && month === MONTH_NAMES[now.getMonth()]
                    const isFuture =
                      year > now.getFullYear() ||
                      (year === now.getFullYear() && MONTH_NAMES.indexOf(month) > now.getMonth())
                    if (isCurrent) {
                      return (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          Current
                        </span>
                      )
                    }
                    if (isFuture) {
                      return (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          Future (Locked)
                        </span>
                      )
                    }
                    return (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-400 border border-slate-700">
                        Past Period
                      </span>
                    )
                  })()}
                </div>

                <div className="flex items-center gap-2">
                  {(() => {
                    const { month, year } = parseSalaryMonth(activeSalaryMonth)
                    const now = new Date()
                    const isCurrent = year === now.getFullYear() && month === MONTH_NAMES[now.getMonth()]
                    if (!isCurrent) {
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            const nowD = new Date()
                            setActiveSalaryMonth(`${MONTH_NAMES[nowD.getMonth()]} ${nowD.getFullYear()}`)
                          }}
                          className="text-[10px] text-cyan-400 hover:text-cyan-300 font-semibold underline cursor-pointer"
                          title="Reset to current calendar month"
                        >
                          Current Month
                        </button>
                      )
                    }
                    return null
                  })()}
                  {paymentDate && (
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date(paymentDate)
                        if (!isNaN(d.getTime())) {
                          const now = new Date()
                          const targetDate = d > now ? now : d
                          const m = MONTH_NAMES[targetDate.getMonth()]
                          const y = targetDate.getFullYear()
                          setActiveSalaryMonth(`${m} ${y}`)
                        }
                      }}
                      className="text-[10px] text-slate-400 hover:text-cyan-300 underline cursor-pointer"
                      title="Match Salary Month to Payment Date"
                    >
                      Match Date
                    </button>
                  )}
                </div>
              </div>

              {/* Unified Sleek Month Navigator */}
              <div className="flex items-center bg-[#07172E] border border-[#1C4173] hover:border-cyan-500/80 rounded-xl p-1 transition-all shadow-inner">
                {/* Previous Month */}
                <button
                  type="button"
                  onClick={() => {
                    const { month, year } = parseSalaryMonth(activeSalaryMonth)
                    const idx = MONTH_NAMES.indexOf(month)
                    const prevDate = new Date(year, idx - 1, 1)
                    setActiveSalaryMonth(`${MONTH_NAMES[prevDate.getMonth()]} ${prevDate.getFullYear()}`)
                  }}
                  className="w-8 h-8 rounded-lg bg-[#0F284C] hover:bg-[#183E75] text-slate-300 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  title="Previous Month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {/* Center Display with Interactive Month Calendar Trigger */}
                <div className="relative flex-1 mx-1.5 min-w-0">
                  <div className="w-full flex items-center justify-center gap-2 py-1.5 px-3 rounded-lg bg-[#0D2447] hover:bg-[#12315D] border border-[#1E457A] transition-colors cursor-pointer group">
                    <Calendar className="w-4 h-4 text-cyan-400 shrink-0 group-hover:scale-110 transition-transform" />
                    <span className="text-xs sm:text-sm font-bold text-white tracking-wide truncate">
                      {activeSalaryMonth}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-cyan-300 shrink-0" />
                  </div>

                  {/* Native Calendar Month Picker positioned over center button */}
                  <input
                    type="month"
                    value={toMonthInputValue(activeSalaryMonth)}
                    max={(() => {
                      const now = new Date()
                      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
                    })()}
                    onChange={e => {
                      if (e.target.value) {
                        const now = new Date()
                        const maxVal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
                        if (e.target.value > maxVal) {
                          showToast('Future salary months are not allowed for advance disbursement.', 'warning')
                          return
                        }
                        setActiveSalaryMonth(fromMonthInputValue(e.target.value))
                      }
                    }}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10"
                    title="Click to select month and year"
                  />
                </div>

                {/* Next Month (Disabled for Current & Future Months) */}
                {(() => {
                  const { month, year } = parseSalaryMonth(activeSalaryMonth)
                  const now = new Date()
                  const isCurrentOrFuture =
                    year > now.getFullYear() ||
                    (year === now.getFullYear() && MONTH_NAMES.indexOf(month) >= now.getMonth())

                  return (
                    <button
                      type="button"
                      disabled={isCurrentOrFuture}
                      onClick={() => {
                        if (isCurrentOrFuture) return
                        const idx = MONTH_NAMES.indexOf(month)
                        const nextDate = new Date(year, idx + 1, 1)
                        setActiveSalaryMonth(`${MONTH_NAMES[nextDate.getMonth()]} ${nextDate.getFullYear()}`)
                      }}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isCurrentOrFuture
                          ? 'bg-[#0B1A30] text-slate-600 cursor-not-allowed opacity-40'
                          : 'bg-[#0F284C] hover:bg-[#183E75] text-slate-300 hover:text-white cursor-pointer'
                      }`}
                      title={isCurrentOrFuture ? 'Cannot advance past current month' : 'Next Month'}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )
                })()}
              </div>

              {/* Future Month Alert */}
              {(() => {
                const { month, year } = parseSalaryMonth(activeSalaryMonth)
                const now = new Date()
                const isFuture =
                  year > now.getFullYear() ||
                  (year === now.getFullYear() && MONTH_NAMES.indexOf(month) > now.getMonth())

                if (!isFuture) return null

                return (
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-950/50 border border-amber-500/40 text-amber-300 text-[11px]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                    <span>Future month selected. Salary cannot be disbursed in advance.</span>
                  </div>
                )
              })()}
            </div>

            {/* Date, Ref, and Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full px-2.5 sm:px-3 py-2 bg-[#0C1F3A] border border-[#1E457A] rounded-lg text-white font-semibold text-xs focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Reference / Voucher No
                </label>
                <input
                  type="text"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  className="w-full px-2.5 sm:px-3 py-2 bg-[#0C1F3A] border border-[#1E457A] rounded-lg text-white font-semibold text-xs focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Payment Notes / Remarks
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional notes or bank transaction ID"
                  className="w-full px-2.5 sm:px-3 py-2 bg-[#0C1F3A] border border-[#1E457A] rounded-lg text-white text-xs focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          </div>

          {/* Pinned Action Footer (Always visible) */}
          <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[#08172E] border-t border-[#1E4378]">
            <div className="text-xs text-slate-300">
              <span className="hidden sm:inline text-slate-400">Net: </span>
              <span className="font-mono font-bold text-emerald-400 text-sm sm:text-base">
                {formatCurrency(netSalary)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-3 sm:px-4 py-2 rounded-xl bg-[#122A4E] hover:bg-[#183764] text-slate-300 text-xs font-semibold border border-[#1E4378] transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !isSufficient || netSalary <= 0 || (() => {
                  const { month, year } = parseSalaryMonth(activeSalaryMonth)
                  const now = new Date()
                  return year > now.getFullYear() || (year === now.getFullYear() && MONTH_NAMES.indexOf(month) > now.getMonth())
                })()}
                className="flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  {submitting ? 'Processing...' : `Confirm & Pay ${formatCurrency(netSalary)}`}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
