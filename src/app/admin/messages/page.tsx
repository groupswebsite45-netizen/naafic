'use client'

import React from 'react'
import HospitalMessagingDashboard from '@/components/HospitalMessagingDashboard'
import { useAuth } from '@/lib/auth-context'
import { useAdminSidebar } from '@/lib/adminSidebarContext'

export default function AdminMessagesPage() {
  const { toggleMobile } = useAdminSidebar()
  const { user } = useAuth()

  return (
    <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
      {/* Top Navbar */}
      <header className="h-14 sm:h-16 bg-gradient-to-r from-[#0A1A33] via-[#0D264E] to-[#0A1A33] border-b border-[#16335C] px-3 sm:px-4 lg:px-6 flex items-center justify-between shrink-0 shadow-md">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            onClick={toggleMobile}
            className="lg:hidden p-2 rounded-xl bg-[#122A4E] hover:bg-[#1B3B6B] text-sky-200 transition-colors shrink-0 border border-[#1E4E8C]"
            aria-label="Open Sidebar"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-black text-white tracking-tight truncate">
                Hospital Messages
              </h1>
              <span className="hidden sm:inline-block text-[10px] bg-[#122A4E] text-[#38BDF8] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0 border border-[#1E4E8C]">
                Admin
              </span>
            </div>
            <p className="text-[11px] text-sky-200/80 font-medium hidden md:block truncate">
              Direct communication, department channels, and staff broadcasts
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="text-right hidden sm:block">
            <div className="text-xs font-black text-white">{user?.full_name || user?.name || 'Administrator'}</div>
            <div className="text-[10px] text-[#38BDF8] font-bold uppercase">{user?.role || 'Admin'}</div>
          </div>
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#0052CC] to-[#0070F3] text-white flex items-center justify-center font-black text-xs shadow-md shadow-[#0052CC]/30 border border-[#38BDF8]/40">
            {(user?.full_name || user?.name || 'A').charAt(0)}
          </div>
        </div>
      </header>

      {/* Messaging Dashboard Container */}
      <main className="flex-1 p-0 md:p-3 lg:p-5 overflow-hidden flex flex-col min-h-0">
        <HospitalMessagingDashboard
          portalRole="ADMIN"
          portalDepartment="Administration"
        />
      </main>
    </div>
  )
}
