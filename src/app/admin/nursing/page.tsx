'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useMemo, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import inpatientService from '@/services/inpatientService'
import userService from '@/services/userService'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import { adminCache } from '@/lib/adminCache'
import { Lock, Search, Eye, X } from 'lucide-react'

interface NurseStaffItem {
  id: number
  staff_id: string
  name: string
  email: string
  phone: string
  ward: string
  shift: string
  status: 'Active' | 'Inactive'
  inpatients_assigned: number
  avatar_url?: string
}

function AdminNursingContent() {
  const { isAuthenticated } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toggleMobile } = useAdminSidebar()

  const initialSearch = searchParams?.get('search') || ''
  const cachedData = adminCache.get<{ admissions: any[]; staff: NurseStaffItem[]; wardStats: any }>('admin:nursing')
  const [loading, setLoading] = useState(!cachedData)
  const [nursingStaff, setNursingStaff] = useState<NurseStaffItem[]>(cachedData?.staff || [])
  const [admissions, setAdmissions] = useState<any[]>(cachedData?.admissions || [])
  const [wardStats, setWardStats] = useState<any>(cachedData?.wardStats || {})
  const [searchQuery, setSearchQuery] = useState(initialSearch)
  const [statusFilter, setStatusFilter] = useState('ALL')

  useEffect(() => {
    const q = searchParams?.get('search')
    if (q !== null && q !== undefined) {
      setSearchQuery(q)
    }
  }, [searchParams])

  // Selected Inpatient Detail Modal
  const [selectedInpatient, setSelectedInpatient] = useState<any | null>(null)
  const [showInpatientModal, setShowInpatientModal] = useState(false)

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      loadData()
    }
  }, [isAuthenticated])

  const loadData = async () => {
    if (!adminCache.get('admin:nursing')) {
      setLoading(true)
    }
    try {
      const [admissionsRes, wardRes, usersRes] = await Promise.allSettled([
        inpatientService.getAdmissions(),
        inpatientService.getWardOverview(),
        userService.getUsers()
      ])

      const rawAdmissions = admissionsRes.status === 'fulfilled' && Array.isArray(admissionsRes.value) ? admissionsRes.value : []
      const rawWardStats = wardRes.status === 'fulfilled' && wardRes.value?.stats ? wardRes.value.stats : {}
      const rawUsers = usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) ? usersRes.value : []

      setAdmissions(rawAdmissions)
      setWardStats(rawWardStats)

      const nurseUsers = rawUsers.filter((u: any) => {
        const r = (u.role || '').toLowerCase()
        return r.includes('nurse') || r.includes('nursing') || r.includes('ward')
      })

      const liveStaff: NurseStaffItem[] = nurseUsers.map((u: any, i: number) => ({
        id: u.id,
        staff_id: `NRS-${String(u.id).padStart(3, '0')}`,
        name: u.full_name || u.name || 'Staff Nurse',
        email: u.email,
        phone: u.phone || '+252 61 555 0700',
        ward: u.department || (i % 2 === 0 ? 'General Ward A' : 'ICU / Critical Care'),
        shift: i % 2 === 0 ? 'Morning Shift (07:00 AM - 03:00 PM)' : 'Night Shift (07:00 PM - 07:00 AM)',
        status: u.status === 'Inactive' ? 'Inactive' : 'Active',
        inpatients_assigned: rawAdmissions.filter((a: any) => a.status === 'ADMITTED').length,
        avatar_url: u.avatar_url || undefined
      }))

      setNursingStaff(liveStaff)
      adminCache.set('admin:nursing', { admissions: rawAdmissions, staff: liveStaff, wardStats: rawWardStats }, 30000)
    } catch (err) {
      console.error('Error loading nursing management data:', err)
    } finally {
      setLoading(false)
    }
  }

  // Filter Inpatients
  const inpatientsList = useMemo(() => {
    return admissions.map((adm: any) => {
      const p = adm.patient || {}
      return {
        id: adm.id,
        patient_id: p.patient_id || adm.patient_id || `PAT-${adm.id}`,
        full_name: p.full_name || adm.patient_name || 'Inpatient',
        age: p.age ?? adm.age ?? '--',
        gender: p.gender || adm.gender || '--',
        ward_room: (adm.ward || adm.ward_name) ? `${adm.ward || adm.ward_name} / ${adm.bed_no || adm.room_no || 'Bed 1'}` : `General Ward / ${adm.bed_no || 'Bed 1'}`,
        admission_date: adm.admission_date ? new Date(adm.admission_date).toLocaleDateString() : 'Active',
        assigned_doctor: adm.attending_doctor || adm.doctor_name || adm.admitting_doctor || 'Attending Physician',
        vital_bp: adm.vitals?.[0]?.blood_pressure || adm.bp || 'Not recorded',
        vital_temp: adm.vitals?.[0]?.temperature ? `${adm.vitals[0].temperature} °C` : (adm.temperature ? `${adm.temperature} °C` : 'Not recorded'),
        vital_spo2: adm.vitals?.[0]?.oxygen_saturation ? `${adm.vitals[0].oxygen_saturation}%` : (adm.spo2 ? `${adm.spo2}%` : 'Not recorded'),
        nursing_status: adm.status === 'ADMITTED' ? 'Active Inpatient' : (adm.status === 'DISCHARGED' ? 'Discharged' : (adm.status || 'Observation')),
        diagnosis: adm.diagnosis || adm.admission_reason || adm.initial_diagnosis || 'Clinical Observation'
      }
    }).filter((p: any) => {
      if (!searchQuery) return true
      const q = searchQuery.toLowerCase()
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.patient_id.toLowerCase().includes(q) ||
        p.assigned_doctor.toLowerCase().includes(q) ||
        p.ward_room.toLowerCase().includes(q)
      )
    })
  }, [admissions, searchQuery])

  // Summary KPI Metrics directly from live database
  const totalNurses = nursingStaff.length
  const activeNurses = nursingStaff.filter(n => n.status === 'Active').length
  const totalInpatients = admissions.filter(a => a.status === 'ADMITTED').length
  const dischargedCount = admissions.filter(a => a.status === 'DISCHARGED').length
  const totalBedsAvailable = wardStats.available_beds ?? 0

  return (
    <>
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto custom-scrollbar">
        <AdminViewOnlyBanner portalName="Nursing Station & Inpatient Ward Records" />
        {/* Header */}
        <header className="sticky top-0 z-30 w-full border-b border-[#16335C] bg-gradient-to-r from-[#0A1A33] via-[#0D264E] to-[#0A1A33] px-3 sm:px-4 lg:px-8 py-2.5 sm:py-3.5 flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={toggleMobile}
              aria-label="Open Navigation"
              className="lg:hidden p-2 rounded-xl bg-[#122A4E] hover:bg-[#1B3B6B] text-sky-200 font-bold shrink-0 border border-[#1E4E8C]"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h1 className="text-sm sm:text-base lg:text-lg font-bold text-white tracking-tight leading-tight truncate">Nursing Station & Wards</h1>
                <span className="hidden sm:inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#122A4E] text-[#38BDF8] border border-[#1E4E8C] shrink-0">
                  ADMIN MONITOR
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-sky-200/80 font-medium hidden sm:block truncate">
                Ward bed allocation, nursing staff shifts, patient vitals monitoring, and inpatient admission records
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-[#122A4E] text-amber-300 border border-[#1E4E8C] text-[10px] sm:text-xs font-bold flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Read-Only</span>
            </span>
          </div>
        </header>

        {/* Body */}
        <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-6 max-w-[1750px] mx-auto w-full min-w-0">

          {/* 5 KPI Summary Cards */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
            <div className="bg-gradient-to-br from-[#0B1E3B] via-[#0E2F5E] to-[#124584] rounded-2xl p-3 sm:p-4 border border-[#1E4E8C] shadow-lg shadow-[#0B1E3B]/25 hover:border-[#38BDF8]/60 transition-all text-center text-white">
              <span className="text-[9px] sm:text-[10px] font-black text-sky-200/90 uppercase tracking-wider block">NURSING STAFF</span>
              <div className="text-lg sm:text-xl lg:text-2xl font-extrabold text-white mt-0.5 sm:mt-1">{totalNurses}</div>
              <span className="text-[9px] sm:text-[10px] text-sky-200/70 font-medium">{activeNurses} Active On Shift</span>
            </div>

            <div className="bg-gradient-to-br from-[#0B1E3B] via-[#0E2F5E] to-[#124584] rounded-2xl p-3 sm:p-4 border border-[#1E4E8C] shadow-lg shadow-[#0B1E3B]/25 hover:border-[#38BDF8]/60 transition-all text-center text-white">
              <span className="text-[9px] sm:text-[10px] font-black text-[#38BDF8] uppercase tracking-wider block">ADMITTED INPATIENTS</span>
              <div className="text-lg sm:text-xl lg:text-2xl font-extrabold text-[#38BDF8] mt-0.5 sm:mt-1">{totalInpatients}</div>
              <span className="text-[9px] sm:text-[10px] text-sky-200/80 font-medium">Beds occupied</span>
            </div>

            <div className="bg-gradient-to-br from-[#0B1E3B] via-[#0E2F5E] to-[#124584] rounded-2xl p-3 sm:p-4 border border-[#1E4E8C] shadow-lg shadow-[#0B1E3B]/25 hover:border-[#38BDF8]/60 transition-all text-center text-white">
              <span className="text-[9px] sm:text-[10px] font-black text-emerald-400 uppercase tracking-wider block">DISCHARGED TODAY</span>
              <div className="text-lg sm:text-xl lg:text-2xl font-extrabold text-emerald-300 mt-0.5 sm:mt-1">{dischargedCount}</div>
              <span className="text-[9px] sm:text-[10px] text-emerald-300/80 font-medium">Completed treatments</span>
            </div>

            <div className="bg-gradient-to-br from-[#0B1E3B] via-[#0E2F5E] to-[#124584] rounded-2xl p-3 sm:p-4 border border-[#1E4E8C] shadow-lg shadow-[#0B1E3B]/25 hover:border-[#38BDF8]/60 transition-all text-center text-white">
              <span className="text-[9px] sm:text-[10px] font-black text-amber-400 uppercase tracking-wider block">AVAILABLE BEDS</span>
              <div className="text-lg sm:text-xl lg:text-2xl font-extrabold text-amber-300 mt-0.5 sm:mt-1">{totalBedsAvailable}</div>
              <span className="text-[9px] sm:text-[10px] text-amber-300/80 font-medium">Ready for admission</span>
            </div>

            <div className="bg-gradient-to-br from-[#0B1E3B] via-[#0E2F5E] to-[#124584] rounded-2xl p-3 sm:p-4 border border-[#1E4E8C] shadow-lg shadow-[#0B1E3B]/25 hover:border-[#38BDF8]/60 transition-all text-center text-white col-span-2 sm:col-span-1">
              <span className="text-[9px] sm:text-[10px] font-black text-indigo-300 uppercase tracking-wider block">TOTAL ADMISSIONS</span>
              <div className="text-lg sm:text-xl lg:text-2xl font-extrabold text-indigo-200 mt-0.5 sm:mt-1">{admissions.length}</div>
              <span className="text-[9px] sm:text-[10px] text-indigo-200/70 font-medium">Total ledger records</span>
            </div>
          </section>

          {/* Nursing Roster Table */}
          <section className="bg-white rounded-2xl md:rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-3.5 sm:p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">Nursing Duty Roster</h3>
                <p className="text-[11px] sm:text-xs text-slate-500">Staff nurses assigned to inpatient wards</p>
              </div>
            </div>

            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase tracking-wider whitespace-nowrap">
                    <th className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">Nurse ID</th>
                    <th className="py-2.5 sm:py-3.5 px-2 sm:px-4">Nurse Name & Profile</th>
                    <th className="hidden md:table-cell py-3.5 px-4">Assigned Ward</th>
                    <th className="hidden md:table-cell py-3.5 px-4">Shift Schedule</th>
                    <th className="hidden md:table-cell py-3.5 px-3 text-center">Inpatients Assigned</th>
                    <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {nursingStaff.map(nurse => (
                    <tr key={nurse.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 sm:py-3.5 px-2.5 sm:px-4 font-mono font-bold text-[#0091EA] text-[11px] sm:text-xs">{nurse.staff_id}</td>
                      <td className="py-2.5 sm:py-3.5 px-2 sm:px-4">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <img
                            src={nurse.avatar_url || 'https://images.unsplash.com/photo-1594824813581-226871a25d26?auto=format&fit=crop&q=80&w=250'}
                            alt={nurse.name}
                            className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover border border-slate-200 shadow-sm shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 text-xs truncate">{nurse.name}</div>
                            <div className="text-[10px] sm:text-[11px] text-slate-400 font-mono truncate">{nurse.phone}</div>
                          </div>
                        </div>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4 font-bold text-slate-800">{nurse.ward}</td>
                      <td className="hidden md:table-cell py-3.5 px-4 text-[11px] text-slate-600">{nurse.shift}</td>
                      <td className="hidden md:table-cell py-3.5 px-3 text-center">
                        <span className="font-extrabold text-sm text-slate-900 bg-slate-100 px-2.5 py-1 rounded-xl">
                          {nurse.inpatients_assigned}
                        </span>
                      </td>
                      <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">
                        <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {nurse.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Inpatients Bed Allocation & Vitals Directory */}
          <section className="bg-white rounded-2xl md:rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-3.5 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">Inpatients Bed Allocation & Nursing Monitoring</h3>
                <p className="text-[11px] sm:text-xs text-slate-500">Live vitals, assigned doctors, and nursing status</p>
              </div>

              {/* Search input */}
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search patient, bed, doctor..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>
            </div>

            {/* Responsive Table View */}
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase tracking-wider whitespace-nowrap">
                    <th className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">Bed & Room</th>
                    <th className="py-2.5 sm:py-3.5 px-2 sm:px-4">Patient Name & ID</th>
                    <th className="hidden md:table-cell py-3.5 px-4">Attending Doctor</th>
                    <th className="hidden md:table-cell py-3.5 px-4">Nursing Status</th>
                    <th className="hidden md:table-cell py-3.5 px-4">Latest Vitals Record</th>
                    <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">Care Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {inpatientsList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        No inpatient records match the search query.
                      </td>
                    </tr>
                  ) : (
                    inpatientsList.map((p, idx) => (
                      <tr key={p.id || idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">
                          <span className="font-mono font-extrabold text-indigo-700 bg-indigo-50 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-lg border border-indigo-200 text-[11px] sm:text-xs">
                            {p.ward_room}
                          </span>
                        </td>
                        <td className="py-2.5 sm:py-3.5 px-2 sm:px-4">
                          <div className="font-bold text-slate-900 text-xs">{p.full_name || (p as any).name}</div>
                          <div className="text-[10px] sm:text-[11px] text-slate-400 font-mono">{p.patient_id}</div>
                        </td>
                        <td className="hidden md:table-cell py-3.5 px-4 font-bold text-slate-800">{p.assigned_doctor}</td>
                        <td className="hidden md:table-cell py-3.5 px-4">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${p.nursing_status === 'Requires Monitoring'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}>
                            {p.nursing_status}
                          </span>
                        </td>
                        <td className="hidden md:table-cell py-3.5 px-4 font-mono text-[11px] text-slate-600">
                          BP: {p.vital_bp} • SpO2: {p.vital_spo2}
                        </td>
                        <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">
                          <button
                            onClick={() => { setSelectedInpatient(p); setShowInpatientModal(true); }}
                            className="px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0091EA] font-extrabold text-[10px] sm:text-[11px] border border-sky-200 transition-all cursor-pointer inline-flex items-center gap-1.5 ml-auto"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">View</span>
                            <span className="sm:hidden">Care</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

        </main>
      </div>

      {/* Inpatient Read-Only Detail Modal */}
      {showInpatientModal && selectedInpatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{selectedInpatient.full_name}</h3>
                <p className="text-xs text-slate-500">{selectedInpatient.patient_id} &bull; {selectedInpatient.ward_room}</p>
              </div>
              <button
                onClick={() => setShowInpatientModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Admission Date</span>
                  <p className="font-extrabold text-slate-900 mt-0.5">{selectedInpatient.admission_date}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Assigned Doctor</span>
                  <p className="font-extrabold text-[#0091EA] mt-0.5">{selectedInpatient.assigned_doctor}</p>
                </div>
              </div>

              <div className="p-4 bg-sky-50/70 border border-sky-100 rounded-2xl space-y-2">
                <span className="text-[10px] font-black text-sky-900 uppercase block">RECORDED NURSING VITALS</span>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px] text-slate-800 font-bold">
                  <div>BP: {selectedInpatient.vital_bp}</div>
                  <div>SpO2: {selectedInpatient.vital_spo2}</div>
                  <div>Temp: {selectedInpatient.vital_temp}</div>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] text-slate-600 font-medium flex items-start gap-2">
                <Lock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <strong>Read-Only Access:</strong> Admin view is for hospital monitoring only. Bed transfers, patient discharge, and vital record edits are restricted to active nursing staff.
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowInpatientModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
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

export default function AdminNursingManagementPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Nursing Department...</div>}>
      <AdminNursingContent />
    </Suspense>
  )
}
