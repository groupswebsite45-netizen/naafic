'use client'

import { useEffect, useState } from 'react'

interface HospitalIntroProps {
  onComplete: () => void
  durationMs?: number // Default: 3100ms
}

export default function HospitalIntro({ onComplete, durationMs = 3100 }: HospitalIntroProps) {
  const [isExiting, setIsExiting] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    // Check if user prefers reduced motion
    if (typeof window !== 'undefined') {
      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
      if (mediaQuery.matches) {
        setReducedMotion(true)
      }
    }

    // Auto trigger exit transition towards the end of duration
    const exitTimer = setTimeout(() => {
      setIsExiting(true)
    }, Math.max(500, durationMs - 450))

    // Complete callback after exit animation completes
    const completeTimer = setTimeout(() => {
      onComplete()
    }, durationMs)

    return () => {
      clearTimeout(exitTimer)
      clearTimeout(completeTimer)
    }
  }, [onComplete, durationMs])

  const handleSkip = () => {
    setIsExiting(true)
    setTimeout(() => {
      onComplete()
    }, 200)
  }

  return (
    <div
      aria-label="SOMALI AMERICAN HOSPITAL Loading Intro"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-between bg-gradient-to-br from-[#051120] via-[#091D34] to-[#0A2540] text-white font-sans overflow-hidden transition-all duration-500 ease-in-out ${
        isExiting
          ? 'opacity-0 scale-[1.03] blur-sm pointer-events-none'
          : 'opacity-100 scale-100 blur-none'
      }`}
    >
      {/* ======================================================== */}
      {/* 1. ATMOSPHERE: Floating Ambient Orbs & Medical Grid      */}
      {/* ======================================================== */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {/* Glowing Teal/Cyan Radial Spheres */}
        <div
          className={`absolute -top-32 -left-32 w-96 h-96 bg-sky-500/20 rounded-full blur-[120px] ${
            reducedMotion ? '' : 'animate-pulse-subtle'
          }`}
        />
        <div
          className={`absolute top-1/2 -right-40 w-[480px] h-[480px] bg-teal-500/15 rounded-full blur-[140px] ${
            reducedMotion ? '' : 'animate-pulse-subtle'
          }`}
        />
        <div
          className={`absolute -bottom-32 left-1/3 w-96 h-96 bg-blue-600/20 rounded-full blur-[120px] ${
            reducedMotion ? '' : 'animate-pulse-subtle'
          }`}
        />

        {/* Faint Medical Grid Pattern */}
        <div className="absolute inset-0 opacity-[0.04] bg-[radial-gradient(#38BDF8_1px,transparent_1px)] [background-size:24px_24px]" />

        {/* Subtle Decorative Floating Medical Cross Outlines */}
        {!reducedMotion && (
          <>
            <div className="absolute top-16 left-[12%] text-sky-400/10 text-4xl select-none animate-float-slow">
              ✚
            </div>
            <div className="absolute top-1/3 right-[15%] text-teal-300/10 text-5xl select-none animate-float-delayed">
              ✚
            </div>
            <div className="absolute bottom-24 left-[18%] text-indigo-400/10 text-3xl select-none animate-float-slow">
              ✚
            </div>
          </>
        )}
      </div>

      {/* ======================================================== */}
      {/* TOP BAR: Skip Button & Security Status                   */}
      {/* ======================================================== */}
      <div className="relative z-20 w-full max-w-7xl px-5 sm:px-8 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[10px] sm:text-xs font-semibold text-sky-200/80 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="tracking-wide">Somali American Health EMR • v2.6</span>
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-sky-200 hover:text-white text-xs font-bold tracking-wide backdrop-blur-md transition-all duration-200 active:scale-95 cursor-pointer flex items-center gap-1.5"
        >
          <span>Skip</span>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      {/* ======================================================== */}
      {/* MAIN CENTERPIECE: Hospital Branding & Animation Sequence */}
      {/* ======================================================== */}
      <div className="relative z-20 my-auto flex flex-col items-center text-center px-4 max-w-lg w-full">
        
        {/* STEP 2: Hospital Icon with Pulse Halo & Rings */}
        <div className={`relative mb-6 sm:mb-8 ${reducedMotion ? '' : 'animate-intro-icon'}`}>
          {/* Circular Expanding Medical Pulse Ring */}
          <div className="absolute inset-0 -m-3 sm:-m-4 rounded-3xl bg-sky-500/20 blur-md animate-intro-ring pointer-events-none" />

          {/* Logo Container */}
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl sm:rounded-[28px] bg-gradient-to-tr from-[#0284C7] via-[#0369A1] to-[#38BDF8] p-0.5 shadow-2xl shadow-sky-500/40 ring-4 ring-white/15 flex items-center justify-center relative z-10 transition-transform duration-500 hover:scale-105">
            <div className="w-full h-full bg-[#07192E] rounded-[22px] sm:rounded-[26px] flex items-center justify-center text-3xl sm:text-4xl text-sky-300 font-black shadow-inner">
              🏥
            </div>
          </div>

          {/* Faint Medical Cross Badge Accent */}
          <div className="absolute -bottom-1.5 -right-1.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-black ring-2 ring-[#07192E] shadow-lg">
            ✚
          </div>
        </div>

        {/* STEP 3: Hospital Name */}
        <div className={`space-y-1 sm:space-y-1.5 ${reducedMotion ? '' : 'animate-intro-title'}`}>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-sky-400/10 border border-sky-400/20 text-sky-300 text-[10px] sm:text-xs font-extrabold uppercase tracking-widest mb-1">
            Enterprise Medical Center
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-black tracking-tight text-white uppercase leading-none">
            SOMALI AMERICAN HOSPITAL
          </h1>
        </div>

        {/* STEP 4: Subtitle & Tagline */}
        <div className={`mt-2.5 sm:mt-3 ${reducedMotion ? '' : 'animate-intro-subtitle'}`}>
          <p className="text-sm sm:text-base md:text-lg font-bold text-transparent bg-clip-text bg-gradient-to-r from-sky-200 via-cyan-300 to-sky-100 tracking-wide">
            Hospital Management System
          </p>
          <p className="text-[11px] sm:text-xs text-sky-200/60 font-medium tracking-wider uppercase mt-1">
            Integrated Clinical & Administrative Information System
          </p>
        </div>

        {/* STEP 4.5: Animated Heartbeat / ECG SVG Line */}
        <div className="w-full max-w-xs sm:max-w-sm my-6 sm:my-8 relative h-8 flex items-center justify-center">
          <svg
            className="w-full h-full text-sky-400 drop-shadow-[0_0_8px_rgba(56,189,248,0.6)]"
            viewBox="0 0 400 60"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Background Faint ECG Line */}
            <path
              d="M0 30 H140 L148 12 L156 50 L164 22 L172 36 L180 30 H400"
              stroke="rgba(56, 189, 248, 0.15)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Animated Active ECG Pulse Draw */}
            <path
              d="M0 30 H140 L148 12 L156 50 L164 22 L172 36 L180 30 H400"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={reducedMotion ? '' : 'animate-ecg-draw'}
            />
          </svg>
        </div>

        {/* STEP 5: Progress Bar & Dots Indicator */}
        <div className={`w-full max-w-xs space-y-3 ${reducedMotion ? '' : 'animate-intro-badge'}`}>
          {/* Sleek Glowing Progress Bar */}
          <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden p-0.5 border border-white/10 backdrop-blur-sm">
            <div className={`h-full bg-gradient-to-r from-sky-500 via-teal-400 to-cyan-300 rounded-full shadow-lg shadow-sky-400/50 ${reducedMotion ? 'w-full' : 'animate-intro-progress'}`} />
          </div>

          {/* Pulsing Dots & Status Message */}
          <div className="flex items-center justify-between text-[11px] font-semibold text-sky-200/70">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-ping" />
              Initializing clinical workstation...
            </span>

            {/* Triple Pulsing Indicator Dots ● ● ● */}
            <div className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse [animation-delay:200ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse [animation-delay:400ms]" />
            </div>
          </div>
        </div>

      </div>

      {/* ======================================================== */}
      {/* FOOTER: Security & Trust Notice                          */}
      {/* ======================================================== */}
      <div className="relative z-20 w-full max-w-7xl px-5 py-4 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] text-sky-200/50 border-t border-white/[0.06]">
        <div className="flex items-center gap-1.5">
          <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
          <span>256-Bit Encrypted Healthcare Security</span>
        </div>
        <span>SOMALI AMERICAN HOSPITAL Enterprise System © 2026</span>
      </div>

    </div>
  )
}
