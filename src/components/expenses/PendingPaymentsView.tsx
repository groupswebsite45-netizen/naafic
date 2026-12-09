'use client'

import React, { useState, useEffect, useMemo } from 'react'
import {
  Clock,
  DollarSign,
  AlertTriangle,
  Building2,
  Zap,
  Droplet,
  Globe,
  Wrench,
  UserCheck,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  Calendar,
  AlertCircle
} from 'lucide-react'
import PayPendingExpenseModal from './PayPendingExpenseModal'

interface PendingExpense {
  id: number
  expense_no: string
  category: string
  sub_category?: string | null
  title: string
  description?: string | null
  amount: number
  expense_date: string
  paid_to: string
  payment_method: string
  payment_status: 'Pending'
  created_at: string
}

interface PendingPaymentsViewProps {
  showToast: (message: string, type?: 'success' | 'error' | 'warning') => void
  onExpensePaid?: () => void
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(val)
}

export default function PendingPaymentsView({
  showToast,
  onExpensePaid
}: PendingPaymentsViewProps) {
  const [expenses, setExpenses] = useState<PendingExpense[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')

  // Pay Modal
  const [selectedExpenseForPay, setSelectedExpenseForPay] = useState<PendingExpense | null>(null)
  const [isPayModalOpen, setIsPayModalOpen] = useState(false)

  const fetchPendingExpenses = async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      params.set('status', 'Pending')
      params.set('payment_status', 'Pending')
      params.set('limit', '100')
      if (search.trim()) params.set('search', search.trim())
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter)

      const res = await fetch(`/api/v1/admin/expenses?${params.toString()}`)
      if (!res.ok) {
        const errJson = await res.json()
        throw new Error(errJson.detail || 'Failed to fetch pending expenses')
      }
      const data = await res.json()
      setExpenses(data.expenses || [])
    } catch (err: any) {
      console.error('Error fetching pending expenses:', err)
      setError(err.message || 'Error fetching pending expenses')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchPendingExpenses()
  }, [categoryFilter, search])

  const totalPendingAmount = useMemo(() => {
    return expenses.reduce((sum, e) => sum + e.amount, 0)
  }, [expenses])

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Staff Salaries':
        return UserCheck
      case 'Rent':
        return Building2
      case 'Electricity':
        return Zap
      case 'Water':
        return Droplet
      case 'Internet':
        return Globe
      case 'Maintenance & Repairs':
        return Wrench
      default:
        return DollarSign
    }
  }

  const getCategoryBadgeClass = (category: string) => {
    switch (category) {
      case 'Staff Salaries':
        return 'bg-blue-500/20 text-blue-300 border-blue-500/30'
      case 'Rent':
        return 'bg-purple-500/20 text-purple-300 border-purple-500/30'
      case 'Electricity':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/30'
      case 'Water':
        return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
      case 'Internet':
        return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
      case 'Maintenance & Repairs':
        return 'bg-orange-500/20 text-orange-300 border-orange-500/30'
      default:
        return 'bg-slate-500/20 text-slate-300 border-slate-500/30'
    }
  }

  const handleOpenPay = (expense: PendingExpense) => {
    setSelectedExpenseForPay(expense)
    setIsPayModalOpen(true)
  }

  const handleSuccessPay = () => {
    fetchPendingExpenses()
    if (onExpensePaid) onExpensePaid()
  }

  return (
    <div className="space-y-5">
      {/* Pending Banner Alert */}
      <div className="bg-gradient-to-r from-[#2B1713] via-[#381F19] to-[#24130F] border border-amber-500/40 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-lg shadow-amber-500/30 shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-white tracking-wide flex items-center gap-2">
              <span>Pending Operational Expenses</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono">
                {expenses.length} Unsettled
              </span>
            </h2>
            <p className="text-xs text-amber-200/80">
              Outstanding bills, utility invoices & staff payroll awaiting disbursement.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 self-end sm:self-auto">
          <div className="text-right">
            <div className="text-[11px] text-amber-300 uppercase font-semibold">Total Amount Due</div>
            <div className="text-2xl font-black text-rose-400 font-mono tracking-tight">
              {formatCurrency(totalPendingAmount)}
            </div>
          </div>
          <button
            onClick={fetchPendingExpenses}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#44231B] hover:bg-[#572C22] text-amber-200 text-xs font-semibold border border-amber-600/40 transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-300 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="bg-[#0B1E38] border border-[#1A3D6E] rounded-xl p-3 flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search pending bills by title, vendor, ID..."
            className="w-full pl-9 pr-3 py-2 bg-[#08172E] border border-[#1A3D6E] rounded-lg text-white placeholder-slate-500 text-xs focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 bg-[#08172E] border border-[#1A3D6E] rounded-lg text-white text-xs focus:outline-none focus:border-cyan-400 cursor-pointer w-full md:w-auto"
          >
            <option value="ALL">All Categories</option>
            <option value="Staff Salaries">Staff Salaries</option>
            <option value="Rent">Rent</option>
            <option value="Electricity">Electricity</option>
            <option value="Water">Water</option>
            <option value="Internet">Internet</option>
            <option value="Maintenance & Repairs">Maintenance & Repairs</option>
            <option value="Other Expenses">Other Expenses</option>
          </select>
        </div>
      </div>

      {/* Pending Table */}
      <div className="bg-[#0B1E38] border border-[#1A3D6E] rounded-2xl overflow-hidden shadow-xl">
        <div className="px-5 py-3.5 bg-[#0C2240] border-b border-[#1A3D6E] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Awaiting Settlement Queue ({expenses.length} Records)
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 font-mono">
            Single Financial Transaction Processing
          </span>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center space-y-3">
            <div className="w-8 h-8 border-3 border-amber-400 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-slate-400">Loading pending bills and vouchers...</p>
          </div>
        ) : error ? (
          <div className="p-6 text-center text-rose-300 text-xs">
            <AlertCircle className="w-6 h-6 mx-auto mb-2 text-rose-400" />
            <span>{error}</span>
          </div>
        ) : expenses.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400 space-y-2">
            <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500/60" />
            <p className="text-sm font-semibold text-slate-300">All Expenses Settled!</p>
            <p className="text-slate-500">There are currently no outstanding or overdue expense records.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1A3D6E] bg-[#08172E] text-[11px] text-slate-400 uppercase font-semibold">
                  <th className="py-3 px-4">Expense Details</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Payee / Vendor</th>
                  <th className="py-3 px-4">Date Recorded</th>
                  <th className="py-3 px-4">Amount Due</th>
                  <th className="py-3 px-4">Target Source</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#132E52]">
                {expenses.map((expense) => {
                  const CategoryIcon = getCategoryIcon(expense.category)
                  const categoryBadge = getCategoryBadgeClass(expense.category)

                  return (
                    <tr
                      key={expense.id}
                      className="hover:bg-[#0E274A]/60 transition-colors"
                    >
                      {/* Expense Details */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-white text-sm">{expense.title}</div>
                        <div className="text-[11px] text-slate-400 font-mono flex items-center gap-1.5 mt-0.5">
                          <span className="text-cyan-400">{expense.expense_no}</span>
                          {expense.sub_category && (
                            <span>• {expense.sub_category}</span>
                          )}
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${categoryBadge}`}
                        >
                          <CategoryIcon className="w-3.5 h-3.5" />
                          <span>{expense.category}</span>
                        </span>
                      </td>

                      {/* Payee */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-200">{expense.paid_to}</div>
                      </td>

                      {/* Date */}
                      <td className="py-3 px-4 text-slate-300 font-mono text-[11px]">
                        {new Date(expense.expense_date).toLocaleDateString()}
                      </td>

                      {/* Amount Due */}
                      <td className="py-3 px-4">
                        <div className="text-base font-black text-rose-400 font-mono">
                          {formatCurrency(expense.amount)}
                        </div>
                      </td>

                      {/* Target Source */}
                      <td className="py-3 px-4 text-slate-300 font-medium">
                        <span className="text-cyan-300">{expense.payment_method || 'Cash'}</span>
                      </td>

                      {/* Action */}
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleOpenPay(expense)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all active:scale-[0.98] cursor-pointer"
                        >
                          <DollarSign className="w-3.5 h-3.5" />
                          <span>Pay Now</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pay Modal */}
      {isPayModalOpen && selectedExpenseForPay && (
        <PayPendingExpenseModal
          isOpen={isPayModalOpen}
          onClose={() => {
            setIsPayModalOpen(false)
            setSelectedExpenseForPay(null)
          }}
          expense={selectedExpenseForPay}
          onSuccess={handleSuccessPay}
          showToast={showToast}
        />
      )}
    </div>
  )
}
