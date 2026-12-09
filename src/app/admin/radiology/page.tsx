'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import radiologyService from '@/services/radiologyService'
import userService from '@/services/userService'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import AdminHeader from '@/components/AdminHeader'
import { adminCache } from '@/lib/adminCache'
import { useRealtimeSync, HMS_EVENTS } from '@/lib/realtimeSync'
import { Check, Clock, Activity, FileText, Layers, AlertTriangle, Radio, Users } from 'lucide-react'

interface RadiologyStaffItem {
  id: number
  staff_id: string
  name: string
  email: string
  phone: string
  modality: string
  shift: string
  status: 'Active' | 'Inactive'
  scans_today: number
  avatar_url?: string
}

export default function AdminRadiologyManagementPage() {
  const { isAuthenticated } = useAuth()
  const router = useRouter()
  const { toggleMobile } = useAdminSidebar()

  const cachedData = adminCache.get<{ requests: any[]; staff: RadiologyStaffItem[] }>('admin:radiology')
  const [loading, setLoading] = useState(!cachedData)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [radiologyStaff, setRadiologyStaff] = useState<RadiologyStaffItem[]>(cachedData?.staff || [])
  const [radiologyRequests, setRadiologyRequests] = useState<any[]>(cachedData?.requests || [])
  const scanRequests = radiologyRequests

  const loadData = useCallback(async (force = false) => {
    if (force) {
      setIsRefreshing(true)
      adminCache.invalidate('admin:radiology')
    } else if (!adminCache.get('admin:radiology')) {
      setLoading(true)
    }

    try {
      const [res, usersRes] = await Promise.allSettled([
        radiologyService.getRadiologyRequests(),
        userService.getUsers()
      ])
      const requests = res.status === 'fulfilled' && Array.isArray(res.value) ? res.value : []
      const rawUsers = usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) ? usersRes.value : []

      // Sort newest requests first
      const sortedRequests = [...requests].sort((a: any, b: any) => (Number(b.id) || 0) - (Number(a.id) || 0))
      setRadiologyRequests(sortedRequests)

      const radUsers = rawUsers.filter((u: any) => {
        const r = (u.role || '').toLowerCase()
        return r.includes('radiolog') || r.includes('xray')
      })

      const liveStaff: RadiologyStaffItem[] = radUsers.map((u: any, i: number) => {
        const uName = (u.full_name || u.name || '').toLowerCase()
        const myScans = sortedRequests.filter((r: any) => {
          const isDone = ['completed', 'done', 'finalized', 'prescribed', 'reported'].includes((r.status || '').toLowerCase())
          const perf = (r.performed_by || '').toLowerCase()
          return isDone && (perf.includes(uName) || !r.performed_by)
        }).length

        return {
          id: u.id,
          staff_id: `RAD-${String(u.id).padStart(3, '0')}`,
          name: u.full_name || u.name || 'Radiologist',
          email: u.email,
          phone: u.phone || '+252 61 555 0600',
          modality: u.department || 'Digital Radiography (X-Ray) & CT Scan',
          shift: i % 2 === 0 ? 'Morning Shift (07:00 AM - 03:00 PM)' : 'Evening Shift (03:00 PM - 11:00 PM)',
          status: u.status === 'Inactive' ? 'Inactive' : 'Active',
          scans_today: myScans,
          avatar_url: u.avatar_url || undefined
        }
      })

      setRadiologyStaff(liveStaff)
      adminCache.set('admin:radiology', { requests: sortedRequests, staff: liveStaff }, 8000)
    } catch (err) {
      console.error('Error loading radiology management data:', err)
    } finally {
      setLoading(false)
      setIsRefreshing(false)
    }
  }, [])

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      loadData()
    }
  }, [isAuthenticated, loadData, router])

  // Sub-8-Second Real-Time Live Sync with Hospital Event Bus (Radiology, Lab, Payments, Queue)
  const { isLiveConnected } = useRealtimeSync({
    intervalMs: 8000,
    onRefresh: async () => {
      try {
        const res = await radiologyService.getRadiologyRequests()
        if (Array.isArray(res)) {
          const sorted = [...res].sort((a: any, b: any) => (Number(b.id) || 0) - (Number(a.id) || 0))
          setRadiologyRequests(sorted)
        }
      } catch {}
    },
    onEvent: (event) => {
      if (
        event.type === HMS_EVENTS.LAB_UPDATED ||
        event.type === HMS_EVENTS.PAYMENT_UPDATED ||
        event.type === HMS_EVENTS.QUEUE_UPDATED ||
        event.type === HMS_EVENTS.RADIOLOGY_UPDATED
      ) {
        loadData(true)
      }
    }
  })

  // KPI Metrics (100% synchronized with Radiology Portal counts exactly)
  const totalStaff = radiologyStaff.length

  // Pending Scans: Matches Radiology Portal exactly (Pending, Ready for Imaging, Awaiting Payment)
  const pendingRequests = useMemo(() => {
    return radiologyRequests.filter(r => {
      const s = (r.status || '').toLowerCase()
      return s.includes('pending') || s.includes('ready') || s.includes('awaiting')
    }).length
  }, [radiologyRequests])

  // In Progress: Matches Radiology Portal (In Progress, Under Examination, Processing)
  const inProgress = useMemo(() => {
    return radiologyRequests.filter(r => {
      const s = (r.status || '').toLowerCase()
      return s.includes('progress') || s.includes('processing') || s.includes('under examination')
    }).length
  }, [radiologyRequests])

  // Total Scans: All recorded scan orders
  const totalScans = radiologyRequests.length

  // Completed Reports: Matches Radiology Portal (Completed, Done, Finalized, Prescribed, Reported)
  const completedScans = useMemo(() => {
    return radiologyRequests.filter(r => {
      const s = (r.status || '').toLowerCase()
      return s.includes('completed') || s.includes('done') || s.includes('finalized') || s.includes('prescribed') || s.includes('reported')
    }).length
  }, [radiologyRequests])

  // Pending Reports: Scans awaiting diagnostic reporting or under review
  const pendingReports = useMemo(() => {
    return radiologyRequests.filter(r => {
      const s = (r.status || '').toLowerCase()
      return s.includes('interpretation') || s.includes('under review') || s.includes('awaiting report') || (s.includes('progress') && !s.includes('completed'))
    }).length
  }, [radiologyRequests])

  // Urgent STAT: Matches Radiology Portal (STAT, Urgent, is_urgent)
  const urgentRequests = useMemo(() => {
    return radiologyRequests.filter(r => {
      const u = (r.urgency || '').toUpperCase()
      return u === 'STAT' || u === 'URGENT' || r.is_urgent === true
    }).length
  }, [radiologyRequests])

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto custom-scrollbar bg-slate-50">
      <AdminViewOnlyBanner portalName="Radiology & PACS Records" />
      
      {/* UNIFIED TOP HEADER */}
      <AdminHeader
        title="Radiology & Diagnostic Imaging"
        subtitle="Imaging modalities oversight • Radiologist duty schedules • Scan throughput • PACS diagnostic queue"
        badgeText="RADIOLOGY & PACS"
      />

      {/* Body */}
      <main className="p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1750px] mx-auto w-full min-w-0">

        {/* 7 KPI Dashboard Summary Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3 sm:gap-3.5">
          
          {/* 1. Radiologists */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <rect x="40" y="20" width="8" height="20" rx="2" fill="white" />
                <rect x="52" y="12" width="8" height="28" rx="2" fill="white" />
                <rect x="64" y="4" width="8" height="36" rx="2" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">RADIOLOGISTS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Users className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{totalStaff}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>Imaging team</span>
              </span>
            </div>
          </div>

          {/* 2. Pending Scans */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <rect x="40" y="24" width="8" height="16" rx="2" fill="white" />
                <rect x="52" y="16" width="8" height="24" rx="2" fill="white" />
                <rect x="64" y="8" width="8" height="32" rx="2" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">PENDING SCANS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Clock className="w-4 h-4 text-amber-300" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{pendingRequests}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                <span>Awaiting acquisition</span>
              </span>
            </div>
          </div>

          {/* 3. Total Scans */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <path d="M0 30 C 20 10, 40 35, 60 15 C 70 8, 75 10, 80 5 L 80 40 L 0 40 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">TOTAL SCANS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Layers className="w-4 h-4 text-rose-200" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{totalScans}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>All recorded</span>
              </span>
            </div>
          </div>

          {/* 4. In Progress */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <rect x="40" y="20" width="8" height="20" rx="2" fill="white" />
              <rect x="52" y="12" width="8" height="28" rx="2" fill="white" />
              <rect x="64" y="4" width="8" height="36" rx="2" fill="white" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">IN PROGRESS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Radio className="w-4 h-4 text-sky-300" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{inProgress}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse"></span>
                <span>Under examination</span>
              </span>
            </div>
          </div>

          {/* 5. Completed Reports */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <path d="M0 35 C 25 15, 50 35, 75 10 L 80 40 L 0 40 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">COMPLETED</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Check className="w-4 h-4 text-emerald-300" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{completedScans}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>Transmitted to doctor</span>
              </span>
            </div>
          </div>

          {/* 6. Pending Reports */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <rect x="40" y="16" width="8" height="24" rx="2" fill="white" />
                <rect x="52" y="8" width="8" height="32" rx="2" fill="white" />
                <rect x="64" y="0" width="8" height="40" rx="2" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">PENDING REPORTS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <FileText className="w-4 h-4 text-purple-300" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{pendingReports}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>Drafting impression</span>
              </span>
            </div>
          </div>

          {/* 7. STAT / Urgent */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px] col-span-2 sm:col-span-1">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <path d="M0 30 C 20 10, 40 35, 60 15 L 80 40 L 0 40 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">STAT / URGENT</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <AlertTriangle className="w-4 h-4 text-amber-300" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{urgentRequests}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse"></span>
                <span>Priority STAT</span>
              </span>
            </div>
          </div>
        </section>

        {/* Radiologists Personnel Table */}
        <section className="bg-white rounded-2xl md:rounded-3xl border border-rose-200/80 shadow-xs overflow-hidden">
          <div className="p-3.5 sm:p-5 border-b border-rose-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">Radiology Technical Personnel</h3>
              <p className="text-[11px] sm:text-xs text-slate-500">Certified radiologists and radiographers managing digital imaging modalities</p>
            </div>
          </div>

          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-rose-50/70 border-b border-rose-200/80 text-[10px] font-black text-slate-600 uppercase tracking-wider">
                  <th className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">Staff ID</th>
                  <th className="py-2.5 sm:py-3.5 px-2 sm:px-4">Radiologist Name</th>
                  <th className="hidden md:table-cell py-3.5 px-4">Imaging Modality</th>
                  <th className="hidden md:table-cell py-3.5 px-4">Shift & Schedule</th>
                  <th className="hidden md:table-cell py-3.5 px-3">Status</th>
                  <th className="hidden md:table-cell py-3.5 px-3 text-center">Scans Completed</th>
                  <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {radiologyStaff.map(staff => (
                  <tr key={staff.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 sm:py-3.5 px-2.5 sm:px-4 font-mono font-bold text-[#D90B6F] text-[11px] sm:text-xs">{staff.staff_id}</td>
                    <td className="py-2.5 sm:py-3.5 px-2 sm:px-4">
                      <div className="flex items-center gap-2 sm:gap-3">
                        {staff.avatar_url ? (
                          <img
                            src={staff.avatar_url}
                            alt={staff.name}
                            className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover border border-rose-200 shadow-sm shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-tr from-[#D90B6F] to-[#1B3580] text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-sm">
                            {staff.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 text-xs truncate">{staff.name}</div>
                          <div className="text-[10px] sm:text-[11px] text-slate-400 font-mono truncate">{staff.phone}</div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden md:table-cell py-3.5 px-4 font-bold text-slate-800">{staff.modality}</td>
                    <td className="hidden md:table-cell py-3.5 px-4 text-[11px] text-slate-600">{staff.shift}</td>
                    <td className="hidden md:table-cell py-3.5 px-3">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                        staff.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {staff.status}
                      </span>
                    </td>
                    <td className="hidden md:table-cell py-3.5 px-3 text-center">
                      <span className="font-extrabold text-sm text-slate-900 bg-rose-50 border border-rose-100 px-2.5 py-1 rounded-xl font-mono">
                        {staff.scans_today}
                      </span>
                    </td>
                    <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">
                      <span className="px-2 sm:px-2.5 py-1 rounded-lg sm:rounded-xl bg-slate-100 text-slate-600 font-bold text-[10px]">
                        Read-Only
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Hospital-Wide Radiology Scans Orders */}
        <section className="bg-white rounded-2xl md:rounded-3xl border border-rose-200/80 shadow-xs overflow-hidden">
          <div className="p-3.5 sm:p-5 border-b border-rose-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">Hospital-Wide Radiology & PACS Scan Queue</h3>
              <p className="text-[11px] sm:text-xs text-slate-500">Live order queue from Clinical Departments and Emergency</p>
            </div>
            <div className="text-xs font-bold text-slate-500">
              Total Requests: <strong className="text-slate-900 font-mono">{scanRequests.length}</strong>
            </div>
          </div>

          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-rose-50/70 border-b border-rose-200/80 text-[10px] font-black text-slate-600 uppercase tracking-wider">
                  <th className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">Scan Type & Details</th>
                  <th className="py-2.5 sm:py-3.5 px-2 sm:px-4">Patient Name & ID</th>
                  <th className="hidden md:table-cell py-3.5 px-4">Ordering Doctor</th>
                  <th className="hidden md:table-cell py-3.5 px-3">Priority</th>
                  <th className="py-2.5 sm:py-3.5 px-2 sm:px-3">Payment Status</th>
                  <th className="hidden md:table-cell py-3.5 px-4">Diagnostic Findings / Impression</th>
                  <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">Scan Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {scanRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      No radiology scan orders recorded.
                    </td>
                  </tr>
                ) : (
                  scanRequests.map(r => {
                    const isPaid = (r.payment_status || '').toUpperCase() === 'PAID' || (r.payment_status || '').toUpperCase() === 'COMPLETED'
                    const isScanDone = ['completed', 'done', 'finalized', 'prescribed', 'reported'].includes((r.status || '').toLowerCase())

                    return (
                      <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">
                          <div className="font-bold text-slate-900 text-xs">
                            {r.scan_type || r.scanType || r.exam_type || 'Diagnostic Scan'}
                          </div>
                          {r.body_part && (
                            <span className="text-[10px] text-slate-400 font-semibold">{r.body_part}</span>
                          )}
                        </td>
                        <td className="py-2.5 sm:py-3.5 px-2 sm:px-4">
                          <div className="font-bold text-slate-800 text-xs">{r.patient_name || r.patientName}</div>
                          <div className="text-[10px] sm:text-[11px] font-mono text-slate-400">{r.patient_id || r.patientId}</div>
                        </td>
                        <td className="hidden md:table-cell py-3.5 px-4 font-semibold text-slate-700">
                          {r.doctor_name || r.doctorName || 'Attending Doctor'}
                        </td>
                        <td className="hidden md:table-cell py-3.5 px-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            (r.urgency || r.priority || '').toUpperCase() === 'STAT' || (r.urgency || r.priority || '').toUpperCase() === 'URGENT'
                              ? 'bg-rose-100 text-rose-700 border border-rose-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}>
                            {r.urgency || r.priority || 'Normal'}
                          </span>
                        </td>
                        <td className="py-2.5 sm:py-3.5 px-2 sm:px-3">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                            isPaid
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {isPaid ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>Payment Approved</span>
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3 text-amber-600" />
                                <span>Awaiting Payment</span>
                              </>
                            )}
                          </span>
                        </td>
                        <td className="hidden md:table-cell py-3.5 px-4 text-slate-600 max-w-[240px] truncate">
                          {r.findings || r.impression || 'Awaiting examination'}
                        </td>
                        <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">
                          <span className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] font-black ${
                            isScanDone
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : r.status === 'In Progress'
                              ? 'bg-rose-50 text-[#D90B6F] border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {r.status || 'Pending'}
                          </span>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

      </main>
    </div>
  )
}
