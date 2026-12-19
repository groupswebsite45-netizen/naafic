'use client'

import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react'
import { usePathname } from 'next/navigation'
import { ArrowUp, Command, Search, CornerDownLeft, ChevronDown, Sparkles, X } from 'lucide-react'

const PORTAL_PREFIXES = [
  '/reception',
  '/doctor',
  '/pharmacy',
  '/lab',
  '/admin',
  '/nurse',
  '/radiology',
  '/inpatients',
  '/outpatients',
  '/patients',
  '/xray',
]

function detectPortal(pathname: string | null): string | null {
  if (!pathname) return null
  for (const prefix of PORTAL_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) {
      return prefix.slice(1)
    }
  }
  return null
}

interface ComboboxCommand {
  id: string
  label: string
  group: string
  element?: HTMLElement
  action?: () => void
}

interface IndicatorRect {
  top: number
  left: number
  height: number
  visible: boolean
}

/**
 * PortalMotionProvider — Deep 20-Principle UI Engineering & Motion Engine
 * Active across ALL 7 Portals (Admin, Reception, Doctor, Nurse, Lab, Radiology, Pharmacy):
 * - Origin-Aware Animation: Tracks click coordinates into CSS --hms-origin-x / --hms-origin-y
 * - Shared Element Transition: Interruptible spring-gliding sidebar indicator pill
 * - Optimistic Update: Instant 0ms tactile pulse feedback on button interactions
 * - Accessible Command Combobox (Alt+K / Quick Jump): WAI-ARIA combobox to jump any tab
 * - Progressive Disclosure: Collapsible keyboard shortcuts & tips inside the combobox
 * - Safe Area + Touch Target + Doherty Progress Bar + Scroll-to-Top
 */
export default function PortalMotionProvider() {
  const pathname = usePathname()
  const portal = detectPortal(pathname)

  const [progress, setProgress] = useState(0)
  const [barVisible, setBarVisible] = useState(false)
  const [showScrollTop, setShowScrollTop] = useState(false)

  // Shared-element sliding sidebar indicator state
  const [navIndicator, setNavIndicator] = useState<IndicatorRect>({
    top: 0,
    left: 0,
    height: 0,
    visible: false,
  })

  // Accessible Command Combobox state
  const [comboOpen, setComboOpen] = useState(false)
  const [comboQuery, setComboQuery] = useState('')
  const [comboIndex, setComboIndex] = useState(0)
  const [commands, setCommands] = useState<ComboboxCommand[]>([])

  const scrollTargetRef = useRef<HTMLElement | Window | null>(null)
  const timerIdsRef = useRef<number[]>([])
  const comboInputRef = useRef<HTMLInputElement>(null)

  const clearTimers = () => {
    timerIdsRef.current.forEach((id) => window.clearTimeout(id))
    timerIdsRef.current = []
  }

  const triggerProgressBar = useCallback(() => {
    clearTimers()
    setBarVisible(true)
    setProgress(32)
    timerIdsRef.current.push(
      window.setTimeout(() => setProgress(82), 65),
      window.setTimeout(() => setProgress(100), 210),
      window.setTimeout(() => {
        setBarVisible(false)
        setProgress(0)
      }, 390)
    )
  }, [])

  // Measure active sidebar nav item for Shared-Element Sliding Indicator
  const syncSidebarIndicator = useCallback((clickedEl?: HTMLElement | null) => {
    if (typeof document === 'undefined') return
    const aside = document.querySelector('aside')
    if (!aside) {
      setNavIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev))
      return
    }

    let activeEl: HTMLElement | null = clickedEl || null
    if (!activeEl) {
      const candidates = Array.from(aside.querySelectorAll<HTMLElement>('a, button'))
      activeEl =
        candidates.find((el) => {
          const cls = el.className || ''
          const text = (el.textContent || '').trim().toLowerCase()
          if (!text || text.includes('sign out') || text.includes('log out') || text.includes('collapse')) {
            return false
          }
          return (
            el.getAttribute('aria-current') === 'page' ||
            cls.includes('from-[#F50078]') ||
            cls.includes('bg-[#F50078]') ||
            cls.includes('bg-pink-') ||
            cls.includes('bg-emerald-600') ||
            cls.includes('bg-gradient-to-r')
          )
        }) || null
    }

    if (!activeEl) {
      setNavIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev))
      return
    }

    const rect = activeEl.getBoundingClientRect()
    const asideRect = aside.getBoundingClientRect()
    // Ensure item is visible inside the sidebar viewport
    if (
      rect.height < 16 ||
      rect.width < 16 ||
      rect.bottom < asideRect.top ||
      rect.top > asideRect.bottom ||
      asideRect.width < 40
    ) {
      setNavIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev))
      return
    }

    setNavIndicator({
      top: rect.top + 6,
      left: Math.max(asideRect.left + 3, 3),
      height: Math.max(rect.height - 12, 18),
      visible: true,
    })
  }, [])

  // Discover live commands from current portal's <aside> navigation
  const collectPortalCommands = useCallback((): ComboboxCommand[] => {
    const list: ComboboxCommand[] = []
    const seen = new Set<string>()
    const aside = document.querySelector('aside')
    if (aside) {
      const navItems = Array.from(aside.querySelectorAll<HTMLElement>('a, button'))
      navItems.forEach((el, idx) => {
        const raw = (el.textContent || '').replace(/\s+/g, ' ').trim()
        // Strip trailing badge counts like "3" or "12"
        const label = raw.replace(/\s+\d+$/, '').trim()
        if (!label || label.length < 2 || label.length > 42) return
        const lower = label.toLowerCase()
        if (lower.includes('collapse') || lower === 'en' || lower === 'so' || lower === 'en so') return
        if (seen.has(lower)) return
        seen.add(lower)
        list.push({
          id: `nav-${idx}`,
          label,
          group: 'Portal Navigation',
          element: el,
        })
      })
    }

    list.push({
      id: 'act-search',
      label: 'Focus Portal Search Bar (/)',
      group: 'Quick Actions',
      action: () => {
        const searchInput = document.querySelector<HTMLInputElement>(
          'header input[type="search"], header input[placeholder*="Search" i], main input[placeholder*="Search" i]'
        )
        if (searchInput) {
          searchInput.focus()
          searchInput.select()
        }
      },
    })

    list.push({
      id: 'act-top',
      label: 'Scroll to Top of Workspace',
      group: 'Quick Actions',
      action: () => {
        const mainEl = document.querySelector('main') as HTMLElement | null
        if (mainEl && mainEl.scrollTop > 0) {
          mainEl.scrollTo({ top: 0, behavior: 'smooth' })
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }
      },
    })

    return list
  }, [])

  const openCombobox = useCallback(() => {
    setCommands(collectPortalCommands())
    setComboQuery('')
    setComboIndex(0)
    setComboOpen(true)
    window.setTimeout(() => comboInputRef.current?.focus(), 30)
  }, [collectPortalCommands])

  // 1. Toggle body.hms-portal-active, pose-to-pose entrance, and shared-element indicator on route change
  useEffect(() => {
    if (typeof document === 'undefined') return

    if (!portal) {
      document.body.classList.remove('hms-portal-active')
      delete document.body.dataset.portal
      setShowScrollTop(false)
      setComboOpen(false)
      setNavIndicator((prev) => ({ ...prev, visible: false }))
      return
    }

    document.body.classList.add('hms-portal-active')
    document.body.dataset.portal = portal
    triggerProgressBar()

    const mainEl = document.querySelector('main')
    if (mainEl) {
      mainEl.classList.remove('hms-view-enter')
      void (mainEl as HTMLElement).offsetWidth
      mainEl.classList.add('hms-view-enter')
    }

    const syncTid = window.setTimeout(() => syncSidebarIndicator(), 140)
    return () => {
      window.clearTimeout(syncTid)
      clearTimers()
    }
  }, [pathname, portal, triggerProgressBar, syncSidebarIndicator])

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.classList.remove('hms-portal-active')
        delete document.body.dataset.portal
      }
      clearTimers()
    }
  }, [])

  // 2. Origin-Aware Pointer Tracking + Optimistic Update Pulse + Shared-Element Tab Sync + Keyboard Shortcuts
  useEffect(() => {
    if (!portal) return

    const handlePointerDown = (e: PointerEvent) => {
      // Origin-aware animation coordinates
      const vw = Math.max(window.innerWidth, 1)
      const vh = Math.max(window.innerHeight, 1)
      const ox = Math.min(Math.max((e.clientX / vw) * 100, 12), 88)
      const oy = Math.min(Math.max((e.clientY / vh) * 100, 12), 88)
      document.documentElement.style.setProperty('--hms-origin-x', `${ox.toFixed(1)}%`)
      document.documentElement.style.setProperty('--hms-origin-y', `${oy.toFixed(1)}%`)
    }

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (!target) return

      // Optimistic 0ms feedback pulse on interactive buttons inside workspace
      const btn = target.closest('main button:not(:disabled), [role="dialog"] button:not(:disabled)') as HTMLElement | null
      if (btn) {
        btn.classList.remove('hms-optimistic-pulse')
        void btn.offsetWidth
        btn.classList.add('hms-optimistic-pulse')
      }

      // Sidebar tab switch -> instant progress bar + shared-element indicator glide + pose entrance
      const navBtn = target.closest('aside button, aside a') as HTMLElement | null
      if (navBtn) {
        triggerProgressBar()
        syncSidebarIndicator(navBtn)
        window.setTimeout(() => syncSidebarIndicator(), 160)
        const mainEl = document.querySelector('main')
        if (mainEl) {
          mainEl.classList.remove('hms-view-enter')
          void (mainEl as HTMLElement).offsetWidth
          mainEl.classList.add('hms-view-enter')
        }
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      // Alt+K opens the 7-Portal Quick Command Combobox (never conflicts with Doctor's Ctrl+K)
      if (e.altKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault()
        if (comboOpen) {
          setComboOpen(false)
        } else {
          openCombobox()
        }
        return
      }

      if (e.key === 'Escape' && comboOpen) {
        e.preventDefault()
        setComboOpen(false)
        return
      }

      // Press '/' outside inputs to focus portal search bar
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      const active = document.activeElement as HTMLElement | null
      const tag = active?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || active?.isContentEditable) {
        return
      }
      const searchInput = document.querySelector<HTMLInputElement>(
        'header input[type="search"], header input[placeholder*="Search" i], main input[placeholder*="Search" i]'
      )
      if (searchInput) {
        e.preventDefault()
        searchInput.focus()
        searchInput.select()
      }
    }

    const handleResizeOrScroll = () => syncSidebarIndicator()

    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('click', handleClick, true)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleResizeOrScroll, { passive: true })

    const asideEl = document.querySelector('aside')
    if (asideEl) asideEl.addEventListener('scroll', handleResizeOrScroll, { passive: true })

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true)
      document.removeEventListener('click', handleClick, true)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleResizeOrScroll)
      if (asideEl) asideEl.removeEventListener('scroll', handleResizeOrScroll)
    }
  }, [portal, comboOpen, openCombobox, triggerProgressBar, syncSidebarIndicator])

  // 3. Smart Scroll-to-Top detector on <main> or window
  useEffect(() => {
    if (!portal) return

    const attachScroll = () => {
      const mainEl = document.querySelector('main') as HTMLElement | null
      const checkScroll = () => {
        const mainTop = mainEl ? mainEl.scrollTop : 0
        const winTop = window.scrollY || document.documentElement.scrollTop || 0
        if (mainTop > 320) {
          scrollTargetRef.current = mainEl
          setShowScrollTop(true)
        } else if (winTop > 320) {
          scrollTargetRef.current = window
          setShowScrollTop(true)
        } else {
          setShowScrollTop(false)
        }
      }

      if (mainEl) mainEl.addEventListener('scroll', checkScroll, { passive: true })
      window.addEventListener('scroll', checkScroll, { passive: true })
      checkScroll()

      return () => {
        if (mainEl) mainEl.removeEventListener('scroll', checkScroll)
        window.removeEventListener('scroll', checkScroll)
      }
    }

    const cleanupRef = { fn: () => {} }
    const tid = window.setTimeout(() => {
      cleanupRef.fn = attachScroll()
    }, 150)

    return () => {
      window.clearTimeout(tid)
      cleanupRef.fn()
    }
  }, [pathname, portal])

  const filteredCommands = useMemo(() => {
    const q = comboQuery.trim().toLowerCase()
    if (!q) return commands
    return commands.filter(
      (cmd) => cmd.label.toLowerCase().includes(q) || cmd.group.toLowerCase().includes(q)
    )
  }, [commands, comboQuery])

  useEffect(() => {
    setComboIndex(0)
  }, [comboQuery])

  const executeCommand = (cmd: ComboboxCommand) => {
    setComboOpen(false)
    if (cmd.action) {
      cmd.action()
    } else if (cmd.element) {
      cmd.element.click()
      syncSidebarIndicator(cmd.element)
    }
  }

  const handleScrollToTop = () => {
    const target = scrollTargetRef.current
    if (target && target !== window && 'scrollTo' in target) {
      target.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  if (!portal) return null

  const portalLabel = portal.charAt(0).toUpperCase() + portal.slice(1)

  return (
    <>
      {/* Doherty Threshold OKLCH Top Progress Bar */}
      {barVisible && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 z-[9999] h-[3px] pointer-events-none bg-transparent"
        >
          <div
            className="h-full transition-all duration-200 ease-out"
            style={{
              width: `${progress}%`,
              background: 'linear-gradient(90deg, var(--hms-brand), #FF2A92, var(--hms-emerald))',
              boxShadow: '0 0 12px var(--hms-brand-soft)',
            }}
          />
        </div>
      )}

      {/* Shared-Element Sliding Active-Sidebar Indicator Pill */}
      {navIndicator.visible && (
        <div
          aria-hidden="true"
          className="hms-shared-nav-indicator hidden lg:block"
          style={{
            top: `${navIndicator.top}px`,
            left: `${navIndicator.left}px`,
            height: `${navIndicator.height}px`,
            opacity: navIndicator.visible ? 1 : 0,
          }}
        />
      )}

      {/* Safe-Area Aware Floating Controls: Quick Jump Combobox Trigger + Back-to-Top */}
      <div
        className="fixed z-40 flex items-center gap-2.5"
        style={{
          bottom: 'max(1.25rem, env(safe-area-inset-bottom))',
          right: 'max(1.25rem, env(safe-area-inset-right))',
        }}
      >
        <button
          type="button"
          onClick={openCombobox}
          aria-label={`Open ${portalLabel} Quick Jump Combobox (Alt+K)`}
          title={`Quick Jump (${portalLabel}) — Alt+K`}
          className="h-11 px-3.5 rounded-2xl bg-[#061B3A]/95 hover:bg-[#F50078] text-white text-xs font-bold shadow-[0_14px_30px_-8px_rgba(6,27,58,0.55)] border border-white/15 backdrop-blur-md flex items-center gap-2 cursor-pointer transition-all duration-200"
        >
          <Command className="w-4 h-4 text-[#FF2A92] group-hover:text-white" />
          <span className="hidden sm:inline tracking-tight">Quick Jump</span>
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-mono font-bold text-white/80">
            Alt+K
          </kbd>
        </button>

        {showScrollTop && (
          <button
            type="button"
            onClick={handleScrollToTop}
            aria-label="Scroll back to top"
            title="Back to top"
            className="hms-arc-pop w-11 h-11 rounded-2xl bg-[#061B3A] hover:bg-[#F50078] text-white shadow-[0_14px_30px_-8px_rgba(6,27,58,0.55)] border border-white/15 flex items-center justify-center cursor-pointer transition-colors duration-200"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* WAI-ARIA 7-Portal Quick Command Combobox (Origin-Aware + Progressive Disclosure) */}
      {comboOpen && (
        <div
          className="fixed inset-0 z-[9998] flex items-start justify-center bg-[#041229]/55 backdrop-blur-sm p-4 sm:pt-20"
          role="dialog"
          aria-modal="true"
          aria-label={`${portalLabel} Portal Quick Command Combobox`}
          onClick={() => setComboOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-[0_28px_70px_-15px_rgba(4,18,41,0.55)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Combobox Input Header */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 bg-slate-50/70">
              <Search className="w-5 h-5 text-[#F50078] shrink-0" />
              <input
                ref={comboInputRef}
                type="text"
                role="combobox"
                aria-expanded={true}
                aria-controls="hms-portal-combobox-listbox"
                aria-activedescendant={
                  filteredCommands[comboIndex] ? `hms-cmd-${filteredCommands[comboIndex].id}` : undefined
                }
                aria-autocomplete="list"
                value={comboQuery}
                onChange={(e) => setComboQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setComboIndex((prev) =>
                      filteredCommands.length ? (prev + 1) % filteredCommands.length : 0
                    )
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setComboIndex((prev) =>
                      filteredCommands.length
                        ? (prev - 1 + filteredCommands.length) % filteredCommands.length
                        : 0
                    )
                  } else if (e.key === 'Enter' && filteredCommands[comboIndex]) {
                    e.preventDefault()
                    executeCommand(filteredCommands[comboIndex])
                  }
                }}
                placeholder={`Jump anywhere in ${portalLabel} Portal...`}
                className="flex-1 bg-transparent !border-0 !shadow-none !ring-0 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setComboOpen(false)}
                aria-label="Close Quick Jump"
                className="w-8 h-8 rounded-xl bg-slate-200/70 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Combobox Listbox */}
            <div
              id="hms-portal-combobox-listbox"
              role="listbox"
              className="max-h-72 overflow-y-auto p-2 space-y-1 custom-scrollbar-light"
            >
              {filteredCommands.length === 0 ? (
                <div className="py-8 text-center text-xs font-semibold text-slate-500">
                  No matching tabs or actions in {portalLabel} Portal.
                </div>
              ) : (
                filteredCommands.map((cmd, idx) => {
                  const isActive = idx === comboIndex
                  return (
                    <button
                      key={cmd.id}
                      id={`hms-cmd-${cmd.id}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setComboIndex(idx)}
                      onClick={() => executeCommand(cmd)}
                      className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-all duration-150 ${
                        isActive
                          ? 'bg-[#FFF0F7] text-[#C80062] border border-[#F50078]/30 shadow-xs'
                          : 'bg-transparent text-slate-700 hover:bg-slate-50 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isActive ? 'bg-[#F50078]' : 'bg-slate-300'
                          }`}
                        />
                        <span className="text-xs sm:text-sm font-bold truncate">{cmd.label}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {cmd.group}
                        </span>
                        {isActive && <CornerDownLeft className="w-3.5 h-3.5 text-[#F50078]" />}
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            {/* Progressive Disclosure Footer */}
            <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/80">
              <details className="group text-xs text-slate-600">
                <summary className="flex items-center justify-between py-1 text-[11px] font-bold text-slate-500 hover:text-[#F50078] select-none">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#F50078]" />
                    Keyboard Shortcuts &amp; Navigation Tips
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <div className="pt-2 pb-1 grid grid-cols-2 gap-2 text-[11px] font-medium text-slate-500">
                  <div><kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px]">Alt+K</kbd> Open Quick Jump</div>
                  <div><kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px]">/</kbd> Focus Search Bar</div>
                  <div><kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px]">↑ / ↓</kbd> Navigate Options</div>
                  <div><kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px]">Esc</kbd> Close Dialog</div>
                </div>
              </details>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
