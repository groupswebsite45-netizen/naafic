'use client'

import React, { useState, useEffect, useMemo } from 'react'
import {
  Users,
  Search,
  Filter,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  UserCheck,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  History,
  AlertCircle,
  AlertTriangle,
  Zap,
  RefreshCw,
  Building2,
  ArrowUpDown,
  Pencil
} from 'lucide-react'
import PaySalaryModal from './PaySalaryModal'
import BulkPayrollModal from './BulkPayrollModal'
import StaffSalaryHistoryModal from './StaffSalaryHistoryModal'
import EditSalaryModal from './EditSalaryModal'
import QuickOneClickPayrollModal from './QuickOneClickPayrollModal'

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
  is_paid: boolean
  expense_record?: {
    id: number
    expense_no: string
    amount: number
    payment_status: string
    payment_date?: string | null
    payment_method: string
    reference_no?: string | null
  } | null
}

interface PayrollSummary {
  total_staff: number
  paid_count: number
  pending_count: number
  total_paid_amount: number
  total_pending_amount: number
  estimated_monthly_budget: number
}

interface StaffPayrollViewProps {
  showToast: (message: string, type?: 'success' | 'error' | 'warning') => void
  onExpenseCreated?: () => void
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(val)
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

const parseSalaryMonth = (str: string) => {
  if (!str) {
    const d = new Date()
    return { month: MONTH_NAMES[d.getMonth()], year: d.getFullYear(), date: new Date(d.getFullYear(), d.getMonth(), 1) }
  }
  const parts = str.trim().split(/\s+/)
  if (parts.length >= 2) {
    const m = parts[0]
    const y = parseInt(parts[1], 10)
    const idx = MONTH_NAMES.indexOf(m)
    if (idx !== -1 && !isNaN(y)) {
      return { month: m, year: y, date: new Date(y, idx, 1) }
    }
  }
  const d = new Date(str)
  if (!isNaN(d.getTime())) {
    return { month: MONTH_NAMES[d.getMonth()], year: d.getFullYear(), date: new Date(d.getFullYear(), d.getMonth(), 1) }
  }
  const now = new Date()
  return { month: MONTH_NAMES[now.getMonth()], year: now.getFullYear(), date: new Date(now.getFullYear(), now.getMonth(), 1) }
}

export default function StaffPayrollView({
  showToast,
  onExpenseCreated
}: StaffPayrollViewProps) {
  // Current Month State
  const now = new Date()
  const defaultMonthName = now.toLocaleString('en-US', { month: 'long', year: 'numeric' })
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonthName)
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [search, setSearch] = useState<string>('')

  // Data states
  const [staffList, setStaffList] = useState<StaffPayrollItem[]>([])
  const [departments, setDepartments] = useState<string[]>([])
  const [summary, setSummary] = useState<PayrollSummary>({
    total_staff: 0,
    paid_count: 0,
    pending_count: 0,
    total_paid_amount: 0,
    total_pending_amount: 0,
    estimated_monthly_budget: 0
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Modals
  const [selectedStaffForPay, setSelectedStaffForPay] = useState<StaffPayrollItem | null>(null)
  const [isPayModalOpen, setIsPayModalOpen] = useState(false)
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false)
  const [isOneClickModalOpen, setIsOneClickModalOpen] = useState(false)
  const [staffForEditSalary, setStaffForEditSalary] = useState<StaffPayrollItem | null>(null)
  const [isEditSalaryModalOpen, setIsEditSalaryModalOpen] = useState(false)
  const [historyStaffId, setHistoryStaffId] = useState<number | null>(null)
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false)

  const handleOpenEditSalary = (staff: StaffPayrollItem) => {
    setStaffForEditSalary(staff)
    setIsEditSalaryModalOpen(true)
  }

  const handleSalaryUpdated = (staffId: number, newSalary: number) => {
    setStaffList(prev => prev.map(s => s.id === staffId ? { ...s, base_salary: newSalary } : s))
    fetchStaffPayroll()
    if (onExpenseCreated) onExpenseCreated()
  }

  const fetchStaffPayroll = async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      params.set('salary_month', selectedMonth)
      if (departmentFilter !== 'ALL') params.set('department', departmentFilter)
      if (statusFilter !== 'ALL') params.set('status', statusFilter)
      if (search.trim()) params.set('search', search.trim())

      const res = await fetch(`/api/v1/admin/expenses/staff-payroll?${params.toString()}`)
      if (!res.ok) {
        const errJson = await res.json()
        throw new Error(errJson.detail || 'Failed to load staff payroll data')
      }
      const data = await res.json()
      setStaffList(data.staff || [])
      setDepartments(data.departments || [])
      setSummary(data.summary || {
        total_staff: 0,
        paid_count: 0,
        pending_count: 0,
        total_paid_amount: 0,
        total_pending_amount: 0,
        estimated_monthly_budget: 0
      })
    } catch (err: any) {
      console.error('Error in fetchStaffPayroll:', err)
      setError(err.message || 'Error fetching staff payroll')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchStaffPayroll()
  }, [selectedMonth, departmentFilter, statusFilter, search])

  // Month Validation Helpers
  const currentMonthDate = useMemo(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  }, [])

  const selectedMonthInfo = useMemo(() => {
    return parseSalaryMonth(selectedMonth)
  }, [selectedMonth])

  const isCurrentMonth = selectedMonthInfo.date.getTime() === currentMonthDate.getTime()
  const isFutureMonth = selectedMonthInfo.date.getTime() > currentMonthDate.getTime()
  const isPastMonth = selectedMonthInfo.date.getTime() < currentMonthDate.getTime()

  // Month navigation helpers with strict validation
  const handlePrevMonth = () => {
    const prevDate = new Date(selectedMonthInfo.year, MONTH_NAMES.indexOf(selectedMonthInfo.month) - 1, 1)
    setSelectedMonth(`${MONTH_NAMES[prevDate.getMonth()]} ${prevDate.getFullYear()}`)
  }

  const handleNextMonth = () => {
    const nextDate = new Date(selectedMonthInfo.year, MONTH_NAMES.indexOf(selectedMonthInfo.month) + 1, 1)
    if (nextDate.getTime() > currentMonthDate.getTime()) {
      showToast('Validation Warning: Cannot advance past current month. Future periods are locked.', 'warning')
      return
    }
    setSelectedMonth(`${MONTH_NAMES[nextDate.getMonth()]} ${nextDate.getFullYear()}`)
  }

  const pendingStaffForBulk = useMemo(() => {
    return staffList
      .filter(s => !s.is_paid)
      .map(s => ({
        id: s.id,
        full_name: s.full_name,
        role: s.role,
        department: s.department,
        base_salary: s.base_salary,
        phone: s.phone
      }))
  }, [staffList])

  const handleOpenPay = (staff: StaffPayrollItem) => {
    setSelectedStaffForPay(staff)
    setIsPayModalOpen(true)
  }

  const handleOpenHistory = (staffId: number) => {
    setHistoryStaffId(staffId)
    setIsHistoryModalOpen(true)
  }

  const handleSuccessPay = () => {
    fetchStaffPayroll()
    if (onExpenseCreated) onExpenseCreated()
  }

  return (
    <div className="space-y-5">
      {/* Month Selector & Bulk Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-[#0C1E3C] via-[#0E2850] to-[#0A1A33] border border-[#1C4378] p-4 rounded-2xl shadow-xl">
        {/* Month Navigation with Strict Validation */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-600/30 shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Payroll Month</span>
              {/* Validation Status Badge */}
              {isCurrentMonth ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Current Month
                </span>
              ) : isPastMonth ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  Past Period
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  <AlertCircle className="w-3 h-3 text-rose-400" />
                  Future Period (Locked)
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 mt-1">
              {/* Previous Month */}
              <button
                type="button"
                onClick={handlePrevMonth}
                className="w-7 h-7 rounded-lg bg-[#14315C] hover:bg-[#1E447E] text-slate-300 hover:text-white flex items-center justify-center transition-all cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {/* Month Display & Interactive Month Picker with Max Validation */}
              <div className="relative flex items-center">
                <span className="text-sm sm:text-base font-black text-white px-2.5 py-0.5 rounded-lg bg-[#08172E] border border-[#1A3D6E] flex items-center gap-1.5 hover:border-cyan-400 transition-colors cursor-pointer">
                  <span>{selectedMonth}</span>
                  <Calendar className="w-3.5 h-3.5 text-cyan-400 pointer-events-none" />
                </span>
                <input
                  type="month"
                  max={`${currentMonthDate.getFullYear()}-${String(currentMonthDate.getMonth() + 1).padStart(2, '0')}`}
                  value={`${selectedMonthInfo.year}-${String(MONTH_NAMES.indexOf(selectedMonthInfo.month) + 1).padStart(2, '0')}`}
                  onChange={(e) => {
                    if (e.target.value) {
                      const [y, m] = e.target.value.split('-')
                      const mIdx = parseInt(m, 10) - 1
                      if (mIdx >= 0 && mIdx < 12) {
                        const targetD = new Date(parseInt(y, 10), mIdx, 1)
                        if (targetD.getTime() > currentMonthDate.getTime()) {
                          showToast('Validation Error: Cannot select future months for payroll.', 'warning')
                          return
                        }
                        setSelectedMonth(`${MONTH_NAMES[mIdx]} ${y}`)
                      }
                    }
                  }}
                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10"
                  title="Click to jump to another month (Validated up to current month)"
                />
              </div>

              {/* Next Month (Locked at Current/Future Month) */}
              <button
                type="button"
                onClick={handleNextMonth}
                disabled={isCurrentMonth || isFutureMonth}
                className="w-7 h-7 rounded-lg bg-[#14315C] hover:bg-[#1E447E] text-slate-300 hover:text-white flex items-center justify-center transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title={isCurrentMonth || isFutureMonth ? "Validation: Cannot navigate past current month (Payroll locked)" : "Next Month"}
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Return to Current Month */}
              {isPastMonth && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(defaultMonthName)}
                  className="ml-1 text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold underline cursor-pointer"
                  title={`Return to ${defaultMonthName}`}
                >
                  Return to Current
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Bulk Action & Refresh */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={fetchStaffPayroll}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#122A4E] hover:bg-[#183764] text-slate-200 text-xs font-semibold border border-[#1E4378] transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={() => setIsOneClickModalOpen(true)}
            disabled={isFutureMonth || pendingStaffForBulk.length === 0}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white text-xs font-black shadow-lg shadow-emerald-600/30 transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            title={isFutureMonth ? 'Disbursement locked for future months' : 'Disburse all pending staff payroll in 1-Click'}
          >
            <Zap className="w-4 h-4 fill-current text-white animate-pulse" />
            <span>⚡ 1-Click Pay All ({pendingStaffForBulk.length})</span>
          </button>

          <button
            onClick={() => setIsBulkModalOpen(true)}
            disabled={isFutureMonth || pendingStaffForBulk.length === 0}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#122A4E] hover:bg-[#183764] text-slate-200 text-xs font-bold border border-[#1E4378] transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            title={isFutureMonth ? 'Disbursement locked for future months' : 'Select staff for bulk payroll'}
          >
            <Users className="w-4 h-4 text-cyan-400" />
            <span>Select & Bulk Pay ({pendingStaffForBulk.length})</span>
          </button>
        </div>
      </div>

      {/* Future Month Validation Warning Banner */}
      {isFutureMonth && (
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-950/70 border border-amber-500/60 text-amber-200 text-xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <strong className="block text-amber-300">Validation Notice: Future Month Selected ({selectedMonth})</strong>
              <span>Salary disbursements are locked for future periods. You can review staff commitments, but advance payouts are disabled.</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedMonth(defaultMonthName)}
            className="px-3 py-1.5 rounded-lg bg-amber-600/40 hover:bg-amber-600/60 text-white font-bold text-xs border border-amber-400/50 shrink-0 transition-colors cursor-pointer"
          >
            Return to {defaultMonthName}
          </button>
        </div>
      )}

      {/* Monthly Payroll Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Total Active Staff */}
        <div className="bg-[#0B1E38] border border-[#1A3D6E] rounded-xl p-3.5 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>Total Staff</span>
            <Users className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-xl font-black text-white">{summary.total_staff}</div>
          <div className="text-[11px] text-cyan-300/70 mt-1">Active hospital personnel</div>
        </div>

        {/* Paid This Month */}
        <div className="bg-[#0B1E38] border border-emerald-500/30 rounded-xl p-3.5 shadow-md">
          <div className="flex items-center justify-between text-xs text-emerald-400 mb-1">
            <span>Paid This Month</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-black text-emerald-400">
            {formatCurrency(summary.total_paid_amount)}
          </div>
          <div className="text-[11px] text-emerald-300/70 mt-1">
            {summary.paid_count} staff members settled
          </div>
        </div>

        {/* Pending Payouts */}
        <div className="bg-[#0B1E38] border border-amber-500/30 rounded-xl p-3.5 shadow-md">
          <div className="flex items-center justify-between text-xs text-amber-400 mb-1">
            <span>Pending Payout</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-black text-amber-400">
            {formatCurrency(summary.total_pending_amount)}
          </div>
          <div className="text-[11px] text-amber-300/70 mt-1">
            {summary.pending_count} staff awaiting salary
          </div>
        </div>

        {/* Total Estimated Budget */}
        <div className="bg-[#0B1E38] border border-[#1A3D6E] rounded-xl p-3.5 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>Monthly Payroll Budget</span>
            <DollarSign className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-xl font-black text-white">
            {formatCurrency(summary.estimated_monthly_budget)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Base commitment</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#0B1E38] border border-[#1A3D6E] rounded-xl p-3 flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff by name, role, dept..."
            className="w-full pl-9 pr-3 py-2 bg-[#08172E] border border-[#1A3D6E] rounded-lg text-white placeholder-slate-500 text-xs focus:outline-none focus:border-cyan-400"
          />
        </div>

        {/* Filter Badges */}
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-[#08172E] border border-[#1A3D6E] rounded-lg text-white text-xs focus:outline-none focus:border-cyan-400 cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending Only ({summary.pending_count})</option>
            <option value="PAID">Paid Only ({summary.paid_count})</option>
          </select>

          {/* Department Filter */}
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="px-3 py-2 bg-[#08172E] border border-[#1A3D6E] rounded-lg text-white text-xs focus:outline-none focus:border-cyan-400 cursor-pointer"
          >
            <option value="ALL">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Staff Directory Table */}
      <div className="bg-[#0B1E38] border border-[#1A3D6E] rounded-2xl overflow-hidden shadow-xl">
        <div className="px-5 py-3.5 bg-[#0C2240] border-b border-[#1A3D6E] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Staff Payroll Directory ({staffList.length} Personnel)
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 font-mono">
            Month: <span className="text-cyan-300 font-bold">{selectedMonth}</span>
          </span>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center space-y-3">
            <div className="w-8 h-8 border-3 border-cyan-400 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-slate-400">Loading hospital staff records...</p>
          </div>
        ) : error ? (
          <div className="p-6 text-center text-rose-300 text-xs">
            <AlertCircle className="w-6 h-6 mx-auto mb-2 text-rose-400" />
            <span>{error}</span>
          </div>
        ) : staffList.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400 space-y-2">
            <Users className="w-8 h-8 mx-auto text-slate-600" />
            <p>No active hospital staff members match your criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1A3D6E] bg-[#08172E] text-[11px] text-slate-400 uppercase font-semibold">
                  <th className="py-3 px-4">Staff Member</th>
                  <th className="py-3 px-4">Department & Role</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Base Salary</th>
                  <th className="py-3 px-4">Status ({selectedMonth})</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#132E52]">
                {staffList.map((staff) => {
                  const isPaid = staff.is_paid
                  return (
                    <tr
                      key={staff.id}
                      className="hover:bg-[#0E274A]/60 transition-colors"
                    >
                      {/* Name & Avatar */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center font-bold text-white text-xs shadow-md shrink-0">
                            {(staff.full_name || staff.email || 'S').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-bold text-white">{staff.full_name || staff.email}</div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              EMP-{staff.id}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Department & Role */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-cyan-300">{staff.department}</div>
                        <div className="text-[11px] text-slate-400">{staff.role}</div>
                      </td>

                      {/* Contact */}
                      <td className="py-3 px-4 text-slate-300">
                        <div>{staff.email}</div>
                        {staff.phone && (
                          <div className="text-[11px] text-slate-500">{staff.phone}</div>
                        )}
                      </td>

                      {/* Base Salary */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-slate-200 font-mono text-sm">
                            {formatCurrency(staff.base_salary || 0)}
                          </span>
                          <button
                            onClick={() => handleOpenEditSalary(staff)}
                            title="Edit Base Salary"
                            className="p-1 rounded-md bg-[#14315C] hover:bg-[#1E447E] text-slate-400 hover:text-cyan-300 border border-[#234B88] transition-all cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </div>
                      </td>

                      {/* Month Status */}
                      <td className="py-3 px-4">
                        {isPaid ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" />
                              Paid
                            </span>
                            {staff.expense_record && (
                              <div className="text-[10px] text-slate-400 font-mono">
                                {staff.expense_record.payment_method} •{' '}
                                {staff.expense_record.expense_no}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            <Clock className="w-3 h-3" />
                            Pending
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {!isPaid ? (
                            <button
                              onClick={() => handleOpenPay(staff)}
                              disabled={isFutureMonth}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-bold shadow-md transition-all ${
                                isFutureMonth
                                  ? 'bg-slate-700/50 opacity-40 cursor-not-allowed'
                                  : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-emerald-600/20 active:scale-[0.98] cursor-pointer'
                              }`}
                              title={isFutureMonth ? 'Cannot pay salary for future months' : 'Pay Salary'}
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              <span>{isFutureMonth ? 'Locked' : 'Pay Salary'}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-emerald-400 font-semibold px-2 py-1">
                              Settled
                            </span>
                          )}

                          <button
                            onClick={() => handleOpenEditSalary(staff)}
                            title="Edit Staff Base Salary"
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#14315C] hover:bg-[#1E447E] text-slate-300 hover:text-cyan-300 text-xs font-semibold border border-[#234B88] transition-all cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-cyan-400" />
                            <span className="hidden sm:inline">Edit Salary</span>
                          </button>

                          <button
                            onClick={() => handleOpenHistory(staff.id)}
                            title="View Payment History"
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#14315C] hover:bg-[#1E447E] text-slate-300 hover:text-white text-xs font-semibold border border-[#234B88] transition-all cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5 text-purple-400" />
                            <span className="hidden sm:inline">History</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pay Salary Modal */}
      {isPayModalOpen && selectedStaffForPay && (
        <PaySalaryModal
          isOpen={isPayModalOpen}
          onClose={() => {
            setIsPayModalOpen(false)
            setSelectedStaffForPay(null)
          }}
          employee={selectedStaffForPay}
          salaryMonth={selectedMonth}
          onSuccess={handleSuccessPay}
          showToast={showToast}
        />
      )}

      {/* Bulk Payroll Modal */}
      {isBulkModalOpen && (
        <BulkPayrollModal
          isOpen={isBulkModalOpen}
          onClose={() => setIsBulkModalOpen(false)}
          salaryMonth={selectedMonth}
          pendingStaff={pendingStaffForBulk}
          onSuccess={handleSuccessPay}
          showToast={showToast}
        />
      )}

      {/* History Modal */}
      {isHistoryModalOpen && (
        <StaffSalaryHistoryModal
          isOpen={isHistoryModalOpen}
          onClose={() => {
            setIsHistoryModalOpen(false)
            setHistoryStaffId(null)
          }}
          employeeId={historyStaffId}
        />
      )}

      {/* 1-Click All Payroll Modal */}
      {isOneClickModalOpen && (
        <QuickOneClickPayrollModal
          isOpen={isOneClickModalOpen}
          onClose={() => setIsOneClickModalOpen(false)}
          salaryMonth={selectedMonth}
          pendingStaff={pendingStaffForBulk}
          onSuccess={handleSuccessPay}
          showToast={showToast}
        />
      )}

      {/* Edit Base Salary Modal */}
      {isEditSalaryModalOpen && staffForEditSalary && (
        <EditSalaryModal
          isOpen={isEditSalaryModalOpen}
          onClose={() => {
            setIsEditSalaryModalOpen(false)
            setStaffForEditSalary(null)
          }}
          staff={staffForEditSalary}
          salaryMonth={selectedMonth}
          onSuccess={handleSalaryUpdated}
          showToast={showToast}
        />
      )}
    </div>
  )
}
