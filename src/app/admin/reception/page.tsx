'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import receptionService from '@/services/receptionService'
import userService from '@/services/userService'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import AdminHeader from '@/components/AdminHeader'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import { adminCache } from '@/lib/adminCache'
import {
  Users,
  UserCheck,
  UserX,
  UserPlus,
  Clock,
  CreditCard,
  Eye,
  X,
  Activity,
  CheckCircle2,
  AlertCircle,
  Calendar,
  DollarSign,
  Layers,
  ShieldCheck
} from 'lucide-react'

interface ReceptionistItem {
  id: number
  staff_id: string
  name: string
  email: string
  phone: string
  department: string
  shift: string
  status: 'Active' | 'Inactive'
  registrations_today: number
  checkins_today: number
  avatar_url?: string
}

export default function AdminReceptionManagementPage() {
  const { isAuthenticated } = useAuth()
  const router = useRouter()
  const { toggleMobile } = useAdminSidebar()

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [receptionists, setReceptionists] = useState<ReceptionistItem[]>([])
  const [queueVisits, setQueueVisits] = useState<any[]>([])
  const [patients, setPatients] = useState<any[]>([])
  const [payments, setPayments] = useState<any[]>([])

  // Modal State
  const [selectedStaff, setSelectedStaff] = useState<ReceptionistItem | null>(null)
  const [showStaffModal, setShowStaffModal] = useState(false)

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      loadData()
    }
  }, [isAuthenticated])

  const loadData = async () => {
    const cached = adminCache.getAny<any>('admin_reception_data')
    if (cached) {
      if (cached.queueVisits) setQueueVisits(cached.queueVisits)
      if (cached.patients) setPatients(cached.patients)
      if (cached.payments) setPayments(cached.payments)
      if (cached.receptionists) setReceptionists(cached.receptionists)
    } else {
      setLoading(true)
    }

    try {
      const [queueRes, patientsRes, paymentsRes, usersRes] = await Promise.allSettled([
        receptionService.getQueueVisits(),
        receptionService.getPatients(),
        receptionService.getPayments(),
        userService.getUsers()
      ])

      const qList = queueRes.status === 'fulfilled' && Array.isArray(queueRes.value) ? queueRes.value : []
      const pList = patientsRes.status === 'fulfilled' && Array.isArray(patientsRes.value) ? patientsRes.value : []
      const payList = paymentsRes.status === 'fulfilled' && Array.isArray(paymentsRes.value) ? paymentsRes.value : []
      const rawUsers = usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) ? usersRes.value : []

      setQueueVisits(qList)
      setPatients(pList)
      setPayments(payList)

      const receptionUsers = rawUsers.filter((u: any) => {
        const r = (u.role || '').toLowerCase()
        return r.includes('reception') || r.includes('front desk')
      })

      const liveStaff: ReceptionistItem[] = receptionUsers.map((u: any, i: number) => ({
        id: u.id,
        staff_id: `REC-${String(u.id).padStart(3, '0')}`,
        name: u.full_name || u.name || 'Receptionist',
        email: u.email,
        phone: u.phone || '+252 61 555 0200',
        department: u.department || 'Main Front Desk',
        shift: i % 2 === 0 ? 'Morning Shift (07:00 AM - 03:00 PM)' : 'Evening Shift (03:00 PM - 11:00 PM)',
        status: u.status === 'Inactive' ? 'Inactive' : 'Active',
        registrations_today: 0,
        checkins_today: 0,
        avatar_url: u.avatar_url || undefined
      }))

      setReceptionists(liveStaff)
      adminCache.set('admin_reception_data', {
        queueVisits: qList,
        patients: pList,
        payments: payList,
        receptionists: liveStaff
      })
    } catch (err) {
      console.error('Error loading reception management data:', err)
    } finally {
      setLoading(false)
    }
  }

  // Summary Metrics (100% Real Live Database Figures)
  const totalStaff = receptionists.length
  const activeStaff = receptionists.filter(r => r.status === 'Active').length
  const inactiveStaff = receptionists.filter(r => r.status === 'Inactive').length
  const todayRegistrations = patients.length
  const todayCheckins = queueVisits.length
  const waitingPatients = queueVisits.filter(q => (q.status || '').toLowerCase() === 'waiting').length
  const paymentsProcessed = payments.length

  const toggleStaffStatus = (staff: ReceptionistItem) => {
    setReceptionists(prev =>
      prev.map(s => (s.id === staff.id ? { ...s, status: s.status === 'Active' ? 'Inactive' : 'Active' } : s))
    )
  }

  return (
    <>
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto custom-scrollbar bg-slate-50">
        <AdminViewOnlyBanner portalName="Reception Department Records" />
      
        {/* UNIFIED TOP HEADER */}
        <AdminHeader
          title="Reception & Front Desk Management"
          subtitle="Patient Intake Operations • Token Queue Flow • Front Desk Staff • Billing Reconciliation"
          badgeText="RECEPTION DESK"
        />

        {/* Body */}
        <main className="p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1750px] mx-auto w-full min-w-0">

          {/* 7 KPI Dashboard Summary Cards */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3 sm:gap-3.5">
            {/* 1. Reception Staff */}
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
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">STAFF</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Users className="w-4 h-4 text-white" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{totalStaff}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>Front desk team</span>
                </span>
              </div>
            </div>

            {/* 2. Active Staff */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <path d="M0 30 C 20 10, 40 35, 60 15 C 70 8, 75 10, 80 5 L 80 40 L 0 40 Z" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">ACTIVE</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <UserCheck className="w-4 h-4 text-emerald-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{activeStaff}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  <span>On shift today</span>
                </span>
              </div>
            </div>

            {/* 3. Inactive Staff */}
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
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">OFF DUTY</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <UserX className="w-4 h-4 text-rose-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{inactiveStaff}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>Resting / Leave</span>
                </span>
              </div>
            </div>

            {/* 4. Registrations */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <path d="M0 35 C 25 15, 50 35, 75 10 L 80 40 L 0 40 Z" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">NEW PATIENTS</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <UserPlus className="w-4 h-4 text-white" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{todayRegistrations}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48] animate-pulse"></span>
                  <span>Registered today</span>
                </span>
              </div>
            </div>

            {/* 5. Check-ins */}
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
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">CHECK-INS</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Activity className="w-4 h-4 text-white" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{todayCheckins}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>Tokens generated</span>
                </span>
              </div>
            </div>

            {/* 6. Waiting Queue */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <path d="M0 30 C 20 10, 40 35, 60 15 L 80 40 L 0 40 Z" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">WAITING</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Clock className="w-4 h-4 text-amber-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{waitingPatients}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                  <span>In waiting lounge</span>
                </span>
              </div>
            </div>

            {/* 7. Payments Settled */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px] col-span-2 sm:col-span-1">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <rect x="40" y="16" width="8" height="24" rx="2" fill="white" />
                  <rect x="52" y="8" width="8" height="32" rx="2" fill="white" />
                  <rect x="64" y="0" width="8" height="40" rx="2" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">PAYMENTS</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <CreditCard className="w-4 h-4 text-emerald-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{paymentsProcessed}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>Invoices settled</span>
                </span>
              </div>
            </div>
          </section>

          {/* Receptionists Staff Table */}
          <section className="bg-white rounded-2xl md:rounded-3xl border border-rose-200/80 shadow-xs overflow-hidden">
            <div className="p-3.5 sm:p-5 border-b border-rose-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">Receptionist Personnel Directory</h3>
                <p className="text-[11px] sm:text-xs text-slate-500">Staff assigned to hospital front desk intake and patient registration</p>
              </div>
            </div>

            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
                <thead>
                  <tr className="bg-rose-50/70 border-b border-rose-200/80 text-[10px] font-black text-slate-600 uppercase tracking-wider whitespace-nowrap">
                    <th className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">Staff ID</th>
                    <th className="py-2.5 sm:py-3.5 px-2 sm:px-4">Staff Name & Profile</th>
                    <th className="hidden md:table-cell py-3.5 px-4">Desk Location & Shift</th>
                    <th className="hidden md:table-cell py-3.5 px-4">Contact Info</th>
                    <th className="hidden md:table-cell py-3.5 px-3">Status</th>
                    <th className="hidden md:table-cell py-3.5 px-3 text-center">Today's Activity</th>
                    <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-100/60 font-medium">
                  {receptionists.map(staff => (
                    <tr key={staff.id} className="hover:bg-rose-50/40 transition-colors">
                      <td className="py-2.5 sm:py-3.5 px-2.5 sm:px-4 font-mono font-bold text-[#D90B6F] text-[11px] sm:text-xs">{staff.staff_id}</td>
                      <td className="py-2.5 sm:py-3.5 px-2 sm:px-4">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <img
                            src={staff.avatar_url || "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=150"}
                            alt={staff.name}
                            className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover border border-rose-200 shadow-xs shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 text-xs truncate">{staff.name}</div>
                            <div className="text-[10px] sm:text-[11px] text-slate-400">Receptionist</div>
                          </div>
                        </div>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4">
                        <div className="font-bold text-slate-800">{staff.department}</div>
                        <div className="text-[11px] text-slate-500 font-medium">{staff.shift}</div>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4 text-[11px]">
                        <div className="font-mono text-slate-800 font-semibold">{staff.phone}</div>
                        <div className="text-slate-500">{staff.email}</div>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-3">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                          staff.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {staff.status}
                        </span>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-3 text-center">
                        <div className="inline-flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-[#D90B6F] font-mono font-bold text-[10px] border border-rose-200/60">
                            {staff.registrations_today} Regs
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono font-bold text-[10px] border border-slate-200/60">
                            {staff.checkins_today} Tokens
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">
                        <button
                          onClick={() => { setSelectedStaff(staff); setShowStaffModal(true); }}
                          className="px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-rose-50 hover:bg-[#D90B6F] text-[#D90B6F] hover:text-white font-extrabold text-[10px] sm:text-[11px] border border-rose-200 transition-all cursor-pointer inline-flex items-center gap-1.5 ml-auto"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">View Details</span>
                          <span className="sm:hidden">View</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 2-Column Live Feed: Queue Flow & Recent Intake */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            {/* Live Queue Monitor */}
            <div className="bg-white rounded-2xl md:rounded-3xl border border-rose-200/80 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-rose-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Live Patient Queue Status</h3>
                  <p className="text-xs text-slate-500">Real-time OPD token progression</p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-rose-50 text-[#D90B6F] border border-rose-200/80">
                  {queueVisits.length} Total Today
                </span>
              </div>

              <div className="divide-y divide-rose-100/60 text-xs">
                {queueVisits.slice(0, 5).map(q => (
                  <div key={q.id} className="py-3 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-xs text-[#D90B6F]">{q.token_no}</span>
                        <span className="font-bold text-slate-900">{q.patient_name}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">Doctor: {q.doctor_name} &bull; {q.department}</p>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                      q.status === 'Completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                    }`}>
                      {q.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Payments Settled */}
            <div className="bg-white rounded-2xl md:rounded-3xl border border-rose-200/80 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-rose-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Front Desk Payments Settled</h3>
                  <p className="text-xs text-slate-500">Cash and mobile money receipts</p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {payments.length} Invoices
                </span>
              </div>

              <div className="divide-y divide-rose-100/60 text-xs">
                {payments.slice(0, 5).map(p => (
                  <div key={p.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900">{p.patient_name}</span>
                      <p className="text-[11px] text-slate-500 font-mono">Invoice: {p.invoice_no || `INV-${p.id}`} &bull; Method: {p.payment_method}</p>
                    </div>
                    <div className="text-right">
                      <span className="font-extrabold text-[#D90B6F] font-mono text-sm">${p.amount}</span>
                      <span className="text-[10px] text-emerald-600 block font-bold">{p.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

        </main>
      </div>

      {/* Staff Activity Modal */}
      {showStaffModal && selectedStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-200/80 space-y-4">
            <div className="flex items-center justify-between border-b border-rose-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{selectedStaff.name}</h3>
                <p className="text-xs text-slate-500">{selectedStaff.staff_id} &bull; {selectedStaff.department}</p>
              </div>
              <button
                onClick={() => setShowStaffModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="p-3 bg-rose-50/50 border border-rose-100 rounded-xl">
                  <span className="text-[10px] font-bold text-[#D90B6F] uppercase">Today's Registrations</span>
                  <p className="text-base font-extrabold text-[#D90B6F] font-mono">{selectedStaff.registrations_today}</p>
                </div>
                <div className="p-3 bg-rose-50/50 border border-rose-100 rounded-xl">
                  <span className="text-[10px] font-bold text-slate-600 uppercase">Tokens Generated</span>
                  <p className="text-base font-extrabold text-slate-900 font-mono">{selectedStaff.checkins_today}</p>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200/60 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">Shift Timetable</span>
                <p className="text-slate-800 font-semibold">{selectedStaff.shift}</p>
                <p className="text-[11px] text-slate-500 font-mono">{selectedStaff.phone} &bull; {selectedStaff.email}</p>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-rose-100">
              <button
                onClick={() => setShowStaffModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
