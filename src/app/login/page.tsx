'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import { getRoleRoute } from '@/lib/roleUtils'
import {
  Sun,
  Moon,
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  ArrowRight,
  ShieldCheck,
  Activity,
  Users,
  TrendingUp,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  X,
  Send,
  KeyRound,
  Check,
  Sparkles,
  Stethoscope,
  FlaskConical,
  Pill,
  BedDouble,
  Fingerprint,
  Server,
  ChevronUp
} from 'lucide-react'

// ─────────────────────────────────────────────────────────────────────────────
// INTERACTIVE PRIMITIVE 1: MAGNETIC BUTTON
// Smoothly pulls both button shell & inner label toward cursor with parallax
// ─────────────────────────────────────────────────────────────────────────────
interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode
  strength?: number
  innerStrength?: number
  className?: string
}

function MagneticButton({
  children,
  strength = 0.28,
  innerStrength = 0.42,
  className = '',
  disabled,
  onMouseMove,
  onMouseLeave,
  ...rest
}: MagneticButtonProps) {
  const btnRef = useRef<HTMLButtonElement | null>(null)
  const [offset, setOffset] = useState({ x: 0, y: 0, ix: 0, iy: 0, active: false })

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || !btnRef.current) return
    const rect = btnRef.current.getBoundingClientRect()
    const relX = e.clientX - (rect.left + rect.width / 2)
    const relY = e.clientY - (rect.top + rect.height / 2)

    const maxPull = 14
    const x = Math.max(-maxPull, Math.min(maxPull, relX * strength))
    const y = Math.max(-maxPull, Math.min(maxPull, relY * strength))
    const ix = Math.max(-18, Math.min(18, relX * innerStrength))
    const iy = Math.max(-18, Math.min(18, relY * innerStrength))

    setOffset({ x, y, ix, iy, active: true })
    onMouseMove?.(e)
  }

  const handleMouseLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    setOffset({ x: 0, y: 0, ix: 0, iy: 0, active: false })
    onMouseLeave?.(e)
  }

  return (
    <button
      ref={btnRef}
      disabled={disabled}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        transition: offset.active
          ? 'transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease'
          : 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.3s ease'
      }}
      className={`group/mag relative overflow-hidden will-change-transform ${className}`}
      {...rest}
    >
      {/* Kinetic shimmer sweep across button on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -translate-x-full group-hover/mag:translate-x-full transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/25 to-transparent"
      />
      <span
        style={{
          transform: `translate3d(${offset.ix * 0.35}px, ${offset.iy * 0.35}px, 0)`,
          transition: offset.active
            ? 'transform 0.14s cubic-bezier(0.22, 1, 0.36, 1)'
            : 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="relative z-10 inline-flex items-center justify-center gap-2 w-full"
      >
        {children}
      </span>
    </button>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// INTERACTIVE PRIMITIVE 2: 3D TILT CARD WITH CURSOR SPOTLIGHT GLARE
// Perspective 3D tilt + per-card hot-pink specular spotlight glow
// ─────────────────────────────────────────────────────────────────────────────
interface TiltCardProps {
  children: React.ReactNode
  className?: string
  style?: React.CSSProperties
  maxTilt?: number
  glareOpacity?: number
  disabled?: boolean
  isDark?: boolean
}

function TiltCard({
  children,
  className = '',
  style,
  maxTilt = 10,
  glareOpacity = 0.22,
  disabled = false,
  isDark = false
}: TiltCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null)
  const [tilt, setTilt] = useState({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 50,
    hovering: false
  })

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled || !cardRef.current) return
    const rect = cardRef.current.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height

    const ry = (px - 0.5) * 2 * maxTilt
    const rx = (0.5 - py) * 2 * maxTilt

    setTilt({
      rx,
      ry,
      gx: px * 100,
      gy: py * 100,
      hovering: true
    })
  }

  const handleLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false })
  }

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        ...style,
        transform:
          !disabled && tilt.hovering
            ? `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale3d(1.015, 1.015, 1.015)`
            : 'perspective(1100px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
        transition: tilt.hovering
          ? 'transform 0.12s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s ease, box-shadow 0.25s ease'
          : 'transform 0.6s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.3s ease, box-shadow 0.3s ease',
        transformStyle: 'preserve-3d'
      }}
      className={`relative overflow-hidden will-change-transform ${className}`}
    >
      {/* Dynamic Cursor Spotlight Glare Layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-300"
        style={{
          opacity: tilt.hovering && !disabled ? 1 : 0,
          background: isDark
            ? `radial-gradient(360px circle at ${tilt.gx}% ${tilt.gy}%, rgba(255, 45, 133, ${glareOpacity}), rgba(255, 255, 255, 0.05) 45%, transparent 72%)`
            : `radial-gradient(360px circle at ${tilt.gx}% ${tilt.gy}%, rgba(255, 30, 122, ${glareOpacity * 0.72}), rgba(10, 27, 63, 0.05) 48%, transparent 72%)`
        }}
      />
      {/* Crisp Hot-Pink Specular Rim Highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] transition-opacity duration-300"
        style={{
          opacity: tilt.hovering && !disabled ? 1 : 0,
          boxShadow: isDark
            ? 'inset 0 0 0 1px rgba(255, 45, 133, 0.45)'
            : 'inset 0 0 0 1.5px rgba(255, 30, 122, 0.35)'
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  )
}

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [isDarkMode, setIsDarkMode] = useState(false)
  const [isInputFocused, setIsInputFocused] = useState(false)

  // ── Sticky Nav & Scroll Progress State ────────────────────────────────────
  const [isScrolled, setIsScrolled] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [activeNav, setActiveNav] = useState<'signin' | 'capabilities' | 'security'>('signin')
  const [spotlightVisible, setSpotlightVisible] = useState(false)

  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const spotlightLayerRef = useRef<HTMLDivElement | null>(null)
  const emailInputRef = useRef<HTMLInputElement | null>(null)

  // ── Theme State Initialization & Persistence ──────────────────────────────
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('hms_login_theme')
      if (savedTheme === 'dark') {
        setIsDarkMode(true)
        document.documentElement.classList.add('dark')
      } else if (savedTheme === 'light') {
        setIsDarkMode(false)
        document.documentElement.classList.remove('dark')
      }
    } catch (e) {}
  }, [])

  const toggleTheme = (dark: boolean) => {
    setIsDarkMode(dark)
    try {
      localStorage.setItem('hms_login_theme', dark ? 'dark' : 'light')
      if (dark) {
        document.documentElement.classList.add('dark')
      } else {
        document.documentElement.classList.remove('dark')
      }
    } catch (e) {}
  }

  // ── Global 60fps Cursor Spotlight Tracker (Zero React Re-render Lag) ──────
  const handleContainerMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!spotlightLayerRef.current) return
    spotlightLayerRef.current.style.setProperty('--spot-x', `${e.clientX}px`)
    spotlightLayerRef.current.style.setProperty('--spot-y', `${e.clientY}px`)
    if (!spotlightVisible) setSpotlightVisible(true)
  }, [spotlightVisible])

  const handleContainerMouseLeave = useCallback(() => {
    setSpotlightVisible(false)
  }, [])

  // ── Sticky Nav Scroll Listener ────────────────────────────────────────────
  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el) return

    const onScroll = () => {
      const st = el.scrollTop
      const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight)
      setIsScrolled(st > 16)
      setScrollProgress(Math.min(100, Math.max(0, (st / maxScroll) * 100)))

      const capEl = document.getElementById('login-capabilities')
      const secEl = document.getElementById('login-security')
      if (secEl && st >= secEl.offsetTop - 260) {
        setActiveNav('security')
      } else if (capEl && st >= capEl.offsetTop - 240) {
        setActiveNav('capabilities')
      } else {
        setActiveNav('signin')
      }
    }

    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  const scrollToSection = (target: 'signin' | 'capabilities' | 'security') => {
    const el = scrollContainerRef.current
    if (!el) return
    setActiveNav(target)
    if (target === 'signin') {
      el.scrollTo({ top: 0, behavior: 'smooth' })
      setTimeout(() => emailInputRef.current?.focus(), 380)
      return
    }
    const node = document.getElementById(
      target === 'capabilities' ? 'login-capabilities' : 'login-security'
    )
    if (node) {
      el.scrollTo({ top: node.offsetTop - 84, behavior: 'smooth' })
    }
  }

  // ── Forgot Password Modal State ───────────────────────────────────────────
  const [showForgotModal, setShowForgotModal] = useState(false)
  const [forgotStep, setForgotStep] = useState<'EMAIL' | 'OTP' | 'NEW_PASSWORD' | 'SUCCESS'>('EMAIL')
  const [forgotEmail, setForgotEmail] = useState('')
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotError, setForgotError] = useState('')
  const [forgotSuccessMsg, setForgotSuccessMsg] = useState('')
  const [countdown, setCountdown] = useState(0)

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([])

  const { login } = useAuth()
  const router = useRouter()

  // Load remembered email if available
  useEffect(() => {
    try {
      const savedEmail = localStorage.getItem('hms_remembered_email')
      if (savedEmail) {
        setEmail(savedEmail)
        setRememberMe(true)
      }
    } catch (e) {}
  }, [])

  // Countdown timer for OTP resend
  useEffect(() => {
    if (countdown <= 0) return
    const timer = setInterval(() => {
      setCountdown(prev => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [countdown])

  const executeAuth = async (targetEmail: string, targetPass: string) => {
    setLoading(true)
    setErrorMessage('')

    const cleanEmail = targetEmail.trim().toLowerCase()
    const cleanPassword = targetPass.trim()

    if (!cleanEmail || !cleanPassword) {
      setErrorMessage('Please enter both your hospital email and password.')
      setLoading(false)
      return
    }

    try {
      const loggedUser = await login(cleanEmail, cleanPassword)
      if (rememberMe) {
        localStorage.setItem('hms_remembered_email', cleanEmail)
      } else {
        localStorage.removeItem('hms_remembered_email')
      }
      const targetRoute = getRoleRoute(loggedUser?.role || 'ADMIN')
      router.push(targetRoute)
    } catch (err: any) {
      setErrorMessage(
        typeof err === 'string'
          ? err
          : err?.message || 'Incorrect email or password. Please verify your credentials.'
      )
    } finally {
      setLoading(false)
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    await executeAuth(email, password)
  }

  // ── Forgot Password Handlers ──────────────────────────────────────────────
  const handleOpenForgotPassword = () => {
    setForgotEmail(email || '')
    setForgotStep('EMAIL')
    setForgotError('')
    setForgotSuccessMsg('')
    setOtpDigits(['', '', '', '', '', ''])
    setNewPassword('')
    setConfirmPassword('')
    setShowForgotModal(true)
  }

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setForgotError('')
    setForgotSuccessMsg('')

    const clean = forgotEmail.trim().toLowerCase()
    if (!clean) {
      setForgotError('Please enter your email address.')
      return
    }

    setForgotLoading(true)
    try {
      const res = await fetch('/api/v1/auth/forgot-password/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean })
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.detail || 'Failed to send verification code.')
      }

      setForgotSuccessMsg(data.message || `Verification code dispatched to ${clean}.`)
      setForgotStep('OTP')
      setCountdown(60)

      setTimeout(() => {
        otpInputRefs.current[0]?.focus()
      }, 150)
    } catch (err: any) {
      setForgotError(err.message || 'Error dispatching verification code.')
    } finally {
      setForgotLoading(false)
    }
  }

  const handleOtpChange = (idx: number, val: string) => {
    const digit = val.replace(/\D/g, '').slice(-1)
    const newDigits = [...otpDigits]
    newDigits[idx] = digit
    setOtpDigits(newDigits)
    setForgotError('')

    if (digit && idx < 5) {
      otpInputRefs.current[idx + 1]?.focus()
    }
  }

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpInputRefs.current[idx - 1]?.focus()
    }
  }

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    const newDigits = ['', '', '', '', '', '']
    for (let i = 0; i < pasted.length; i++) {
      newDigits[i] = pasted[i]
    }
    setOtpDigits(newDigits)
    if (pasted.length === 6) {
      otpInputRefs.current[5]?.focus()
    } else {
      otpInputRefs.current[pasted.length]?.focus()
    }
  }

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const code = otpDigits.join('')
    if (code.length !== 6) {
      setForgotError('Please enter all 6 digits of the verification code.')
      return
    }

    setForgotLoading(true)
    setForgotError('')
    try {
      const res = await fetch('/api/v1/auth/forgot-password/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim().toLowerCase(), code })
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.detail || 'Invalid verification code.')
      }

      setResetToken(data.resetToken)
      setForgotSuccessMsg('✓ Code verified successfully! Please enter your new password.')
      setForgotStep('NEW_PASSWORD')
    } catch (err: any) {
      setForgotError(err.message || 'Failed to verify code.')
    } finally {
      setForgotLoading(false)
    }
  }

  const handleResetPassword = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setForgotError('')

    if (newPassword.length < 6) {
      setForgotError('Password must be at least 6 characters long.')
      return
    }

    if (newPassword !== confirmPassword) {
      setForgotError('Passwords do not match. Please verify.')
      return
    }

    setForgotLoading(true)
    try {
      const res = await fetch('/api/v1/auth/forgot-password/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim().toLowerCase(),
          resetToken,
          newPassword,
          confirmPassword
        })
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.detail || 'Failed to reset password.')
      }

      setForgotStep('SUCCESS')
      setEmail(forgotEmail)
      setPassword(newPassword)
    } catch (err: any) {
      setForgotError(err.message || 'Error updating password.')
    } finally {
      setForgotLoading(false)
    }
  }

  const heroFeatures = [
    {
      icon: Users,
      title: 'Patient Centered',
      subtitle: 'Better care always',
      accent: 'pink' as const
    },
    {
      icon: TrendingUp,
      title: 'Efficient',
      subtitle: 'Faster workflow',
      accent: 'navy' as const
    },
    {
      icon: ShieldCheck,
      title: 'Secure',
      subtitle: 'Your data, our priority',
      accent: 'pink' as const
    },
    {
      icon: BookOpen,
      title: 'Integrated',
      subtitle: 'All in one system',
      accent: 'navy' as const
    }
  ]

  const clinicalModules = [
    {
      icon: Stethoscope,
      tag: 'OPD & Triage',
      title: 'Clinical Consultations',
      desc: 'Instant patient queues, vitals capture, e-prescriptions, and physician notes in real time.'
    },
    {
      icon: FlaskConical,
      tag: 'Diagnostics',
      title: 'Laboratory & Pathology',
      desc: 'Automated lab test requests, barcode specimen tracking, and verified result sign-offs.'
    },
    {
      icon: Pill,
      tag: 'Dispensary',
      title: 'Smart Pharmacy POS',
      desc: 'Live drug inventory, batch expiry alerts, direct prescription sync, and rapid billing.'
    },
    {
      icon: BedDouble,
      tag: 'Inpatient',
      title: 'Wards & Medical Imaging',
      desc: 'Bed occupancy tracking, nursing care sheets, radiology scans, and discharge summaries.'
    }
  ]

  return (
    <div
      ref={scrollContainerRef}
      onMouseMove={handleContainerMouseMove}
      onMouseLeave={handleContainerMouseLeave}
      className={`naafic-login-root h-screen w-full relative flex flex-col overflow-x-hidden overflow-y-auto font-sans select-none transition-colors duration-300 ${
        isDarkMode ? 'dark bg-[#050E24] text-white' : 'bg-[#FFFFFF] text-[#0A1B3F]'
      }`}
    >
      {/* ── SCOPED LOGIN-ONLY STYLES (Overrides global green focus ONLY on login page) ── */}
      <style dangerouslySetInnerHTML={{ __html: `
        .naafic-login-root input:not([type="checkbox"]):not([type="radio"]) {
          border-color: ${isDarkMode ? 'rgba(255, 255, 255, 0.14)' : 'rgba(10, 27, 63, 0.16)'} !important;
          background-color: ${isDarkMode ? '#091633' : '#FFFFFF'} !important;
          color: ${isDarkMode ? '#FFFFFF' : '#0A1B3F'} !important;
          box-shadow: ${isDarkMode ? 'inset 0 1px 2px rgba(0,0,0,0.35)' : '0 1px 3px rgba(10, 27, 63, 0.05)'} !important;
        }
        .naafic-login-root input:not([type="checkbox"]):not([type="radio"]):hover {
          border-color: ${isDarkMode ? 'rgba(255, 45, 133, 0.45)' : 'rgba(10, 27, 63, 0.35)'} !important;
        }
        .naafic-login-root input:not([type="checkbox"]):not([type="radio"]):focus {
          border-color: #FF1E7A !important;
          box-shadow: 0 0 0 4px rgba(255, 30, 122, 0.18) !important;
        }
        .naafic-login-root input::selection {
          background-color: #FF1E7A !important;
          color: #FFFFFF !important;
        }
        .naafic-login-root .bg-white.rounded-2xl,
        .naafic-login-root .bg-white.rounded-3xl {
          border-color: rgba(10, 27, 63, 0.1) !important;
        }
        @keyframes naaficEcgPulse {
          0% { stroke-dashoffset: 180; opacity: 0.5; }
          50% { opacity: 1; }
          100% { stroke-dashoffset: 0; opacity: 0.9; }
        }
        .naafic-ecg-anim {
          stroke-dasharray: 180;
          animation: naaficEcgPulse 2.8s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
        @keyframes naaficFloatOrb {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(0, -14px, 0) scale(1.04); }
        }
        .naafic-orb {
          animation: naaficFloatOrb 9s ease-in-out infinite;
        }
      ` }} />

      {/* ─────────────────────────────────────────────────────────────
          0. FULL-SCREEN INTERACTIVE CURSOR SPOTLIGHT LAYER
      ────────────────────────────────────────────────────────────── */}
      <div
        ref={spotlightLayerRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-30 transition-opacity duration-500"
        style={{
          opacity: spotlightVisible ? 1 : 0,
          background: isDarkMode
            ? 'radial-gradient(340px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(255, 30, 122, 0.20), transparent 65%), radial-gradient(680px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(30, 64, 175, 0.18), transparent 72%)'
            : 'radial-gradient(320px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(255, 30, 122, 0.13), transparent 62%), radial-gradient(640px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(10, 27, 63, 0.07), transparent 72%)'
        }}
      />

      {/* ─────────────────────────────────────────────────────────────
          1. STICKY GLASSMORPHIC NAVIGATION BAR (Navy • White • Hot Pink)
      ────────────────────────────────────────────────────────────── */}
      <header
        className={`sticky top-0 z-40 w-full transition-all duration-300 shrink-0 ${
          isScrolled
            ? isDarkMode
              ? 'bg-[#050E24]/90 backdrop-blur-xl border-b border-white/10 shadow-[0_12px_40px_rgba(0,0,0,0.45)] py-2.5'
              : 'bg-white/90 backdrop-blur-xl border-b border-[#0A1B3F]/10 shadow-[0_10px_35px_rgba(10,27,63,0.08)] py-2.5'
            : isDarkMode
              ? 'bg-[#050E24]/70 backdrop-blur-md border-b border-white/5 py-3.5'
              : 'bg-white/80 backdrop-blur-md border-b border-[#0A1B3F]/5 py-3.5'
        }`}
      >
        <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 flex items-center justify-between gap-3">
          {/* Left: Brand Logo & Enterprise EMR Pill */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => scrollToSection('signin')}
              className={`h-10 sm:h-11 px-2.5 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                isDarkMode
                  ? 'bg-white shadow-md shadow-black/30 ring-1 ring-white/20'
                  : 'bg-white/95 shadow-xs ring-1 ring-[#0A1B3F]/10'
              }`}
            >
              <img
                src="/naafic-logo.png"
                alt="NAAFIC Hospital Logo"
                className="h-7 sm:h-8 w-auto object-contain"
              />
            </button>

            <div className="hidden sm:flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold tracking-wider uppercase bg-[#0A1B3F] text-white shadow-sm ring-1 ring-[#FF1E7A]/40">
                <ShieldCheck className="w-3.5 h-3.5 text-[#FF3D8F]" />
                <span>Enterprise EMR</span>
              </span>
              <span className="hidden xl:inline text-xs font-semibold text-[#0A1B3F]/70 dark:text-white/70">
                Hospital Management &amp; Clinical Operations
              </span>
            </div>
          </div>

          {/* Center: Sticky Nav Links */}
          <nav
            aria-label="Login page sections"
            className={`hidden md:flex items-center gap-1 p-1 rounded-full border transition-all ${
              isDarkMode
                ? 'bg-[#0A1B3F]/80 border-white/10'
                : 'bg-[#F4F7FC] border-[#0A1B3F]/10'
            }`}
          >
            {[
              { id: 'signin' as const, label: 'Sign In' },
              { id: 'capabilities' as const, label: 'Clinical Suite' },
              { id: 'security' as const, label: 'Security' }
            ].map((item) => {
              const active = activeNav === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={`relative px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? isDarkMode
                        ? 'bg-[#FF1E7A] text-white shadow-md shadow-[#FF1E7A]/35'
                        : 'bg-[#0A1B3F] text-white shadow-sm shadow-[#0A1B3F]/25'
                      : isDarkMode
                        ? 'text-white/70 hover:text-white hover:bg-white/5'
                        : 'text-[#0A1B3F]/70 hover:text-[#0A1B3F] hover:bg-white'
                  }`}
                >
                  {active && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isDarkMode ? 'bg-white' : 'bg-[#FF1E7A]'
                      }`}
                    />
                  )}
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>

          {/* Right: Theme Switcher + Magnetic Quick Access */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className={`inline-flex items-center p-1 rounded-full text-xs font-semibold backdrop-blur-md transition-all h-10 ${
                isDarkMode
                  ? 'bg-[#0A1B3F]/95 border border-white/15 text-white shadow-md'
                  : 'bg-[#F4F7FC] border border-[#0A1B3F]/15 text-[#0A1B3F] shadow-xs'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleTheme(false)}
                className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full transition-all duration-200 cursor-pointer h-full ${
                  !isDarkMode
                    ? 'bg-gradient-to-r from-[#FF1E7A] to-[#FF3D8F] text-white font-bold shadow-sm shadow-[#FF1E7A]/30'
                    : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                <Sun className="w-3.5 h-3.5 shrink-0" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => toggleTheme(true)}
                className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full transition-all duration-200 cursor-pointer h-full ${
                  isDarkMode
                    ? 'bg-gradient-to-r from-[#FF1E7A] to-[#FF3D8F] text-white font-bold shadow-sm shadow-[#FF1E7A]/35'
                    : 'text-[#0A1B3F]/70 hover:text-[#0A1B3F] hover:bg-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5 shrink-0" />
                <span>Dark</span>
              </button>
            </div>

            <MagneticButton
              type="button"
              strength={0.25}
              onClick={() => scrollToSection('signin')}
              className="hidden lg:inline-flex h-10 px-4 rounded-full text-xs font-extrabold tracking-wide bg-[#0A1B3F] dark:bg-white text-white dark:text-[#0A1B3F] border border-[#FF1E7A]/50 hover:border-[#FF1E7A] shadow-md shadow-[#0A1B3F]/20 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FF1E7A]" />
              <span>Staff Access</span>
            </MagneticButton>
          </div>
        </div>

        {/* Sticky Nav Hot-Pink Scroll Progress Hairline */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-[2.5px] bg-gradient-to-r from-[#0A1B3F] via-[#FF1E7A] to-[#FF5CA1] transition-all duration-150"
          style={{ width: `${Math.max(isScrolled ? scrollProgress : 0, 0)}%` }}
        />
      </header>

      {/* ─────────────────────────────────────────────────────────────
          2. HERO SECTION: HOSPITAL EXTERIOR + NAVY/HOT-PINK WAVE + LOGIN
      ────────────────────────────────────────────────────────────── */}
      <section className="relative w-full min-h-[calc(100vh-72px)] shrink-0 flex flex-col justify-center overflow-hidden">
        {/* Background Layer: Hospital Exterior + Architectural Navy & Hot-Pink Wave */}
        <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
          {/* Real Daylight Exterior Image of NAAFIC Hospital */}
          <div
            className={`absolute inset-0 bg-cover bg-center md:bg-[center_right] transition-all duration-500 ${
              isDarkMode
                ? 'opacity-30 brightness-75 contrast-125 saturate-90'
                : 'opacity-90 contrast-105'
            }`}
            style={{
              backgroundImage: "url('/hospital_exterior.jpg')"
            }}
          />

          {/* Subtle Navy Editorial Wash over right-side photo */}
          <div
            className={`absolute inset-0 transition-opacity duration-500 ${
              isDarkMode
                ? 'bg-gradient-to-r from-[#050E24] via-[#0A1B3F]/90 to-[#050E24]/60'
                : 'bg-gradient-to-r from-white via-white/90 to-[#0A1B3F]/20'
            }`}
          />

          {/* Subtle Precision Architectural Dot Grid on Left */}
          <div
            className="absolute inset-y-0 left-0 w-full lg:w-[55%] opacity-50"
            style={{
              backgroundImage: isDarkMode
                ? 'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)'
                : 'radial-gradient(rgba(10,27,63,0.10) 1px, transparent 1px)',
              backgroundSize: '26px 26px'
            }}
          />

          {/* Architectural Sweeping Navy + Electric Hot-Pink Ribbon Wave (Desktop) */}
          <svg
            className="absolute inset-y-0 left-0 w-full h-full hidden lg:block pointer-events-none"
            viewBox="0 0 1440 900"
            preserveAspectRatio="none"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Left Canvas Mask */}
            <path
              d="M 0 0 L 520 0 C 645 190 500 415 715 615 C 805 695 735 815 605 900 L 0 900 Z"
              fill={isDarkMode ? '#050E24' : '#FFFFFF'}
              opacity={isDarkMode ? 0.96 : 0.96}
            />

            {/* Main Deep Navy Structural Wave */}
            <path
              d="M 520 0 C 645 190 500 415 715 615 C 805 695 735 815 605 900 C 668 900 822 790 782 658 C 740 532 580 340 572 0 Z"
              fill="url(#naaficNavyWave)"
              opacity="0.96"
            />

            {/* Razor Electric Hot-Pink Highlight Edge Ribbon */}
            <path
              d="M 556 0 C 570 338 726 530 768 656 C 808 784 662 894 605 900 C 625 900 648 896 664 890 C 765 832 824 736 786 646 C 742 522 590 332 582 0 Z"
              fill="url(#naaficHotPinkRibbon)"
              opacity="0.95"
            />

            <defs>
              <linearGradient id="naaficNavyWave" x1="500" y1="0" x2="800" y2="900" gradientUnits="userSpaceOnUse">
                <stop stopColor="#0A1B3F" />
                <stop offset="0.5" stopColor="#132B5E" />
                <stop offset="1" stopColor="#050E24" />
              </linearGradient>
              <linearGradient id="naaficHotPinkRibbon" x1="560" y1="0" x2="780" y2="900" gradientUnits="userSpaceOnUse">
                <stop stopColor="#FF3D8F" />
                <stop offset="0.48" stopColor="#FF1E7A" />
                <stop offset="1" stopColor="#D80D62" />
              </linearGradient>
            </defs>
          </svg>

          {/* Floating Soft Ambient Hot-Pink & Navy Glow Orbs */}
          <div className="naafic-orb absolute -bottom-28 -left-24 w-[520px] h-[520px] rounded-full blur-3xl bg-gradient-to-tr from-[#FF1E7A]/20 via-[#0A1B3F]/15 to-transparent" />
          <div className="naafic-orb absolute -top-24 right-[18%] w-[380px] h-[380px] rounded-full blur-3xl bg-gradient-to-bl from-[#FF1E7A]/15 via-transparent to-transparent" />
        </div>

        {/* Main Hero Content Container */}
        <main className="relative z-20 w-full px-4 sm:px-8 lg:px-12 py-8 sm:py-10 flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-8 lg:gap-12 max-w-[1600px] mx-auto">
          {/* ── LEFT HERO PROMOTIONAL CONTENT ── */}
          <div className="w-full lg:w-[51%] xl:w-[53%] space-y-5 animate-fade-in hidden lg:block">
            {/* Hot-Pink Pulse Pill Tagline */}
            <div
              className={`inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full text-xs font-extrabold tracking-wide border shadow-xs ${
                isDarkMode
                  ? 'bg-[#0A1B3F]/90 border-[#FF1E7A]/40 text-white'
                  : 'bg-[#FFF0F6] border-[#FF1E7A]/30 text-[#0A1B3F]'
              }`}
            >
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF1E7A] opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#FF1E7A]" />
              </span>
              <Activity className="w-3.5 h-3.5 text-[#FF1E7A]" />
              <span>Better Care • Smarter Management • Healthier Tomorrow</span>
            </div>

            {/* Bold Editorial Headline (Navy + Electric Hot Pink) */}
            <div className="space-y-1">
              <h1 className="text-4xl xl:text-[52px] font-black tracking-tight leading-[1.09] text-[#0A1B3F] dark:text-white">
                Connected Care.
                <br />
                <span className="bg-gradient-to-r from-[#FF1E7A] via-[#FF3D8F] to-[#D80D62] bg-clip-text text-transparent">
                  Intelligent Healthcare.
                </span>
                <br />
                Better Patient Outcomes.
              </h1>
            </div>

            {/* Subtitle */}
            <p className="text-[#0A1B3F]/75 dark:text-white/75 text-sm max-w-xl leading-relaxed font-medium">
              Unified healthcare information system seamlessly synchronizing patient triage,
              physician consultations, inpatient wards, laboratory pathology, pharmacy dispensing,
              and medical imaging.
            </p>

            {/* 4 Interactive 3D TILT FEATURE CARDS */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 max-w-xl">
              {heroFeatures.map((feat) => {
                const Icon = feat.icon
                const isPink = feat.accent === 'pink'
                return (
                  <TiltCard
                    key={feat.title}
                    maxTilt={12}
                    glareOpacity={0.28}
                    isDark={isDarkMode}
                    className={`rounded-2xl p-3.5 border cursor-default ${
                      isDarkMode
                        ? 'bg-[#0A1B3F]/90 border-white/15 shadow-lg shadow-black/30'
                        : 'bg-white/95 border-[#0A1B3F]/10 shadow-[0_10px_30px_rgba(10,27,63,0.08)]'
                    }`}
                  >
                    <div
                      style={{ transform: 'translateZ(20px)' }}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2.5 shadow-md ${
                        isPink
                          ? 'bg-gradient-to-br from-[#FF1E7A] to-[#D80D62] text-white shadow-[#FF1E7A]/30'
                          : 'bg-gradient-to-br from-[#0A1B3F] to-[#1A356E] text-white shadow-[#0A1B3F]/30 ring-1 ring-white/15'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-black text-[#0A1B3F] dark:text-white leading-tight">
                      {feat.title}
                    </div>
                    <div className="text-[10.5px] font-semibold mt-0.5 text-[#0A1B3F]/60 dark:text-white/60 leading-tight">
                      {feat.subtitle}
                    </div>
                  </TiltCard>
                )
              })}
            </div>

            {/* Animated Hot-Pink ECG Pulse + Live System Telemetry Pills */}
            <div className="pt-2 flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-3">
                <svg className="w-14 h-6 shrink-0 text-[#FF1E7A]" viewBox="0 0 70 22" fill="none">
                  <path
                    d="M0 11 H20 L24 2 L29 20 L34 6 L39 14 L43 11 H70"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="naafic-ecg-anim"
                  />
                </svg>
                <span className="text-sm font-extrabold tracking-tight text-[#0A1B3F] dark:text-white">
                  Together for a <span className="text-[#FF1E7A]">Healthier Community</span>
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-bold">
                <span className="px-2.5 py-1 rounded-full bg-[#0A1B3F]/10 dark:bg-white/10 text-[#0A1B3F] dark:text-white/90 border border-[#0A1B3F]/10 dark:border-white/10">
                  99.98% Uptime
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#FF1E7A]/10 text-[#D80D62] dark:text-[#FF5CA1] border border-[#FF1E7A]/25">
                  256-Bit Encrypted
                </span>
              </div>
            </div>
          </div>

          {/* ── RIGHT SIDE: 3D TILT FLOATING LOGIN CARD ── */}
          <div className="w-full max-w-[440px] shrink-0 my-auto animate-fade-in">
            <TiltCard
              maxTilt={4.5}
              glareOpacity={0.18}
              disabled={isInputFocused}
              isDark={isDarkMode}
              style={{
                background: isDarkMode
                  ? 'linear-gradient(160deg, rgba(10, 27, 63, 0.96) 0%, rgba(6, 17, 43, 0.97) 100%)'
                  : 'linear-gradient(160deg, rgba(255, 255, 255, 0.96) 0%, rgba(242, 246, 253, 0.95) 100%)',
                backdropFilter: 'blur(22px)',
                WebkitBackdropFilter: 'blur(22px)',
                border: isDarkMode
                  ? '1.5px solid rgba(255, 255, 255, 0.14)'
                  : '1.5px solid rgba(10, 27, 63, 0.14)',
                boxShadow: isDarkMode
                  ? '0 30px 80px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255, 30, 122, 0.12)'
                  : '0 28px 75px rgba(10, 27, 63, 0.24), 0 6px 20px rgba(255, 30, 122, 0.08)'
              }}
              className={`rounded-[30px] transition-shadow duration-300 ${
                isDarkMode ? 'text-white' : 'text-[#0A1B3F]'
              }`}
            >
              {/* Top Electric Hot-Pink -> Navy Signature Bar */}
              <div className="h-1.5 w-full bg-gradient-to-r from-[#0A1B3F] via-[#FF1E7A] to-[#FF4D97]" />

              <div className="p-6 sm:p-8 space-y-5">
                {/* Brand Emblem & Welcome Title */}
                <div className="flex flex-col items-center">
                  <div
                    className={`w-full max-w-[270px] px-5 py-3.5 rounded-2xl flex items-center justify-center transition-all duration-200 ${
                      isDarkMode
                        ? 'bg-white shadow-lg shadow-black/40 ring-2 ring-[#FF1E7A]/35'
                        : 'bg-white border border-[#0A1B3F]/10 shadow-[0_6px_20px_rgba(10,27,63,0.07)]'
                    }`}
                  >
                    <img
                      src="/naafic-logo.png"
                      alt="NAAFIC Hospital Logo"
                      className="h-10 sm:h-11 w-auto max-w-[85%] object-contain"
                    />
                  </div>

                  <div className="pt-5 text-center space-y-1">
                    <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest mb-1.5 ${
                      isDarkMode
                        ? 'bg-[#FF1E7A]/15 text-[#FF5CA1] border border-[#FF1E7A]/30'
                        : 'bg-[#FFF0F6] text-[#D80D62] border border-[#FF1E7A]/25'
                    }`}>
                      <Fingerprint className="w-3 h-3" />
                      <span>Secure Staff Portal</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0A1B3F] dark:text-white">
                      Welcome Back
                    </h2>
                    <p className="text-xs text-[#0A1B3F]/70 dark:text-white/70 font-medium">
                      Sign in to your clinical account
                    </p>
                  </div>
                </div>

                {/* Error Message Banner */}
                {errorMessage && (
                  <div
                    role="alert"
                    className={`p-3 rounded-xl text-xs font-semibold flex items-start gap-2.5 shadow-xs animate-shake ${
                      isDarkMode
                        ? 'bg-[#FF1E7A]/15 border border-[#FF1E7A]/50 text-[#FFD6E8]'
                        : 'bg-[#FFF0F6] border border-[#FF1E7A]/35 text-[#B50B52]'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 text-[#FF1E7A] shrink-0 mt-0.5" />
                    <span className="leading-relaxed break-words">{errorMessage}</span>
                  </div>
                )}

                {/* Login Form */}
                <form onSubmit={handleLogin} className="space-y-4">
                  {/* Email Address Field */}
                  <div className="space-y-1.5 text-left group/field">
                    <label
                      htmlFor="login-email-input"
                      className="block text-xs font-extrabold tracking-wide text-[#0A1B3F] dark:text-white/90"
                    >
                      Email Address
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#0A1B3F]/45 dark:text-white/45 group-focus-within/field:text-[#FF1E7A] transition-colors">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        ref={emailInputRef}
                        id="login-email-input"
                        type="email"
                        value={email}
                        onFocus={() => setIsInputFocused(true)}
                        onBlur={() => setIsInputFocused(false)}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@hms.com"
                        required
                        autoComplete="email"
                        className="w-full text-xs sm:text-sm font-semibold rounded-xl pl-10 pr-4 py-3 outline-none transition-all placeholder:text-slate-400"
                      />
                    </div>
                  </div>

                  {/* Password Field */}
                  <div className="space-y-1.5 text-left group/field">
                    <label
                      htmlFor="login-password-input"
                      className="block text-xs font-extrabold tracking-wide text-[#0A1B3F] dark:text-white/90"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#0A1B3F]/45 dark:text-white/45 group-focus-within/field:text-[#FF1E7A] transition-colors">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        id="login-password-input"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onFocus={() => setIsInputFocused(true)}
                        onBlur={() => setIsInputFocused(false)}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        required
                        autoComplete="current-password"
                        className="w-full text-xs sm:text-sm font-semibold rounded-xl pl-10 pr-11 py-3 outline-none transition-all placeholder:text-slate-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#0A1B3F]/45 dark:text-white/50 hover:text-[#FF1E7A] transition-colors cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Remember Me & Forgot Password */}
                  <div className="flex items-center justify-between text-xs font-semibold pt-0.5">
                    <label className="flex items-center gap-2 cursor-pointer text-[#0A1B3F]/80 dark:text-white/80">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-[#0A1B3F]/30 cursor-pointer accent-[#FF1E7A]"
                      />
                      <span>Remember me</span>
                    </label>

                    <button
                      type="button"
                      onClick={handleOpenForgotPassword}
                      className="font-extrabold text-[#FF1E7A] hover:text-[#D80D62] dark:text-[#FF4D97] dark:hover:text-[#FF85B8] hover:underline cursor-pointer transition-colors"
                    >
                      Forgot password?
                    </button>
                  </div>

                  {/* SIGNATURE MAGNETIC SIGN IN BUTTON (Electric Hot Pink + Navy Glow) */}
                  <div className="pt-2">
                    <MagneticButton
                      type="submit"
                      disabled={loading}
                      strength={0.26}
                      innerStrength={0.45}
                      className="w-full min-h-[50px] py-3.5 rounded-xl text-white font-black text-sm tracking-wide bg-gradient-to-r from-[#0A1B3F] via-[#D80D62] to-[#FF1E7A] hover:brightness-110 active:scale-[0.98] shadow-[0_12px_30px_rgba(255,30,122,0.35)] hover:shadow-[0_16px_40px_rgba(255,30,122,0.5)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {loading ? (
                        <>
                          <svg className="w-4 h-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path
                              className="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            />
                          </svg>
                          <span>Signing in...</span>
                        </>
                      ) : (
                        <>
                          <LogIn className="w-4 h-4 transition-transform group-hover/mag:translate-x-0.5" />
                          <span>Sign In to Workstation</span>
                          <ArrowRight className="w-4 h-4 transition-transform group-hover/mag:translate-x-1" />
                        </>
                      )}
                    </MagneticButton>
                  </div>
                </form>

                {/* Card Footer */}
                <div className="pt-3 border-t border-[#0A1B3F]/10 dark:border-white/10 text-center space-y-0.5">
                  <p className="text-[10.5px] font-semibold text-[#0A1B3F]/60 dark:text-white/60">
                    © 2026 NAAFIC Hospital. All rights reserved.
                  </p>
                  <p className="text-[9.5px] font-extrabold tracking-widest uppercase text-[#FF1E7A]/80 dark:text-[#FF5CA1]/80">
                    Safe • Reliable • Professional
                  </p>
                </div>
              </div>
            </TiltCard>
          </div>
        </main>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          3. BELOW-THE-FOLD CLINICAL SUITE (Showcases Sticky Nav & 3D Tilt Cards)
      ────────────────────────────────────────────────────────────── */}
      <section
        id="login-capabilities"
        className={`relative z-20 w-full shrink-0 py-14 sm:py-16 border-t transition-colors ${
          isDarkMode
            ? 'bg-[#07132D] border-white/10'
            : 'bg-[#F8FAFE] border-[#0A1B3F]/10'
        }`}
      >
        <div className="max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-[#FF1E7A]/15 text-[#FF1E7A]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Unified Clinical Suite</span>
              </span>
              <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0A1B3F] dark:text-white">
                Built for Every Department at{' '}
                <span className="text-[#FF1E7A]">NAAFIC Hospital</span>
              </h3>
            </div>
            <p className="text-xs sm:text-sm max-w-md text-[#0A1B3F]/65 dark:text-white/65 font-medium">
              One synchronized platform connecting reception, clinicians, laboratory scientists,
              pharmacists, and hospital leadership.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {clinicalModules.map((mod) => {
              const Icon = mod.icon
              return (
                <TiltCard
                  key={mod.title}
                  maxTilt={10}
                  glareOpacity={0.24}
                  isDark={isDarkMode}
                  className={`rounded-2xl p-5 border ${
                    isDarkMode
                      ? 'bg-[#0A1B3F]/90 border-white/15 shadow-xl shadow-black/30'
                      : 'bg-white border-[#0A1B3F]/10 shadow-[0_12px_32px_rgba(10,27,63,0.06)]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-11 h-11 rounded-2xl bg-[#0A1B3F] dark:bg-white/10 text-white flex items-center justify-center shadow-md shadow-[#0A1B3F]/20 ring-1 ring-[#FF1E7A]/30">
                      <Icon className="w-5 h-5 text-[#FF3D8F]" />
                    </div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#FF1E7A]/10 text-[#FF1E7A]">
                      {mod.tag}
                    </span>
                  </div>
                  <h4 className="text-base font-black text-[#0A1B3F] dark:text-white mb-1.5">
                    {mod.title}
                  </h4>
                  <p className="text-xs leading-relaxed text-[#0A1B3F]/65 dark:text-white/65 font-medium">
                    {mod.desc}
                  </p>
                </TiltCard>
              )
            })}
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          4. NAVY SECURITY & COMPLIANCE STRIP + MAGNETIC BACK-TO-LOGIN CTA
      ────────────────────────────────────────────────────────────── */}
      <section
        id="login-security"
        className="relative z-20 w-full shrink-0 py-14 sm:py-16 bg-gradient-to-br from-[#06112B] via-[#0A1B3F] to-[#112656] text-white overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 w-96 h-96 rounded-full bg-[#FF1E7A]/20 blur-3xl"
        />
        <div className="relative max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[#FF4D97]">
              <Server className="w-4 h-4" />
              <span>Enterprise Clinical Security</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Role-Based Access Control, Encrypted Sessions &amp; Full Audit Trails
            </h3>
            <p className="text-xs sm:text-sm text-white/70 font-medium">
              Every workstation login is protected with signed JWT tokens, automated session
              monitoring, and instant OTP password recovery.
            </p>
          </div>

          <MagneticButton
            type="button"
            strength={0.3}
            onClick={() => scrollToSection('signin')}
            className="px-6 py-3.5 rounded-full bg-gradient-to-r from-[#FF1E7A] to-[#FF3D8F] text-white font-black text-xs sm:text-sm shadow-[0_10px_30px_rgba(255,30,122,0.45)] cursor-pointer shrink-0"
          >
            <ChevronUp className="w-4 h-4" />
            <span>Return to Sign In</span>
          </MagneticButton>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          5. BOTTOM STATUS BAR
      ────────────────────────────────────────────────────────────── */}
      <footer className="relative z-20 w-full px-4 sm:px-8 lg:px-12 py-3 backdrop-blur-md border-t border-[#0A1B3F]/10 dark:border-white/10 bg-white dark:bg-[#050E24] text-[#0A1B3F]/75 dark:text-white/80 flex flex-wrap items-center justify-between gap-2 text-xs font-medium shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF1E7A] opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#FF1E7A]" />
          </span>
          <span className="font-extrabold text-[#0A1B3F] dark:text-white">System Online</span>
          <span className="text-[#0A1B3F]/30 dark:text-white/30">|</span>
          <span className="font-mono text-[11px] text-[#0A1B3F]/60 dark:text-white/60">
            v1.0.1 • Auto-Sync Active
          </span>
        </div>

        <div className="text-right text-[11px] font-bold hidden sm:block text-[#0A1B3F]/65 dark:text-white/65">
          Health Information • <span className="text-[#FF1E7A]">Better Decisions</span> • Improved Lives
        </div>
      </footer>

      {/* ─────────────────────────────────────────────────────────────
          6. INTERACTIVE FORGOT PASSWORD MODAL (Navy • White • Hot Pink)
      ────────────────────────────────────────────────────────────── */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050E24]/75 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-[440px] bg-white dark:bg-[#0A1B3F] rounded-[28px] p-6 sm:p-8 shadow-2xl border border-[#0A1B3F]/15 dark:border-white/15 text-[#0A1B3F] dark:text-white space-y-5 animate-scale-up overflow-hidden">
            {/* Top Hot-Pink Gradient Accent */}
            <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-[#0A1B3F] via-[#FF1E7A] to-[#FF4D97]" />

            {/* Close Button */}
            <button
              type="button"
              onClick={() => setShowForgotModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#0A1B3F]/10 dark:bg-white/10 text-[#0A1B3F]/70 dark:text-white/70 hover:bg-[#FF1E7A] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Modal Header */}
            <div className="flex items-center gap-3 pt-1">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#0A1B3F] to-[#FF1E7A] text-white flex items-center justify-center shadow-md shadow-[#FF1E7A]/25 shrink-0">
                <KeyRound className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-black text-[#0A1B3F] dark:text-white tracking-tight">
                  {forgotStep === 'EMAIL' && 'Reset Your Password'}
                  {forgotStep === 'OTP' && 'Enter Verification Code'}
                  {forgotStep === 'NEW_PASSWORD' && 'Create New Password'}
                  {forgotStep === 'SUCCESS' && 'Password Updated!'}
                </h3>
                <p className="text-xs text-[#0A1B3F]/60 dark:text-white/60 font-medium">
                  {forgotStep === 'EMAIL' && 'We will send a 6-digit code to your registered email.'}
                  {forgotStep === 'OTP' && `Check inbox for ${forgotEmail}`}
                  {forgotStep === 'NEW_PASSWORD' && 'Enter a secure new password.'}
                  {forgotStep === 'SUCCESS' && 'You can now sign in with your new password.'}
                </p>
              </div>
            </div>

            {/* Error Message */}
            {forgotError && (
              <div className="p-3 rounded-xl bg-[#FFF0F6] dark:bg-[#FF1E7A]/15 border border-[#FF1E7A]/35 text-[#B50B52] dark:text-[#FFD6E8] text-xs font-semibold flex items-start gap-2 animate-shake">
                <AlertCircle className="w-4 h-4 text-[#FF1E7A] shrink-0 mt-0.5" />
                <span className="break-words">{forgotError}</span>
              </div>
            )}

            {/* Success Notification Message */}
            {forgotSuccessMsg && (
              <div className="p-3 rounded-xl bg-[#0A1B3F]/5 dark:bg-white/10 border border-[#0A1B3F]/15 dark:border-white/15 text-[#0A1B3F] dark:text-white text-xs font-semibold flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#FF1E7A] shrink-0 mt-0.5" />
                <span className="break-words">{forgotSuccessMsg}</span>
              </div>
            )}

            {/* ── STEP 1: REQUEST EMAIL ─────────────────────────────── */}
            {forgotStep === 'EMAIL' && (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div className="space-y-1.5 text-left">
                  <label className="block text-xs font-extrabold text-[#0A1B3F] dark:text-white/90">
                    Registered Email Address
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#0A1B3F]/45 dark:text-white/45">
                      <Mail className="w-4 h-4" />
                    </div>
                    <input
                      type="email"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="e.g. doctor.ahmed@naafic.com"
                      required
                      autoFocus
                      className="w-full text-sm font-semibold rounded-xl pl-10 pr-4 py-3 outline-none transition-all placeholder:text-slate-400"
                    />
                  </div>
                  <p className="text-[11px] text-[#0A1B3F]/60 dark:text-white/60">
                    Enter the email associated with your hospital staff account.
                  </p>
                </div>

                <MagneticButton
                  type="submit"
                  disabled={forgotLoading}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#0A1B3F] via-[#D80D62] to-[#FF1E7A] hover:brightness-110 text-white font-black text-sm shadow-lg shadow-[#FF1E7A]/30 cursor-pointer disabled:opacity-60"
                >
                  {forgotLoading ? (
                    <span>Sending 6-digit code...</span>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send Verification Code</span>
                    </>
                  )}
                </MagneticButton>
              </form>
            )}

            {/* ── STEP 2: ENTER 6-DIGIT OTP CODE ───────────────────── */}
            {forgotStep === 'OTP' && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="space-y-2 text-center">
                  <label className="block text-xs font-extrabold text-[#0A1B3F] dark:text-white/90">
                    6-Digit Verification Code
                  </label>

                  <div className="flex items-center justify-center gap-2" onPaste={handleOtpPaste}>
                    {otpDigits.map((digit, i) => (
                      <input
                        key={i}
                        ref={(el) => {
                          otpInputRefs.current[i] = el
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpChange(i, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(i, e)}
                        className="w-11 h-13 sm:w-12 sm:h-14 text-center text-xl sm:text-2xl font-black rounded-xl outline-none transition-all"
                      />
                    ))}
                  </div>

                  <p className="text-[11px] text-[#0A1B3F]/60 dark:text-white/60 mt-2">
                    Code expires in 10 minutes.
                  </p>
                </div>

                <MagneticButton
                  type="submit"
                  disabled={forgotLoading || otpDigits.join('').length !== 6}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#0A1B3F] via-[#D80D62] to-[#FF1E7A] hover:brightness-110 text-white font-black text-sm shadow-lg shadow-[#FF1E7A]/30 cursor-pointer disabled:opacity-60"
                >
                  {forgotLoading ? (
                    <span>Verifying code...</span>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Verify Code &amp; Continue</span>
                    </>
                  )}
                </MagneticButton>

                <div className="text-center pt-1 text-xs">
                  {countdown > 0 ? (
                    <span className="text-[#0A1B3F]/50 dark:text-white/50">
                      Resend code in <strong className="text-[#FF1E7A]">{countdown}s</strong>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={forgotLoading}
                      className="text-[#FF1E7A] hover:underline font-extrabold cursor-pointer"
                    >
                      Didn&apos;t get code? Click to resend
                    </button>
                  )}
                </div>
              </form>
            )}

            {/* ── STEP 3: SET NEW PASSWORD ──────────────────────────── */}
            {forgotStep === 'NEW_PASSWORD' && (
              <form onSubmit={handleResetPassword} className="space-y-4 text-left">
                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-[#0A1B3F] dark:text-white/90">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      required
                      className="w-full text-sm font-semibold rounded-xl pl-4 pr-12 py-3 outline-none transition-all placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#0A1B3F]/45 dark:text-white/50 hover:text-[#FF1E7A] cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-[#0A1B3F] dark:text-white/90">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      required
                      className="w-full text-sm font-semibold rounded-xl pl-4 pr-12 py-3 outline-none transition-all placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#0A1B3F]/45 dark:text-white/50 hover:text-[#FF1E7A] cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1 text-[11px] font-bold bg-[#F8FAFE] dark:bg-[#050E24]/70 p-3 rounded-xl border border-[#0A1B3F]/10 dark:border-white/10">
                  <div
                    className={`flex items-center gap-1.5 ${
                      newPassword.length >= 6 ? 'text-[#FF1E7A]' : 'text-[#0A1B3F]/40 dark:text-white/40'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>At least 6 characters</span>
                  </div>
                  <div
                    className={`flex items-center gap-1.5 ${
                      confirmPassword && newPassword === confirmPassword
                        ? 'text-[#FF1E7A]'
                        : 'text-[#0A1B3F]/40 dark:text-white/40'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Passwords match perfectly</span>
                  </div>
                </div>

                <MagneticButton
                  type="submit"
                  disabled={forgotLoading || newPassword.length < 6 || newPassword !== confirmPassword}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#0A1B3F] via-[#D80D62] to-[#FF1E7A] hover:brightness-110 text-white font-black text-sm shadow-lg shadow-[#FF1E7A]/30 cursor-pointer disabled:opacity-50"
                >
                  {forgotLoading ? (
                    <span>Saving new password...</span>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Update Password &amp; Sign In</span>
                    </>
                  )}
                </MagneticButton>
              </form>
            )}

            {/* ── STEP 4: SUCCESS CONFIRMATION ──────────────────────── */}
            {forgotStep === 'SUCCESS' && (
              <div className="space-y-4 text-center py-2">
                <div className="w-16 h-16 rounded-full bg-[#FF1E7A]/12 text-[#FF1E7A] flex items-center justify-center mx-auto ring-4 ring-[#FF1E7A]/20">
                  <CheckCircle2 className="w-9 h-9 text-[#FF1E7A]" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-lg font-black text-[#0A1B3F] dark:text-white">
                    Password Changed Successfully!
                  </h4>
                  <p className="text-xs text-[#0A1B3F]/65 dark:text-white/65">
                    Your password has been updated. You can now log into your workstation.
                  </p>
                </div>
                <MagneticButton
                  type="button"
                  onClick={() => {
                    setShowForgotModal(false)
                    executeAuth(email, password)
                  }}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#0A1B3F] via-[#D80D62] to-[#FF1E7A] hover:brightness-110 text-white font-black text-sm shadow-lg shadow-[#FF1E7A]/30 cursor-pointer"
                >
                  <span>Proceed to Workstation</span>
                  <ArrowRight className="w-4 h-4" />
                </MagneticButton>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
