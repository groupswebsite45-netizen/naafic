'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect } from 'react'
import {
  Wallet,
  Building2,
  Phone,
  RefreshCw,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  DollarSign
} from 'lucide-react'

interface PaymentSourceInfo {
  source: string
  balance: number
  inflow: number
  outflow: number
  baseFloat: number
  color: string
}

interface PaymentSourceBalancesWidgetProps {
  onRefresh?: () => void
  compact?: boolean
  onSelectSource?: (source: string) => void
  selectedSource?: string
  payments?: any[]
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(val)
}

const SUPPORTED_SOURCES = [
  'Cash',
  'Bank Transfer',
  'EVC Plus',
  'Zaad',
  'Sahal',
  'Mobile Money',
  'Credit Card'
] as const

const SOURCE_COLORS: Record<string, string> = {
  'Cash': '#10B981',
  'Bank Transfer': '#3B82F6',
  'EVC Plus': '#F59E0B',
  'Zaad': '#8B5CF6',
  'Sahal': '#EC4899',
  'Mobile Money': '#06B6D4',
  'Credit Card': '#6366F1'
}

function normalizeSourceName(method?: string | null): string {
  if (!method) return 'Cash'
  const m = method.trim().toLowerCase()
  if (m.includes('cash')) return 'Cash'
  if (m.includes('bank')) return 'Bank Transfer'
  if (m.includes('evc')) return 'EVC Plus'
  if (m.includes('zaad')) return 'Zaad'
  if (m.includes('sahal')) return 'Sahal'
  if (m.includes('card') || m.includes('credit')) return 'Credit Card'
  if (m.includes('mobile')) return 'Mobile Money'
  return 'Cash'
}

export default function PaymentSourceBalancesWidget({
  onRefresh,
  compact = false,
  onSelectSource,
  selectedSource,
  payments
}: PaymentSourceBalancesWidgetProps) {
  const [sources, setSources] = useState<PaymentSourceInfo[]>([])
  const [totalLiquidity, setTotalLiquidity] = useState(0)
  const [totalInflows, setTotalInflows] = useState(0)
  const [totalOutflows, setTotalOutflows] = useState(0)
  const [totalNetFlow, setTotalNetFlow] = useState(0)
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showMobileAccounts, setShowMobileAccounts] = useState(false)

  // Live calculation from passed payments array if available
  useEffect(() => {
    if (Array.isArray(payments) && payments.length > 0) {
      const map: Record<string, { inflow: number; outflow: number; balance: number }> = {}
      for (const s of SUPPORTED_SOURCES) {
        map[s] = { inflow: 0, outflow: 0, balance: 0 }
      }

      payments.forEach(p => {
        const isPaid = (p.status || 'Paid').toLowerCase() === 'paid'
        if (!isPaid) return
        const src = normalizeSourceName(p.payment_method)
        if (!map[src]) {
          map[src] = { inflow: 0, outflow: 0, balance: 0 }
        }
        const amt = Number(p.amount) || 0
        if (amt >= 0) {
          map[src].inflow += amt
          map[src].balance += amt
        } else {
          const outflow = Math.abs(amt)
          map[src].outflow += outflow
          map[src].balance -= outflow
        }
      })

      const list: PaymentSourceInfo[] = SUPPORTED_SOURCES.map(src => ({
        source: src,
        balance: Number((map[src]?.balance || 0).toFixed(2)),
        inflow: Number((map[src]?.inflow || 0).toFixed(2)),
        outflow: Number((map[src]?.outflow || 0).toFixed(2)),
        baseFloat: 0,
        color: SOURCE_COLORS[src] || '#38BDF8'
      }))

      const totLiq = list.reduce((acc, s) => acc + s.balance, 0)
      const totIn = list.reduce((acc, s) => acc + s.inflow, 0)
      const totOut = list.reduce((acc, s) => acc + s.outflow, 0)

      setSources(list)
      setTotalLiquidity(Number(totLiq.toFixed(2)))
      setTotalInflows(Number(totIn.toFixed(2)))
      setTotalOutflows(Number(totOut.toFixed(2)))
      setTotalNetFlow(Number((totIn - totOut).toFixed(2)))
      setLastUpdated(new Date())
      setLoading(false)
      setError(null)
    }
  }, [payments])

  const fetchBalances = async () => {
    try {
      setLoading(true)
      setError(null)
      const token = typeof window !== 'undefined' ? getTabToken() : null
      const headers: Record<string, string> = {}
      if (token) {
        headers['Authorization'] = `Bearer ${token}`
      }
      const res = await fetch('/api/v1/admin/expenses/payment-sources', { headers })
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        throw new Error(errorData.detail || errorData.message || 'Failed to load payment source balances')
      }
      const data = await res.json()
      if (Array.isArray(data.sources) && data.sources.length > 0) {
        setSources(data.sources)
        setTotalLiquidity(data.totalLiquidity || 0)
        setTotalInflows(data.totalInflows || 0)
        setTotalOutflows(data.totalOutflows || 0)
        setTotalNetFlow(data.totalNetFlow || 0)
        setLastUpdated(new Date())
      }
    } catch (err: any) {
      console.error('Error fetching payment sources:', err)
      // Only set error if we don't already have live sources calculated from payments
      if (!Array.isArray(payments) || payments.length === 0) {
        setError(err.message || 'Error fetching balances')
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchBalances()
  }, [])

  const handleManualRefresh = () => {
    fetchBalances()
    if (onRefresh) onRefresh()
  }

  const getSourceIcon = (name: string) => {
    const lower = name.toLowerCase()
    if (lower.includes('cash')) return Wallet
    if (lower.includes('bank')) return Building2
    if (lower.includes('evc') || lower.includes('zaad') || lower.includes('sahal') || lower.includes('mobile')) {
      return Phone
    }
    return DollarSign
  }

  const isAllSelected = !selectedSource || selectedSource === 'ALL'

  return (
    <div className="bg-gradient-to-br from-[#0B1E38] via-[#0E274D] to-[#0A1A33] border border-[#1A3D6D] rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1A3D6D]/60 pb-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/20">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white tracking-wide uppercase">
                Live Payment Source Balances & Liquidity
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                Live Ledger Sync
              </span>
              {selectedSource && selectedSource !== 'ALL' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center gap-1">
                  <span>Filtered: {selectedSource}</span>
                  <button
                    onClick={() => onSelectSource && onSelectSource('ALL')}
                    className="hover:text-white ml-0.5 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Real-time available funds automatically adjusted per inflow & expense payout
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-end sm:self-auto">
          {lastUpdated && (
            <span className="text-[11px] text-slate-400 font-mono hidden md:inline">
              Updated: {lastUpdated.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={handleManualRefresh}
            disabled={loading}
            title="Refresh Account Balances"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14315C] hover:bg-[#1C437E] text-slate-200 text-xs font-semibold border border-[#234B88] transition-all disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="flex items-center justify-between text-rose-300 bg-rose-950/40 border border-rose-800/40 p-3 rounded-xl text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchBalances}
            className="px-2.5 py-1 bg-rose-900/60 hover:bg-rose-800 text-rose-200 rounded text-[11px] font-semibold transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5 sm:gap-3">
          {/* Total Liquid Funds Card */}
          <div
            onClick={() => onSelectSource && onSelectSource('ALL')}
            className={`col-span-2 sm:col-span-2 xl:col-span-1 rounded-xl p-3 shadow-md flex flex-col justify-between transition-all cursor-pointer border ${
              isAllSelected
                ? 'bg-gradient-to-br from-[#163866] to-[#1C4580] border-cyan-400 ring-2 ring-cyan-500/30 shadow-lg shadow-cyan-500/20'
                : 'bg-gradient-to-br from-[#122B52] to-[#173766] border-[#2A5796] hover:bg-[#163666]'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-cyan-300 font-medium mb-1">
              <span className="font-bold">Total Liquid Pool</span>
              <TrendingUp className="w-3.5 h-3.5 text-cyan-400" />
            </div>
            <div className={`text-lg font-black tracking-tight ${
              totalLiquidity > 0 ? 'text-white' : totalLiquidity < 0 ? 'text-rose-400' : 'text-slate-300'
            }`}>
              {loading && sources.length === 0 ? '...' : formatCurrency(totalLiquidity)}
            </div>
            <div className="flex items-center justify-between text-[10px] mt-1 pt-1 border-t border-[#2A5796]/60 font-semibold">
              <span className="text-emerald-400" title="Gross Revenue Inflow">+{formatCurrency(totalInflows)}</span>
              <span className="text-rose-400" title="Gross Expenses Outflow">-{formatCurrency(totalOutflows)}</span>
            </div>
          </div>

          {/* Mobile toggle to inspect individual account breakdown without taking up the entire screen */}
          {sources.length > 0 && (
            <button
              type="button"
              onClick={() => setShowMobileAccounts(!showMobileAccounts)}
              className="sm:hidden col-span-2 py-1.5 px-3 rounded-xl bg-[#14315C]/80 hover:bg-[#1C437E] text-cyan-300 text-[11px] font-bold border border-[#234B88] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <span>{showMobileAccounts ? '▲ Hide Account Breakdown' : `▼ View All (${sources.length}) Accounts Breakdown`}</span>
            </button>
          )}

          {/* Individual Payment Sources (Hidden on mobile by default to keep the screen uncluttered) */}
          {sources.map((item) => {
            const Icon = getSourceIcon(item.source)
            const isSelected = selectedSource && selectedSource.toLowerCase() === item.source.toLowerCase()
            const isDeficit = item.balance < 0
            const isZero = item.balance === 0

            return (
              <div
                key={item.source}
                onClick={() => {
                  if (onSelectSource) {
                    onSelectSource(isSelected ? 'ALL' : item.source)
                  }
                }}
                className={`rounded-xl p-3 border transition-all cursor-pointer ${
                  showMobileAccounts ? 'flex' : 'hidden sm:flex'
                } flex-col justify-between ${
                  isSelected
                    ? 'bg-[#1C427B] border-cyan-400 ring-2 ring-cyan-500/40 shadow-lg shadow-cyan-500/20'
                    : 'bg-[#0E2445]/80 hover:bg-[#13305A] border-[#1C3E6E]'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-slate-200 truncate pr-1">
                    {item.source}
                  </span>
                  <div
                    className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${item.color}25`, color: item.color }}
                  >
                    <Icon className="w-3 h-3" />
                  </div>
                </div>

                <div 
                  className={`text-base font-black tracking-tight ${
                    isDeficit ? 'text-rose-400' : isZero ? 'text-slate-400' : 'text-white'
                  }`}
                  title={isDeficit ? 'Outflows exceed collections (Deficit)' : undefined}
                >
                  {loading && sources.length === 0 ? '...' : formatCurrency(item.balance)}
                </div>

                <div className="flex items-center justify-between text-[10px] mt-1 pt-1 border-t border-[#1C3E6E]/60 text-slate-400">
                  <span className="text-emerald-400">+{formatCurrency(item.inflow)}</span>
                  <span className="text-rose-400">-{formatCurrency(item.outflow)}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
