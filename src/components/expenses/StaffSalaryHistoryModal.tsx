'use client'

import React, { useState, useEffect } from 'react'
import {
  X,
  History,
  CheckCircle2,
  Clock,
  DollarSign,
  UserCheck,
  Calendar,
  CreditCard,
  FileText,
  AlertCircle
} from 'lucide-react'

interface StaffSalaryHistoryModalProps {
  isOpen: boolean
  onClose: () => void
  employeeId: number | null
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(val)
}

export default function StaffSalaryHistoryModal({
  isOpen,
  onClose,
  employeeId
}: StaffSalaryHistoryModalProps) {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen && employeeId) {
      fetchHistory()
    }
  }, [isOpen, employeeId])

  const fetchHistory = async () => {
    if (!employeeId) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/v1/admin/expenses/staff/${employeeId}/history`)
      if (!res.ok) {
        const errJson = await res.json()
        throw new Error(errJson.detail || 'Failed to load salary history')
      }
      const json = await res.json()
      setData(json)
    } catch (err: any) {
      console.error('Error fetching staff salary history:', err)
      setError(err.message || 'Error fetching history')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  const employee = data?.employee
  const history: any[] = data?.history || []
  const metrics = data?.metrics || { total_records: 0, total_paid: 0, total_pending: 0 }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-sm overflow-hidden">
      <div className="relative w-full max-w-3xl bg-[#091B33] border border-[#1E4378] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh] my-auto">
        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 bg-gradient-to-r from-[#0C1E3C] to-[#122C54] border-b border-[#1E4378]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-purple-600/30 shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                Staff Salary Disbursement History
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300">
                Complete payroll payment records & financial audit trail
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

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar min-h-0">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-3">
              <div className="w-8 h-8 border-3 border-cyan-400 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-slate-400">Loading payroll history records...</p>
            </div>
          ) : error ? (
            <div className="p-4 bg-rose-950/40 border border-rose-800/40 rounded-xl text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          ) : employee ? (
            <>
              {/* Employee Summary Card */}
              <div className="bg-[#0C1E38] border border-[#1A3F73] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-lg font-black text-white shadow-md">
                    {employee.full_name?.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">{employee.full_name}</h3>
                    <p className="text-xs text-slate-400">
                      {employee.role} • <span className="text-cyan-400">{employee.department}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{employee.email}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:border-l sm:border-[#1A3F73] sm:pl-4">
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-bold">Base Salary</div>
                    <div className="text-sm font-black text-slate-200">
                      {formatCurrency(employee.base_salary || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-bold">Total Paid To Date</div>
                    <div className="text-sm font-black text-emerald-400">
                      {formatCurrency(metrics.total_paid)}
                    </div>
                  </div>
                </div>
              </div>

              {/* History Table */}
              <div className="bg-[#07162B] border border-[#163765] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-[#0C1E3A] border-b border-[#163765] flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">
                    Disbursement Ledger ({history.length} records)
                  </span>
                  <span className="text-[11px] text-cyan-400 font-mono">
                    All Historical Months
                  </span>
                </div>

                {history.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No salary disbursement records found for this employee yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#163765] bg-[#0A1A33] text-[11px] text-slate-400 font-semibold">
                          <th className="py-2.5 px-3">Salary Month</th>
                          <th className="py-2.5 px-3">Payment Date</th>
                          <th className="py-2.5 px-3">Breakdown</th>
                          <th className="py-2.5 px-3">Net Paid</th>
                          <th className="py-2.5 px-3">Source & Ref</th>
                          <th className="py-2.5 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#132A4D]">
                        {history.map((record) => {
                          const isPaid = record.payment_status === 'Paid'
                          return (
                            <tr key={record.id} className="hover:bg-[#0C1F3B]/60 transition-colors">
                              <td className="py-2.5 px-3 font-bold text-white">
                                {record.salary_month || 'N/A'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-300 font-mono text-[11px]">
                                {record.payment_date
                                  ? new Date(record.payment_date).toLocaleDateString()
                                  : new Date(record.expense_date).toLocaleDateString()}
                              </td>
                              <td className="py-2.5 px-3 text-slate-400 text-[11px]">
                                <div>Basic: ${record.basic_salary?.toFixed(2) || '0.00'}</div>
                                {(record.allowance > 0 || record.bonus > 0 || record.deduction > 0) && (
                                  <div className="text-[10px] text-slate-500">
                                    +${record.allowance || 0} allw | +${record.bonus || 0} bon | -${record.deduction || 0} ded
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-emerald-400 font-mono text-sm">
                                {formatCurrency(record.amount)}
                              </td>
                              <td className="py-2.5 px-3 text-slate-300">
                                <div className="font-semibold text-cyan-300">{record.payment_method}</div>
                                {record.reference_no && (
                                  <div className="text-[10px] text-slate-500 font-mono truncate max-w-[120px]">
                                    {record.reference_no}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                {isPaid ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Paid
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                                    <Clock className="w-3 h-3" />
                                    Pending
                                  </span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>

        {/* Pinned Footer */}
        <div className="shrink-0 px-4 sm:px-6 py-3 bg-[#0C1E3C] border-t border-[#1E4378] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#14315C] hover:bg-[#1E447E] text-slate-200 text-xs font-semibold border border-[#234B88] transition-all cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
