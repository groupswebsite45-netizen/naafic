'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import AdminHeader from '@/components/AdminHeader'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import {
  Bell,
  AlertTriangle,
  Flame,
  Pill,
  Package,
  Activity,
  FlaskConical,
  MessageSquare,
  Search,
  RefreshCw,
  ArrowRight,
  Filter,
  CheckCircle,
  ExternalLink,
  ShieldAlert,
  Clock,
  User,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Layers,
  ChevronRight,
  HeartPulse,
  Eye,
  Info,
  X
} from 'lucide-react'

interface HospitalAlertItem {
  id: string
  category: 'MEDICINE_EXPIRED' | 'MEDICINE_LOW_STOCK' | 'PATIENT_CRITICAL' | 'LAB_URGENT' | 'MESSAGE_URGENT' | 'BILLING_DEBT' | 'SYSTEM'
  categoryLabel: string
  title: string
  description: string
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'INFO'
  badgeColor: string
  entityId?: string | number | null
  patientId?: string | null
  patientName?: string | null
  medicineName?: string | null
  batchNumber?: string | null
  wardBed?: string | null
  amount?: number | null
  actionUrl: string
  actionLabel: string
  createdAt: string
  meta?: Record<string, any>
}

interface AlertStats {
  totalAlerts: number
  criticalCount: number
  highCount: number
  expiredDrugsCount: number
  lowStockDrugsCount: number
  criticalPatientsCount: number
  urgentLabCount: number
  urgentMessagesCount: number
}

function formatTimeAgo(dateStr: string): string {
  try {
    const d = new Date(dateStr)
    const now = new Date()
    const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000)

    if (diffSec < 60) return 'Just now'
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return 'Recently'
  }
}

export default function AdminNotificationsPage() {
  const [alerts, setAlerts] = useState<HospitalAlertItem[]>([])
  const [stats, setStats] = useState<AlertStats>({
    totalAlerts: 0,
    criticalCount: 0,
    highCount: 0,
    expiredDrugsCount: 0,
    lowStockDrugsCount: 0,
    criticalPatientsCount: 0,
    urgentLabCount: 0,
    urgentMessagesCount: 0
  })
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [categoryTab, setCategoryTab] = useState<string>('ALL')
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<string>>(new Set())

  // Fetch Alerts from API
  const fetchAlerts = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true)
    try {
      const params = new URLSearchParams()
      if (categoryTab !== 'ALL') params.append('category', categoryTab)
      if (priorityFilter !== 'ALL') params.append('priority', priorityFilter)
      if (searchQuery.trim()) params.append('search', searchQuery.trim())

      const res = await fetch(`/api/v1/admin/alerts?${params.toString()}`)
      const data = await res.json()

      if (data && data.success) {
        setAlerts(data.alerts || [])
        if (data.stats) setStats(data.stats)
      }
    } catch (err) {
      console.warn('Failed to load alerts:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [categoryTab, priorityFilter, searchQuery])

  useEffect(() => {
    fetchAlerts()
    const interval = setInterval(() => {
      fetchAlerts()
    }, 12000)
    return () => clearInterval(interval)
  }, [fetchAlerts])

  // Handle local alert acknowledge
  const handleAcknowledge = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setAcknowledgedIds(prev => {
      const next = new Set(prev)
      next.add(id)
      return next
    })
  }

  // Filter out locally acknowledged items if needed
  const activeAlerts = useMemo(() => {
    return alerts.filter(a => !acknowledgedIds.has(a.id))
  }, [alerts, acknowledgedIds])

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'MEDICINE_EXPIRED':
        return <Flame className="w-5 h-5 text-amber-500" />
      case 'MEDICINE_LOW_STOCK':
        return <Package className="w-5 h-5 text-orange-500" />
      case 'PATIENT_CRITICAL':
        return <HeartPulse className="w-5 h-5 text-rose-500 animate-pulse" />
      case 'LAB_URGENT':
        return <FlaskConical className="w-5 h-5 text-purple-500" />
      case 'MESSAGE_URGENT':
        return <MessageSquare className="w-5 h-5 text-cyan-500" />
      default:
        return <Bell className="w-5 h-5 text-blue-500" />
    }
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto custom-scrollbar bg-[#FAF5F8]">
      <AdminViewOnlyBanner portalName="Hospital Clinical & Administrative Notification Feed" />

      {/* Modern Top Header */}
      <AdminHeader
        title="Hospital Alerts & Notification Center"
        subtitle="Live EMR Feed • Urgent Clinical Alerts • Pharmacy Expiry & Stock • Staff Notices"
        badgeText="CLINICAL ALERTS"
        showSearch={false}
      />

      {/* Main Workspace Container */}
      <main className="p-3 sm:p-5 lg:p-8 space-y-5 sm:space-y-6 max-w-[1750px] mx-auto w-full min-w-0 mt-6 sm:mt-7">

        {/* 5 Burgundy/Rose Gradient Summary KPI Cards (Matching Dashboard Cards) */}
        <section className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">

          {/* Card 1: Total Alerts */}
          <div
            onClick={() => { setCategoryTab('ALL'); setPriorityFilter('ALL'); }}
            className={`bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 border transition-all cursor-pointer text-white flex flex-col justify-between shadow-lg shadow-rose-950/25 hover:scale-[1.02] ${
              categoryTab === 'ALL' && priorityFilter === 'ALL'
                ? 'border-rose-300 ring-2 ring-rose-300/50'
                : 'border-rose-400/40 hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-rose-100 uppercase tracking-wider">TOTAL ALERTS</span>
              <div className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center border border-white/25 shadow-sm">
                <Bell className="w-4 h-4" />
              </div>
            </div>
            <div className="my-2">
              <div className="text-2xl sm:text-3xl font-black text-white font-mono">{stats.totalAlerts}</div>
              <div className="text-[11px] text-rose-200/80 font-medium">Active notifications</div>
            </div>
            <div className="text-[10px] font-bold flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0A1636]/70 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
                <span>Live hospital feed</span>
              </span>
            </div>
          </div>

          {/* Card 2: Critical Patients */}
          <div
            onClick={() => { setCategoryTab('PATIENT_CRITICAL'); setPriorityFilter('ALL'); }}
            className={`bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 border transition-all cursor-pointer text-white flex flex-col justify-between shadow-lg shadow-rose-950/25 hover:scale-[1.02] ${
              categoryTab === 'PATIENT_CRITICAL'
                ? 'border-rose-300 ring-2 ring-rose-300/50'
                : 'border-rose-400/40 hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-rose-100 uppercase tracking-wider">ICU / CRITICAL</span>
              <div className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center border border-white/25 shadow-sm">
                <Activity className="w-4 h-4 animate-pulse" />
              </div>
            </div>
            <div className="my-2">
              <div className="text-2xl sm:text-3xl font-black text-white font-mono">{stats.criticalPatientsCount}</div>
              <div className="text-[11px] text-rose-200/80 font-medium">High-risk inpatients</div>
            </div>
            <div className="text-[10px] font-bold flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0A1636]/70 text-rose-200 border border-rose-400/30">
                <AlertCircle className="w-3 h-3 text-rose-400" />
                <span>Immediate attention</span>
              </span>
            </div>
          </div>

          {/* Card 3: Expired Drugs */}
          <div
            onClick={() => { setCategoryTab('MEDICINE_EXPIRED'); setPriorityFilter('ALL'); }}
            className={`bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 border transition-all cursor-pointer text-white flex flex-col justify-between shadow-lg shadow-rose-950/25 hover:scale-[1.02] ${
              categoryTab === 'MEDICINE_EXPIRED'
                ? 'border-rose-300 ring-2 ring-rose-300/50'
                : 'border-rose-400/40 hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-rose-100 uppercase tracking-wider">EXPIRED DRUGS</span>
              <div className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center border border-white/25 shadow-sm">
                <Flame className="w-4 h-4" />
              </div>
            </div>
            <div className="my-2">
              <div className="text-2xl sm:text-3xl font-black text-white font-mono">{stats.expiredDrugsCount}</div>
              <div className="text-[11px] text-rose-200/80 font-medium">Expired batches</div>
            </div>
            <div className="text-[10px] font-bold flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0A1636]/70 text-rose-200 border border-rose-400/30">
                <AlertTriangle className="w-3 h-3 text-amber-300" />
                <span>Quarantine needed</span>
              </span>
            </div>
          </div>

          {/* Card 4: Low Stock Drugs */}
          <div
            onClick={() => { setCategoryTab('MEDICINE_LOW_STOCK'); setPriorityFilter('ALL'); }}
            className={`bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 border transition-all cursor-pointer text-white flex flex-col justify-between shadow-lg shadow-rose-950/25 hover:scale-[1.02] ${
              categoryTab === 'MEDICINE_LOW_STOCK'
                ? 'border-rose-300 ring-2 ring-rose-300/50'
                : 'border-rose-400/40 hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-rose-100 uppercase tracking-wider">LOW STOCK</span>
              <div className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center border border-white/25 shadow-sm">
                <Package className="w-4 h-4" />
              </div>
            </div>
            <div className="my-2">
              <div className="text-2xl sm:text-3xl font-black text-white font-mono">{stats.lowStockDrugsCount}</div>
              <div className="text-[11px] text-rose-200/80 font-medium">Near depletion</div>
            </div>
            <div className="text-[10px] font-bold flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0A1636]/70 text-rose-200 border border-rose-400/30">
                <Package className="w-3 h-3 text-rose-300" />
                <span>Reorder required</span>
              </span>
            </div>
          </div>

          {/* Card 5: Lab & Messages */}
          <div
            onClick={() => { setCategoryTab('LAB_URGENT'); setPriorityFilter('ALL'); }}
            className={`bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 border transition-all cursor-pointer text-white flex flex-col justify-between shadow-lg shadow-rose-950/25 hover:scale-[1.02] col-span-2 sm:col-span-2 lg:col-span-1 ${
              categoryTab === 'LAB_URGENT' || categoryTab === 'MESSAGE_URGENT'
                ? 'border-rose-300 ring-2 ring-rose-300/50'
                : 'border-rose-400/40 hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-rose-100 uppercase tracking-wider">LAB & MESSAGES</span>
              <div className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center border border-white/25 shadow-sm">
                <FlaskConical className="w-4 h-4" />
              </div>
            </div>
            <div className="my-2">
              <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                {stats.urgentLabCount + stats.urgentMessagesCount}
              </div>
              <div className="text-[11px] text-rose-200/80 font-medium">Diagnostic alerts</div>
            </div>
            <div className="text-[10px] font-bold flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0A1636]/70 text-rose-200 border border-rose-400/30">
                <FlaskConical className="w-3 h-3 text-rose-300" />
                <span>Lab findings</span>
              </span>
            </div>
          </div>

        </section>

        {/* Filter Tabs & Live Search */}
        <section className="bg-white rounded-3xl border border-rose-200/70 p-4 sm:p-5 shadow-sm space-y-4">
          
          {/* Category Quick Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
            {[
              { id: 'ALL', label: 'All Alerts', icon: <Bell className="w-3.5 h-3.5" />, count: stats.totalAlerts },
              { id: 'PATIENT_CRITICAL', label: 'Critical Care (ICU)', icon: <Activity className="w-3.5 h-3.5 text-rose-500" />, count: stats.criticalPatientsCount },
              { id: 'MEDICINE_EXPIRED', label: 'Expired Medications', icon: <Flame className="w-3.5 h-3.5 text-amber-500" />, count: stats.expiredDrugsCount },
              { id: 'MEDICINE_LOW_STOCK', label: 'Low Stock Pharmacy', icon: <Package className="w-3.5 h-3.5 text-orange-500" />, count: stats.lowStockDrugsCount },
              { id: 'LAB_URGENT', label: 'Urgent Lab Results', icon: <FlaskConical className="w-3.5 h-3.5 text-purple-500" />, count: stats.urgentLabCount },
              { id: 'MESSAGE_URGENT', label: 'Clinical Messages', icon: <MessageSquare className="w-3.5 h-3.5 text-cyan-500" />, count: stats.urgentMessagesCount }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setCategoryTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer ${
                  categoryTab === tab.id
                    ? 'bg-gradient-to-r from-[#E11D48] to-[#BE185D] text-white font-extrabold shadow-md shadow-rose-950/20'
                    : 'bg-rose-50/60 hover:bg-rose-100/80 text-slate-800 border border-rose-200/60'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.5 text-[10px] font-black rounded-full ${
                  categoryTab === tab.id ? 'bg-white/20 text-white' : 'bg-rose-200/60 text-rose-900'
                }`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Search & Priority Filters Row */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-rose-100 text-xs">
            
            {/* Live Search Input */}
            <div className="relative flex-1 min-w-0 max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-rose-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search alerts by patient, medicine, batch number, or description..."
                className="w-full pl-10 pr-8 py-2.5 rounded-xl bg-slate-50 border border-rose-200 font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E11D48] focus:border-[#E11D48]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 font-bold cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Priority Filter Chips & Refresh */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-bold text-slate-500 hidden md:inline">Priority:</span>
              {[
                { id: 'ALL', label: 'All', Icon: null },
                { id: 'CRITICAL', label: 'Critical', Icon: AlertCircle },
                { id: 'HIGH', label: 'High', Icon: AlertTriangle },
                { id: 'INFO', label: 'Info', Icon: Info }
              ].map(p => {
                const PIcon = p.Icon
                return (
                  <button
                    key={p.id}
                    onClick={() => setPriorityFilter(p.id)}
                    className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5 ${
                      priorityFilter === p.id
                        ? 'bg-[#2A0618] text-white font-extrabold shadow-sm border border-[#152B6E]'
                        : 'bg-rose-50/70 hover:bg-rose-100 text-slate-700 border border-rose-200/50'
                    }`}
                  >
                    {PIcon && <PIcon className="w-3.5 h-3.5" />}
                    <span>{p.label}</span>
                  </button>
                )
              })}

              <button
                type="button"
                onClick={() => fetchAlerts(true)}
                disabled={refreshing}
                title="Refresh alerts"
                className="p-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-[#D90B6F] font-bold border border-rose-200 cursor-pointer transition-all disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#E11D48]' : ''}`} />
              </button>
            </div>

          </div>

        </section>

        {/* Alerts Stream List */}
        <section className="space-y-3">
          {loading ? (
            <div className="p-16 text-center bg-white rounded-3xl border border-rose-200 shadow-sm space-y-3">
              <div className="w-8 h-8 border-3 border-[#E11D48] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm font-bold text-slate-700">Loading Clinical Alerts & Hospital Feed...</p>
            </div>
          ) : activeAlerts.length === 0 ? (
            <div className="p-16 text-center bg-white rounded-3xl border border-rose-200 shadow-sm space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto text-2xl font-bold">
                ✓
              </div>
              <h3 className="text-base font-extrabold text-slate-900">All Clear! No Active Alerts</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                No high-priority clinical warnings, expired stock, or urgent diagnostics matching your current filter.
              </p>
            </div>
          ) : (
            activeAlerts.map(alert => {
              const isCritical = alert.priority === 'CRITICAL'
              const isHigh = alert.priority === 'HIGH'

              return (
                <div
                  key={alert.id}
                  className={`bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border shadow-sm transition-all hover:shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
                    isCritical
                      ? 'border-rose-300 hover:border-rose-400 bg-rose-50/20'
                      : isHigh
                      ? 'border-amber-300 hover:border-amber-400 bg-amber-50/20'
                      : 'border-rose-100 hover:border-rose-300'
                  }`}
                >
                  {/* Left Column: Icon & Content */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                      isCritical
                        ? 'bg-rose-50 border-rose-200 text-rose-600'
                        : isHigh
                        ? 'bg-amber-50 border-amber-200 text-amber-600'
                        : 'bg-rose-50 border-rose-200 text-[#D90B6F]'
                    }`}>
                      {getCategoryIcon(alert.category)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                          isCritical
                            ? 'bg-rose-100 text-rose-800 border-rose-200'
                            : isHigh
                            ? 'bg-amber-100 text-amber-800 border-amber-200'
                            : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}>
                          {alert.priority}
                        </span>

                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-50 text-[#D90B6F] border border-rose-200">
                          {alert.categoryLabel}
                        </span>

                        <span className="text-[11px] text-slate-400 font-mono flex items-center gap-1 ml-auto sm:ml-0">
                          <Clock className="w-3 h-3" />
                          <span>{formatTimeAgo(alert.createdAt)}</span>
                        </span>
                      </div>

                      <h4 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                        {alert.title}
                      </h4>

                      <p className="text-xs text-slate-600 font-medium mt-1 leading-relaxed">
                        {alert.description}
                      </p>

                      {/* Meta Context Badges */}
                      <div className="flex flex-wrap items-center gap-2 mt-2 pt-2 border-t border-slate-100 text-[11px] font-medium text-slate-600">
                        {alert.patientName && (
                          <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-lg">
                            <User className="w-3 h-3 text-slate-400" />
                            <span>Patient: <strong>{alert.patientName}</strong></span>
                            {alert.patientId && <span className="font-mono text-slate-400">({alert.patientId})</span>}
                          </span>
                        )}

                        {alert.medicineName && (
                          <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-lg">
                            <Pill className="w-3 h-3 text-emerald-500" />
                            <span>Drug: <strong>{alert.medicineName}</strong></span>
                            {alert.batchNumber && <span className="font-mono text-slate-400">[{alert.batchNumber}]</span>}
                          </span>
                        )}

                        {alert.wardBed && (
                          <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-lg">
                            <span>Bed/Ward: <strong>{alert.wardBed}</strong></span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Action Buttons */}
                  <div className="flex items-center gap-2 shrink-0 self-end md:self-center w-full md:w-auto justify-end pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                    <button
                      type="button"
                      onClick={(e) => handleAcknowledge(alert.id, e)}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                    >
                      Acknowledge
                    </button>

                    <Link
                      href={alert.actionUrl}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#BE185D] hover:from-[#BE185D] hover:to-[#9D174D] text-white font-extrabold text-xs flex items-center gap-1.5 shadow-md shadow-rose-950/20 transition-all cursor-pointer"
                    >
                      <span>{alert.actionLabel || 'View Record'}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                </div>
              )
            })
          )}
        </section>

      </main>
    </div>
  )
}
