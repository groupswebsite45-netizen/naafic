'use client'

import React, { useEffect, useState, useRef } from 'react'
import Link from 'next/link'
import {
  CalendarCheck,
  ChevronDown,
  Menu,
  X,
  PhoneCall,
  Stethoscope,
  FlaskConical,
  ScanLine,
  Pill,
  BedDouble,
  HeartPulse,
  Baby,
  Siren,
  LogIn,
} from 'lucide-react'
import { PublicMagneticButton } from './PublicPrimitives'

interface PublicNavbarProps {
  activeSection: string
  onNavigate: (sectionId: string) => void
  onSelectService?: (serviceDept: string) => void
  hospitalPhone: string
}

const SERVICE_DROPDOWN_ITEMS = [
  { label: 'General Medicine & OPD', dept: 'General Medicine', desc: 'Physician consultations & follow-ups', Icon: Stethoscope },
  { label: 'Cardiology Care', dept: 'Cardiology', desc: 'Heart evaluations & cardiac monitoring', Icon: HeartPulse },
  { label: 'Pathology Laboratory', dept: 'Laboratory & Pathology', desc: 'CBC, Biochemistry, Serology & more', Icon: FlaskConical },
  { label: 'Radiology & Imaging', dept: 'Radiology & Imaging', desc: 'Digital X-Ray, CT, MRI & Ultrasound', Icon: ScanLine },
  { label: 'Maternity & Newborn', dept: 'Maternity & Newborn Care', desc: 'Labor, delivery & postnatal wards', Icon: Baby },
  { label: 'Inpatient Nursing Wards', dept: 'Inpatient Nursing & Ward Care', desc: '24/7 monitored beds & ICU care', Icon: BedDouble },
  { label: '24/7 Pharmacy Dispensary', dept: 'Pharmacy & Dispensary', desc: 'Verified prescriptions & OTC care', Icon: Pill },
  { label: 'Emergency & Triage', dept: 'Emergency & Triage', desc: 'Rapid STAT emergency response', Icon: Siren },
]

export default function PublicNavbar({
  activeSection,
  onNavigate,
  onSelectService,
  hospitalPhone,
}: PublicNavbarProps) {
  const [scrolled, setScrolled] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [servicesOpen, setServicesOpen] = useState(false)
  const [mobileServicesOpen, setMobileServicesOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement | null>(null)

  // Lock body scroll & handle Escape when mobile drawer is open
  useEffect(() => {
    if (typeof document === 'undefined') return
    if (mobileOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false)
        setServicesOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [mobileOpen])

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      setScrolled(y > 24)
      const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      setScrollProgress(Math.min(100, Math.max(0, (y / docHeight) * 100)))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setServicesOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const navItems = [
    { id: 'home', label: 'Home' },
    { id: 'about', label: 'About Us' },
    { id: 'services', label: 'Our Services', hasDropdown: true },
    { id: 'doctors', label: 'Doctors' },
    { id: 'gallery', label: 'Gallery' },
    { id: 'contact', label: 'Contact Us' },
  ]

  const primaryPhone = hospitalPhone.split('/')[0]?.trim() || '+252 61 555 0123'

  const handleLinkClick = (id: string) => {
    setMobileOpen(false)
    setServicesOpen(false)
    onNavigate(id)
  }

  return (
    <header className="fixed top-0 inset-x-0 z-50 transition-all duration-300">
      {/* Top Emergency & Utility Strip (collapses smoothly on scroll) */}
      <div
        className={`hidden lg:block bg-[#041229] text-white/85 border-b border-white/10 transition-all duration-300 overflow-hidden ${
          scrolled ? 'max-h-0 opacity-0 border-b-0' : 'max-h-11 opacity-100'
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 lg:px-8 h-10 flex items-center justify-between text-xs font-medium">
          <div className="flex items-center gap-5">
            <span className="inline-flex items-center gap-2 text-white">
              <span className="w-2 h-2 rounded-full bg-[#F50078] animate-pulse" />
              <span className="font-bold">24/7 Emergency &amp; Inpatient Care</span>
            </span>
            <span className="text-white/40">|</span>
            <a
              href={`tel:${primaryPhone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 hover:text-[#FF2A92] transition-colors font-semibold"
            >
              <PhoneCall className="w-3.5 h-3.5 text-[#F50078]" />
              <span>Emergency Line: {hospitalPhone}</span>
            </a>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-white/70">Ceelsacudi, Horseed, Abudwak</span>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-white hover:text-[#FF2A92] font-bold transition-colors"
            >
              <LogIn className="w-3.5 h-3.5 text-[#F50078]" />
              <span>Staff Portal</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Main Sticky Navigation Bar */}
      <div
        style={
          scrolled
            ? {
                background: 'rgba(6, 27, 58, 0.94)',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
              }
            : {
                background: 'rgba(6, 27, 58, 0.65)',
                backdropFilter: 'blur(14px)',
                WebkitBackdropFilter: 'blur(14px)',
              }
        }
        className={`relative border-b transition-all duration-300 ${
          scrolled
            ? 'border-white/15 shadow-[0_14px_40px_-14px_rgba(6,27,58,0.65)] py-2.5'
            : 'border-white/10 py-3.5'
        }`}
      >
        {/* Scroll Progress Bar */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-[#F50078] via-[#FF2A92] to-white transition-[width] duration-150"
          style={{ width: `${scrollProgress}%` }}
        />

        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand Logo (Exact Admin & Login NAAFIC Logo) */}
          <button
            type="button"
            onClick={() => handleLinkClick('home')}
            className="flex items-center gap-2 sm:gap-3 group cursor-pointer shrink-0 focus:outline-none"
            aria-label="NAAFIC Hospital Home"
          >
            <div className="h-10 sm:h-12 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl sm:rounded-2xl bg-white border border-white/90 shadow-md flex items-center justify-center transition-transform duration-200 group-hover:scale-[1.03]">
              <img
                src="/naafic-logo.png"
                alt="NAAFIC Specialist Hospital Logo"
                className="h-7 sm:h-9 w-auto object-contain"
              />
            </div>
          </button>

          {/* Desktop Navigation Links */}
          <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => {
              const isActive = activeSection === item.id
              if (item.hasDropdown) {
                return (
                  <div
                    key={item.id}
                    ref={dropdownRef}
                    className="relative"
                    onMouseEnter={() => setServicesOpen(true)}
                    onMouseLeave={() => setServicesOpen(false)}
                  >
                    <button
                      type="button"
                      onClick={() => handleLinkClick(item.id)}
                      className={`px-3.5 py-2 rounded-xl text-[13.5px] font-bold transition-all duration-200 inline-flex items-center gap-1.5 cursor-pointer ${
                        isActive
                          ? 'bg-[#F50078] text-white shadow-[0_8px_20px_-6px_rgba(245,0,120,0.7)]'
                          : 'text-white/85 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <span>{item.label}</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${servicesOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Elegant Services Mega Dropdown */}
                    <div
                      className={`absolute left-1/2 -translate-x-1/2 top-full pt-3 w-[560px] transition-all duration-200 ${
                        servicesOpen
                          ? 'opacity-100 translate-y-0 pointer-events-auto'
                          : 'opacity-0 -translate-y-2 pointer-events-none'
                      }`}
                    >
                      <div className="rounded-3xl bg-white border border-[#061B3A]/15 shadow-[0_24px_60px_-18px_rgba(6,27,58,0.4)] p-4 text-[#061B3A]">
                        <div className="flex items-center justify-between px-2 pb-3 mb-2 border-b border-[#061B3A]/10">
                          <div>
                            <div className="text-[10.5px] font-black uppercase tracking-[0.16em] text-[#F50078]">
                              Clinical Excellence
                            </div>
                            <div className="text-sm font-black text-[#061B3A]">
                              NAAFIC Hospital Medical Departments
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleLinkClick('services')}
                            className="text-xs font-extrabold text-[#F50078] hover:text-[#061B3A] cursor-pointer"
                          >
                            View All →
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          {SERVICE_DROPDOWN_ITEMS.map((svc) => {
                            const IconComp = svc.Icon
                            return (
                              <button
                                key={svc.label}
                                type="button"
                                onClick={() => {
                                  setServicesOpen(false)
                                  if (onSelectService) {
                                    onSelectService(svc.dept)
                                  } else {
                                    handleLinkClick('services')
                                  }
                                }}
                                className="group flex items-start gap-2.5 p-2.5 rounded-2xl hover:bg-[#FFF0F7] transition-all text-left cursor-pointer"
                              >
                                <div className="w-9 h-9 rounded-xl bg-[#061B3A] group-hover:bg-[#F50078] text-white flex items-center justify-center shrink-0 transition-colors">
                                  <IconComp className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-[#061B3A] group-hover:text-[#F50078] transition-colors truncate">
                                    {svc.label}
                                  </div>
                                  <div className="text-[11px] text-[#061B3A]/60 font-medium line-clamp-1 mt-0.5">
                                    {svc.desc}
                                  </div>
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleLinkClick(item.id)}
                  className={`px-3.5 py-2 rounded-xl text-[13.5px] font-bold transition-all duration-200 cursor-pointer ${
                    isActive
                      ? 'bg-[#F50078] text-white shadow-[0_8px_20px_-6px_rgba(245,0,120,0.7)]'
                      : 'text-white/85 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </nav>

          {/* Right Action CTAs */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/login"
              className="hidden sm:inline-flex lg:hidden xl:inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-bold transition-all"
            >
              <LogIn className="w-3.5 h-3.5 text-[#FF2A92]" />
              <span>Staff Login</span>
            </Link>

            <PublicMagneticButton
              type="button"
              onClick={() => handleLinkClick('booking')}
              className="px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-[#F50078] via-[#FF2A92] to-[#C80062] text-white text-xs sm:text-[13px] font-extrabold shadow-[0_12px_28px_-8px_rgba(245,0,120,0.75)] hover:shadow-[0_16px_34px_-6px_rgba(245,0,120,0.9)] border border-white/20 cursor-pointer whitespace-nowrap"
            >
              <CalendarCheck className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Book Appointment</span>
              <span className="sm:hidden">Book</span>
            </PublicMagneticButton>

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileOpen(prev => !prev)}
              aria-label="Toggle Menu"
              aria-expanded={mobileOpen}
              className="lg:hidden p-2.5 rounded-xl bg-white/10 hover:bg-[#F50078] text-white border border-white/15 transition-colors cursor-pointer min-w-[42px] min-h-[42px] flex items-center justify-center"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Frosted Backdrop for Mobile Drawer */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
          className="lg:hidden fixed inset-0 top-[60px] bg-[#041229]/75 backdrop-blur-sm z-40"
        />
      )}

      {/* Animated Mobile Navigation Drawer with Services Accordion */}
      <div
        className={`lg:hidden relative z-50 overflow-hidden transition-all duration-300 ease-out ${
          mobileOpen ? 'max-h-[82dvh] opacity-100' : 'max-h-0 opacity-0 pointer-events-none'
        }`}
      >
        <div
          style={{
            background: 'linear-gradient(180deg, #061B3A 0%, #041229 100%)',
          }}
          className="border-b border-white/15 px-4 pt-3 pb-6 shadow-2xl space-y-2 max-h-[80dvh] overflow-y-auto"
        >
          <div className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-[11px] font-semibold text-white/75 flex items-center justify-between gap-2">
            <span className="truncate">Ceelsacudi, Horseed, Abudwak</span>
            <span className="inline-flex items-center gap-1 text-[#FF2A92] font-black shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#F50078] animate-pulse" />
              24/7
            </span>
          </div>

          {navItems.map((item) => {
            const isActive = activeSection === item.id
            if (item.hasDropdown) {
              return (
                <div key={item.id} className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => handleLinkClick(item.id)}
                      className={`flex-1 text-left px-4 py-3 text-sm font-bold transition-all cursor-pointer ${
                        isActive ? 'text-[#FF2A92]' : 'text-white/90'
                      }`}
                    >
                      {item.label}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileServicesOpen(prev => !prev)}
                      aria-label="Toggle medical services list"
                      className="px-4 py-3 text-white/75 hover:text-white cursor-pointer border-l border-white/10"
                    >
                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${mobileServicesOpen ? 'rotate-180 text-[#FF2A92]' : ''}`} />
                    </button>
                  </div>
                  {mobileServicesOpen && (
                    <div className="px-3 pb-3 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5 border-t border-white/10">
                      {SERVICE_DROPDOWN_ITEMS.map((svc) => {
                        const IconComp = svc.Icon
                        return (
                          <button
                            key={svc.label}
                            type="button"
                            onClick={() => {
                              setMobileOpen(false)
                              setMobileServicesOpen(false)
                              if (onSelectService) onSelectService(svc.dept)
                              else handleLinkClick('services')
                            }}
                            className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/5 hover:bg-[#F50078] text-left transition-colors cursor-pointer"
                          >
                            <IconComp className="w-4 h-4 text-[#FF2A92] shrink-0" />
                            <span className="text-xs font-bold text-white truncate">{svc.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            }
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleLinkClick(item.id)}
                className={`w-full text-left px-4 py-3 rounded-2xl text-sm font-bold transition-all flex items-center justify-between cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white shadow-md'
                    : 'bg-white/5 hover:bg-white/10 text-white/85'
                }`}
              >
                <span>{item.label}</span>
                <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-white' : 'bg-[#F50078]/60'}`} />
              </button>
            )
          })}

          <div className="pt-3 mt-2 border-t border-white/10 flex flex-col sm:flex-row gap-2.5">
            <a
              href={`tel:${primaryPhone.replace(/\s+/g, '')}`}
              className="flex-1 py-3 px-4 rounded-2xl bg-white/10 text-white text-xs font-bold flex items-center justify-center gap-2 border border-white/15 min-h-[44px]"
            >
              <PhoneCall className="w-4 h-4 text-[#FF2A92]" />
              <span>Emergency: {primaryPhone}</span>
            </a>
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="flex-1 py-3 px-4 rounded-2xl bg-white text-[#061B3A] text-xs font-extrabold flex items-center justify-center gap-2 min-h-[44px]"
            >
              <LogIn className="w-4 h-4 text-[#F50078]" />
              <span>Staff Portal Login</span>
            </Link>
          </div>
        </div>
      </div>
    </header>
  )
}
