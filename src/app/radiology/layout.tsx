'use client'

import React from 'react'
import PortalPrivacyGuard from '@/components/PortalPrivacyGuard'
import { AdminCursorSpotlight } from '@/components/admin/AdminPremiumPrimitives'

export default function RadiologyLayout({ children }: { children: React.ReactNode }) {
  return (
    <PortalPrivacyGuard allowedRoles={['RADIOLOGIST']} portalName="Radiology & Diagnostic Imaging">
      <div className="naafic-radiology-portal relative min-h-screen w-full bg-[#F5F7FC] text-[#061B3A]">
        {/* Scoped Radiology-Portal-Only Visual System (Navy #061B3A • White #FFFFFF • Hot Pink #F50078) */}
        <style dangerouslySetInnerHTML={{ __html: `
          .naafic-radiology-portal input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]),
          .naafic-radiology-portal select,
          .naafic-radiology-portal textarea {
            border-color: rgba(6, 27, 58, 0.16) !important;
            transition: border-color 0.2s ease, box-shadow 0.2s ease !important;
          }
          .naafic-radiology-portal input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):focus,
          .naafic-radiology-portal select:focus,
          .naafic-radiology-portal textarea:focus {
            border-color: #F50078 !important;
            box-shadow: 0 0 0 3px rgba(245, 0, 120, 0.16) !important;
          }
          .naafic-radiology-portal .bg-white.rounded-2xl,
          .naafic-radiology-portal .bg-white.rounded-3xl {
            border-color: rgba(6, 27, 58, 0.10) !important;
            box-shadow: 0 10px 30px -12px rgba(6, 27, 58, 0.10), 0 2px 6px -2px rgba(6, 27, 58, 0.04) !important;
          }
          .naafic-radiology-portal .rad-navy-scroll {
            scrollbar-width: thin;
            scrollbar-color: rgba(245, 0, 120, 0.55) rgba(6, 27, 58, 0.35);
            scroll-behavior: smooth;
          }
          .naafic-radiology-portal .rad-navy-scroll::-webkit-scrollbar {
            width: 5px;
            height: 5px;
          }
          .naafic-radiology-portal .rad-navy-scroll::-webkit-scrollbar-track {
            background: rgba(4, 18, 41, 0.4);
            border-radius: 9999px;
          }
          .naafic-radiology-portal .rad-navy-scroll::-webkit-scrollbar-thumb {
            background: linear-gradient(180deg, #F50078, #0D2D5E);
            border-radius: 9999px;
          }
          .naafic-radiology-portal .rad-light-scroll {
            scrollbar-width: thin;
            scrollbar-color: rgba(6, 27, 58, 0.25) transparent;
            scroll-behavior: smooth;
          }
          .naafic-radiology-portal .rad-light-scroll::-webkit-scrollbar {
            width: 7px;
            height: 7px;
          }
          .naafic-radiology-portal .rad-light-scroll::-webkit-scrollbar-track {
            background: #EEF2F9;
          }
          .naafic-radiology-portal .rad-light-scroll::-webkit-scrollbar-thumb {
            background: rgba(6, 27, 58, 0.28);
            border-radius: 9999px;
          }
          .naafic-radiology-portal .rad-light-scroll::-webkit-scrollbar-thumb:hover {
            background: #F50078;
          }
          @keyframes radSlideUpFade {
            0% { opacity: 0; transform: translateY(12px); }
            100% { opacity: 1; transform: translateY(0); }
          }
          .rad-animate-enter {
            animation: radSlideUpFade 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          .rad-delay-1 { animation-delay: 60ms; }
          .rad-delay-2 { animation-delay: 120ms; }
        ` }} />

        {/* Subtle Interactive Cursor Spotlight (auto-disabled on touch devices) */}
        <AdminCursorSpotlight />

        {children}
      </div>
    </PortalPrivacyGuard>
  )
}
