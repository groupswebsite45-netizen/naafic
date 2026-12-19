'use client'

import React, { useEffect, useState } from 'react'
import {
  ArrowRight,
  CalendarCheck,
  ShieldCheck,
  Activity,
  Clock,
  BedDouble,
  FlaskConical,
  Stethoscope,
  Sparkles,
  CheckCircle2,
} from 'lucide-react'
import { PublicHospitalData } from './types'
import { PublicMagneticButton } from './PublicPrimitives'

interface PublicHeroProps {
  data: PublicHospitalData
  onBookClick: () => void
  onExploreServices: () => void
}

function AnimatedStatNumber({ target, suffix = '' }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(0)
  useEffect(() => {
    let raf = 0
    const duration = 900
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      // Slow-out exponential easing
      const eased = 1 - Math.pow(1 - t, 3)
      setVal(Math.round(eased * target))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target])
  return <>{val}{suffix}</>
}

export default function PublicHero({
  data,
  onBookClick,
  onExploreServices,
}: PublicHeroProps) {
  const trustStats = [
    {
      num: data.stats.wardBedsCount || 45,
      suffix: '+',
      value: `${data.stats.wardBedsCount || 45}+`,
      label: 'Inpatient Beds',
      Icon: BedDouble,
    },
    {
      num: data.stats.labTestsCount || 56,
      suffix: '+',
      value: `${data.stats.labTestsCount || 56}+`,
      label: 'Lab Diagnostics',
      Icon: FlaskConical,
    },
    {
      num: data.stats.departmentsCount || 8,
      suffix: '',
      value: `${data.stats.departmentsCount || 8}`,
      label: 'Clinical Units',
      Icon: Stethoscope,
    },
    {
      num: null as number | null,
      suffix: '',
      value: '24/7',
      label: 'Emergency Care',
      Icon: Clock,
    },
  ]

  return (
    <section
      id="home"
      style={{
        background:
          'radial-gradient(circle at 14% 20%, rgba(245, 0, 120, 0.24) 0%, transparent 42%), radial-gradient(circle at 86% 18%, rgba(255, 42, 146, 0.16) 0%, transparent 40%), linear-gradient(135deg, #041229 0%, #061B3A 52%, #0B2752 100%)',
      }}
      className="relative min-h-[100svh] lg:min-h-[92vh] pt-24 sm:pt-32 lg:pt-40 pb-14 sm:pb-24 overflow-hidden text-white flex items-center"
    >
      {/* Ambient Animated Background Grid & Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-[420px] h-[420px] rounded-full blur-[120px] bg-[#F50078]/25 pub-float-slow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -left-24 w-[380px] h-[380px] rounded-full blur-[120px] bg-[#F50078]/20 pub-float-slow"
      />

      {/* Subtle Animated ECG Waveform Graphic */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 120"
        className="pointer-events-none absolute bottom-10 left-0 w-full h-24 opacity-25"
        preserveAspectRatio="none"
      >
        <path
          d="M0,70 L210,70 L245,70 L262,28 L280,104 L298,16 L316,84 L334,70 L620,70 L655,70 L672,30 L690,102 L708,18 L726,82 L744,70 L1200,70"
          fill="none"
          stroke="url(#naaficHeroEcg)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pub-ecg-line"
        />
        <defs>
          <linearGradient id="naaficHeroEcg" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(255,255,255,0)" />
            <stop offset="35%" stopColor="#F50078" />
            <stop offset="70%" stopColor="#FF2A92" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>
      </svg>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* LEFT: Editorial Headline, Intro, CTAs & Live Trust Bar (Pose-to-Pose Staggered Entrance) */}
          <div className="lg:col-span-6 space-y-6">
            {/* Licensed Trust Eyebrow */}
            <div style={{ animationDelay: '0ms' }} className="pub-pose-pop inline-flex flex-wrap items-center gap-x-2 gap-y-1 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-2xl sm:rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-[11px] sm:text-xs font-bold text-white shadow-lg max-w-full">
              <span className="w-2 h-2 rounded-full bg-[#F50078] animate-pulse shrink-0" />
              <span className="text-[#FF2A92] font-black uppercase tracking-wider">
                {data.hospital.name}
              </span>
              <span className="text-white/35 hidden sm:inline">•</span>
              <span className="text-white/85 font-mono text-[10.5px] sm:text-[11px]">{data.hospital.licenseNo}</span>
            </div>

            {/* Powerful Fluid Hero Headline */}
            <h1 style={{ animationDelay: '90ms' }} className="pub-pose-pop text-[clamp(2rem,6vw,3.5rem)] font-black tracking-tight leading-[1.08] text-white">
              Modern Healthcare.{' '}
              <span className="bg-gradient-to-r from-[#FF2A92] via-[#F50078] to-white bg-clip-text text-transparent">
                Trusted Specialists.
              </span>{' '}
              Compassionate Care.
            </h1>

            {/* Hospital Introduction */}
            <p style={{ animationDelay: '170ms' }} className="pub-pose-pop text-sm sm:text-base lg:text-lg text-white/75 leading-relaxed font-medium max-w-xl">
              Welcome to <strong className="text-white">NAAFIC Specialist Hospital</strong> in Ceelsacudi, Horseed, Abudwak — an integrated medical and diagnostic center combining specialist consultations, digital radiology, clinical pathology, monitored inpatient wards, and 24/7 pharmacy care under one connected system.
            </p>

            {/* Primary Magnetic & Glass CTAs (Fitts's Law + Secondary Action Arrow Glide) */}
            <div style={{ animationDelay: '250ms' }} className="pub-pose-pop flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-3.5 pt-1">
              <PublicMagneticButton
                type="button"
                onClick={onBookClick}
                className="min-h-[52px] px-7 sm:px-8 py-3.5 sm:py-4 rounded-2xl bg-gradient-to-r from-[#F50078] via-[#FF2A92] to-[#C80062] text-white font-extrabold text-sm shadow-[0_16px_38px_-10px_rgba(245,0,120,0.85)] hover:shadow-[0_22px_48px_-8px_rgba(245,0,120,0.95)] border border-white/25 cursor-pointer"
              >
                <CalendarCheck className="w-4 h-4 transition-transform duration-200 group-hover/pmag:scale-110" />
                <span>Book Appointment</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover/pmag:translate-x-1.5" />
              </PublicMagneticButton>

              <PublicMagneticButton
                type="button"
                onClick={onExploreServices}
                className="min-h-[52px] px-6 sm:px-7 py-3.5 sm:py-4 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/20 backdrop-blur-md cursor-pointer"
              >
                <Activity className="w-4 h-4 text-[#FF2A92] transition-transform duration-200 group-hover/pmag:scale-110" />
                <span>Explore Our Services</span>
              </PublicMagneticButton>
            </div>

            {/* Healthcare Highlights Row */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-semibold text-white/80">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#F50078]" />
                Direct Online Appointment Sync
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#F50078]" />
                Ministry of Health Licensed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#F50078]" />
                Digital Lab &amp; PACS Imaging
              </span>
            </div>

            {/* 4 Live Hospital Metrics Bar (Animated CountUp + Staggered Pose-to-Pose) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
              {trustStats.map((stat, idx) => {
                const IconComp = stat.Icon
                return (
                  <div
                    key={stat.label}
                    style={{ animationDelay: `${300 + idx * 75}ms` }}
                    className="pub-pose-pop pub-squash-btn group p-3.5 rounded-2xl bg-white/[0.06] border border-white/15 backdrop-blur-md hover:bg-white/[0.11] hover:border-[#F50078]/70 hover:-translate-y-1 hover:shadow-[0_14px_30px_-10px_rgba(245,0,120,0.45)] transition-all duration-300"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xl sm:text-2xl font-black text-white tracking-tight tabular-nums">
                        {stat.num !== null ? (
                          <AnimatedStatNumber target={stat.num} suffix={stat.suffix} />
                        ) : (
                          stat.value
                        )}
                      </span>
                      <span className="w-7 h-7 rounded-lg bg-[#F50078]/20 text-[#FF2A92] flex items-center justify-center group-hover:scale-110 group-hover:bg-[#F50078] group-hover:text-white transition-all duration-300">
                        <IconComp className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-white/75 uppercase tracking-wider">
                      {stat.label}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* RIGHT: Layered Architectural Hospital Photography & Live Care Cards */}
          <div className="lg:col-span-6 relative pub-pose-pop" style={{ animationDelay: '180ms' }}>
            <div className="relative mx-auto max-w-xl lg:max-w-none">
              {/* Outer Glowing Glass Frame */}
              <div className="relative rounded-[32px] p-2.5 bg-white/10 border border-white/20 backdrop-blur-xl shadow-[0_32px_80px_-20px_rgba(4,18,41,0.85)]">
                <div className="relative rounded-[24px] overflow-hidden aspect-[4/3] bg-[#041229]">
                  <img
                    src="/hospital_exterior.jpg"
                    alt="NAAFIC Specialist Hospital Exterior Building"
                    className="w-full h-full object-cover object-center transition-transform duration-700 hover:scale-105"
                  />
                  {/* Elegant Bottom Navy Gradient Scrim */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(6,27,58,0.05) 0%, rgba(6,27,58,0.12) 55%, rgba(6,27,58,0.85) 100%)',
                    }}
                  />

                  {/* Top Floating Live Status Pill */}
                  <div className="absolute top-4 left-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#061B3A]/85 border border-white/20 backdrop-blur-md text-[11px] font-extrabold text-white shadow-lg">
                    <span className="w-2 h-2 rounded-full bg-[#F50078] animate-ping" />
                    <span>Open 24 Hours • Accepting Patients</span>
                  </div>

                  {/* Bottom Embedded Architectural Caption */}
                  <div className="absolute bottom-4 inset-x-4 flex items-end justify-between gap-3">
                    <div>
                      <div className="text-[10.5px] font-black uppercase tracking-[0.16em] text-[#FF2A92]">
                        Ceelsacudi • Horseed, Abudwak
                      </div>
                      <div className="text-base sm:text-lg font-black text-white leading-tight">
                        {data.hospital.name}
                      </div>
                    </div>
                    <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#061B3A] text-xs font-black shadow-lg">
                      <ShieldCheck className="w-4 h-4 text-[#F50078]" />
                      <span>Accredited Care</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Floating Card 1: Live Specialists On-Duty Preview */}
              <div className="mt-4 sm:mt-0 sm:absolute sm:-bottom-7 sm:-left-6 z-20 p-3.5 sm:p-4 rounded-2xl bg-white text-[#061B3A] border border-[#061B3A]/10 shadow-[0_20px_50px_-15px_rgba(6,27,58,0.45)] w-full sm:max-w-xs">
                <div className="flex items-center gap-3">
                  <div className="flex -space-x-2.5 shrink-0">
                    <img
                      src="/avatars/doctor_ahmed.jpg"
                      alt="NAAFIC Medical Specialist"
                      className="w-10 h-10 rounded-full object-cover ring-2 ring-white border border-[#061B3A]/10"
                    />
                    <img
                      src="/avatars/doctor_fatima.jpg"
                      alt="NAAFIC Medical Specialist"
                      className="w-10 h-10 rounded-full object-cover ring-2 ring-white border border-[#061B3A]/10"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-wider text-[#F50078]">
                      Live Medical Team
                    </div>
                    <div className="text-xs font-black text-[#061B3A] truncate">
                      {data.doctors.length > 0
                        ? data.doctors.map(d => d.name).slice(0, 2).join(' & ')
                        : 'Specialist Physicians On Duty'}
                    </div>
                    <div className="text-[11px] text-[#061B3A]/65 font-semibold">
                      Direct scheduling available today
                    </div>
                  </div>
                </div>
              </div>

              {/* Floating Card 2: Secondary Building / Facility Preview */}
              <div className="hidden xl:flex absolute -top-6 -right-6 z-20 items-center gap-3 p-3 rounded-2xl bg-[#061B3A]/95 border border-white/20 backdrop-blur-xl shadow-2xl">
                <img
                  src="/hospital_building.jpg"
                  alt="NAAFIC Clinical Wing"
                  className="w-14 h-14 rounded-xl object-cover border border-white/20"
                />
                <div className="pr-2">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#FF2A92]">
                    Integrated EMR
                  </div>
                  <div className="text-xs font-black text-white">
                    Fast Digital Diagnostics
                  </div>
                  <div className="text-[10.5px] text-white/70 font-medium">
                    Lab • X-Ray • Pharmacy
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
