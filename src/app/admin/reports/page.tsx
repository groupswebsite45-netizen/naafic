'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import { adminCache } from '@/lib/adminCache'
import receptionService from '@/services/receptionService'
import doctorService from '@/services/doctorService'
import labService from '@/services/labService'
import pharmacyService from '@/services/pharmacyService'
import radiologyService from '@/services/radiologyService'
import inpatientService from '@/services/inpatientService'
import userService from '@/services/userService'
import AdminHeader from '@/components/AdminHeader'
import {
  DollarSign,
  Users,
  UserCheck,
  FlaskConical,
  ScanLine,
  BedDouble,
  BarChart2,
  ClipboardList,
  Stethoscope,
  Pill,
  CreditCard,
  Building2,
  Printer,
  RefreshCw
} from 'lucide-react'

export default function AdminReportsAnalyticsPage() {
  const { isAuthenticated } = useAuth()
  const router = useRouter()
  const { toggleMobile } = useAdminSidebar()

  const cachedReports = adminCache.get<any>('admin:reports')
  const [loading, setLoading] = useState(!cachedReports)
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'RECEPTION' | 'DOCTORS' | 'LABORATORY' | 'PHARMACY' | 'RADIOLOGY' | 'INPATIENTS' | 'FINANCIALS'>('OVERVIEW')
  const [dateRangeFilter, setDateRangeFilter] = useState<'TODAY' | 'WEEK' | 'MONTH' | 'ALL'>('ALL')
  const [searchQuery, setSearchQuery] = useState('')

  // Report Datasets
  const [patients, setPatients] = useState<any[]>(cachedReports?.patients || [])
  const [payments, setPayments] = useState<any[]>(cachedReports?.payments || [])
  const [queueVisits, setQueueVisits] = useState<any[]>(cachedReports?.queueVisits || [])
  const [doctors, setDoctors] = useState<any[]>(cachedReports?.doctors || [])
  const [labRequests, setLabRequests] = useState<any[]>(cachedReports?.labRequests || [])
  const [prescriptions, setPrescriptions] = useState<any[]>(cachedReports?.prescriptions || [])
  const [medicines, setMedicines] = useState<any[]>(cachedReports?.medicines || [])
  const [radiologyRequests, setRadiologyRequests] = useState<any[]>(cachedReports?.radiologyRequests || [])
  const [admissions, setAdmissions] = useState<any[]>(cachedReports?.admissions || [])
  const [wardData, setWardData] = useState<any>(cachedReports?.wardData || { wards: [], stats: {} })
  const [usersList, setUsersList] = useState<any[]>(cachedReports?.usersList || [])

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      loadAllReportData()
    }
  }, [isAuthenticated])

  const loadAllReportData = async () => {
    if (!adminCache.get('admin:reports')) {
      setLoading(true)
    }
    try {
      const [
        pRes,
        payRes,
        qRes,
        docRes,
        labRes,
        rxRes,
        medRes,
        radRes,
        admRes,
        wardRes,
        usersRes
      ] = await Promise.allSettled([
        receptionService.getPatients(),
        receptionService.getPayments(),
        receptionService.getQueueVisits(),
        doctorService.getDoctors(),
        labService.getLabRequests(),
        pharmacyService.getPrescriptions(),
        pharmacyService.getMedicines(),
        radiologyService.getRadiologyRequests(),
        inpatientService.getAdmissions(),
        inpatientService.getWardOverview(),
        userService.getUsers()
      ])

      const fetchedPatients = pRes.status === 'fulfilled' && Array.isArray(pRes.value) ? pRes.value : []
      const fetchedPayments = payRes.status === 'fulfilled' && Array.isArray(payRes.value) ? payRes.value : []
      const fetchedQueueVisits = qRes.status === 'fulfilled' && Array.isArray(qRes.value) ? qRes.value : []
      const fetchedDoctors = docRes.status === 'fulfilled' && Array.isArray(docRes.value) ? docRes.value : []
      const fetchedLabRequests = labRes.status === 'fulfilled' && Array.isArray(labRes.value) ? labRes.value : []
      const fetchedPrescriptions = rxRes.status === 'fulfilled' && Array.isArray(rxRes.value) ? rxRes.value : []
      const fetchedMedicines = medRes.status === 'fulfilled' && Array.isArray(medRes.value) ? medRes.value : []
      const fetchedRadiologyRequests = radRes.status === 'fulfilled' && Array.isArray(radRes.value) ? radRes.value : []
      const fetchedAdmissions = admRes.status === 'fulfilled' && Array.isArray(admRes.value) ? admRes.value : []
      const fetchedWardData = wardRes.status === 'fulfilled' && wardRes.value ? wardRes.value : { wards: [], stats: {} }
      const fetchedUsersList = usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) ? usersRes.value : []

      setPatients(fetchedPatients)
      setPayments(fetchedPayments)
      setQueueVisits(fetchedQueueVisits)
      setDoctors(fetchedDoctors)
      setLabRequests(fetchedLabRequests)
      setPrescriptions(fetchedPrescriptions)
      setMedicines(fetchedMedicines)
      setRadiologyRequests(fetchedRadiologyRequests)
      setAdmissions(fetchedAdmissions)
      setWardData(fetchedWardData)
      setUsersList(fetchedUsersList)

      adminCache.set('admin:reports', {
        patients: fetchedPatients,
        payments: fetchedPayments,
        queueVisits: fetchedQueueVisits,
        doctors: fetchedDoctors,
        labRequests: fetchedLabRequests,
        prescriptions: fetchedPrescriptions,
        medicines: fetchedMedicines,
        radiologyRequests: fetchedRadiologyRequests,
        admissions: fetchedAdmissions,
        wardData: fetchedWardData,
        usersList: fetchedUsersList
      }, 30000)
    } catch (err) {
      console.error('Error fetching admin reports data:', err)
    } finally {
      setLoading(false)
    }
  }

  // Calculated Metrics (only count real settled PAID, non-void, non-PHARMACY_DEBT payments)
  const totalRevenue = useMemo(() => {
    return payments
      .filter(p => {
        const st = String(p.status || '').toUpperCase()
        const svc = String(p.service_type || '').toUpperCase()
        return st === 'PAID' && !p.is_void && svc !== 'PHARMACY_DEBT'
      })
      .reduce((sum, p) => sum + (Number(p.amount) || Number(p.subtotal) || 0), 0)
  }, [payments])

  const totalPatientsCount = patients.length
  const totalQueueVisitsCount = queueVisits.length
  const totalLabTestsCount = labRequests.length
  const totalPrescriptionsCount = prescriptions.length
  const totalRadiologyScansCount = radiologyRequests.length
  const activeInpatientsCount = admissions.filter(a => a.status !== 'DISCHARGED').length

  const handlePrintReport = () => {
    window.print()
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto custom-scrollbar">

      <AdminHeader
        title="Reports & Clinical Analytics"
        subtitle="Multi-departmental audit logs • Clinical throughput • Revenue summaries • Executive intelligence"
        badgeText="REPORTS & AUDIT"
      />

      {/* Main Body */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1750px] mx-auto w-full space-y-4 sm:space-y-6 min-w-0 bg-slate-50">

        {/* Executive KPI Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5">

          {/* 1. Total Revenue */}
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
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">TOTAL REVENUE</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <DollarSign className="w-4 h-4 text-emerald-300" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl lg:text-3xl font-black text-white font-mono tracking-tight">${totalRevenue.toFixed(2)}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>{payments.length} Payments</span>
              </span>
            </div>
          </div>

          {/* 2. Total Patients */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <path d="M0 30 C 20 10, 40 35, 60 15 C 70 8, 75 10, 80 5 L 80 40 L 0 40 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">PATIENTS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Users className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl lg:text-3xl font-black text-white font-mono tracking-tight">{totalPatientsCount}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>Master Directory</span>
              </span>
            </div>
          </div>

          {/* 3. Queue Consultations */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <rect x="40" y="24" width="8" height="16" rx="2" fill="white" />
              <rect x="52" y="16" width="8" height="24" rx="2" fill="white" />
              <rect x="64" y="8" width="8" height="32" rx="2" fill="white" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">QUEUE VISITS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <UserCheck className="w-4 h-4 text-sky-200" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl lg:text-3xl font-black text-white font-mono tracking-tight">{totalQueueVisitsCount}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>Doctor Visits</span>
              </span>
            </div>
          </div>

          {/* 4. Lab Investigations */}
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
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">LAB TESTS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <FlaskConical className="w-4 h-4 text-purple-300" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl lg:text-3xl font-black text-white font-mono tracking-tight">{totalLabTestsCount}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>Pathology Orders</span>
              </span>
            </div>
          </div>

          {/* 5. Radiology Scans */}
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
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">IMAGING SCANS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <ScanLine className="w-4 h-4 text-sky-300" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl lg:text-3xl font-black text-white font-mono tracking-tight">{totalRadiologyScansCount}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>PACS Modalities</span>
              </span>
            </div>
          </div>

          {/* 6. Bed Occupancy */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <path d="M0 35 C 25 15, 50 35, 75 10 L 80 40 L 0 40 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">INPATIENTS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <BedDouble className="w-4 h-4 text-teal-300" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl lg:text-3xl font-black text-white font-mono tracking-tight">{activeInpatientsCount}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>Currently Admitted</span>
              </span>
            </div>
          </div>

        </div>

        {/* Department Report Tabs Navigation */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar border-b border-rose-200/80">
          {[
            { id: 'OVERVIEW', label: 'Master Executive Overview', Icon: BarChart2 },
            { id: 'RECEPTION', label: 'Reception & Registration', Icon: ClipboardList },
            { id: 'DOCTORS', label: 'Doctors & Consultations', Icon: Stethoscope },
            { id: 'LABORATORY', label: 'Laboratory Diagnostics', Icon: FlaskConical },
            { id: 'PHARMACY', label: 'Pharmacy & Dispensing', Icon: Pill },
            { id: 'RADIOLOGY', label: 'Radiology & Imaging', Icon: ScanLine },
            { id: 'INPATIENTS', label: 'Inpatients & Ward Roster', Icon: BedDouble },
            { id: 'FINANCIALS', label: 'Financial Payments Audit', Icon: CreditCard }
          ].map(tab => {
            const TabIcon = tab.Icon
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${activeTab === tab.id
                    ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-md shadow-[#D90B6F]/20 border border-rose-800'
                    : 'bg-white text-slate-700 hover:bg-rose-50/50 border border-rose-200/80'
                  }`}
              >
                <TabIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        {/* TAB 1: MASTER EXECUTIVE OVERVIEW */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-6">

            {/* Departmental Performance Matrix */}
            <div className="bg-white rounded-2xl md:rounded-3xl p-6 border border-rose-200/80 shadow-xs space-y-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#D90B6F] shrink-0" />
                <span>Departmental Output & Activity Summary</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">

                <div className="p-4 rounded-2xl bg-rose-50/50 border border-rose-100 space-y-2">
                  <div className="text-xs font-extrabold text-[#D90B6F]">Front Desk & Reception</div>
                  <div className="text-2xl font-black text-slate-900 font-mono">{patients.length}</div>
                  <div className="text-xs text-slate-600 font-medium">Registered Patients Master Directory</div>
                  <div className="text-[11px] text-slate-500 pt-2 border-t border-rose-100">
                    Total Queue Tickets Generated: <strong className="font-mono">{queueVisits.length}</strong>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-2">
                  <div className="text-xs font-extrabold text-indigo-700">Clinical Medical Staff</div>
                  <div className="text-2xl font-black text-slate-900 font-mono">{doctors.length || 7}</div>
                  <div className="text-xs text-slate-600 font-medium">Active Doctors & Specialists</div>
                  <div className="text-[11px] text-slate-500 pt-2 border-t border-indigo-100">
                    Completed Consultations: <strong className="font-mono">{queueVisits.filter(q => q.status === 'Completed').length}</strong>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-100 space-y-2">
                  <div className="text-xs font-extrabold text-purple-700">Clinical Pathology Lab</div>
                  <div className="text-2xl font-black text-slate-900 font-mono">{labRequests.length}</div>
                  <div className="text-xs text-slate-600 font-medium">Diagnostic Lab Tests Processed</div>
                  <div className="text-[11px] text-slate-500 pt-2 border-t border-purple-100">
                    Pending Samples: <strong className="font-mono">{labRequests.filter(l => l.status !== 'Completed').length}</strong>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-100 space-y-2">
                  <div className="text-xs font-extrabold text-emerald-700">Pharmacy & Formulary</div>
                  <div className="text-2xl font-black text-slate-900 font-mono">{prescriptions.length}</div>
                  <div className="text-xs text-slate-600 font-medium">Medication Prescriptions</div>
                  <div className="text-[11px] text-slate-500 pt-2 border-t border-emerald-100">
                    Medicines Stock Master: <strong className="font-mono">{medicines.length} Items</strong>
                  </div>
                </div>

              </div>
            </div>

            {/* Recent System Users & Staff Audit */}
            <div className="bg-white rounded-2xl md:rounded-3xl p-6 border border-rose-200/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#D90B6F] shrink-0" />
                  <span>System Staff & Registered Users Audit</span>
                </h3>
                <span className="text-xs text-slate-500 font-medium">{usersList.length} Active System Accounts</span>
              </div>
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-rose-200/80 bg-rose-50/70 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider">
                      <th className="p-3">User</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Department</th>
                      <th className="p-3">Email / Contact</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {usersList.slice(0, 8).map((u, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        <td className="p-3 font-bold text-slate-900">{u.full_name || u.name || 'User'}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-50 text-[#D90B6F] border border-rose-200/60">
                            {u.role || 'Staff'}
                          </span>
                        </td>
                        <td className="p-3 text-slate-600">{u.department || 'Hospital General'}</td>
                        <td className="p-3 text-slate-500 font-mono">{u.email}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700">
                            Active
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* TAB 2: RECEPTION & REGISTRATION REPORT */}
        {activeTab === 'RECEPTION' && (
          <div className="bg-white rounded-2xl md:rounded-3xl p-6 border border-rose-200/80 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#D90B6F] shrink-0" />
              <span>Master Patient Registrations & Queue Report</span>
            </h3>
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="border-b border-rose-200/80 bg-rose-50/70 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider">
                    <th className="p-3">Patient ID</th>
                    <th className="p-3">Full Name</th>
                    <th className="p-3">Demographics</th>
                    <th className="p-3">Class</th>
                    <th className="p-3">Phone</th>
                    <th className="p-3">Registration Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {patients.map((p, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="p-3 font-mono font-bold text-[#D90B6F]">{p.patient_id || p.id}</td>
                      <td className="p-3 font-bold text-slate-900">{p.name || p.full_name}</td>
                      <td className="p-3 text-slate-600">{p.age ? `${p.age} yrs` : 'N/A'}, {p.gender}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${p.patient_type === 'INPATIENT' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-rose-50 text-[#D90B6F] border border-rose-200'
                          }`}>
                          {p.patient_type || 'OUTPATIENT'}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-slate-500">{p.phone || 'N/A'}</td>
                      <td className="p-3 text-slate-500">{p.created_at?.split('T')[0] || 'Today'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: DOCTORS & CLINICAL REPORT */}
        {activeTab === 'DOCTORS' && (
          <div className="bg-white rounded-2xl md:rounded-3xl p-6 border border-rose-200/80 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-[#D90B6F] shrink-0" />
              <span>Doctors Consultation & Workload Report</span>
            </h3>
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="border-b border-rose-200/80 bg-rose-50/70 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider">
                    <th className="p-3">Doctor ID</th>
                    <th className="p-3">Doctor Name</th>
                    <th className="p-3">Department</th>
                    <th className="p-3">Specialization</th>
                    <th className="p-3">Patients Seen</th>
                    <th className="p-3">Duty Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {doctors.map((d, idx) => {
                    const docName = String(d.full_name || d.name || 'Doctor').trim()
                    const cleanDoc = docName.toLowerCase().replace(/^(dr|doctor)\.?\s*/i, '').replace(/[^a-z0-9]/g, '')
                    const seenCount = new Set(
                      queueVisits
                        .filter((q: any) => {
                          if (String(q.status || '').toLowerCase() === 'cancelled') return false
                          const qDoc = String(q.doctor_name || q.doctor || '').toLowerCase().replace(/^(dr|doctor)\.?\s*/i, '').replace(/[^a-z0-9]/g, '')
                          return Boolean(cleanDoc && qDoc && (qDoc === cleanDoc || qDoc.includes(cleanDoc) || cleanDoc.includes(qDoc)))
                        })
                        .map((q: any) => String(q.patient_id || q.patient_name || q.id).trim().toLowerCase())
                    ).size
                    return (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="p-3 font-mono font-bold text-[#D90B6F]">{d.doctor_id || `DOC-${String(d.id).padStart(3, '0')}`}</td>
                      <td className="p-3 font-bold text-slate-900">{docName}</td>
                      <td className="p-3 text-slate-600">{d.department || 'General Medicine'}</td>
                      <td className="p-3 text-slate-500">{d.specialization || d.department || 'Medical Specialist'}</td>
                      <td className="p-3 font-bold text-slate-900 font-mono">{seenCount}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          d.status === 'Inactive' ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700'
                        }`}>
                          {d.status === 'Inactive' ? 'Off Duty' : 'Available'}
                        </span>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: LABORATORY REPORT */}
        {activeTab === 'LABORATORY' && (
          <div className="bg-white rounded-2xl md:rounded-3xl p-6 border border-rose-200/80 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-purple-600 shrink-0" />
              <span>Laboratory Pathology Diagnostic Report</span>
            </h3>
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="border-b border-rose-200/80 bg-rose-50/70 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider">
                    <th className="p-3">Test Request ID</th>
                    <th className="p-3">Patient</th>
                    <th className="p-3">Test Names</th>
                    <th className="p-3">Ordering Doctor</th>
                    <th className="p-3">Fee Total</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {labRequests.map((l, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="p-3 font-mono font-bold text-purple-700">#LAB-{l.id}</td>
                      <td className="p-3 font-bold text-slate-900">{l.patient_name || l.patientName}</td>
                      <td className="p-3 text-slate-700">{l.test_names || 'General Lab Profile'}</td>
                      <td className="p-3 text-slate-500">{l.doctor_name || 'Attending Doctor'}</td>
                      <td className="p-3 font-bold text-slate-900 font-mono">${(Number(l.total_fee) || 15).toFixed(2)}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-50 text-purple-700">
                          {l.status || 'Completed'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: PHARMACY REPORT */}
        {activeTab === 'PHARMACY' && (
          <div className="bg-white rounded-2xl md:rounded-3xl p-6 border border-rose-200/80 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Pill className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Pharmacy Prescriptions & Formulary Stock Report</span>
            </h3>
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="border-b border-rose-200/80 bg-rose-50/70 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider">
                    <th className="p-3">Rx ID</th>
                    <th className="p-3">Patient</th>
                    <th className="p-3">Medication</th>
                    <th className="p-3">Dosage & Frequency</th>
                    <th className="p-3">Ordering Doctor</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {prescriptions.map((rx, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="p-3 font-mono font-bold text-emerald-700">#RX-{rx.id}</td>
                      <td className="p-3 font-bold text-slate-900">{rx.patient_name}</td>
                      <td className="p-3 text-slate-800 font-bold">{rx.medication}</td>
                      <td className="p-3 text-slate-500">{rx.dosage}</td>
                      <td className="p-3 text-slate-500">{rx.doctor_name}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700">
                          {rx.status || 'DISPENSED'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: RADIOLOGY REPORT */}
        {activeTab === 'RADIOLOGY' && (
          <div className="bg-white rounded-2xl md:rounded-3xl p-6 border border-rose-200/80 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ScanLine className="w-4 h-4 text-[#D90B6F] shrink-0" />
              <span>Radiology Scans & PACS Diagnostic Report</span>
            </h3>
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="border-b border-rose-200/80 bg-rose-50/70 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider">
                    <th className="p-3">Scan ID</th>
                    <th className="p-3">Patient</th>
                    <th className="p-3">Scan Modality</th>
                    <th className="p-3">Body Part</th>
                    <th className="p-3">Fee</th>
                    <th className="p-3">PACS Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {radiologyRequests.map((r, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="p-3 font-mono font-bold text-[#D90B6F]">#RAD-{r.id}</td>
                      <td className="p-3 font-bold text-slate-900">{r.patient_name || r.patientName}</td>
                      <td className="p-3 font-bold text-slate-800">{r.scan_type}</td>
                      <td className="p-3 text-slate-500">{r.body_part || 'Chest'}</td>
                      <td className="p-3 font-bold text-slate-900 font-mono">${(Number(r.total_fee) || 25).toFixed(2)}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-50 text-[#D90B6F] border border-rose-200">
                          {r.status || 'Verified'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 7: INPATIENT REPORT */}
        {activeTab === 'INPATIENTS' && (
          <div className="bg-white rounded-2xl md:rounded-3xl p-6 border border-rose-200/80 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BedDouble className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Inpatient Admission & Ward Census Report</span>
            </h3>
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="border-b border-rose-200/80 bg-rose-50/70 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider">
                    <th className="p-3">Bed No</th>
                    <th className="p-3">Ward</th>
                    <th className="p-3">Inpatient Name</th>
                    <th className="p-3">Diagnosis</th>
                    <th className="p-3">Attending Doctor</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {admissions.map((a, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="p-3 font-mono font-bold text-indigo-700">{a.bed_no || '--'}</td>
                      <td className="p-3 font-bold text-slate-900">{a.ward || a.ward_name || 'General Ward'}</td>
                      <td className="p-3 font-bold text-slate-900">{a.patient_name}</td>
                      <td className="p-3 text-slate-600">{a.diagnosis || a.admission_reason || a.reason || 'Inpatient Care'}</td>
                      <td className="p-3 text-slate-500">{a.attending_doctor || a.doctor_name || 'Attending Doctor'}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-50 text-indigo-700">
                          {a.status || 'ADMITTED'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 8: FINANCIAL REPORT */}
        {activeTab === 'FINANCIALS' && (
          <div className="bg-white rounded-2xl md:rounded-3xl p-6 border border-rose-200/80 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Master Revenue & Payments Audit Trail</span>
            </h3>
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="border-b border-rose-200/80 bg-rose-50/70 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider">
                    <th className="p-3">Invoice No</th>
                    <th className="p-3">Patient Name</th>
                    <th className="p-3">Service / Summary</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {payments.map((p, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="p-3 font-mono font-bold text-[#D90B6F]">{p.invoice_no || `INV-${p.id}`}</td>
                      <td className="p-3 font-bold text-slate-900">{p.patient_name || p.patientName}</td>
                      <td className="p-3 text-slate-600">{p.services_summary || p.serviceType || 'Consultation & Registration'}</td>
                      <td className="p-3 text-slate-500">{p.payment_method || 'EVC Plus'}</td>
                      <td className="p-3 font-extrabold text-emerald-700 font-mono">${(Number(p.amount) || Number(p.subtotal) || 0).toFixed(2)}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700">
                          {p.status || 'PAID'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </main>

    </div>
  )
}
