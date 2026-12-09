'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import userService from '@/services/userService'
import { validatePatientName, validatePhone, validateEmail, blockNumberKeyDown, sanitizeNameInput, blockLetterKeyDown, sanitizePhoneInput } from '@/lib/validation'
import AdminHeader from '@/components/AdminHeader'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import { adminCache } from '@/lib/adminCache'
import {
  AdminMagneticButton,
  AdminSpotlightCard,
  AdminTitleCard
} from '@/components/admin/AdminPremiumPrimitives'
import {
  DollarSign,
  Receipt,
  Wallet,
  UserCheck,
  Activity,
  RefreshCw,
  Users,
  Calendar,
  Clock,
  FlaskConical,
  Building2,
  Stethoscope,
  BedDouble
} from 'lucide-react'
import { useRealtimeSync } from '@/lib/realtimeSync'

const formatMoney = (amount: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount || 0)
}

const DEPT_DOT_PALETTE = [
  '#061B3A',
  '#F50078',
  '#14386E',
  '#FF4D9E',
  '#0B2854'
]

export default function AdminDashboardPage() {
  const { user, isAuthenticated, isImpersonating, fetchCurrentUser, updateUserProfile, logout } = useAuth()
  const router = useRouter()
  const { toggleMobile } = useAdminSidebar()

  const [timeFilter, setTimeFilter] = useState('This Week')
  const [isRefreshing, setIsRefreshing] = useState(false)

  // Notifications & Profile Dropdown Refs for Click-Outside
  const notificationsRef = useRef<HTMLDivElement>(null)
  const profileMenuRef = useRef<HTMLDivElement>(null)

  const [showNotificationsMenu, setShowNotificationsMenu] = useState(false)
  const [showProfileMenu, setShowProfileMenu] = useState(false)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) {
        setShowNotificationsMenu(false)
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [])

  const [showProfileEditModal, setShowProfileEditModal] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const avatarFileInputRef = useRef<HTMLInputElement>(null)

  const [profileForm, setProfileForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    avatar_url: '',
    current_password: '',
    password: '',
    confirm_password: ''
  })
  const [showCurrentPass, setShowCurrentPass] = useState(false)
  const [showNewPass, setShowNewPass] = useState(false)
  const [profileSuccessMsg, setProfileSuccessMsg] = useState('')
  const [profileErrorMsg, setProfileErrorMsg] = useState('')

  // System Counts & State (Real Database Live Values)
  const [patientsCount, setPatientsCount] = useState(0)
  const [appointmentsCount, setAppointmentsCount] = useState(0)
  const [todayAppointmentsCount, setTodayAppointmentsCount] = useState(0)
  const [visitsCount, setVisitsCount] = useState(0)
  const [todayVisitsCount, setTodayVisitsCount] = useState(0)
  const [labTestsCount, setLabTestsCount] = useState(0)
  const [revenueTotal, setRevenueTotal] = useState(0)
  const [todayRevenue, setTodayRevenue] = useState(0)
  const [monthRevenue, setMonthRevenue] = useState(0)
  const [expensesTotal, setExpensesTotal] = useState(0)
  const [todayExpenses, setTodayExpenses] = useState(0)
  const [monthExpenses, setMonthExpenses] = useState(0)
  const [netProfit, setNetProfit] = useState(0)
  const [monthNetProfit, setMonthNetProfit] = useState(0)
  const [staffSalaries, setStaffSalaries] = useState(0)
  const [monthStaffSalaries, setMonthStaffSalaries] = useState(0)
  const [profitMargin, setProfitMargin] = useState<number | undefined>(undefined)
  const [totalLiquidity, setTotalLiquidity] = useState(0)
  const [financialView, setFinancialView] = useState<'lifetime' | 'month'>('lifetime')

  const [totalUsersCount, setTotalUsersCount] = useState(0)
  const [activeDoctorsCount, setActiveDoctorsCount] = useState(0)
  const [departmentsCount] = useState(6)
  const [totalBedsCount] = useState(32)
  const [activeAdmissions, setActiveAdmissions] = useState(0)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const isAdminRole = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN' || user?.is_superuser
  const adminName = mounted && isAdminRole && user?.full_name ? user.full_name : 'System Administrator'

  // Real Database Records
  const [recentAppointments, setRecentAppointments] = useState<any[]>([])
  const [recentRegistrations, setRecentRegistrations] = useState<any[]>([])
  const [recentActivities, setRecentActivities] = useState<any[]>([])

  const [weeklyVisits, setWeeklyVisits] = useState<any[]>([
    { day: 'Sun', visits: 0, percentage: 0 },
    { day: 'Mon', visits: 0, percentage: 0 },
    { day: 'Tue', visits: 0, percentage: 0 },
    { day: 'Wed', visits: 0, percentage: 0 },
    { day: 'Thu', visits: 0, percentage: 0 },
    { day: 'Fri', visits: 0, percentage: 0 },
    { day: 'Sat', visits: 0, percentage: 0 }
  ])

  const [departmentVisits, setDepartmentVisits] = useState<any[]>([
    { name: 'Reception', count: 0, percent: 0, colorClass: 'bg-[#061B3A]', navKey: 'reception' },
    { name: 'Doctor Consultations', count: 0, percent: 0, colorClass: 'bg-[#F50078]', navKey: 'doctors' },
    { name: 'Laboratory', count: 0, percent: 0, colorClass: 'bg-[#14386E]', navKey: 'laboratory' },
    { name: 'Pharmacy', count: 0, percent: 0, colorClass: 'bg-[#FF4D9E]', navKey: 'pharmacy' },
    { name: 'X-Ray / Radiology', count: 0, percent: 0, colorClass: 'bg-[#0B2854]', navKey: 'radiology' }
  ])

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      if (!isImpersonating) fetchCurrentUser()
      loadAdminDashboardData()
    }
  }, [isAuthenticated, isImpersonating])

  useEffect(() => {
    loadAdminDashboardData()
  }, [])

  const loadAdminDashboardData = async (manual = false) => {
    if (manual) setIsRefreshing(true)

    // 1. Check client-side memory cache first for instant 0ms render
    const cached = adminCache.getAny<any>('admin_dashboard_stats')
    if (cached) {
      if (cached.stats) {
        if (cached.stats.patientsCount !== undefined) setPatientsCount(cached.stats.patientsCount)
        if (cached.stats.appointmentsCount !== undefined) setAppointmentsCount(cached.stats.appointmentsCount)
        if (cached.stats.todayAppointmentsCount !== undefined) setTodayAppointmentsCount(cached.stats.todayAppointmentsCount)
        if (cached.stats.totalUsersCount !== undefined) setTotalUsersCount(cached.stats.totalUsersCount)
        if (cached.stats.activeDoctorsCount !== undefined) setActiveDoctorsCount(cached.stats.activeDoctorsCount)
        if (cached.stats.labTestsCount !== undefined) setLabTestsCount(cached.stats.labTestsCount)
        if (cached.stats.visitsCount !== undefined) setVisitsCount(cached.stats.visitsCount)
        if (cached.stats.todayVisitsCount !== undefined) setTodayVisitsCount(cached.stats.todayVisitsCount)
        if (cached.stats.revenueTotal !== undefined) setRevenueTotal(cached.stats.revenueTotal)
        if (cached.stats.todayRevenue !== undefined) setTodayRevenue(cached.stats.todayRevenue)
        if (cached.stats.monthRevenue !== undefined) setMonthRevenue(cached.stats.monthRevenue)
        if (cached.stats.expensesTotal !== undefined) setExpensesTotal(cached.stats.expensesTotal)
        if (cached.stats.todayExpenses !== undefined) setTodayExpenses(cached.stats.todayExpenses)
        if (cached.stats.monthExpenses !== undefined) setMonthExpenses(cached.stats.monthExpenses)
        if (cached.stats.staffSalaries !== undefined) setStaffSalaries(cached.stats.staffSalaries)
        if (cached.stats.monthStaffSalaries !== undefined) setMonthStaffSalaries(cached.stats.monthStaffSalaries)
        if (cached.stats.netProfit !== undefined) setNetProfit(cached.stats.netProfit)
        if (cached.stats.monthNetProfit !== undefined) setMonthNetProfit(cached.stats.monthNetProfit)
        if (cached.stats.profitMargin !== undefined) setProfitMargin(cached.stats.profitMargin)
        if (cached.stats.totalLiquidity !== undefined) setTotalLiquidity(cached.stats.totalLiquidity)
        if (cached.stats.activeAdmissions !== undefined) setActiveAdmissions(cached.stats.activeAdmissions)
      }
      if (Array.isArray(cached.recentRegistrations)) setRecentRegistrations(cached.recentRegistrations)
      if (Array.isArray(cached.recentAppointments)) setRecentAppointments(cached.recentAppointments)
      if (Array.isArray(cached.recentActivities)) setRecentActivities(cached.recentActivities)
      if (Array.isArray(cached.weeklyVisits)) setWeeklyVisits(cached.weeklyVisits)
      if (Array.isArray(cached.departmentVisits)) setDepartmentVisits(cached.departmentVisits)
    }

    // 2. Fetch fresh summary stats from single lightweight sub-20ms endpoint
    try {
      const token = typeof window !== 'undefined' ? getTabToken() : null
      const headers: Record<string, string> = {}
      if (token) headers['Authorization'] = `Bearer ${token}`
      const res = await fetch('/api/v1/admin/dashboard-stats', { headers, cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        if (data && (data.success || data.stats)) {
          adminCache.set('admin_dashboard_stats', data)
          const stats = data.stats || {}
          if (stats.patientsCount !== undefined) setPatientsCount(stats.patientsCount)
          if (stats.appointmentsCount !== undefined) setAppointmentsCount(stats.appointmentsCount)
          if (stats.todayAppointmentsCount !== undefined) setTodayAppointmentsCount(stats.todayAppointmentsCount)
          if (stats.totalUsersCount !== undefined) setTotalUsersCount(stats.totalUsersCount)
          if (stats.activeDoctorsCount !== undefined) setActiveDoctorsCount(stats.activeDoctorsCount)
          if (stats.labTestsCount !== undefined) setLabTestsCount(stats.labTestsCount)
          if (stats.visitsCount !== undefined) setVisitsCount(stats.visitsCount)
          if (stats.todayVisitsCount !== undefined) setTodayVisitsCount(stats.todayVisitsCount)
          if (stats.revenueTotal !== undefined) setRevenueTotal(stats.revenueTotal)
          if (stats.todayRevenue !== undefined) setTodayRevenue(stats.todayRevenue)
          if (stats.monthRevenue !== undefined) setMonthRevenue(stats.monthRevenue)
          if (stats.expensesTotal !== undefined) setExpensesTotal(stats.expensesTotal)
          if (stats.todayExpenses !== undefined) setTodayExpenses(stats.todayExpenses)
          if (stats.monthExpenses !== undefined) setMonthExpenses(stats.monthExpenses)
          if (stats.staffSalaries !== undefined) setStaffSalaries(stats.staffSalaries)
          if (stats.monthStaffSalaries !== undefined) setMonthStaffSalaries(stats.monthStaffSalaries)
          if (stats.netProfit !== undefined) setNetProfit(stats.netProfit)
          if (stats.monthNetProfit !== undefined) setMonthNetProfit(stats.monthNetProfit)
          if (stats.profitMargin !== undefined) setProfitMargin(stats.profitMargin)
          if (stats.totalLiquidity !== undefined) setTotalLiquidity(stats.totalLiquidity)
          if (stats.activeAdmissions !== undefined) setActiveAdmissions(stats.activeAdmissions)

          if (Array.isArray(data.recentRegistrations)) setRecentRegistrations(data.recentRegistrations)
          if (Array.isArray(data.recentAppointments)) setRecentAppointments(data.recentAppointments)
          if (Array.isArray(data.recentActivities)) setRecentActivities(data.recentActivities)
          if (Array.isArray(data.weeklyVisits)) setWeeklyVisits(data.weeklyVisits)
          if (Array.isArray(data.departmentVisits)) setDepartmentVisits(data.departmentVisits)
        }
      }
    } catch (e) {
      console.warn('Dashboard data fetch warning:', e)
    } finally {
      if (manual) {
        setTimeout(() => setIsRefreshing(false), 350)
      }
    }
  }

  // Real-Time Live Sync with Hospital Event Bus
  useRealtimeSync({
    intervalMs: 12000,
    onRefresh: async () => {
      await loadAdminDashboardData()
    },
    onEvent: () => {
      loadAdminDashboardData()
    }
  })

  const handleAvatarFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingAvatar(true)
    setProfileErrorMsg('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/v1/upload', {
        method: 'POST',
        body: formData
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'Upload failed')
      setProfileForm(prev => ({ ...prev, avatar_url: data.url }))
    } catch (err: any) {
      setProfileErrorMsg(`Failed to upload picture: ${err.message}`)
    } finally {
      setUploadingAvatar(false)
    }
  }

  const saveMyProfile = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setProfileErrorMsg('')
    setProfileSuccessMsg('')

    const nameRes = validatePatientName(profileForm.full_name, 'Full name')
    if (!nameRes.valid) {
      setProfileErrorMsg(nameRes.error || 'Full name must contain letters only.')
      return
    }
    const emailRes = validateEmail(profileForm.email, true)
    if (!emailRes.valid) {
      setProfileErrorMsg(emailRes.error || 'Please enter a valid email address.')
      return
    }
    if (profileForm.phone && profileForm.phone.trim() !== '') {
      const phoneRes = validatePhone(profileForm.phone, false)
      if (!phoneRes.valid) {
        setProfileErrorMsg(phoneRes.error || 'Please enter a valid phone number.')
        return
      }
    }

    if (profileForm.password) {
      if (!profileForm.current_password) {
        setProfileErrorMsg('Current password is required to change to a new password.')
        return
      }
      if (profileForm.password !== profileForm.confirm_password) {
        setProfileErrorMsg('New password and confirm password do not match.')
        return
      }
      if (profileForm.password.length < 6) {
        setProfileErrorMsg('New password must be at least 6 characters.')
        return
      }
    } else if (profileForm.current_password) {
      setProfileErrorMsg('Please enter a new password or clear the current password field.')
      return
    }

    setSavingProfile(true)
    try {
      if (user?.id) {
        const payload: any = {
          full_name: profileForm.full_name,
          email: profileForm.email,
          phone: profileForm.phone,
          avatar_url: profileForm.avatar_url
        }
        if (profileForm.password) {
          payload.current_password = profileForm.current_password
          payload.password = profileForm.password
        }
        await userService.updateUser(user.id, payload)
      }
      updateUserProfile({
        full_name: profileForm.full_name,
        email: profileForm.email,
        phone: profileForm.phone,
        avatar_url: profileForm.avatar_url
      })
      setProfileSuccessMsg('Profile and credentials updated successfully!')
      setTimeout(() => {
        setProfileSuccessMsg('')
        setShowProfileEditModal(false)
      }, 1500)
    } catch (err: any) {
      const errorMsg = err.response?.data?.detail || err.message || 'Error updating profile'
      setProfileErrorMsg(errorMsg)
    } finally {
      setSavingProfile(false)
    }
  }

  const totalDeptEvents = departmentVisits.reduce((acc: number, d: any) => acc + (Number(d.count) || 0), 0)

  // Suppress unused variable warnings for preserved state hooks
  void toggleMobile
  void logout
  void showNotificationsMenu
  void showProfileMenu
  void todayRevenue
  void todayExpenses
  void totalLiquidity

  return (
    <>
      {/* Sticky Transparent Glass Navy Top Navigation Bar */}
      <AdminHeader
        title="Admin Dashboard"
        subtitle="NAAFIC HOSPITAL Control System"
        badgeText="SUPER ADMIN"
        showSearch={false}
      />

      {/* ================= MAIN DASHBOARD BODY ================= */}
      <main className="p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 w-full max-w-[1750px] mx-auto overflow-y-auto admin-light-scroll flex-1 min-w-0 bg-[#F5F7FC] font-poppins">
        {/* 1. PREMIUM HERO / WELCOME BANNER (White + Subtle Hot-Pink Gradient + Hospital Visual) */}
        <AdminSpotlightCard
          variant="white"
          style={{
            background:
              'linear-gradient(112deg, #FFFFFF 0%, #FFFFFF 52%, #FFF0F7 80%, #FFE1EF 100%)',
            border: '1.5px solid rgba(6, 27, 58, 0.10)',
            boxShadow: '0 16px 40px -16px rgba(6, 27, 58, 0.12), 0 4px 12px -4px rgba(245, 0, 120, 0.06)'
          }}
          backdrop={
            <>
              {/* Decorative Left Hot-Pink Vertical Signature Accent */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-6 bottom-6 w-1.5 rounded-r-full bg-gradient-to-b from-[#061B3A] via-[#F50078] to-[#FF4D9E] z-10"
              />
              {/* Hospital Building Exterior Image Blended Cleanly Edge-to-Edge on Right */}
              <div className="hidden md:block absolute right-0 top-0 bottom-0 w-[48%] pointer-events-none overflow-hidden select-none z-0">
                <img
                  src="/hospital_exterior.jpg"
                  alt="NAAFIC Hospital"
                  className="w-full h-full object-cover object-center opacity-95"
                  style={{
                    maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 18%, rgba(0,0,0,1) 52%)',
                    WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 18%, rgba(0,0,0,1) 52%)'
                  }}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#061B3A]/15 via-transparent to-[#F50078]/10"
                />
              </div>
            </>
          }
          className="admin-animate-enter rounded-2xl sm:rounded-3xl p-5 sm:p-7 lg:p-8 text-[#061B3A]"
        >
          <div className="relative z-10 space-y-3 sm:space-y-3.5 max-w-2xl pl-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold bg-[#061B3A] text-white shadow-sm ring-1 ring-[#F50078]/35">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F50078] opacity-80" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F50078]" />
              </span>
              <span>Clinical Control Center Online</span>
            </div>

            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-[#061B3A] flex items-center gap-2 flex-wrap leading-tight">
              <span>
                Welcome back,{' '}
                <span className="bg-gradient-to-r from-[#F50078] via-[#FF2A92] to-[#C80062] bg-clip-text text-transparent font-black">
                  {adminName.split(' ')[0]}
                </span>
              </span>
              <span className="text-[#F50078] text-xl sm:text-2xl select-none">✦</span>
            </h2>

            <p className="text-[#061B3A]/70 text-xs sm:text-sm leading-relaxed hidden sm:block font-medium max-w-xl">
              Real-time operational summary, patient statistics, and live facility telemetry for NAAFIC Hospital.
            </p>
          </div>
        </AdminSpotlightCard>

        {/* 2. FOUR CLINICAL KPI STAT CARDS (Alternating Deep Navy #061B3A & Hot Pink #F50078) */}
        <section className="admin-animate-enter admin-delay-1 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Card 1: TOTAL PATIENTS — Deep Navy */}
          <AdminSpotlightCard
            variant="navy"
            style={{
              background: 'linear-gradient(145deg, #061B3A 0%, #0D2D5E 58%, #041229 100%)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              boxShadow: '0 16px 36px -12px rgba(6, 27, 58, 0.42)'
            }}
            backdrop={
              <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                <svg width="140" height="72" viewBox="0 0 140 72" fill="none">
                  <path d="M0 54 C 35 28, 70 64, 108 26 C 122 12, 132 16, 140 10 L 140 72 L 0 72 Z" fill="#F50078" />
                  <rect x="84" y="38" width="7" height="34" rx="3" fill="white" />
                  <rect x="97" y="26" width="7" height="46" rx="3" fill="white" />
                  <rect x="110" y="16" width="7" height="56" rx="3" fill="white" />
                  <rect x="123" y="6" width="7" height="66" rx="3" fill="white" />
                </svg>
              </div>
            }
            className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 hover:shadow-[0_22px_45px_-12px_rgba(6,27,58,0.55)] group min-h-[150px]"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[10px] sm:text-[11px] font-extrabold text-white/80 uppercase tracking-[0.12em]">
                  TOTAL PATIENTS
                </span>
                <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md text-white border border-white/25 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 group-hover:bg-[#F50078] group-hover:border-[#F50078] transition-all duration-300">
                  <Users className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-none">
                {patientsCount.toLocaleString()}
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-3.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold bg-white/10 text-white border border-[#F50078]/50 backdrop-blur-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F50078] animate-pulse" />
                <span>{activeAdmissions} Admitted</span>
              </span>
            </div>
          </AdminSpotlightCard>

          {/* Card 2: APPOINTMENTS — Hot Pink */}
          <AdminSpotlightCard
            variant="pink"
            style={{
              background: 'linear-gradient(145deg, #F50078 0%, #DF006D 55%, #B40058 100%)',
              border: '1px solid rgba(255, 255, 255, 0.24)',
              boxShadow: '0 16px 36px -12px rgba(245, 0, 120, 0.45)'
            }}
            backdrop={
              <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                <svg width="150" height="72" viewBox="0 0 150 72" fill="none">
                  <path d="M0 56 C 36 22, 74 62, 114 24 C 128 10, 140 16, 150 8 L 150 72 L 0 72 Z" fill="white" />
                </svg>
              </div>
            }
            className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 hover:shadow-[0_22px_45px_-12px_rgba(245,0,120,0.58)] group min-h-[150px]"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[10px] sm:text-[11px] font-extrabold text-white/90 uppercase tracking-[0.12em]">
                  APPOINTMENTS
                </span>
                <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-md text-white border border-white/30 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 group-hover:bg-[#061B3A] group-hover:border-white/40 transition-all duration-300">
                  <Calendar className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-none">
                {appointmentsCount}
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-3.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#061B3A]/35 text-white border border-white/25 backdrop-blur-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                <span>{todayAppointmentsCount > 0 ? `${todayAppointmentsCount} today` : 'Consultations'}</span>
              </span>
            </div>
          </AdminSpotlightCard>

          {/* Card 3: TOTAL QUEUE — Deep Navy */}
          <AdminSpotlightCard
            variant="navy"
            style={{
              background: 'linear-gradient(145deg, #061B3A 0%, #0D2D5E 58%, #041229 100%)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              boxShadow: '0 16px 36px -12px rgba(6, 27, 58, 0.42)'
            }}
            backdrop={
              <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                <svg width="140" height="72" viewBox="0 0 140 72" fill="none">
                  <path d="M0 58 C 40 36, 78 62, 112 30 C 125 18, 134 22, 140 16 L 140 72 L 0 72 Z" fill="#F50078" />
                  <rect x="84" y="42" width="7" height="30" rx="3" fill="white" />
                  <rect x="97" y="30" width="7" height="42" rx="3" fill="white" />
                  <rect x="110" y="20" width="7" height="52" rx="3" fill="white" />
                  <rect x="123" y="10" width="7" height="62" rx="3" fill="white" />
                </svg>
              </div>
            }
            className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 hover:shadow-[0_22px_45px_-12px_rgba(6,27,58,0.55)] group min-h-[150px]"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[10px] sm:text-[11px] font-extrabold text-white/80 uppercase tracking-[0.12em]">
                  TOTAL QUEUE
                </span>
                <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md text-white border border-white/25 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 group-hover:bg-[#F50078] group-hover:border-[#F50078] transition-all duration-300">
                  <Clock className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-none">
                {visitsCount}
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-3.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold bg-white/10 text-white border border-[#F50078]/50 backdrop-blur-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F50078] animate-pulse" />
                <span>{todayVisitsCount > 0 ? `${todayVisitsCount} active` : 'OPD & Desks'}</span>
              </span>
            </div>
          </AdminSpotlightCard>

          {/* Card 4: LAB TESTS — Hot Pink */}
          <AdminSpotlightCard
            variant="pink"
            style={{
              background: 'linear-gradient(145deg, #F50078 0%, #DF006D 55%, #B40058 100%)',
              border: '1px solid rgba(255, 255, 255, 0.24)',
              boxShadow: '0 16px 36px -12px rgba(245, 0, 120, 0.45)'
            }}
            backdrop={
              <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                <svg width="150" height="72" viewBox="0 0 150 72" fill="none">
                  <path d="M0 58 C 40 34, 72 64, 110 28 C 126 14, 138 20, 150 12 L 150 72 L 0 72 Z" fill="white" />
                </svg>
              </div>
            }
            className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 hover:shadow-[0_22px_45px_-12px_rgba(245,0,120,0.58)] group min-h-[150px]"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[10px] sm:text-[11px] font-extrabold text-white/90 uppercase tracking-[0.12em]">
                  LAB TESTS
                </span>
                <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-md text-white border border-white/30 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 group-hover:bg-[#061B3A] group-hover:border-white/40 transition-all duration-300">
                  <FlaskConical className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-none">
                {labTestsCount}
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-3.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#061B3A]/35 text-white border border-white/25 backdrop-blur-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                <span>Diagnostics</span>
              </span>
            </div>
          </AdminSpotlightCard>
        </section>

        {/* 3. FINANCIAL OVERVIEW CONTROL HEADER (Premium Title Card) */}
        <section className="admin-animate-enter admin-delay-2 space-y-4">
          <AdminTitleCard
            title="FINANCIAL OVERVIEW"
            subtitle="Live hospital cashflow, revenue collections, operational expenses, and staff payroll"
            badge={
              <span className="text-[10.5px] sm:text-[11px] font-extrabold px-3 py-0.5 rounded-full bg-[#061B3A] text-white border border-[#F50078]/40 shadow-xs">
                {financialView === 'lifetime' ? 'All-Time Lifetime' : 'September 2026'}
              </span>
            }
            actions={
              <div className="inline-flex p-1 bg-[#061B3A] border border-[#061B3A] rounded-2xl shadow-md">
                <AdminMagneticButton
                  type="button"
                  strength={0.18}
                  maxOffset={4}
                  shimmer={false}
                  onClick={() => setFinancialView('lifetime')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    financialView === 'lifetime'
                      ? 'bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white shadow-[0_4px_14px_rgba(245,0,120,0.45)]'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  Lifetime
                </AdminMagneticButton>
                <AdminMagneticButton
                  type="button"
                  strength={0.18}
                  maxOffset={4}
                  shimmer={false}
                  onClick={() => setFinancialView('month')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    financialView === 'month'
                      ? 'bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white shadow-[0_4px_14px_rgba(245,0,120,0.45)]'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  This Month
                </AdminMagneticButton>
              </div>
            }
          />

          {/* 4 Distinctive Financial Overview Cards (Strictly Navy #061B3A • White #FFFFFF • Hot Pink #F50078) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {/* 1. REVENUE — Deep Navy Executive Card with Hot Pink Sparkline */}
            <AdminSpotlightCard
              variant="navy"
              style={{
                background: 'linear-gradient(155deg, #061B3A 0%, #0C2A57 60%, #041229 100%)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                boxShadow: '0 16px 36px -14px rgba(6, 27, 58, 0.42)'
              }}
              backdrop={
                <div className="absolute inset-x-0 bottom-8 h-12 pointer-events-none opacity-45 z-0">
                  <svg className="w-full h-full" viewBox="0 0 200 40" preserveAspectRatio="none" fill="none">
                    <path d="M0 30 Q 30 35, 60 20 T 120 15 T 160 5 T 200 12" stroke="#F50078" strokeWidth="2.5" fill="none" />
                    <circle cx="160" cy="5" r="3.5" fill="#F50078" />
                  </svg>
                </div>
              }
              className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl group hover:-translate-y-1 min-h-[158px]"
            >
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[10.5px] sm:text-[11px] font-black uppercase tracking-[0.12em] text-white/90 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#F50078] animate-pulse shrink-0" />
                    <span>REVENUE</span>
                  </span>
                  <div className="w-9 h-9 rounded-full bg-[#F50078]/20 text-[#FF5CAA] border border-[#F50078]/40 flex items-center justify-center shrink-0 group-hover:bg-[#F50078] group-hover:text-white transition-all">
                    <DollarSign className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl sm:text-[26px] xl:text-3xl font-black text-white tracking-tight font-mono">
                  {formatMoney(financialView === 'lifetime' ? revenueTotal : monthRevenue || revenueTotal)}
                </div>
              </div>
              <div className="text-[10.5px] sm:text-[11px] mt-3 flex items-center justify-between font-semibold">
                <span className="text-white/65">{financialView === 'lifetime' ? 'Lifetime' : 'Month'}</span>
                <Link
                  href="/admin/payments"
                  className="text-white hover:text-white font-bold bg-[#F50078] hover:bg-[#FF2A92] px-2.5 py-0.5 rounded-full shadow-xs transition-all flex items-center gap-1 text-[10px]"
                >
                  <span>
                    {financialView === 'lifetime'
                      ? `Mo: ${formatMoney(monthRevenue)}`
                      : `All: ${formatMoney(revenueTotal)}`}
                  </span>
                  <span>→</span>
                </Link>
              </div>
            </AdminSpotlightCard>

            {/* 2. EXPENSES — Electric Hot Pink Card with White Sparkline */}
            <AdminSpotlightCard
              variant="pink"
              style={{
                background: 'linear-gradient(155deg, #F50078 0%, #D40068 60%, #A90052 100%)',
                border: '1px solid rgba(255, 255, 255, 0.24)',
                boxShadow: '0 16px 36px -14px rgba(245, 0, 120, 0.45)'
              }}
              backdrop={
                <div className="absolute inset-x-0 bottom-8 h-12 pointer-events-none opacity-45 z-0">
                  <svg className="w-full h-full" viewBox="0 0 200 40" preserveAspectRatio="none" fill="none">
                    <path d="M0 25 Q 40 10, 80 28 T 130 18 T 170 8 T 200 15" stroke="#FFFFFF" strokeWidth="2.5" fill="none" />
                    <circle cx="170" cy="8" r="3.5" fill="#FFFFFF" />
                  </svg>
                </div>
              }
              className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl group hover:-translate-y-1 min-h-[158px]"
            >
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[10.5px] sm:text-[11px] font-black uppercase tracking-[0.12em] text-white flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-white shrink-0" />
                    <span>EXPENSES</span>
                  </span>
                  <div className="w-9 h-9 rounded-full bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 group-hover:bg-[#061B3A] group-hover:border-white/40 transition-all">
                    <Receipt className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl sm:text-[26px] xl:text-3xl font-black text-white tracking-tight font-mono">
                  {formatMoney(financialView === 'lifetime' ? expensesTotal : monthExpenses || expensesTotal)}
                </div>
              </div>
              <div className="text-[10.5px] sm:text-[11px] mt-3 flex items-center justify-between font-semibold">
                <span className="text-white/80">{financialView === 'lifetime' ? 'Lifetime' : 'Month'}</span>
                <Link
                  href="/admin/expenses"
                  className="text-white font-bold bg-[#061B3A]/80 hover:bg-[#061B3A] px-2.5 py-0.5 rounded-full border border-white/20 transition-all flex items-center gap-1 text-[10px]"
                >
                  <span>
                    {financialView === 'lifetime'
                      ? `Mo: ${formatMoney(monthExpenses)}`
                      : `All: ${formatMoney(expensesTotal)}`}
                  </span>
                  <span>→</span>
                </Link>
              </div>
            </AdminSpotlightCard>

            {/* 3. NET CASH — Crisp Architectural White Card with Deep Navy & Hot Pink Highlights */}
            {(() => {
              const currentNet = financialView === 'lifetime' ? netProfit : monthNetProfit
              const marginText =
                financialView === 'lifetime'
                  ? revenueTotal > 0
                    ? `${(((revenueTotal - expensesTotal) / revenueTotal) * 100).toFixed(1)}%`
                    : '0.0%'
                  : profitMargin !== undefined
                    ? `${profitMargin}%`
                    : monthRevenue > 0
                      ? `${(((monthRevenue - monthExpenses) / monthRevenue) * 100).toFixed(1)}%`
                      : '0.0%'
              return (
                <AdminSpotlightCard
                  variant="white"
                  style={{
                    background: '#FFFFFF',
                    border: '1.5px solid rgba(6, 27, 58, 0.14)',
                    boxShadow: '0 14px 32px -14px rgba(6, 27, 58, 0.14)'
                  }}
                  backdrop={
                    <>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#061B3A] via-[#F50078] to-[#FF4D9E] z-10"
                      />
                      <div className="absolute inset-x-0 bottom-8 h-12 pointer-events-none opacity-30 z-0">
                        <svg className="w-full h-full" viewBox="0 0 200 40" preserveAspectRatio="none" fill="none">
                          <path d="M0 32 Q 50 35, 90 22 T 140 18 T 175 6 T 200 10" stroke="#061B3A" strokeWidth="2.5" fill="none" />
                          <circle cx="175" cy="6" r="3.5" fill="#F50078" />
                        </svg>
                      </div>
                    </>
                  }
                  className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl group hover:-translate-y-1 hover:border-[#F50078]/50 min-h-[158px]"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-[10.5px] sm:text-[11px] font-black uppercase tracking-[0.12em] text-[#061B3A] flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#061B3A] shrink-0" />
                        <span>NET CASH</span>
                      </span>
                      <div className="w-9 h-9 rounded-full bg-[#061B3A] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:bg-[#F50078] transition-colors">
                        <Wallet className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-[26px] xl:text-3xl font-black tracking-tight font-mono text-[#061B3A]">
                      {formatMoney(currentNet)}
                    </div>
                  </div>
                  <div className="text-[10.5px] sm:text-[11px] mt-3 flex items-center justify-between font-semibold">
                    <span className="px-2 py-0.5 rounded-full bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 font-black">
                      {marginText}
                    </span>
                    <Link
                      href="/admin/expenses"
                      className="font-bold px-2.5 py-0.5 rounded-full text-[10px] bg-[#061B3A] hover:bg-[#F50078] text-white transition-all flex items-center gap-1"
                    >
                      <span>
                        {financialView === 'lifetime'
                          ? `Mo: ${formatMoney(monthNetProfit)}`
                          : `All: ${formatMoney(netProfit)}`}
                      </span>
                      <span>→</span>
                    </Link>
                  </div>
                </AdminSpotlightCard>
              )
            })()}

            {/* 4. SALARIES — Soft Pink-White Glass Card with Deep Navy Typography */}
            <AdminSpotlightCard
              variant="white"
              style={{
                background: 'linear-gradient(155deg, #FFFFFF 0%, #FFF1F8 100%)',
                border: '1.5px solid rgba(245, 0, 120, 0.24)',
                boxShadow: '0 14px 32px -14px rgba(245, 0, 120, 0.16)'
              }}
              backdrop={
                <div className="absolute inset-x-0 bottom-8 h-12 pointer-events-none opacity-35 z-0">
                  <svg className="w-full h-full" viewBox="0 0 200 40" preserveAspectRatio="none" fill="none">
                    <path d="M0 28 Q 45 20, 85 30 T 135 15 T 170 10 T 200 18" stroke="#F50078" strokeWidth="2.5" fill="none" />
                    <circle cx="170" cy="10" r="3.5" fill="#061B3A" />
                  </svg>
                </div>
              }
              className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl group hover:-translate-y-1 min-h-[158px]"
            >
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[10.5px] sm:text-[11px] font-black uppercase tracking-[0.12em] text-[#F50078] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#F50078] shrink-0" />
                    <span>SALARIES</span>
                  </span>
                  <div className="w-9 h-9 rounded-full bg-[#F50078] text-white flex items-center justify-center shrink-0 shadow-sm shadow-[#F50078]/30 group-hover:bg-[#061B3A] transition-colors">
                    <UserCheck className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl sm:text-[26px] xl:text-3xl font-black text-[#061B3A] tracking-tight font-mono">
                  {formatMoney(
                    financialView === 'lifetime'
                      ? staffSalaries || expensesTotal
                      : monthStaffSalaries || staffSalaries || monthExpenses
                  )}
                </div>
              </div>
              <div className="text-[10.5px] sm:text-[11px] mt-3 flex items-center justify-between font-semibold">
                <span className="text-[#061B3A]/65">{financialView === 'lifetime' ? 'Lifetime' : 'Month'}</span>
                <Link
                  href="/admin/expenses?tab=payroll"
                  className="text-white font-bold bg-[#061B3A] hover:bg-[#F50078] px-2.5 py-0.5 rounded-full transition-all flex items-center gap-1 text-[10px]"
                >
                  <span>
                    {financialView === 'lifetime'
                      ? `Mo: ${formatMoney(monthStaffSalaries || monthExpenses)}`
                      : 'Staff'}
                  </span>
                  <span>→</span>
                </Link>
              </div>
            </AdminSpotlightCard>
          </div>
        </section>

        {/* 4. MIDDLE ANALYTICS: PATIENT VISIT OVERVIEW & CLINICAL DESK DISTRIBUTION */}
        <section className="admin-animate-enter admin-delay-3 grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Left 2 Cols: Patient Visit Overview Bar Chart */}
          <AdminSpotlightCard
            variant="white"
            className="lg:col-span-2 bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-5 sm:p-6 space-y-5 text-[#061B3A]"
          >
            <AdminTitleCard
              title="Patient Visit Overview"
              subtitle="Weekly patient intake & consultation traffic breakdown"
              compact
              actions={
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#061B3A]/55 font-semibold">Filter:</span>
                  <select
                    value={timeFilter}
                    onChange={e => setTimeFilter(e.target.value)}
                    className="text-xs font-extrabold text-[#061B3A] bg-[#FFF0F7] border border-[#F50078]/30 rounded-xl px-3 py-1.5 focus:outline-none cursor-pointer hover:border-[#F50078] transition-colors"
                  >
                    <option value="This Week">This Week</option>
                    <option value="Last Week">Last Week</option>
                    <option value="This Month">This Month</option>
                  </select>
                </div>
              }
            />

            {/* Bar Graph Visualizer (Navy -> Hot Pink Gradient Bars) */}
            <div className="h-56 flex items-end justify-between gap-2 sm:gap-6 pt-6 px-2 sm:px-4">
              {weeklyVisits.map((item, idx) => (
                <div
                  key={idx}
                  className="flex-1 flex flex-col items-center gap-2 h-full justify-end group cursor-pointer"
                >
                  <div className="text-[11px] font-bold transition-all duration-200 group-hover:-translate-y-1">
                    {item.visits > 0 ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#061B3A] text-white group-hover:bg-[#F50078] text-[10px] font-black shadow-xs transition-colors">
                        {item.visits}
                      </span>
                    ) : (
                      <span className="text-[#061B3A]/30 text-[10px] font-bold">0</span>
                    )}
                  </div>
                  <div className="w-full max-w-[44px] bg-[#061B3A]/5 rounded-t-2xl overflow-hidden flex items-end h-full p-0.5">
                    <div
                      style={{ height: item.visits > 0 ? `${Math.max(item.percentage, 16)}%` : '5px' }}
                      className={`w-full rounded-t-xl transition-all duration-500 ${
                        item.visits > 0
                          ? 'bg-gradient-to-t from-[#061B3A] via-[#9C0052] to-[#F50078] shadow-[0_6px_16px_rgba(245,0,120,0.28)] group-hover:brightness-110'
                          : 'bg-[#061B3A]/15'
                      }`}
                    />
                  </div>
                  <span
                    className={`text-xs mt-0.5 ${
                      item.visits > 0 ? 'text-[#061B3A] font-extrabold' : 'text-[#061B3A]/45 font-semibold'
                    }`}
                  >
                    {item.day}
                  </span>
                </div>
              ))}
            </div>
          </AdminSpotlightCard>

          {/* Right 1 Col: Clinical Desk Distribution */}
          <AdminSpotlightCard
            variant="white"
            className="bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-5 sm:p-6 space-y-4 text-[#061B3A]"
          >
            <div>
              <AdminTitleCard
                title="Clinical Desk Distribution"
                compact
                badge={
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25">
                    Total: {totalDeptEvents} Events
                  </span>
                }
              />

              <div className="flex items-center gap-4 mt-5">
                {/* Donut Chart Visualizer (Navy + Hot Pink Harmonic Segments) */}
                <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                    <path
                      strokeWidth="4.5"
                      stroke="#EEF2F9"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                    <path
                      stroke="#061B3A"
                      strokeDasharray="45, 100"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                    <path
                      stroke="#F50078"
                      strokeDasharray="30, 100"
                      strokeDashoffset="-45"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                    <path
                      stroke="#FF6CB4"
                      strokeDasharray="25, 100"
                      strokeDashoffset="-75"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                  </svg>
                  <div className="absolute flex flex-col items-center justify-center">
                    <span className="text-xs font-black text-[#061B3A]">100%</span>
                    <span className="text-[9px] text-[#F50078] font-bold uppercase tracking-wider">Events</span>
                  </div>
                </div>

                {/* Desk Items List */}
                <div className="flex-1 space-y-1.5">
                  {departmentVisits.map((dept, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => router.push(`/admin/${dept.navKey}`)}
                      className="w-full block px-2 py-1.5 rounded-xl hover:bg-[#FFF0F7] transition-all group text-left cursor-pointer"
                    >
                      <div className="flex justify-between items-center text-xs font-medium">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: DEPT_DOT_PALETTE[i % DEPT_DOT_PALETTE.length] }}
                          />
                          <span className="text-[#061B3A] font-bold group-hover:text-[#F50078] transition-colors truncate max-w-[115px]">
                            {dept.name}
                          </span>
                        </div>
                        <span className="text-[#061B3A] font-black bg-[#061B3A]/5 group-hover:bg-[#F50078] group-hover:text-white px-2 py-0.5 rounded-full text-[10.5px] transition-colors">
                          {dept.count}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3.5 border-t border-[#061B3A]/10 flex items-center justify-between text-xs mt-4">
              <span className="text-[#061B3A]/55 font-medium">Synced with live database</span>
              <button
                type="button"
                onClick={() => router.push('/admin/reports')}
                className="text-[#F50078] font-extrabold hover:text-[#061B3A] transition-colors cursor-pointer"
              >
                View Reports →
              </button>
            </div>
          </AdminSpotlightCard>
        </section>

        {/* 5. SYSTEM SUMMARY & CAPACITY */}
        <AdminSpotlightCard
          variant="white"
          className="admin-animate-enter admin-delay-3 bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-5 sm:p-6 space-y-5 text-[#061B3A]"
        >
          <AdminTitleCard
            title="System Summary & Capacity"
            subtitle="Key operational metrics and facility status"
            compact
            actions={
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-extrabold bg-[#061B3A] text-white border border-[#F50078]/40 shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#F50078] animate-pulse" />
                <span>All Desks Operational</span>
              </div>
            }
          />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* 1. Total Staff & Users */}
            <div className="p-4 rounded-2xl bg-[#F5F7FC] hover:bg-[#FFF0F7]/70 border border-[#061B3A]/10 hover:border-[#F50078]/35 transition-all space-y-1.5 group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#061B3A]/65">Total Staff &amp; Users</span>
                <span className="w-7 h-7 rounded-full bg-[#061B3A] text-white flex items-center justify-center group-hover:bg-[#F50078] transition-colors">
                  <Users className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="text-2xl font-black text-[#061B3A]">{totalUsersCount}</div>
              <p className="text-[11px] text-[#061B3A]/55 font-semibold">Active Staff Profiles</p>
            </div>

            {/* 2. Active Doctors */}
            <div className="p-4 rounded-2xl bg-[#FFF0F7]/70 hover:bg-[#FFF0F7] border border-[#F50078]/20 hover:border-[#F50078]/50 transition-all space-y-1.5 group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#061B3A]/70">Active Doctors</span>
                <span className="w-7 h-7 rounded-full bg-[#F50078] text-white flex items-center justify-center group-hover:bg-[#061B3A] transition-colors">
                  <Stethoscope className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="text-2xl font-black text-[#F50078]">{activeDoctorsCount}</div>
              <p className="text-[11px] text-[#061B3A]/65 font-semibold">
                {activeDoctorsCount} Verified Practitioners
              </p>
            </div>

            {/* 3. Clinical Units */}
            <div className="p-4 rounded-2xl bg-[#F5F7FC] hover:bg-[#FFF0F7]/70 border border-[#061B3A]/10 hover:border-[#F50078]/35 transition-all space-y-1.5 group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#061B3A]/65">Clinical Units</span>
                <span className="w-7 h-7 rounded-full bg-[#061B3A] text-white flex items-center justify-center group-hover:bg-[#F50078] transition-colors">
                  <Building2 className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="text-2xl font-black text-[#061B3A]">{departmentsCount} Desks</div>
              <p className="text-[11px] text-[#061B3A]/55 font-semibold">Fully Integrated</p>
            </div>

            {/* 4. Inpatient Beds */}
            <div className="p-4 rounded-2xl bg-[#FFF0F7]/70 hover:bg-[#FFF0F7] border border-[#F50078]/20 hover:border-[#F50078]/50 transition-all space-y-1.5 group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#061B3A]/70">Inpatient Beds</span>
                <span className="w-7 h-7 rounded-full bg-[#F50078] text-white flex items-center justify-center group-hover:bg-[#061B3A] transition-colors">
                  <BedDouble className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="text-2xl font-black text-[#061B3A]">{totalBedsCount} Beds</div>
              <p className="text-[11px] text-[#F50078] font-bold">
                Ward Capacity ({activeAdmissions} Admitted)
              </p>
            </div>
          </div>
        </AdminSpotlightCard>

        {/* 6. RECENT APPOINTMENTS & RECENT REGISTRATIONS */}
        <section className="admin-animate-enter admin-delay-4 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {/* Recent Appointments */}
          <AdminSpotlightCard
            variant="white"
            className="bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-4 sm:p-6 space-y-4 text-[#061B3A]"
          >
            <AdminTitleCard
              title="Recent Appointments"
              subtitle="Latest scheduled visits and consultation status"
              compact
              actions={
                <AdminMagneticButton
                  type="button"
                  strength={0.2}
                  maxOffset={5}
                  onClick={() => router.push('/admin/reception')}
                  className="px-3.5 py-1.5 rounded-xl bg-[#061B3A] hover:bg-[#F50078] text-white text-xs font-extrabold transition-colors cursor-pointer shadow-xs"
                >
                  View All
                </AdminMagneticButton>
              }
            />

            <div className="divide-y divide-[#061B3A]/10 text-xs">
              {recentAppointments.length === 0 ? (
                <div className="py-8 text-center text-[#061B3A]/45 font-medium">
                  No recent appointments recorded.
                </div>
              ) : (
                recentAppointments.map((apt, idx) => (
                  <div
                    key={apt.id}
                    className={`py-3 items-center justify-between hover:bg-[#FFF0F7]/50 px-2 -mx-2 rounded-xl transition-colors ${
                      idx >= 3 ? 'hidden sm:flex' : 'flex'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-extrabold text-[#061B3A] text-xs truncate">{apt.patient}</p>
                      <p className="text-[11px] text-[#061B3A]/60 mt-0.5 truncate font-medium">
                        {apt.doctor} • {apt.department}
                      </p>
                    </div>
                    <div className="text-right space-y-1 shrink-0">
                      <span className="font-mono text-[10.5px] text-[#061B3A]/60 font-semibold block">
                        {apt.time}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[9.5px] font-extrabold inline-block border ${
                          apt.status === 'Completed'
                            ? 'bg-[#061B3A] text-white border-[#061B3A]'
                            : apt.status === 'In Room'
                              ? 'bg-[#F50078] text-white border-[#F50078]'
                              : 'bg-[#FFF0F7] text-[#F50078] border-[#F50078]/30'
                        }`}
                      >
                        {apt.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </AdminSpotlightCard>

          {/* Recent Registrations */}
          <AdminSpotlightCard
            variant="white"
            className="bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-4 sm:p-6 space-y-4 text-[#061B3A]"
          >
            <AdminTitleCard
              title="Recent Registrations"
              subtitle="Newly registered hospital patients"
              compact
              actions={
                <AdminMagneticButton
                  type="button"
                  strength={0.2}
                  maxOffset={5}
                  onClick={() => router.push('/admin/patients')}
                  className="px-3.5 py-1.5 rounded-xl bg-[#061B3A] hover:bg-[#F50078] text-white text-xs font-extrabold transition-colors cursor-pointer shadow-xs"
                >
                  View All
                </AdminMagneticButton>
              }
            />

            <div className="divide-y divide-[#061B3A]/10 text-xs">
              {recentRegistrations.length === 0 ? (
                <div className="py-8 text-center text-[#061B3A]/45 font-medium">
                  No patient registrations recorded.
                </div>
              ) : (
                recentRegistrations.map((pat, idx) => (
                  <div
                    key={pat.id}
                    className={`py-3 items-center justify-between hover:bg-[#FFF0F7]/50 px-2 -mx-2 rounded-xl transition-colors ${
                      idx >= 3 ? 'hidden sm:flex' : 'flex'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 pr-2">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#061B3A] to-[#0E2F63] text-white font-black flex items-center justify-center text-xs shrink-0 ring-2 ring-[#F50078]/35">
                        {pat.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-extrabold text-[#061B3A] text-xs truncate">{pat.name}</p>
                        <p className="text-[11px] text-[#061B3A]/60 mt-0.5 truncate font-medium">
                          {pat.phone} • {pat.gender}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono text-[10.5px] font-extrabold text-[#F50078] block">
                        {pat.id}
                      </span>
                      <span className="text-[10px] text-[#061B3A]/50 font-medium">{pat.registeredAt}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </AdminSpotlightCard>
        </section>

        {/* 7. LIVE HOSPITAL ACTIVITY TABLE */}
        <AdminSpotlightCard
          variant="white"
          className="admin-animate-enter admin-delay-4 bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-4 sm:p-6 space-y-4 text-[#061B3A]"
        >
          <AdminTitleCard
            title="Live Hospital Activity"
            subtitle="Chronological record of recent patient intake, consultations, admissions, lab orders, and financial transactions"
            compact
            badge={
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-black bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/30 uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F50078] animate-pulse" />
                <span>Live</span>
              </span>
            }
            actions={
              <>
                <AdminMagneticButton
                  type="button"
                  strength={0.2}
                  maxOffset={5}
                  onClick={() => loadAdminDashboardData(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#F5F7FC] hover:bg-[#061B3A] text-[#061B3A] hover:text-white text-xs font-extrabold transition-colors cursor-pointer border border-[#061B3A]/15"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#F50078]' : ''}`} />
                  <span>Refresh</span>
                </AdminMagneticButton>
                <AdminMagneticButton
                  type="button"
                  strength={0.22}
                  maxOffset={6}
                  onClick={() => router.push('/admin/reports')}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#061B3A] via-[#A60054] to-[#F50078] hover:brightness-110 text-white text-xs font-extrabold shadow-[0_6px_18px_rgba(245,0,120,0.3)] cursor-pointer"
                >
                  <span>Reports →</span>
                </AdminMagneticButton>
              </>
            }
          />

          <div className="overflow-x-auto admin-light-scroll">
            <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-[#061B3A] text-white text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap">
                  <th className="py-3.5 px-3 sm:px-4 rounded-l-xl whitespace-nowrap">Activity</th>
                  <th className="py-3.5 px-2 sm:px-4 whitespace-nowrap">Patient / Subject</th>
                  <th className="py-3.5 px-4 hidden md:table-cell whitespace-nowrap">Operational Details</th>
                  <th className="py-3.5 px-2 sm:px-4 whitespace-nowrap">Date &amp; Time</th>
                  <th className="py-3.5 px-2 sm:px-4 text-center whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-4 rounded-r-xl text-right hidden sm:table-cell whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#061B3A]/10 font-medium whitespace-nowrap">
                {recentActivities.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#061B3A]/45 whitespace-nowrap font-medium">
                      No recent system activity recorded yet.
                    </td>
                  </tr>
                ) : (
                  recentActivities.map(act => {
                    const renderActivityIcon = () => {
                      const typeLower = (act.type || '').toLowerCase()
                      if (
                        typeLower.includes('payment') ||
                        typeLower.includes('financial') ||
                        typeLower.includes('settlement')
                      ) {
                        return <DollarSign className="w-3.5 h-3.5 text-[#F50078]" />
                      }
                      if (typeLower.includes('expense')) {
                        return <Receipt className="w-3.5 h-3.5 text-[#F50078]" />
                      }
                      if (typeLower.includes('appointment')) {
                        return <Calendar className="w-3.5 h-3.5 text-[#061B3A]" />
                      }
                      if (typeLower.includes('registration') || typeLower.includes('patient')) {
                        return <Users className="w-3.5 h-3.5 text-[#061B3A]" />
                      }
                      if (typeLower.includes('lab') || typeLower.includes('diagnostic')) {
                        return <FlaskConical className="w-3.5 h-3.5 text-[#F50078]" />
                      }
                      return <Activity className="w-3.5 h-3.5 text-[#061B3A]" />
                    }

                    const statusStr = String(act.status || '').toLowerCase()
                    const isPositiveStatus =
                      statusStr.includes('paid') ||
                      statusStr.includes('completed') ||
                      statusStr.includes('verified') ||
                      statusStr.includes('active') ||
                      statusStr.includes('registered')

                    return (
                      <tr key={act.id} className="hover:bg-[#FFF0F7]/55 transition-colors whitespace-nowrap">
                        <td className="py-3 px-3 sm:px-4 font-bold text-[#061B3A] whitespace-nowrap">
                          <div className="flex items-center gap-2.5 whitespace-nowrap">
                            <span className="w-8 h-8 rounded-full bg-[#F5F7FC] border border-[#061B3A]/10 flex items-center justify-center text-xs shrink-0">
                              {renderActivityIcon()}
                            </span>
                            <div className="min-w-0 whitespace-nowrap">
                              <span className="block font-extrabold text-[#061B3A] text-xs truncate whitespace-nowrap">
                                {act.title}
                              </span>
                              <span className="text-[10px] text-[#061B3A]/50 font-bold uppercase tracking-wider whitespace-nowrap">
                                {act.type}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-2 sm:px-4 font-extrabold text-[#061B3A] text-xs whitespace-nowrap">
                          <span className="truncate block max-w-[140px] sm:max-w-none whitespace-nowrap">
                            {act.patient_name}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#061B3A]/70 hidden md:table-cell text-xs whitespace-nowrap">
                          <span className="truncate block max-w-[240px] whitespace-nowrap font-medium">
                            {act.details}
                          </span>
                        </td>
                        <td className="py-3 px-2 sm:px-4 text-[#061B3A]/70 whitespace-nowrap text-[11px] font-mono">
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <span className="font-bold text-[#061B3A] whitespace-nowrap">{act.timeFormatted}</span>
                            <span className="text-[#F50078]">•</span>
                            <span className="text-[#061B3A]/55 whitespace-nowrap">{act.dateFormatted}</span>
                          </div>
                        </td>
                        <td className="py-3 px-2 sm:px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border whitespace-nowrap ${
                              isPositiveStatus
                                ? 'bg-[#061B3A] text-white border-[#061B3A]'
                                : 'bg-[#FFF0F7] text-[#F50078] border-[#F50078]/35'
                            }`}
                          >
                            {act.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right hidden sm:table-cell whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              if (act.type.includes('Payment')) router.push('/admin/payments')
                              else if (act.type.includes('Admission')) router.push('/admin/nursing')
                              else if (act.type.includes('Lab')) router.push('/admin/laboratory')
                              else if (act.type.includes('Appointment')) router.push('/admin/doctors')
                              else router.push('/admin/patients')
                            }}
                            className="text-[11px] font-extrabold text-[#F50078] hover:text-[#061B3A] hover:underline cursor-pointer whitespace-nowrap transition-colors"
                          >
                            Inspect →
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </AdminSpotlightCard>
      </main>

      {/* Profile Edit Modal (Navy • White • Hot Pink) */}
      {showProfileEditModal && (
        <div className="fixed inset-0 z-50 bg-[#061B3A]/70 backdrop-blur-md flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#061B3A]/15 rounded-3xl max-w-lg w-full shadow-2xl text-[#061B3A] my-6 animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[calc(100vh-3rem)] overflow-hidden">
            {/* Top Gradient Accent */}
            <div className="h-1.5 w-full bg-gradient-to-r from-[#061B3A] via-[#F50078] to-[#FF4D9E] shrink-0" />

            {/* Sticky Header */}
            <div className="flex items-center justify-between border-b border-[#061B3A]/10 px-6 py-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#061B3A] text-white flex items-center justify-center font-bold ring-2 ring-[#F50078]/35">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#061B3A]">Edit Admin Profile</h3>
                  <p className="text-[11px] text-[#061B3A]/60">Update your credentials, photo, and login security</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowProfileEditModal(false)}
                className="w-8 h-8 rounded-full bg-[#061B3A]/5 hover:bg-[#F50078] flex items-center justify-center text-[#061B3A]/60 hover:text-white text-sm transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="overflow-y-auto flex-1 px-6 py-4 space-y-4 text-xs">
              {profileErrorMsg && (
                <div className="p-3.5 rounded-2xl bg-[#FFF0F7] border border-[#F50078]/35 text-[#B40058] text-xs font-semibold flex items-center gap-2.5">
                  <span>{profileErrorMsg}</span>
                </div>
              )}

              {profileSuccessMsg && (
                <div className="p-3.5 rounded-2xl bg-[#061B3A] text-white text-xs font-semibold flex items-center gap-2.5">
                  <span>{profileSuccessMsg}</span>
                </div>
              )}

              <form onSubmit={saveMyProfile} autoComplete="off" className="space-y-4">
                {/* Profile Picture Upload & Presets */}
                <div className="bg-[#F5F7FC] border border-[#061B3A]/10 rounded-2xl p-3.5 space-y-3">
                  <label className="block font-extrabold text-[#061B3A] text-xs">Real Profile Picture</label>

                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="relative group shrink-0">
                      <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-[#F50078] shadow-md bg-[#061B3A]/10">
                        {profileForm.avatar_url ? (
                          <img
                            src={profileForm.avatar_url}
                            alt="Admin Avatar"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#061B3A] to-[#F50078] text-white font-black text-xl">
                            SA
                          </div>
                        )}
                      </div>
                      {uploadingAvatar && (
                        <div className="absolute inset-0 bg-[#061B3A]/60 backdrop-blur-xs rounded-2xl flex items-center justify-center text-white text-[10px] font-bold">
                          Uploading...
                        </div>
                      )}
                    </div>

                    <div className="flex-1 space-y-2 w-full">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          ref={avatarFileInputRef}
                          onChange={handleAvatarFileUpload}
                          accept="image/*"
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => avatarFileInputRef.current?.click()}
                          disabled={uploadingAvatar}
                          className="px-3 py-1.5 rounded-xl bg-white border border-[#061B3A]/20 hover:border-[#F50078] hover:text-[#F50078] text-[#061B3A] font-bold text-[11px] shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          Upload Custom Photo
                        </button>
                      </div>

                      <div className="space-y-1">
                        <p className="text-[10px] font-semibold text-[#061B3A]/60">
                          Or choose a realistic portrait preset:
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setProfileForm({ ...profileForm, avatar_url: '/avatars/admin_avatar_1.jpg' })}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
                              profileForm.avatar_url === '/avatars/admin_avatar_1.jpg'
                                ? 'border-[#F50078] bg-[#FFF0F7] text-[#F50078] font-bold'
                                : 'border-[#061B3A]/15 bg-white text-[#061B3A] hover:bg-[#FFF0F7]/50'
                            }`}
                          >
                            <img
                              src="/avatars/admin_avatar_1.jpg"
                              alt="Preset 1"
                              className="w-5 h-5 rounded-full object-cover border border-[#061B3A]/20"
                            />
                            <span>Executive 1</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setProfileForm({ ...profileForm, avatar_url: '/avatars/admin_avatar_2.jpg' })}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
                              profileForm.avatar_url === '/avatars/admin_avatar_2.jpg'
                                ? 'border-[#F50078] bg-[#FFF0F7] text-[#F50078] font-bold'
                                : 'border-[#061B3A]/15 bg-white text-[#061B3A] hover:bg-[#FFF0F7]/50'
                            }`}
                          >
                            <img
                              src="/avatars/admin_avatar_2.jpg"
                              alt="Preset 2"
                              className="w-5 h-5 rounded-full object-cover border border-[#061B3A]/20"
                            />
                            <span>Executive 2</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* General Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-[#061B3A] mb-1">Full Name</label>
                    <input
                      value={profileForm.full_name}
                      onKeyDown={blockNumberKeyDown}
                      onChange={e => setProfileForm({ ...profileForm, full_name: sanitizeNameInput(e.target.value) })}
                      type="text"
                      required
                      className="w-full px-3.5 py-2.5 bg-white rounded-xl outline-none transition-all font-medium text-[#061B3A]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#061B3A] mb-1">Email Address</label>
                    <input
                      value={profileForm.email}
                      onChange={e => setProfileForm({ ...profileForm, email: e.target.value })}
                      type="email"
                      required
                      className="w-full px-3.5 py-2.5 bg-white rounded-xl outline-none transition-all font-medium text-[#061B3A]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#061B3A] mb-1">Phone Number</label>
                    <input
                      value={profileForm.phone}
                      onKeyDown={blockLetterKeyDown}
                      onChange={e => setProfileForm({ ...profileForm, phone: sanitizePhoneInput(e.target.value) })}
                      type="tel"
                      inputMode="tel"
                      className="w-full px-3.5 py-2.5 bg-white rounded-xl outline-none transition-all font-medium text-[#061B3A]"
                    />
                  </div>
                </div>

                {/* Password Change Section */}
                <div className="border-t border-[#061B3A]/10 pt-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-[#061B3A]">Change Password</span>
                    <span className="text-[10px] text-[#061B3A]/50 font-medium">
                      Leave blank if keeping current password
                    </span>
                  </div>

                  <div>
                    <label className="block font-bold text-[#061B3A] mb-1">
                      Current Password {profileForm.password ? <span className="text-[#F50078]">*</span> : ''}
                    </label>
                    <div className="relative">
                      <input
                        value={profileForm.current_password}
                        onChange={e => setProfileForm({ ...profileForm, current_password: e.target.value })}
                        type={showCurrentPass ? 'text' : 'password'}
                        placeholder="Type your current password"
                        autoComplete="new-password"
                        className="w-full px-3.5 py-2.5 pr-10 bg-white rounded-xl outline-none transition-all text-[#061B3A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPass(!showCurrentPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#061B3A]/50 hover:text-[#F50078] cursor-pointer text-[11px] font-bold"
                      >
                        {showCurrentPass ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-[#061B3A] mb-1">New Password</label>
                      <div className="relative">
                        <input
                          value={profileForm.password}
                          onChange={e => setProfileForm({ ...profileForm, password: e.target.value })}
                          type={showNewPass ? 'text' : 'password'}
                          placeholder="New password"
                          autoComplete="new-password"
                          className="w-full px-3.5 py-2.5 pr-10 bg-white rounded-xl outline-none transition-all text-[#061B3A]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPass(!showNewPass)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#061B3A]/50 hover:text-[#F50078] cursor-pointer text-[11px] font-bold"
                        >
                          {showNewPass ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-[#061B3A] mb-1">Confirm New Password</label>
                      <input
                        value={profileForm.confirm_password}
                        onChange={e => setProfileForm({ ...profileForm, confirm_password: e.target.value })}
                        type={showNewPass ? 'text' : 'password'}
                        placeholder="Confirm new password"
                        autoComplete="new-password"
                        className="w-full px-3.5 py-2.5 bg-white rounded-xl outline-none transition-all text-[#061B3A]"
                      />
                    </div>
                  </div>
                </div>
              </form>
            </div>

            {/* Sticky Footer */}
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#061B3A]/10 shrink-0">
              <button
                type="button"
                onClick={() => setShowProfileEditModal(false)}
                className="px-4 py-2.5 rounded-xl bg-[#F5F7FC] hover:bg-[#061B3A]/10 text-[#061B3A] font-bold transition-colors text-xs cursor-pointer"
              >
                Cancel
              </button>
              <AdminMagneticButton
                type="button"
                onClick={() => saveMyProfile()}
                disabled={savingProfile || uploadingAvatar}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#061B3A] via-[#A60054] to-[#F50078] hover:brightness-110 text-white font-extrabold shadow-md shadow-[#F50078]/30 text-xs cursor-pointer"
              >
                {savingProfile ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Saving Changes...</span>
                  </>
                ) : (
                  'Save Changes'
                )}
              </AdminMagneticButton>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
