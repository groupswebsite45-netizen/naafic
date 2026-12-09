'use client'

import React from 'react'
import PortalPrivacyGuard from '@/components/PortalPrivacyGuard'
import AdminSidebar from '@/components/AdminSidebar'
import { AdminCursorSpotlight } from '@/components/admin/AdminPremiumPrimitives'
import { AdminSidebarProvider, useAdminSidebar } from '@/lib/adminSidebarContext'

function AdminLayoutShell({ children }: { children: React.ReactNode }) {
  const { mobileOpen, closeMobile } = useAdminSidebar()

  return (
    <div className="naafic-admin-portal flex h-screen bg-[#F5F7FC] text-[#061B3A] overflow-hidden font-sans relative">
      {/* Scoped Admin-Portal-Only Visual System (Navy #061B3A • White #FFFFFF • Hot Pink #F50078) */}
      <style dangerouslySetInnerHTML={{ __html: `
        .naafic-admin-portal input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]),
        .naafic-admin-portal select,
        .naafic-admin-portal textarea {
          border-color: rgba(6, 27, 58, 0.16) !important;
          transition: border-color 0.2s ease, box-shadow 0.2s ease !important;
        }
        .naafic-admin-portal input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):focus,
        .naafic-admin-portal select:focus,
        .naafic-admin-portal textarea:focus {
          border-color: #F50078 !important;
          box-shadow: 0 0 0 3px rgba(245, 0, 120, 0.16) !important;
        }
        .naafic-admin-portal .bg-white.rounded-2xl,
        .naafic-admin-portal .bg-white.rounded-3xl {
          border-color: rgba(6, 27, 58, 0.10) !important;
          box-shadow: 0 10px 30px -12px rgba(6, 27, 58, 0.10), 0 2px 6px -2px rgba(6, 27, 58, 0.04) !important;
        }
        .naafic-admin-portal .admin-navy-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(245, 0, 120, 0.55) rgba(6, 27, 58, 0.35);
          scroll-behavior: smooth;
        }
        .naafic-admin-portal .admin-navy-scroll::-webkit-scrollbar {
          width: 5px;
          height: 5px;
        }
        .naafic-admin-portal .admin-navy-scroll::-webkit-scrollbar-track {
          background: rgba(4, 18, 41, 0.4);
          border-radius: 9999px;
        }
        .naafic-admin-portal .admin-navy-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, #F50078, #0D2D5E);
          border-radius: 9999px;
        }
        .naafic-admin-portal .admin-light-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(6, 27, 58, 0.25) transparent;
          scroll-behavior: smooth;
        }
        .naafic-admin-portal .admin-light-scroll::-webkit-scrollbar {
          width: 7px;
          height: 7px;
        }
        .naafic-admin-portal .admin-light-scroll::-webkit-scrollbar-track {
          background: #EEF2F9;
        }
        .naafic-admin-portal .admin-light-scroll::-webkit-scrollbar-thumb {
          background: rgba(6, 27, 58, 0.28);
          border-radius: 9999px;
        }
        .naafic-admin-portal .admin-light-scroll::-webkit-scrollbar-thumb:hover {
          background: #F50078;
        }
        @keyframes adminSlideUpFade {
          0% { opacity: 0; transform: translateY(12px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .admin-animate-enter {
          animation: adminSlideUpFade 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .admin-delay-1 { animation-delay: 60ms; }
        .admin-delay-2 { animation-delay: 120ms; }
        .admin-delay-3 { animation-delay: 180ms; }
        .admin-delay-4 { animation-delay: 240ms; }
      ` }} />

      {/* Subtle Interactive Cursor Spotlight (auto-disabled on touch devices) */}
      <AdminCursorSpotlight />

      {/* Admin Navigation Sidebar - Sticky, Responsive & Collapsible */}
      <AdminSidebar mobileOpen={mobileOpen} onCloseMobile={closeMobile} />

      {/* Dynamic Content Panel */}
      <div className="flex-1 flex flex-col min-w-0 h-full min-h-0 overflow-hidden relative z-10">
        {children}
      </div>
    </div>
  )
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <PortalPrivacyGuard allowedRoles={['ADMIN', 'SUPER_ADMIN']} portalName="System Administration Portal">
      <AdminSidebarProvider>
        <AdminLayoutShell>
          {children}
        </AdminLayoutShell>
      </AdminSidebarProvider>
    </PortalPrivacyGuard>
  )
}
