'use client'

import React, { useEffect, useRef, useState } from 'react'

/**
 * Detects touch-only / coarse-pointer devices so cursor spotlight and magnetic
 * hover effects automatically disable themselves on phones & tablets.
 */
function useIsTouchDevice(): boolean {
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
// 1. MAGNETIC BUTTON (Spring-like subtle cursor pull, disabled on touch)
// ─────────────────────────────────────────────────────────────────────────────
export interface AdminMagneticButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode
  strength?: number
  maxOffset?: number
  className?: string
  innerClassName?: string
  shimmer?: boolean
}

export function AdminMagneticButton({
  children,
  strength = 0.22,
  maxOffset = 8,
  className = '',
  innerClassName = '',
  shimmer = true,
  disabled,
  onMouseMove,
  onMouseLeave,
  ...rest
}: AdminMagneticButtonProps) {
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
          ? 'transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease'
          : 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.3s ease'
      }}
      className={`group/amag relative overflow-hidden will-change-transform ${className}`}
      {...rest}
    >
      {shimmer && !disabled && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full group-hover/amag:translate-x-full transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />
      )}
      <span
        style={{
          transform: `translate3d(${pos.x * 0.28}px, ${pos.y * 0.28}px, 0)`,
          transition: pos.active
            ? 'transform 0.16s cubic-bezier(0.22, 1, 0.36, 1)'
            : 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className={`relative z-10 inline-flex items-center justify-center gap-2 ${innerClassName}`}
      >
        {children}
      </span>
    </button>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. GLOBAL CURSOR SPOTLIGHT (Admin Portal Only, disabled on touch devices)
// ─────────────────────────────────────────────────────────────────────────────
export function AdminCursorSpotlight() {
  const isTouch = useIsTouchDevice()
  const layerRef = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (isTouch) return

    const handleMove = (e: MouseEvent) => {
      if (!layerRef.current) return
      layerRef.current.style.setProperty('--admin-spot-x', `${e.clientX}px`)
      layerRef.current.style.setProperty('--admin-spot-y', `${e.clientY}px`)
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
      className="pointer-events-none fixed inset-0 z-20 transition-opacity duration-500"
      style={{
        opacity: visible ? 1 : 0,
        background:
          'radial-gradient(340px circle at var(--admin-spot-x, 50%) var(--admin-spot-y, 50%), rgba(245, 0, 120, 0.085), transparent 64%), radial-gradient(620px circle at var(--admin-spot-x, 50%) var(--admin-spot-y, 50%), rgba(255, 255, 255, 0.06), transparent 72%)'
      }}
    />
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. SPOTLIGHT INTERACTIVE CARD (Subtle Pink/White Cursor Glow + Hover Lift)
// ─────────────────────────────────────────────────────────────────────────────
export interface AdminSpotlightCardProps {
  children: React.ReactNode
  backdrop?: React.ReactNode
  className?: string
  style?: React.CSSProperties
  variant?: 'navy' | 'pink' | 'white'
}

export function AdminSpotlightCard({
  children,
  backdrop,
  className = '',
  style,
  variant = 'white'
}: AdminSpotlightCardProps) {
  const isTouch = useIsTouchDevice()
  const cardRef = useRef<HTMLDivElement | null>(null)
  const [glow, setGlow] = useState({ x: 50, y: 50, active: false })

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isTouch || !cardRef.current) return
    const rect = cardRef.current.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * 100
    const y = ((e.clientY - rect.top) / rect.height) * 100
    setGlow({ x, y, active: true })
  }

  const handleLeave = () => setGlow(prev => ({ ...prev, active: false }))

  const glowGradient =
    variant === 'pink'
      ? `radial-gradient(320px circle at ${glow.x}% ${glow.y}%, rgba(255, 255, 255, 0.24), transparent 68%)`
      : variant === 'navy'
        ? `radial-gradient(320px circle at ${glow.x}% ${glow.y}%, rgba(245, 0, 120, 0.28), rgba(255, 255, 255, 0.06) 45%, transparent 70%)`
        : `radial-gradient(360px circle at ${glow.x}% ${glow.y}%, rgba(245, 0, 120, 0.11), rgba(6, 27, 58, 0.03) 50%, transparent 72%)`

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={style}
      className={`relative overflow-hidden transition-all duration-300 ${className}`}
    >
      {backdrop}
      {!isTouch && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
          style={{
            opacity: glow.active ? 1 : 0,
            background: glowGradient
          }}
        />
      )}
      <div className="relative z-20 h-full flex flex-col justify-between">{children}</div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. PREMIUM TITLE CARD HEADER (Navy Typography + Animated Hot-Pink Accent)
// ─────────────────────────────────────────────────────────────────────────────
export interface AdminTitleCardProps {
  title: string
  subtitle?: string
  badge?: React.ReactNode
  actions?: React.ReactNode
  className?: string
  compact?: boolean
}

export function AdminTitleCard({
  title,
  subtitle,
  badge,
  actions,
  className = '',
  compact = false
}: AdminTitleCardProps) {
  return (
    <div
      className={`group/title flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        compact ? 'pb-3' : 'pb-4'
      } border-b border-[#061B3A]/10 ${className}`}
    >
      <div className="flex items-start gap-3 min-w-0">
        {/* Animated Hot-Pink Vertical Accent Line */}
        <div className="mt-0.5 w-1 h-9 sm:h-10 rounded-full bg-gradient-to-b from-[#F50078] via-[#FF3D9A] to-[#061B3A] shrink-0 transition-all duration-300 group-hover/title:scale-y-110 shadow-[0_0_12px_rgba(245,0,120,0.4)]" />
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-sm sm:text-base font-extrabold tracking-tight text-[#061B3A] leading-snug">
              {title}
            </h3>
            {badge}
          </div>
          {subtitle && (
            <p className="text-[11px] sm:text-xs text-[#061B3A]/60 font-medium mt-0.5 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          {actions}
        </div>
      )}
    </div>
  )
}
