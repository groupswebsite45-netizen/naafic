'use client'

import React from 'react'
import {
  Stethoscope,
  Pill,
  AlertCircle,
  Bed,
  RefreshCw,
  TrendingUp,
  ShieldCheck,
  Building2
} from 'lucide-react'

interface DepartmentRevenueDebtWidgetProps {
  receptionRevenue: number
  receptionCount: number
  pharmacyRevenue: number
  pharmacyCount: number
  pharmacyDebt: number
  pharmacyDebtorsCount: number
  receptionWardDebt: number
  receptionWardDebtCount: number
  onRefresh?: () => void
  loading?: boolean
  lastUpdated?: Date | null
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(val)
}

export default function DepartmentRevenueDebtWidget({
  receptionRevenue,
  receptionCount,
  pharmacyRevenue,
  pharmacyCount,
  pharmacyDebt,
  pharmacyDebtorsCount,
  receptionWardDebt,
  receptionWardDebtCount,
  onRefresh,
  loading = false,
  lastUpdated
}: DepartmentRevenueDebtWidgetProps) {
  const cards = [
    {
      id: 'RECEPTION_REVENUE',
      title: 'Reception Revenue',
      amount: receptionRevenue,
      subtext: 'Outpatient, Consultations & Diagnostics',
      badge: `${receptionCount} Cleared Invoices`,
      badgeType: 'inflow',
      icon: Stethoscope,
      bgGradient: 'from-[#064E3B] via-[#065F46] to-[#0A2E23]',
      borderStyle: 'border-emerald-500/40',
      textColor: 'text-emerald-300',
      iconBg: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
      badgeBg: 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/40',
      pillText: 'Inflow Settled'
    },
    {
      id: 'PHARMACY_REVENUE',
      title: 'Pharmacy Revenue',
      amount: pharmacyRevenue,
      subtext: 'Medications & Prescription Dispensary',
      badge: `${pharmacyCount} Cleared Prescriptions`,
      badgeType: 'inflow',
      icon: Pill,
      bgGradient: 'from-[#0B3B60] via-[#0D4B7A] to-[#07243D]',
      borderStyle: 'border-cyan-500/40',
      textColor: 'text-cyan-300',
      iconBg: 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30',
      badgeBg: 'bg-cyan-950/70 text-cyan-300 border border-cyan-500/40',
      pillText: 'Rx Collected'
    },
    {
      id: 'PHARMACY_DEBT',
      title: 'Pharmacy Debt',
      amount: pharmacyDebt,
      subtext: 'Customer Credit & Outstanding Rx Balance',
      badge: `${pharmacyDebtorsCount} Active Debtors`,
      badgeType: 'debt',
      icon: AlertCircle,
      bgGradient: 'from-[#5C1D24] via-[#752530] to-[#380E14]',
      borderStyle: 'border-rose-500/40',
      textColor: 'text-rose-300',
      iconBg: 'bg-rose-500/20 text-rose-300 border border-rose-500/30',
      badgeBg: 'bg-rose-950/70 text-rose-300 border border-rose-500/40',
      pillText: 'Awaiting Collection'
    },
    {
      id: 'RECEPTION_WARD_DEBT',
      title: 'Reception Ward Debt',
      amount: receptionWardDebt,
      subtext: 'Inpatient Admissions & Unpaid Diagnostics',
      badge: `${receptionWardDebtCount} Unsettled Accounts`,
      badgeType: 'debt',
      icon: Bed,
      bgGradient: 'from-[#533006] via-[#6B3F08] to-[#2B1903]',
      borderStyle: 'border-amber-500/40',
      textColor: 'text-amber-300',
      iconBg: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',
      badgeBg: 'bg-amber-950/70 text-amber-300 border border-amber-500/40',
      pillText: 'Master Ledger Debt'
    }
  ]

  return (
    <div className="bg-gradient-to-br from-[#0B1E38] via-[#0E274D] to-[#0A1A33] border border-[#1A3D6D] rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1A3D6D]/60 pb-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 via-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/20">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-white tracking-wide uppercase">
                Hospital Department Revenue &amp; Debt Balances
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                <span>Live Ledger Sync</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Real-time departmental revenue breakdown &amp; outstanding patient debt audit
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
            onClick={onRefresh}
            disabled={loading}
            title="Refresh Revenue & Debt Data"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14315C] hover:bg-[#1C437E] text-slate-200 text-xs font-semibold border border-[#234B88] transition-all disabled:opacity-50 cursor-pointer shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 4 Dedicated Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {cards.map(card => {
          const Icon = card.icon

          return (
            <div
              key={card.id}
              className={`bg-gradient-to-br ${card.bgGradient} rounded-2xl p-4 sm:p-5 border ${card.borderStyle} shadow-lg transition-all duration-200 flex flex-col justify-between`}
            >
              {/* Card Header */}
              <div className="flex items-center justify-between mb-2">
                <span className={`text-[11px] font-black uppercase tracking-wider ${card.textColor}`}>
                  {card.title}
                </span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>

              {/* Amount Display */}
              <div className="my-2">
                <div className="text-2xl sm:text-3xl font-black text-white tracking-tight font-mono">
                  {loading ? '...' : formatCurrency(card.amount)}
                </div>
                <div className="text-[11px] text-slate-300/80 font-medium truncate mt-0.5" title={card.subtext}>
                  {card.subtext}
                </div>
              </div>

              {/* Bottom Badge Bar */}
              <div className="pt-2.5 mt-1 border-t border-white/10 flex items-center justify-between text-[10px] font-bold">
                <span className={`px-2 py-0.5 rounded-full ${card.badgeBg}`}>
                  {card.badge}
                </span>
                <span className={`flex items-center gap-1 ${card.textColor}`}>
                  <span>{card.pillText}</span>
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
