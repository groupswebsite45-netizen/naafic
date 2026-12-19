'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { Home, Stethoscope, PhoneCall, CalendarCheck, ArrowUp } from 'lucide-react'
import { PublicHospitalData } from './types'
import { PublicCursorSpotlight } from './PublicPrimitives'
import PublicNavbar from './PublicNavbar'
import PublicHero from './PublicHero'
import PublicServicesAndAbout from './PublicServicesAndAbout'
import PublicDoctorsSection from './PublicDoctorsSection'
import PublicBookingSection from './PublicBookingSection'
import PublicGalleryFaqContact from './PublicGalleryFaqContact'
import PublicFooter from './PublicFooter'

interface NaaficPublicWebsiteProps {
  initialData: PublicHospitalData
}

const SECTION_IDS = ['home', 'services', 'about', 'doctors', 'booking', 'gallery', 'contact']

export default function NaaficPublicWebsite({ initialData }: NaaficPublicWebsiteProps) {
  const [data] = useState<PublicHospitalData>(initialData)
  const [activeSection, setActiveSection] = useState<string>('home')
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false)
  const [bookingDepartment, setBookingDepartment] = useState<string | undefined>(undefined)
  const [bookingDoctor, setBookingDoctor] = useState<string | undefined>(undefined)

  const primaryPhone = data.hospital.phone.split('/')[0]?.trim() || '+252 61 555 0123'

  // Smooth scroll to any section with responsive sticky header offset
  const scrollToSection = useCallback((sectionId: string) => {
    const el = document.getElementById(sectionId)
    if (!el) return
    setActiveSection(sectionId)
    const offset = window.innerWidth < 768 ? 72 : 86
    const y = el.getBoundingClientRect().top + window.scrollY - offset
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' })
  }, [])

  const handleBookDepartment = useCallback(
    (department: string) => {
      setBookingDepartment(department)
      setBookingDoctor(undefined)
      scrollToSection('booking')
    },
    [scrollToSection]
  )

  const handleBookDoctor = useCallback(
    (doctorName: string, department: string) => {
      setBookingDepartment(department)
      setBookingDoctor(doctorName)
      scrollToSection('booking')
    },
    [scrollToSection]
  )

  // Track active navigation link & back-to-top visibility while scrolling
  useEffect(() => {
    const onScroll = () => {
      const rawScrollY = window.scrollY
      setShowScrollTop(rawScrollY > 520)
      const scrollY = rawScrollY + 180
      let current = 'home'
      for (const id of SECTION_IDS) {
        const el = document.getElementById(id)
        if (el && scrollY >= el.offsetTop) {
          current = id
        }
      }
      setActiveSection(current)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <div className="naafic-public-site relative min-h-screen w-full bg-white text-[#061B3A] overflow-x-clip selection:bg-[#F50078] selection:text-white">
      {/* Scoped Public Website Styles (uses dangerouslySetInnerHTML to guarantee 0 SSR hydration mismatch) */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            :root {
              --pub-ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
              --pub-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
              --pub-ease-snappy: cubic-bezier(0.2, 0.8, 0.2, 1);
            }
            html {
              scroll-behavior: smooth;
            }
            .naafic-public-site input:not([type="checkbox"]):not([type="radio"]),
            .naafic-public-site select,
            .naafic-public-site textarea {
              border-color: rgba(6, 27, 58, 0.16) !important;
              transition: border-color 180ms var(--pub-ease-snappy), box-shadow 220ms var(--pub-ease-out-expo), transform 180ms var(--pub-ease-spring), background-color 180ms ease !important;
            }
            .naafic-public-site input:not([type="checkbox"]):not([type="radio"]):focus,
            .naafic-public-site select:focus,
            .naafic-public-site textarea:focus {
              border-color: #F50078 !important;
              box-shadow: 0 0 0 4px rgba(245, 0, 120, 0.16), 0 8px 20px -10px rgba(6, 27, 58, 0.18) !important;
              transform: translateY(-1px);
            }
            /* 1. Squash & Stretch + 2. Anticipation + 9. Snappy Timing */
            .pub-squash-btn {
              transition: transform 180ms var(--pub-ease-spring), box-shadow 220ms var(--pub-ease-out-expo), background-color 180ms ease, border-color 180ms ease !important;
              will-change: transform;
            }
            .pub-squash-btn:hover:not(:disabled) {
              transform: translateY(-2px) scale(1.015);
            }
            .pub-squash-btn:active:not(:disabled) {
              transform: translateY(1px) scaleX(1.035) scaleY(0.945) !important;
              transition-duration: 90ms !important;
            }
            /* 3. Staging the Focus (highlights active interactive container) */
            .pub-stage-focus {
              transition: box-shadow 260ms var(--pub-ease-out-expo), border-color 220ms ease, transform 240ms var(--pub-ease-out-expo);
            }
            .pub-stage-focus:focus-within {
              border-color: rgba(245, 0, 120, 0.45) !important;
              box-shadow: 0 18px 42px -18px rgba(6, 27, 58, 0.22), 0 0 0 3px rgba(245, 0, 120, 0.1) !important;
            }
            /* 4. Pose to Pose + 10. Exaggerated Feedback */
            @keyframes pubPosePop {
              0% { opacity: 0; transform: scale(0.92) translateY(8px); }
              65% { opacity: 1; transform: scale(1.025) translateY(-2px); }
              100% { opacity: 1; transform: scale(1) translateY(0); }
            }
            .pub-pose-pop {
              animation: pubPosePop 340ms var(--pub-ease-spring) both;
            }
            @keyframes pubSuccessBounce {
              0% { transform: scale(0.5) rotate(-8deg); opacity: 0; }
              60% { transform: scale(1.14) rotate(3deg); opacity: 1; }
              82% { transform: scale(0.96) rotate(-1deg); }
              100% { transform: scale(1) rotate(0deg); opacity: 1; }
            }
            .pub-success-bounce {
              animation: pubSuccessBounce 520ms var(--pub-ease-spring) both;
            }
            @keyframes pubShakeError {
              0%, 100% { transform: translateX(0); }
              20% { transform: translateX(-6px); }
              40% { transform: translateX(5px); }
              60% { transform: translateX(-4px); }
              80% { transform: translateX(3px); }
            }
            .pub-shake-error {
              animation: pubShakeError 360ms var(--pub-ease-snappy) both;
            }
            /* 7. Moving in Arcs (curved floating motion instead of linear lines) */
            @keyframes pubFloatSlow {
              0% { transform: translate3d(0, 0, 0) scale(1); }
              25% { transform: translate3d(10px, -10px, 0) scale(1.025); }
              50% { transform: translate3d(0, -18px, 0) scale(1.045); }
              75% { transform: translate3d(-10px, -9px, 0) scale(1.02); }
              100% { transform: translate3d(0, 0, 0) scale(1); }
            }
            .pub-float-slow {
              animation: pubFloatSlow 11s ease-in-out infinite;
            }
            /* 17. Doherty Threshold (<400ms instant skeleton shimmer) */
            @keyframes pubShimmer {
              0% { background-position: -200% 0; }
              100% { background-position: 200% 0; }
            }
            .pub-skeleton {
              background: linear-gradient(90deg, #EEF2F9 25%, #F8FAFC 50%, #EEF2F9 75%);
              background-size: 200% 100%;
              animation: pubShimmer 1.1s linear infinite;
            }
            @keyframes pubEcgDash {
              0% { stroke-dashoffset: 480; opacity: 0.4; }
              50% { opacity: 1; }
              100% { stroke-dashoffset: 0; opacity: 0.85; }
            }
            .pub-ecg-line {
              stroke-dasharray: 480;
              animation: pubEcgDash 4.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
            }
            .pub-hide-scroll {
              scrollbar-width: none;
              -ms-overflow-style: none;
            }
            .pub-hide-scroll::-webkit-scrollbar {
              display: none;
            }
            @media (prefers-reduced-motion: reduce) {
              .pub-ecg-line, .pub-float-slow, .pub-pose-pop, .pub-success-bounce, .pub-shake-error, .pub-skeleton {
                animation: none !important;
                transition: none !important;
              }
            }
          `,
        }}
      />

      {/* Interactive Cursor Spotlight (auto-disabled on touch devices) */}
      <PublicCursorSpotlight />

      {/* Sticky Glassmorphic Navigation Bar */}
      <PublicNavbar
        activeSection={activeSection}
        onNavigate={scrollToSection}
        onSelectService={handleBookDepartment}
        hospitalPhone={data.hospital.phone}
      />

      {/* Main Semantic Content */}
      <main>
        <PublicHero
          data={data}
          onBookClick={() => scrollToSection('booking')}
          onExploreServices={() => scrollToSection('services')}
        />

        <PublicServicesAndAbout
          data={data}
          onBookDepartment={handleBookDepartment}
        />

        <PublicDoctorsSection
          doctors={data.doctors}
          availableSlots={data.availableSlots}
          onBookDoctor={handleBookDoctor}
        />

        <PublicBookingSection
          data={data}
          preselectedDepartment={bookingDepartment}
          preselectedDoctor={bookingDoctor}
        />

        <PublicGalleryFaqContact
          data={data}
          onBookClick={() => scrollToSection('booking')}
        />
      </main>

      {/* Deep Navy Luxury Footer */}
      <PublicFooter
        data={data}
        onNavigate={scrollToSection}
        onBookDepartment={handleBookDepartment}
      />

      {/* Desktop / Tablet Floating Back-to-Top Button (Arc entrance + Squash & Stretch + Fitts's Law 48px target) */}
      <button
        type="button"
        onClick={() => scrollToSection('home')}
        aria-label="Back to top"
        className={`pub-squash-btn hidden md:flex fixed bottom-6 right-6 z-40 w-12 h-12 rounded-2xl bg-[#061B3A] hover:bg-[#F50078] text-white border border-white/20 shadow-[0_14px_34px_-8px_rgba(6,27,58,0.6)] items-center justify-center cursor-pointer ${
          showScrollTop
            ? 'opacity-100 translate-y-0 translate-x-0 scale-100 pointer-events-auto'
            : 'opacity-0 translate-y-6 translate-x-3 scale-90 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-5 h-5 transition-transform duration-200 group-hover:-translate-y-0.5" />
      </button>

      {/* Mobile Native-App-Style Bottom Quick-Action Dock */}
      <nav
        aria-label="Mobile quick actions"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#061B3A]/95 backdrop-blur-xl border-t border-white/15 px-2.5 pt-2 shadow-[0_-12px_36px_-10px_rgba(4,18,41,0.75)]"
      >
        <div className="grid grid-cols-4 gap-1.5 items-center max-w-md mx-auto">
          <button
            type="button"
            onClick={() => scrollToSection('home')}
            className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] font-bold transition-colors cursor-pointer ${
              activeSection === 'home'
                ? 'text-[#FF2A92] bg-white/10'
                : 'text-white/75 hover:text-white'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('services')}
            className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] font-bold transition-colors cursor-pointer ${
              activeSection === 'services' || activeSection === 'doctors'
                ? 'text-[#FF2A92] bg-white/10'
                : 'text-white/75 hover:text-white'
            }`}
          >
            <Stethoscope className="w-4 h-4" />
            <span>Services</span>
          </button>

          <a
            href={`tel:${primaryPhone.replace(/\s+/g, '')}`}
            className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] font-bold text-white/80 hover:text-white active:bg-white/10 transition-colors"
          >
            <PhoneCall className="w-4 h-4 text-[#FF2A92]" />
            <span>Call 24/7</span>
          </a>

          <button
            type="button"
            onClick={() => scrollToSection('booking')}
            className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] font-extrabold text-white bg-gradient-to-r from-[#F50078] to-[#FF2A92] shadow-[0_8px_20px_-6px_rgba(245,0,120,0.85)] cursor-pointer transition-transform active:scale-95 ${
              activeSection === 'booking' ? 'ring-2 ring-white/60' : ''
            }`}
          >
            <CalendarCheck className="w-4 h-4" />
            <span>Book</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
