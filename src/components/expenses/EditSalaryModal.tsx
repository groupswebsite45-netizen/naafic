'use client'

import React, { useState, useEffect } from 'react'
import {
  X,
  DollarSign,
  UserCheck,
  CheckCircle2,
  Building2,
  Briefcase,
  AlertCircle,
  TrendingUp,
  Save
} from 'lucide-react'

interface StaffPayrollItem {
  id: number
  full_name: string
  email: string
  role: string
  department: string
  phone?: string | null
  avatar_url?: string | null
  base_salary: number
  status: string
}

interface EditSalaryModalProps {
  isOpen: boolean
  onClose: () => void
  staff: StaffPayrollItem | null
  salaryMonth?: string
  onSuccess: (updatedStaffId: number, newSalary: number) => void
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

export default function EditSalaryModal({
  isOpen,
  onClose,
  staff,
  salaryMonth,
  onSuccess,
  showToast
}: EditSalaryModalProps) {
  const [newSalary, setNewSalary] = useState<string>('')
  const [reason, setReason] = useState<string>('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (staff) {
      setNewSalary(String(staff.base_salary || 0))
      setReason('')
    }
  }, [staff, isOpen])

  if (!isOpen || !staff) return null

  const currentSalary = staff.base_salary || 0
  const parsedNewSalary = parseFloat(newSalary) || 0
  const difference = parsedNewSalary - currentSalary
  const percentChange = currentSalary > 0 ? (difference / currentSalary) * 100 : 0

  const handleQuickAdjust = (delta: number) => {
    const val = Math.max(0, parsedNewSalary + delta)
    setNewSalary(String(Math.round(val * 100) / 100))
  }

  const handlePercentAdjust = (percent: number) => {
    const val = Math.max(0, currentSalary * (1 + percent / 100))
    setNewSalary(String(Math.round(val * 100) / 100))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (isNaN(parsedNewSalary) || parsedNewSalary < 0) {
      showToast('Base salary must be a valid positive number or zero.', 'error')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/v1/admin/expenses/staff/update-salary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: staff.id,
          base_salary: parsedNewSalary,
          salary_month: salaryMonth,
          reason: reason.trim() || undefined
        })
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to update base salary')
      }

      showToast(data.message || `Salary updated for ${staff.full_name}!`, 'success')
      onSuccess(staff.id, parsedNewSalary)
      onClose()
    } catch (err: any) {
      showToast(err.message || 'Error updating salary', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-sm overflow-hidden">
      <div className="relative w-full max-w-lg bg-[#091B33] border border-[#1E4378] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh] my-auto">
        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 bg-gradient-to-r from-[#0C1E3C] to-[#122C54] border-b border-[#1E4378]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-600/30 shrink-0">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                Edit Staff Base Salary
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300">
                Update compensation record • EMP-{staff.id}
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
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 custom-scrollbar">
            {/* Employee Profile Card */}
            <div className="bg-[#0C1E38] border border-[#1A3F73] rounded-xl p-3.5 flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-white text-sm shadow-md shrink-0">
                {staff.full_name?.charAt(0)?.toUpperCase() || 'S'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-white truncate">{staff.full_name}</div>
                <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                  <span className="text-cyan-300 font-medium">{staff.department}</span>
                  <span>•</span>
                  <span>{staff.role}</span>
                </div>
                <div className="text-[11px] text-slate-500 font-mono mt-0.5">{staff.email}</div>
              </div>
            </div>

            {/* Current vs New Salary Comparison */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#08172E] border border-[#1A3D6E] rounded-xl p-3">
                <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-1">
                  Current Base Salary
                </span>
                <span className="text-base sm:text-lg font-black font-mono text-slate-300">
                  {formatCurrency(currentSalary)}
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">Active commitment</span>
              </div>

              <div className="bg-[#08172E] border border-cyan-500/40 rounded-xl p-3">
                <span className="text-[10px] font-semibold uppercase text-cyan-400 block mb-1">
                  New Base Salary
                </span>
                <span className="text-base sm:text-lg font-black font-mono text-cyan-300">
                  {formatCurrency(parsedNewSalary)}
                </span>
                <span className="text-[10px] text-cyan-400/80 block mt-0.5">
                  {difference > 0 ? (
                    <span className="text-emerald-400 font-semibold">
                      +{formatCurrency(difference)} (+{percentChange.toFixed(1)}%)
                    </span>
                  ) : difference < 0 ? (
                    <span className="text-rose-400 font-semibold">
                      {formatCurrency(difference)} ({percentChange.toFixed(1)}%)
                    </span>
                  ) : (
                    'No change'
                  )}
                </span>
              </div>
            </div>

            {/* New Salary Input Field */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                New Base Salary Amount ($) <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-cyan-400 font-bold text-sm">
                  $
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={newSalary}
                  onChange={(e) => setNewSalary(e.target.value)}
                  placeholder="0.00"
                  className="w-full pl-8 pr-3 py-2.5 bg-[#0C1F3A] border border-[#1E457A] rounded-xl text-white font-mono font-bold text-sm focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            {/* Quick Presets / Adjustments */}
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1.5">
                Quick Adjustments:
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => handleQuickAdjust(50)}
                  className="px-2.5 py-1 rounded-lg bg-[#122A4E] hover:bg-[#183764] text-slate-200 text-xs font-semibold border border-[#1E4378] transition-colors cursor-pointer"
                >
                  +$50
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAdjust(100)}
                  className="px-2.5 py-1 rounded-lg bg-[#122A4E] hover:bg-[#183764] text-slate-200 text-xs font-semibold border border-[#1E4378] transition-colors cursor-pointer"
                >
                  +$100
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAdjust(200)}
                  className="px-2.5 py-1 rounded-lg bg-[#122A4E] hover:bg-[#183764] text-slate-200 text-xs font-semibold border border-[#1E4378] transition-colors cursor-pointer"
                >
                  +$200
                </button>
                <button
                  type="button"
                  onClick={() => handlePercentAdjust(5)}
                  className="px-2.5 py-1 rounded-lg bg-[#122A4E] hover:bg-[#183764] text-cyan-300 text-xs font-semibold border border-[#1E4378] transition-colors cursor-pointer"
                >
                  +5%
                </button>
                <button
                  type="button"
                  onClick={() => handlePercentAdjust(10)}
                  className="px-2.5 py-1 rounded-lg bg-[#122A4E] hover:bg-[#183764] text-cyan-300 text-xs font-semibold border border-[#1E4378] transition-colors cursor-pointer"
                >
                  +10%
                </button>
                <button
                  type="button"
                  onClick={() => setNewSalary(String(currentSalary))}
                  className="px-2.5 py-1 rounded-lg bg-[#122A4E] hover:bg-[#183764] text-slate-400 text-xs font-semibold border border-[#1E4378] transition-colors cursor-pointer ml-auto"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Note / Reason */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Revision Reason / Note <span className="text-slate-500 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Annual merit review, role promotion, contract adjustment"
                className="w-full px-3 py-2 bg-[#0C1F3A] border border-[#1E457A] rounded-xl text-white text-xs focus:outline-none focus:border-cyan-400 placeholder-slate-500"
              />
            </div>
          </div>

          {/* Pinned Action Footer */}
          <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#08172E] border-t border-[#1E4378]">
            <div className="text-xs text-slate-400">
              Salary: <span className="font-mono font-bold text-white">{formatCurrency(parsedNewSalary)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-[#122A4E] hover:bg-[#183764] text-slate-300 text-xs font-semibold border border-[#1E4378] transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || isNaN(parsedNewSalary) || parsedNewSalary < 0}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white text-xs font-bold shadow-lg shadow-cyan-600/30 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Save className="w-4 h-4 shrink-0" />
                <span>{submitting ? 'Saving...' : 'Save Base Salary'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
