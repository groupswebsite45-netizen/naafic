'use client'

import React, { useEffect, useRef, useState } from 'react'

/**
 * Detects touch / coarse pointer devices so cursor spotlight, magnetic pull,
 * and 3D tilt automatically disable on phones and tablets.
 */
export function useIsTouchDevice(): boolean {
  const [isTouch, setIsTouch] = useState(true)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches
    const noHover = window.matchMedia?.('(hover: none)')?.matches
    setIsTouch(Boolean(coarse || noHover))
  }, [])

  return isTouch
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. GLOBAL CURSOR SPOTLIGHT (Navy • White • Hot Pink, disabled on touch)
// ─────────────────────────────────────────────────────────────────────────────
export function PublicCursorSpotlight() {
  const isTouch = useIsTouchDevice()
  const layerRef = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (isTouch) return

    const handleMove = (e: MouseEvent) => {
      if (!layerRef.current) return
      layerRef.current.style.setProperty('--pub-spot-x', `${e.clientX}px`)
      layerRef.current.style.setProperty('--pub-spot-y', `${e.clientY}px`)
      setVisible(true)
    }

    const handleLeave = () => setVisible(false)

    window.addEventListener('mousemove', handleMove, { passive: true })
    document.addEventListener('mouseleave', handleLeave)
    return () => {
      window.removeEventListener('mousemove', handleMove)
      document.removeEventListener('mouseleave', handleLeave)
    }
  }, [isTouch])

  if (isTouch) return null

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 transition-opacity duration-500"
      style={{
        opacity: visible ? 1 : 0,
        background:
          'radial-gradient(360px circle at var(--pub-spot-x, 50%) var(--pub-spot-y, 50%), rgba(245, 0, 120, 0.085), transparent 62%), radial-gradient(680px circle at var(--pub-spot-x, 50%) var(--pub-spot-y, 50%), rgba(6, 27, 58, 0.055), transparent 72%)',
      }}
    />
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. MAGNETIC BUTTON (Spring-like cursor follow + light sheen)
// ─────────────────────────────────────────────────────────────────────────────
export interface PublicMagneticButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode
  strength?: number
  maxOffset?: number
  className?: string
  innerClassName?: string
  shimmer?: boolean
}

export function PublicMagneticButton({
  children,
  strength = 0.24,
  maxOffset = 9,
  className = '',
  innerClassName = '',
  shimmer = true,
  disabled,
  onMouseMove,
  onMouseLeave,
  ...rest
}: PublicMagneticButtonProps) {
  const isTouch = useIsTouchDevice()
  const btnRef = useRef<HTMLButtonElement | null>(null)
  const [pos, setPos] = useState({ x: 0, y: 0, active: false })

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || isTouch || !btnRef.current) return
    const rect = btnRef.current.getBoundingClientRect()
    const relX = e.clientX - (rect.left + rect.width / 2)
    const relY = e.clientY - (rect.top + rect.height / 2)
    const x = Math.max(-maxOffset, Math.min(maxOffset, relX * strength))
    const y = Math.max(-maxOffset, Math.min(maxOffset, relY * strength))
    setPos({ x, y, active: true })
    onMouseMove?.(e)
  }

  const handleMouseLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    setPos({ x: 0, y: 0, active: false })
    onMouseLeave?.(e)
  }

  return (
    <button
      ref={btnRef}
      disabled={disabled}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        transition: pos.active
          ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms ease'
          : 'transform 460ms cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 260ms ease',
      }}
      className={`pub-squash-btn group/pmag relative overflow-hidden will-change-transform min-h-[44px] ${className}`}
      {...rest}
    >
      {shimmer && !disabled && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full group-hover/pmag:translate-x-full transition-transform duration-600 ease-out bg-gradient-to-r from-transparent via-white/30 to-transparent"
        />
      )}
      {/* Follow-through inner label with trailing spring inertia */}
      <span
        style={{
          transform: `translate3d(${pos.x * 0.32}px, ${pos.y * 0.32}px, 0)`,
          transition: pos.active
            ? 'transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)'
            : 'transform 520ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        }}
        className={`relative z-10 inline-flex items-center justify-center gap-2 ${innerClassName}`}
      >
        {children}
      </span>
    </button>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. 3D TILT + CURSOR SPOTLIGHT CARD
// ─────────────────────────────────────────────────────────────────────────────
export interface PublicTiltCardProps {
  children: React.ReactNode
  className?: string
  variant?: 'white' | 'navy' | 'pink'
  maxTilt?: number
  onClick?: () => void
}

export function PublicTiltCard({
  children,
  className = '',
  variant = 'white',
  maxTilt = 4.5,
  onClick,
}: PublicTiltCardProps) {
  const isTouch = useIsTouchDevice()
  const cardRef = useRef<HTMLDivElement | null>(null)
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, x: 50, y: 50, active: false })

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isTouch || !cardRef.current) return
    const rect = cardRef.current.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height
    const ry = (px - 0.5) * maxTilt * 2
    const rx = (0.5 - py) * maxTilt * 2
    setTilt({ rx, ry, x: px * 100, y: py * 100, active: true })
  }

  const handleLeave = () => {
    setTilt(prev => ({ ...prev, rx: 0, ry: 0, active: false }))
  }

  const glowBg =
    variant === 'pink'
      ? `radial-gradient(320px circle at ${tilt.x}% ${tilt.y}%, rgba(255,255,255,0.24), transparent 68%)`
      : variant === 'navy'
        ? `radial-gradient(340px circle at ${tilt.x}% ${tilt.y}%, rgba(245,0,120,0.28), rgba(255,255,255,0.06) 45%, transparent 72%)`
        : `radial-gradient(340px circle at ${tilt.x}% ${tilt.y}%, rgba(245,0,120,0.12), rgba(6,27,58,0.03) 48%, transparent 72%)`

  return (
    <div
      ref={cardRef}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        transform: isTouch
          ? undefined
          : `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translate3d(0, ${tilt.active ? -4 : 0}px, 0)`,
        transformStyle: 'preserve-3d',
        transition: tilt.active
          ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms ease, border-color 220ms ease'
          : 'transform 480ms cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 280ms ease, border-color 260ms ease',
      }}
      className={`relative overflow-hidden will-change-transform ${className}`}
    >
      {!isTouch && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
          style={{
            opacity: tilt.active ? 1 : 0,
            background: glowBg,
          }}
        />
      )}
      <div className="relative z-20 h-full">{children}</div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. SCROLL REVEAL WRAPPER (IntersectionObserver, staggered, zero jank)
// ─────────────────────────────────────────────────────────────────────────────
export function PublicReveal({
  children,
  className = '',
  delayMs = 0,
}: {
  children: React.ReactNode
  className?: string
  delayMs?: number
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShown(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setShown(true)
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: `${delayMs}ms`,
        transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className={`transition-all duration-600 will-change-transform ${
        shown ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-7 scale-[0.985]'
      } ${className}`}
    >
      {children}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. EDITORIAL SECTION HEADING
// ─────────────────────────────────────────────────────────────────────────────
export function SectionHeading({
  eyebrow,
  title,
  highlight,
  subtitle,
  align = 'center',
  dark = false,
}: {
  eyebrow: string
  title: string
  highlight?: string
  subtitle?: string
  align?: 'center' | 'left'
  dark?: boolean
}) {
  return (
    <div className={`space-y-3 ${align === 'center' ? 'text-center max-w-3xl mx-auto' : 'text-left max-w-2xl'}`}>
      <div className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-[0.16em] ${
        dark
          ? 'bg-white/10 border border-white/15 text-[#FF2A92]'
          : 'bg-[#FFF0F7] border border-[#F50078]/25 text-[#F50078]'
      }`}>
        <span className="w-1.5 h-1.5 rounded-full bg-[#F50078] animate-pulse" />
        <span>{eyebrow}</span>
      </div>
      <h2 className={`text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-[1.15] ${
        dark ? 'text-white' : 'text-[#061B3A]'
      }`}>
        {title}{' '}
        {highlight && (
          <span className="text-[#F50078]">{highlight}</span>
        )}
      </h2>
      <div className={`flex items-center gap-1.5 ${align === 'center' ? 'justify-center' : 'justify-start'}`}>
        <span className="h-1 w-12 rounded-full bg-gradient-to-r from-[#061B3A] to-[#F50078]" />
        <span className="h-1 w-3 rounded-full bg-[#F50078]" />
      </div>
      {subtitle && (
        <p className={`text-sm sm:text-base leading-relaxed font-medium ${
          dark ? 'text-white/75' : 'text-[#061B3A]/70'
        }`}>
          {subtitle}
        </p>
      )}
    </div>
  )
}
