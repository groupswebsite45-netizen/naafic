'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import PortalPrivacyGuard from '@/components/PortalPrivacyGuard'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import labService from '@/services/labService'
import receptionService from '@/services/receptionService'
import LaboratoryReportsHub from '@/components/lab/LaboratoryReportsHub'
import { LabRequestType } from '@/types'
import { ArrowLeft, RefreshCw, FlaskConical } from 'lucide-react'

export default function LaboratoryReportsPage() {
  const router = useRouter()
  const { user, isAuthenticated, isImpersonating, fetchCurrentUser } = useAuth()
  const [labRequests, setLabRequests] = useState<LabRequestType[]>([])
  const [patientsList, setPatientsList] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      if (!isImpersonating) fetchCurrentUser()
      loadData()
    }
  }, [isAuthenticated, isImpersonating])

  const loadData = async () => {
    setLoading(true)
    try {
      const [labRes, patRes] = await Promise.allSettled([
        labService.getLabRequests(),
        receptionService.getPatients()
      ])
      if (labRes.status === 'fulfilled' && Array.isArray(labRes.value)) {
        setLabRequests(labRes.value)
      }
      if (patRes.status === 'fulfilled' && Array.isArray(patRes.value)) {
        setPatientsList(patRes.value)
      }
    } catch (err) {
      console.warn('Error loading laboratory report data:', err)
    } finally {
      setLoading(false)
    }
  }

  const techName = user?.full_name || user?.name || user?.email?.split('@')[0] || 'Laboratory Staff'

  return (
    <PortalPrivacyGuard allowedRoles={['LAB_TECHNICIAN', 'ADMIN', 'SUPER_ADMIN']} portalName="Clinical Pathology Laboratory Reports">
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col font-sans selection:bg-[#7B1FA2] selection:text-white">
        <AdminViewOnlyBanner portalName="Clinical Pathology Laboratory Reports" />

        {/* Global Top Navbar */}
        <header className="sticky top-0 z-30 w-full border-b border-[#16335C] bg-gradient-to-r from-[#0A1A33] via-[#0B2144] to-[#0A1E3D] text-white px-4 sm:px-8 py-3 flex items-center justify-between shadow-md print:hidden">
          <div className="flex items-center gap-3">
            <Link
              href="/lab/dashboard"
              className="p-2 rounded-xl bg-[#0E2850] hover:bg-[#143B75] text-sky-200 hover:text-white border border-[#1C4378] transition-colors flex items-center gap-1.5 text-xs font-bold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Lab Console</span>
            </Link>
            <div className="h-5 w-px bg-white/20"></div>
            <div className="flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-cyan-300" />
              <h1 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                Laboratory Executive &amp; Performance Reports
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadData}
              disabled={loading}
              className="px-3.5 py-1.5 rounded-xl bg-[#0E2850] hover:bg-[#143B75] text-sky-200 hover:text-white border border-[#1C4378] transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full box-border">
          {loading ? (
            <div className="py-24 text-center space-y-3">
              <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
              <p className="text-xs font-bold text-slate-500">Generating Laboratory Performance Report...</p>
            </div>
          ) : (
            <LaboratoryReportsHub
              labRequests={labRequests}
              patientsList={patientsList}
              currentTechName={techName}
              onRefresh={loadData}
            />
          )}
        </main>
      </div>
    </PortalPrivacyGuard>
  )
}
