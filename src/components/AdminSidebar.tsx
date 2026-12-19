'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import { AdminMagneticButton } from '@/components/admin/AdminPremiumPrimitives'
import {
  LayoutDashboard,
  Bell,
  Users,
  Package,
  UserCheck,
  BedDouble,
  ClipboardList,
  Stethoscope,
  FlaskConical,
  Pill,
  ScanLine,
  FileText,
  CreditCard,
  Receipt,
  Settings,
  LogOut,
  ChevronRight,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  X
} from 'lucide-react'

const ADMIN_PREFETCH_ROUTES = [
  '/admin/dashboard',
  '/admin/notifications',
  '/admin/users',
  '/admin/inventory',
  '/admin/patients',
  '/admin/reception',
  '/admin/doctors',
  '/admin/laboratory',
  '/admin/pharmacy',
  '/admin/radiology',
  '/admin/reports',
  '/admin/payments',
  '/admin/expenses',
  '/admin/settings',
]

const prefetchedAdminRoutes = new Set<string>()

interface AdminSidebarProps {
  mobileOpen?: boolean
  onCloseMobile?: () => void
}

export function AdminSidebar({ mobileOpen = false, onCloseMobile }: AdminSidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const { logout } = useAuth()
  const { collapsed, toggleCollapsed } = useAdminSidebar()
  const isPatientsRoute =
    pathname.startsWith('/patients') ||
    pathname.startsWith('/admin/patients') ||
    pathname === '/outpatients' ||
    pathname === '/inpatients'
  const [patientsExpanded, setPatientsExpanded] = React.useState(isPatientsRoute)

  const prefetchRoute = React.useCallback((href: string) => {
    const clean = href.split('?')[0]
    if (prefetchedAdminRoutes.has(clean)) return
    prefetchedAdminRoutes.add(clean)
    try {
      router.prefetch(clean)
    } catch {}
  }, [router])

  // Gently pre-warm all Admin routes in the background once per session so every click opens < 1s
  React.useEffect(() => {
    let cancelled = false
    const timers: ReturnType<typeof setTimeout>[] = []
    const remaining = ADMIN_PREFETCH_ROUTES.filter(r => r !== pathname && !prefetchedAdminRoutes.has(r))
    remaining.forEach((route, idx) => {
      const t = setTimeout(() => {
        if (!cancelled && document.visibilityState === 'visible') {
          prefetchRoute(route)
        }
      }, 900 + idx * 280)
      timers.push(t)
    })
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
    }
  }, [pathname, prefetchRoute])

  // Close mobile drawer on Escape
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileOpen && onCloseMobile) {
        onCloseMobile()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileOpen, onCloseMobile])

  const isActive = (path: string) => {
    return pathname === path || pathname.startsWith(`${path}/`)
  }

  const handleNavClick = () => {
    if (onCloseMobile) {
      onCloseMobile()
    }
  }

  const navLinkClass = (active: boolean) =>
    `group relative w-full flex items-center ${
      collapsed ? 'lg:justify-center lg:px-2' : 'justify-between px-2.5'
    } py-2.5 rounded-2xl transition-all duration-200 text-[13.5px] font-semibold active:scale-[0.98] ${
      active
        ? 'bg-gradient-to-r from-[#F50078] via-[#FF1F8A] to-[#D10066] text-white font-bold border border-white/25 shadow-[0_10px_26px_rgba(245,0,120,0.38)]'
        : 'bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/5 hover:border-[#F50078]/40 hover:translate-x-0.5'
    }`

  const iconBoxClass = (active: boolean) =>
    `w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200 ${
      active
        ? 'bg-white/20 text-white shadow-inner'
        : 'bg-[#0B254D] text-white/75 border border-white/10 group-hover:bg-[#F50078]/20 group-hover:text-white group-hover:border-[#F50078]/40'
    }`

  const chevronClass = (active: boolean) =>
    `w-4 h-4 shrink-0 transition-transform duration-200 ${
      collapsed ? 'lg:hidden' : ''
    } ${active ? 'text-white' : 'text-white/40 group-hover:text-[#F50078] group-hover:translate-x-0.5'}`

  const labelClass = `tracking-wide truncate font-semibold ${collapsed ? 'lg:hidden' : ''}`

  const sectionHeaderClass = `px-3 text-[10.5px] font-extrabold uppercase tracking-[0.14em] mb-2 flex items-center gap-2 text-white/50 ${
    collapsed ? 'lg:hidden' : ''
  }`

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-[#041229]/70 backdrop-blur-sm z-40 lg:hidden transition-opacity duration-200 cursor-pointer"
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Admin Navigation"
        style={{
          background: 'linear-gradient(180deg, #061B3A 0%, #09234B 52%, #041229 100%)'
        }}
        className={`fixed lg:sticky top-0 left-0 z-50 lg:z-30 h-screen ${
          collapsed ? 'w-72 lg:w-[86px]' : 'w-72 lg:w-[278px] xl:w-[288px]'
        } max-w-[85vw] text-white border-r border-white/10 flex flex-col transition-all duration-300 ease-in-out shrink-0 shadow-[12px_0_40px_rgba(4,18,41,0.28)] overflow-hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Subtle Decorative Top Hot-Pink Ambient Glow inside Navy Sidebar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full blur-3xl opacity-25"
          style={{ background: 'radial-gradient(circle, #F50078 0%, transparent 70%)' }}
        />

        {/* Brand Logo Header + Desktop Collapse Toggle */}
        <div className="relative z-10 p-3.5 border-b border-white/10 bg-[#051530]/80 backdrop-blur-md shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div
              className={`flex items-center justify-center flex-1 rounded-2xl bg-white shadow-[0_6px_20px_rgba(0,0,0,0.28)] ring-1 ring-[#F50078]/30 transition-all overflow-hidden ${
                collapsed ? 'lg:p-1.5 p-2' : 'p-2'
              }`}
            >
              <Link
                href="/admin/dashboard"
                prefetch={true}
                onClick={handleNavClick}
                title="NAAFIC Hospital — Admin Dashboard"
                className="flex items-center justify-center flex-1 px-1 py-0.5 min-w-0 group"
              >
                <img
                  src="/naafic-logo.png"
                  alt="NAAFIC Hospital Logo"
                  height={40}
                  style={{ maxHeight: '40px', width: 'auto' }}
                  className={`h-9 w-auto max-w-full object-contain transition-transform duration-200 group-hover:scale-105 ${
                    collapsed ? 'lg:hidden' : ''
                  }`}
                />
                <img
                  src="/hospital-emblem-color.png"
                  alt="NAAFIC Emblem"
                  className={`hidden h-8 w-8 object-contain transition-transform duration-200 group-hover:scale-110 ${
                    collapsed ? 'lg:block' : ''
                  }`}
                />
              </Link>
            </div>

            {/* Desktop Collapse Button */}
            <button
              type="button"
              onClick={toggleCollapsed}
              title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              aria-label={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              className="hidden lg:flex items-center justify-center w-8 h-8 rounded-xl bg-white/10 hover:bg-[#F50078] text-white/80 hover:text-white border border-white/10 transition-all duration-200 shrink-0 cursor-pointer active:scale-95"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            {/* Mobile Close Button */}
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close Navigation"
                className="lg:hidden text-white/80 hover:text-white p-2 rounded-xl bg-white/10 hover:bg-[#F50078] border border-white/15 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation Scroll Container */}
        <nav className="relative z-10 flex-1 p-3 space-y-4 overflow-y-auto admin-navy-scroll">
          {/* MAIN DESK */}
          <div>
            <h3 className={sectionHeaderClass}>
              <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
              <span>Main Desk</span>
            </h3>
            <div className="space-y-1.5">
              <Link
                href="/admin/dashboard"
                prefetch={true}
                onClick={handleNavClick}
                title="Dashboard"
                className={navLinkClass(pathname === '/admin/dashboard')}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(pathname === '/admin/dashboard')}>
                    <LayoutDashboard className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Dashboard</span>
                </div>
                <ChevronRight className={chevronClass(pathname === '/admin/dashboard')} />
              </Link>

              <Link
                href="/admin/notifications"
                prefetch={true}
                onClick={handleNavClick}
                title="Notifications"
                className={navLinkClass(isActive('/admin/notifications'))}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(isActive('/admin/notifications'))}>
                    <Bell className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Notifications</span>
                </div>
                <div className={`flex items-center gap-1.5 ${collapsed ? 'lg:hidden' : ''}`}>
                  <span
                    className={`w-2 h-2 rounded-full animate-pulse ${
                      isActive('/admin/notifications') ? 'bg-white' : 'bg-[#F50078]'
                    }`}
                  />
                  <ChevronRight className={chevronClass(isActive('/admin/notifications'))} />
                </div>
              </Link>
            </div>
          </div>

          {/* MANAGEMENT & OPERATIONS */}
          <div>
            <h3 className={sectionHeaderClass}>
              <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
              <span>Management &amp; Operations</span>
            </h3>
            <div className="space-y-1.5">
              <Link
                href="/admin/users"
                prefetch={true}
                onClick={handleNavClick}
                title="Users Management"
                className={navLinkClass(pathname === '/admin/users')}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(pathname === '/admin/users')}>
                    <Users className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Users Management</span>
                </div>
                <ChevronRight className={chevronClass(pathname === '/admin/users')} />
              </Link>

              <Link
                href="/admin/inventory"
                prefetch={true}
                onClick={handleNavClick}
                title="Inventory & Depot"
                className={navLinkClass(isActive('/admin/inventory'))}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(isActive('/admin/inventory'))}>
                    <Package className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Inventory &amp; Depot</span>
                </div>
                <ChevronRight className={chevronClass(isActive('/admin/inventory'))} />
              </Link>
            </div>
          </div>

          {/* PATIENTS & VISITS */}
          <div>
            <h3 className={sectionHeaderClass}>
              <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
              <span>Patients &amp; Visits</span>
            </h3>
            <div className="space-y-1.5">
              <div>
                <button
                  type="button"
                  title="Patients"
                  onClick={() => {
                    if (collapsed) {
                      toggleCollapsed()
                      setPatientsExpanded(true)
                    } else {
                      setPatientsExpanded(!patientsExpanded)
                    }
                  }}
                  className={`${navLinkClass(isPatientsRoute)} cursor-pointer`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={iconBoxClass(isPatientsRoute)}>
                      <Users className="w-4 h-4 shrink-0" />
                    </div>
                    <span className={labelClass}>Patients</span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                      collapsed ? 'lg:hidden' : ''
                    } ${
                      patientsExpanded
                        ? 'rotate-180 text-white'
                        : 'text-white/50 group-hover:text-[#F50078]'
                    }`}
                  />
                </button>

                {/* Nested Sub-Menu Buttons */}
                {patientsExpanded && (
                  <div
                    className={`pl-3 pt-2 pb-1 space-y-1.5 border-l-2 border-[#F50078]/40 ml-5 my-1.5 ${
                      collapsed ? 'lg:hidden' : ''
                    }`}
                  >
                    <Link
                      href="/admin/patients"
                      prefetch={true}
                      onClick={handleNavClick}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all border ${
                        pathname === '/admin/patients' || pathname === '/patients'
                          ? 'bg-gradient-to-r from-[#F50078] to-[#D10066] text-white font-bold border-white/25 shadow-sm'
                          : 'bg-[#041229]/70 text-white/75 hover:text-white hover:bg-white/10 border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 shrink-0" />
                        <span>All Patients</span>
                      </div>
                      <ChevronRight className="w-3 h-3 opacity-60" />
                    </Link>

                    <Link
                      href="/admin/patients?type=OUTPATIENT"
                      prefetch={true}
                      onClick={handleNavClick}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all border ${
                        (pathname === '/admin/patients' || pathname === '/patients') &&
                        typeof window !== 'undefined' &&
                        window.location.search.includes('OUTPATIENT')
                          ? 'bg-gradient-to-r from-[#F50078] to-[#D10066] text-white font-bold border-white/25 shadow-sm'
                          : 'bg-[#041229]/70 text-white/75 hover:text-white hover:bg-white/10 border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <UserCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>Outpatients</span>
                      </div>
                      <ChevronRight className="w-3 h-3 opacity-60" />
                    </Link>

                    <Link
                      href="/admin/patients?type=INPATIENT"
                      prefetch={true}
                      onClick={handleNavClick}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all border ${
                        (pathname === '/admin/patients' || pathname === '/patients') &&
                        typeof window !== 'undefined' &&
                        window.location.search.includes('INPATIENT')
                          ? 'bg-gradient-to-r from-[#F50078] to-[#D10066] text-white font-bold border-white/25 shadow-sm'
                          : 'bg-[#041229]/70 text-white/75 hover:text-white hover:bg-white/10 border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <BedDouble className="w-3.5 h-3.5 shrink-0" />
                        <span>Inpatients</span>
                      </div>
                      <ChevronRight className="w-3 h-3 opacity-60" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* CLINICAL DESKS */}
          <div>
            <h3 className={sectionHeaderClass}>
              <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
              <span>Clinical Desks</span>
            </h3>
            <div className="space-y-1.5">
              <Link
                href="/admin/reception"
                prefetch={true}
                onClick={handleNavClick}
                title="Reception"
                className={navLinkClass(pathname === '/admin/reception')}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(pathname === '/admin/reception')}>
                    <ClipboardList className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Reception</span>
                </div>
                <ChevronRight className={chevronClass(pathname === '/admin/reception')} />
              </Link>

              <Link
                href="/admin/doctors"
                prefetch={true}
                onClick={handleNavClick}
                title="Doctor"
                className={navLinkClass(pathname === '/admin/doctors')}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(pathname === '/admin/doctors')}>
                    <Stethoscope className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Doctor</span>
                </div>
                <ChevronRight className={chevronClass(pathname === '/admin/doctors')} />
              </Link>

              <Link
                href="/admin/laboratory"
                prefetch={true}
                onClick={handleNavClick}
                title="Laboratory"
                className={navLinkClass(isActive('/admin/laboratory'))}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(isActive('/admin/laboratory'))}>
                    <FlaskConical className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Laboratory</span>
                </div>
                <ChevronRight className={chevronClass(isActive('/admin/laboratory'))} />
              </Link>

              <Link
                href="/admin/pharmacy"
                prefetch={true}
                onClick={handleNavClick}
                title="Pharmacy"
                className={navLinkClass(isActive('/admin/pharmacy'))}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(isActive('/admin/pharmacy'))}>
                    <Pill className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Pharmacy</span>
                </div>
                <ChevronRight className={chevronClass(isActive('/admin/pharmacy'))} />
              </Link>

              <Link
                href="/admin/radiology"
                prefetch={true}
                onClick={handleNavClick}
                title="X-Ray / Radiology"
                className={navLinkClass(isActive('/admin/radiology'))}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(isActive('/admin/radiology'))}>
                    <ScanLine className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>X-Ray / Radiology</span>
                </div>
                <ChevronRight className={chevronClass(isActive('/admin/radiology'))} />
              </Link>

              <Link
                href="/admin/reports"
                prefetch={true}
                onClick={handleNavClick}
                title="Reports"
                className={navLinkClass(isActive('/admin/reports'))}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(isActive('/admin/reports'))}>
                    <FileText className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Reports</span>
                </div>
                <ChevronRight className={chevronClass(isActive('/admin/reports'))} />
              </Link>

              <Link
                href="/admin/payments"
                prefetch={true}
                onClick={handleNavClick}
                title="Payment Monitoring"
                className={navLinkClass(isActive('/admin/payments'))}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(isActive('/admin/payments'))}>
                    <CreditCard className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Payment Monitoring</span>
                </div>
                <ChevronRight className={chevronClass(isActive('/admin/payments'))} />
              </Link>

              <Link
                href="/admin/expenses"
                prefetch={true}
                onClick={handleNavClick}
                title="Expenses"
                className={navLinkClass(isActive('/admin/expenses'))}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(isActive('/admin/expenses'))}>
                    <Receipt className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Expenses</span>
                </div>
                <ChevronRight className={chevronClass(isActive('/admin/expenses'))} />
              </Link>
            </div>
          </div>

          {/* SYSTEM */}
          <div>
            <h3 className={sectionHeaderClass}>
              <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
              <span>System</span>
            </h3>
            <div className="space-y-1.5">
              <Link
                href="/admin/settings"
                prefetch={true}
                onClick={handleNavClick}
                title="Settings"
                className={navLinkClass(isActive('/admin/settings'))}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={iconBoxClass(isActive('/admin/settings'))}>
                    <Settings className="w-4 h-4 shrink-0" />
                  </div>
                  <span className={labelClass}>Settings</span>
                </div>
                <ChevronRight className={chevronClass(isActive('/admin/settings'))} />
              </Link>
            </div>
          </div>
        </nav>

        {/* Hot-Pink Magnetic Logout Button */}
        <div className="relative z-10 p-3.5 border-t border-white/10 bg-[#041229]/90 shrink-0">
          <AdminMagneticButton
            type="button"
            onClick={logout}
            title="Log Out"
            strength={0.22}
            maxOffset={6}
            className="w-full bg-gradient-to-r from-[#F50078] via-[#FF1F8A] to-[#C80062] hover:brightness-110 active:scale-[0.98] text-white font-extrabold text-[13px] py-3 px-3 rounded-2xl shadow-[0_10px_25px_rgba(245,0,120,0.35)] border border-white/20 cursor-pointer"
            innerClassName="w-full"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className={`tracking-wider uppercase ${collapsed ? 'lg:hidden' : ''}`}>
              Log Out
            </span>
          </AdminMagneticButton>
        </div>
      </aside>
    </>
  )
}

export default React.memo(AdminSidebar)
