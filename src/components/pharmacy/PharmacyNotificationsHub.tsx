'use client'

import React, { useState, useMemo } from 'react'
import {
  Bell,
  AlertTriangle,
  AlertOctagon,
  XCircle,
  Clock,
  CheckCircle2,
  Check,
  Search,
  Filter,
  RefreshCw,
  PlusCircle,
  Pill,
  Package,
  FileText,
  DollarSign,
  ClipboardList,
  Stethoscope,
  Volume2,
  VolumeX,
  ArrowRight,
  ShieldAlert,
  ShieldCheck,
  Eye,
  X,
  ExternalLink,
  ChevronRight,
  Sparkles,
  Trash2,
  CheckCheck,
  Lock
} from 'lucide-react'
import {
  PrescriptionItem,
  MedicineItem,
  BatchItem,
  SupplierItem,
  AlertItem
} from '@/app/pharmacy/dashboard/page'

export interface PharmacyUnifiedAlert {
  id: string
  sourceType: 'EXPIRY' | 'STOCK' | 'DOCTOR_REQUEST' | 'PRESCRIPTION' | 'DEBT' | 'SYSTEM'
  title: string
  description: string
  priority: 'CRITICAL' | 'HIGH' | 'WARNING' | 'INFO'
  timestamp: string
  isRead: boolean
  medicineName?: string
  batchNumber?: string
  quantity?: number
  doctorName?: string
  patientName?: string
  department?: string
  entityId?: string | number
  meta?: Record<string, any>
}

interface PharmacyNotificationsHubProps {
  alerts: AlertItem[]
  medicines: MedicineItem[]
  batches: BatchItem[]
  prescriptions: PrescriptionItem[]
  pharmacyRequests: any[]
  debtsList: any[]
  onMarkAlertRead: (alertId: string | number) => void
  onMarkAllAlertsRead?: () => void
  onDeleteAlert?: (alertId: string | number) => void
  onDeleteAllReadAlerts?: () => void
  onUpdatePharmacyRequest?: (requestId: string, newStatus: 'Approved' | 'Rejected') => Promise<void>
  onAction?: (actionType: string, payload?: any) => void
  onRefresh?: () => void
}

export default function PharmacyNotificationsHub({
  alerts,
  medicines,
  batches,
  prescriptions,
  pharmacyRequests,
  debtsList,
  onMarkAlertRead,
  onMarkAllAlertsRead,
  onDeleteAlert,
  onDeleteAllReadAlerts,
  onUpdatePharmacyRequest,
  onAction,
  onRefresh
}: PharmacyNotificationsHubProps) {
  const [selectedCategoryTab, setSelectedCategoryTab] = useState<string>('ALL')
  const [selectedPriority, setSelectedPriority] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<string>>(new Set())
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set())

  // Current date helpers
  const now = new Date()
  const todayStr = now.toISOString().split('T')[0]

  // Synthesize Unified Alerts from Database Models
  const unifiedAlerts = useMemo(() => {
    const list: PharmacyUnifiedAlert[] = []

    // 1. Raw DB Alerts (Stockout, Expired, Low Stock, etc.)
    alerts.forEach(a => {
      const isCritical = a.severity === 'CRITICAL' || a.alert_type === 'OUT_OF_STOCK' || a.alert_type === 'EXPIRED'
      list.push({
        id: `alert-${a.id || a.alert_id}`,
        sourceType: a.alert_type === 'EXPIRED' || a.alert_type === 'EXPIRING_SOON' 
          ? 'EXPIRY' 
          : a.alert_type === 'DEBT_REMINDER' 
            ? 'DEBT' 
            : 'STOCK',
        title: a.alert_type === 'OUT_OF_STOCK'
          ? `Stockout Alert: ${a.medicine_name || 'Medication'}`
          : a.alert_type === 'EXPIRED'
            ? `Expired Batch Quarantine: ${a.medicine_name || 'Medication'}`
            : a.alert_type === 'LOW_STOCK'
              ? `Low Stock Warning: ${a.medicine_name || 'Medication'}`
              : a.alert_type === 'EXPIRING_SOON'
                ? `FEFO Expiry Imminent: ${a.medicine_name || 'Medication'}`
                : `Clinical Notification: ${a.medicine_name || 'Pharmacy Item'}`,
        description: a.message || (a as any).description || 'Action required by dispensing pharmacist.',
        priority: isCritical ? 'CRITICAL' : 'WARNING',
        timestamp: (a as any).alert_date || a.created_at || now.toISOString(),
        isRead: Boolean(a.is_read) || acknowledgedIds.has(`alert-${a.id || a.alert_id}`),
        medicineName: a.medicine_name,
        batchNumber: a.batch_number,
        entityId: (a as any).medicine_id || (a as any).medicineId || (a.medicine_name ? medicines.find(m => m.name?.toLowerCase() === a.medicine_name?.toLowerCase())?.id : undefined)
      })
    })

    // 2. Doctor Supply Requests (Shortages & Ward Requisitions)
    pharmacyRequests.forEach(r => {
      const isPending = r.status === 'Pending' || r.status === 'Pending Pharmacy'
      list.push({
        id: `req-${r.requestId || r.id}`,
        sourceType: 'DOCTOR_REQUEST',
        title: `Physician Medication Request: ${r.medicine || r.item_name || 'Supply'}`,
        description: `Prescribed by Dr. ${r.doctorName || r.doctor || 'Staff Physician'} for patient ${r.patientName || 'Clinical Patient'}. ${r.dosage ? `Dosage: ${r.dosage}` : ''} ${r.notes ? `Note: ${r.notes}` : ''}`,
        priority: isPending ? 'CRITICAL' : 'INFO',
        timestamp: r.timestamp || r.created_at || now.toISOString(),
        isRead: !isPending || acknowledgedIds.has(`req-${r.requestId || r.id}`),
        medicineName: r.medicine || r.item_name,
        doctorName: r.doctorName || r.doctor,
        patientName: r.patientName,
        department: r.department || 'Inpatient Care',
        entityId: r.requestId || r.id,
        meta: { status: r.status }
      })
    })

    // 3. Batches with Immediate Expiration (<= 30 Days or Expired) using exact local calendar dates
    const localTodayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const todayMidnightMs = new Date(`${localTodayStr}T00:00:00`).getTime()
    batches.forEach(b => {
      const expStr = String(b.expiry_date || '').trim().slice(0, 10)
      if (!expStr || !/^\d{4}-\d{2}-\d{2}$/.test(expStr)) return
      const expMidnightMs = new Date(`${expStr}T00:00:00`).getTime()
      const diffDays = Math.round((expMidnightMs - todayMidnightMs) / 86400000)

      if (diffDays < 0) {
        const id = `batch-exp-${b.id || b.batch_number}`
        if (!list.some(item => item.id === id || (item.sourceType === 'EXPIRY' && item.batchNumber === b.batch_number))) {
          list.push({
            id,
            sourceType: 'EXPIRY',
            title: `Batch Expired: ${b.medicine_name}`,
            description: `Batch #${b.batch_number} expired on ${expStr} (${Math.abs(diffDays)} days ago). Remaining stock: ${b.quantity} units. Must be quarantined from active dispensary shelves immediately.`,
            priority: 'CRITICAL',
            timestamp: expStr,
            isRead: acknowledgedIds.has(id),
            medicineName: b.medicine_name,
            batchNumber: b.batch_number,
            quantity: Number(b.quantity || 0),
            entityId: b.id
          })
        }
      } else if (diffDays <= 30 && Number(b.quantity || 0) > 0) {
        const id = `batch-crit-${b.id || b.batch_number}`
        if (!list.some(item => item.id === id || (item.sourceType === 'EXPIRY' && item.batchNumber === b.batch_number))) {
          list.push({
            id,
            sourceType: 'EXPIRY',
            title: `Expiring Soon (${diffDays === 0 ? 'Today' : `${diffDays}d left`}): ${b.medicine_name}`,
            description: `Batch #${b.batch_number} will expire in ${diffDays} day(s) (${expStr}). Current balance: ${b.quantity} units. Prioritize dispensing under First-Expiry First-Out (FEFO) protocol.`,
            priority: diffDays <= 7 ? 'CRITICAL' : 'HIGH',
            timestamp: expStr,
            isRead: acknowledgedIds.has(id),
            medicineName: b.medicine_name,
            batchNumber: b.batch_number,
            quantity: Number(b.quantity || 0),
            entityId: b.id
          })
        }
      }
    })

    // 4. Stockout & Low Stock Items
    medicines.forEach(m => {
      const qty = Number(m.quantity || 0)
      const min = Number(m.min_threshold || 10)
      if (qty === 0) {
        const id = `stock-zero-${m.id}`
        if (!list.some(item => item.id === id)) {
          list.push({
            id,
            sourceType: 'STOCK',
            title: `Formulary Stockout: ${m.name}`,
            description: `Current balance is 0 units. Patients cannot be dispensed this formulation. Urgent purchase order requisition needed from suppliers.`,
            priority: 'CRITICAL',
            timestamp: now.toISOString(),
            isRead: acknowledgedIds.has(id),
            medicineName: m.name,
            quantity: 0,
            entityId: m.id
          })
        }
      } else if (qty <= min) {
        const id = `stock-low-${m.id}`
        if (!list.some(item => item.id === id)) {
          list.push({
            id,
            sourceType: 'STOCK',
            title: `Low Stock Reorder Level: ${m.name}`,
            description: `Inventory balance has dropped to ${qty} units (threshold: ${min} units). Initiate reorder to avoid clinical disruption.`,
            priority: 'WARNING',
            timestamp: now.toISOString(),
            isRead: acknowledgedIds.has(id),
            medicineName: m.name,
            quantity: qty,
            entityId: m.id
          })
        }
      }
    })

    // 5. Prescriptions Awaiting Verification
    const pendingRxList = prescriptions.filter(p => p.status === 'Pending' || p.dispense_status === 'PENDING')
    if (pendingRxList.length > 0) {
      list.push({
        id: `rx-queue-summary`,
        sourceType: 'PRESCRIPTION',
        title: `${pendingRxList.length} Doctor Prescription(s) Awaiting Verification`,
        description: `Physicians have submitted clinical medication orders waiting for pharmacist clinical screening, dosage check, and batch fulfillment.`,
        priority: pendingRxList.length > 5 ? 'CRITICAL' : 'HIGH',
        timestamp: now.toISOString(),
        isRead: acknowledgedIds.has('rx-queue-summary'),
        meta: { count: pendingRxList.length }
      })
    }

    // 6. Overdue Debts Reminders
    debtsList.forEach(d => {
      const bal = Number(d.remaining_balance !== undefined ? d.remaining_balance : (Number(d.amount || d.total_debt || 0) - Number(d.paid_amount || 0)))
      if (bal > 0 && d.due_date && d.due_date <= todayStr) {
        const id = `debt-overdue-${d.id || d.invoice_no}`
        list.push({
          id,
          sourceType: 'DEBT',
          title: `Overdue Patient Medication Debt: ${d.patient_name || d.customer_name}`,
          description: `Invoice #${d.invoice_no} with outstanding balance of $${bal.toFixed(2)} was due on ${d.due_date}. Follow up for settlement.`,
          priority: 'WARNING',
          timestamp: d.due_date,
          isRead: acknowledgedIds.has(id),
          patientName: d.patient_name || d.customer_name,
          entityId: d.invoice_no
        })
      }
    })

    // Sort: Unread first, then by priority (CRITICAL > HIGH > WARNING > INFO), then date
    const priorityWeight: Record<string, number> = { CRITICAL: 4, HIGH: 3, WARNING: 2, INFO: 1 }
    return list.sort((a, b) => {
      if (a.isRead !== b.isRead) return a.isRead ? 1 : -1
      const pDiff = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0)
      if (pDiff !== 0) return pDiff
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    })
  }, [alerts, pharmacyRequests, batches, medicines, prescriptions, debtsList, acknowledgedIds, now, todayStr])

  // Statistics Summary
  const stats = useMemo(() => {
    const activeAlerts = unifiedAlerts.filter(a => !deletedIds.has(a.id))
    const total = activeAlerts.length
    const unread = activeAlerts.filter(a => !a.isRead).length
    const critical = activeAlerts.filter(a => a.priority === 'CRITICAL' && !a.isRead).length
    const expiry = activeAlerts.filter(a => a.sourceType === 'EXPIRY' && !a.isRead).length
    const stock = activeAlerts.filter(a => a.sourceType === 'STOCK' && !a.isRead).length
    const doctorRequests = activeAlerts.filter(a => a.sourceType === 'DOCTOR_REQUEST' && !a.isRead).length
    const debts = activeAlerts.filter(a => a.sourceType === 'DEBT' && !a.isRead).length

    return {
      total,
      unread,
      critical,
      expiry,
      stock,
      doctorRequests,
      debts
    }
  }, [unifiedAlerts, deletedIds])

  // Filtered Alerts
  const filteredAlerts = useMemo(() => {
    return unifiedAlerts.filter(alert => {
      // Exclude deleted
      if (deletedIds.has(alert.id)) return false

      // Category filter
      if (selectedCategoryTab === 'UNREAD' && alert.isRead) return false
      if (selectedCategoryTab === 'EXPIRY' && alert.sourceType !== 'EXPIRY') return false
      if (selectedCategoryTab === 'STOCK' && alert.sourceType !== 'STOCK') return false
      if (selectedCategoryTab === 'DOCTOR_REQUEST' && alert.sourceType !== 'DOCTOR_REQUEST') return false
      if (selectedCategoryTab === 'PRESCRIPTION' && alert.sourceType !== 'PRESCRIPTION') return false
      if (selectedCategoryTab === 'DEBT' && alert.sourceType !== 'DEBT') return false

      // Priority filter
      if (selectedPriority !== 'ALL' && alert.priority !== selectedPriority) return false

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return (
          alert.title.toLowerCase().includes(q) ||
          alert.description.toLowerCase().includes(q) ||
          (alert.medicineName && alert.medicineName.toLowerCase().includes(q)) ||
          (alert.batchNumber && alert.batchNumber.toLowerCase().includes(q)) ||
          (alert.doctorName && alert.doctorName.toLowerCase().includes(q)) ||
          (alert.patientName && alert.patientName.toLowerCase().includes(q))
        )
      }

      return true
    })
  }, [unifiedAlerts, deletedIds, selectedCategoryTab, selectedPriority, searchQuery])

  const handleAcknowledgeAlert = (alertId: string) => {
    setAcknowledgedIds(prev => new Set([...Array.from(prev), alertId]))
    const rawAlertMatch = alertId.startsWith('alert-') ? alertId.replace('alert-', '') : null
    if (rawAlertMatch) {
      onMarkAlertRead(rawAlertMatch)
    }
  }

  const handleMarkAllAsRead = () => {
    const allIds = new Set(unifiedAlerts.map(a => a.id))
    setAcknowledgedIds(allIds)
    if (onMarkAllAlertsRead) {
      onMarkAllAlertsRead()
    } else {
      alerts.forEach(a => {
        if (!a.is_read) onMarkAlertRead(a.id || a.alert_id)
      })
    }
  }

  // Handle Delete Individual Notification (STRICT: Unread cannot be deleted!)
  const handleDeleteAlert = (alert: PharmacyUnifiedAlert) => {
    if (!alert.isRead) {
      window.alert(
        'Fariintaan lama tiri karo ilaa marka hore la akhriyo ama la xaliyo!\n\n(This notification cannot be deleted until it has been read and resolved.)'
      )
      return
    }
    const confirmed = window.confirm(`Ma hubtaa inaad tirtirto ogeysiiskan:\n"${alert.title}"?`)
    if (!confirmed) return

    setDeletedIds(prev => new Set([...Array.from(prev), alert.id]))
    const rawAlertMatch = alert.id.startsWith('alert-') ? alert.id.replace('alert-', '') : null
    if (rawAlertMatch && onDeleteAlert) {
      onDeleteAlert(rawAlertMatch)
    }
  }

  // Handle Delete All Read Notifications
  const handleDeleteAllRead = () => {
    const readAlerts = unifiedAlerts.filter(a => a.isRead && !deletedIds.has(a.id))
    if (readAlerts.length === 0) {
      window.alert('Ma jiraan fariimo la akhriyey oo la tirtiri karo. (No read notifications found to delete.)')
      return
    }
    const confirmed = window.confirm(`Ma hubtaa inaad tirtirto ${readAlerts.length} fariin oo la akhriyey?`)
    if (!confirmed) return

    setDeletedIds(prev => {
      const updated = new Set(prev)
      readAlerts.forEach(a => updated.add(a.id))
      return updated
    })
    if (onDeleteAllReadAlerts) {
      onDeleteAllReadAlerts()
    }
  }

  const handleRefresh = async () => {
    setIsRefreshing(true)
    if (onRefresh) onRefresh()
    setTimeout(() => setIsRefreshing(false), 600)
  }

  return (
    <div className="space-y-5 font-['Poppins',sans-serif] animate-fade-in">
      
      {/* ─────────────────────────────────────────────────────────────────────
          1. HEADER & COMMAND BAR
      ────────────────────────────────────────────────────────────────────── */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#0047AB] via-[#0066FF] to-[#38BDF8] text-white flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0">
              <Bell className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-slate-900 tracking-tight">
                  Pharmacy Clinical Notifications & Sentinel Alerts
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-700 border border-rose-200 uppercase tracking-wider font-mono">
                  {stats.unread} Unresolved
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0047AB] border border-blue-200 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Real-time Sync Active
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Continuous clinical surveillance of batch FEFO expirations, formulary stockouts, physician requests & billing debts
              </p>
            </div>
          </div>

          {/* Quick Actions & Sound Controls */}
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            {/* Audio Toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                soundEnabled 
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300' 
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
              title={soundEnabled ? 'Alert audio is ON' : 'Alert audio is MUTED'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-600" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
              <span>{soundEnabled ? 'Audio Chime ON' : 'Audio Muted'}</span>
            </button>

            {/* Refresh Feeds */}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95"
              title="Refresh live feeds"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#0047AB] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            {/* Read All Notifications */}
            <button
              type="button"
              onClick={handleMarkAllAsRead}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] hover:from-[#003B95] hover:to-[#0047AB] text-white text-xs font-bold transition-all shadow-sm shadow-blue-700/20 border border-blue-400/40 flex items-center gap-1.5 cursor-pointer active:scale-95"
              title="Mark all active notifications as read"
            >
              <CheckCheck className="w-4 h-4 text-sky-200" />
              <span>Read All</span>
            </button>

            {/* Delete All Read Notifications */}
            <button
              type="button"
              onClick={handleDeleteAllRead}
              className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95"
              title="Delete all read notifications (unread remain protected)"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
              <span>Delete Read</span>
            </button>
          </div>
        </div>

        {/* ───────────────────────────────────────────────────────────────────
            2. EXECUTIVE ALERT STATS CARDS (REAL-TIME METRICS)
        ──────────────────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1 border-t border-slate-100">
          
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Total Active</span>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-black text-slate-900 font-mono">{stats.total}</span>
              <Bell className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-[10px] text-slate-400 font-medium">All logged signals</p>
          </div>

          <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-1">
            <span className="text-[10px] font-black uppercase text-rose-700 tracking-wider">Critical Priority</span>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-black text-rose-700 font-mono">{stats.critical}</span>
              <AlertOctagon className="w-4 h-4 text-rose-500" />
            </div>
            <p className="text-[10px] text-rose-600 font-medium">Urgent intervention</p>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
            <span className="text-[10px] font-black uppercase text-amber-700 tracking-wider">FEFO Expiration</span>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-black text-amber-700 font-mono">{stats.expiry}</span>
              <Clock className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-[10px] text-amber-600 font-medium">Expired &amp; ≤30 days</p>
          </div>

          <div className="p-3.5 rounded-xl bg-orange-50/70 border border-orange-200 space-y-1">
            <span className="text-[10px] font-black uppercase text-orange-700 tracking-wider">Stockout / Low</span>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-black text-orange-700 font-mono">{stats.stock}</span>
              <Package className="w-4 h-4 text-orange-500" />
            </div>
            <p className="text-[10px] text-orange-600 font-medium">Reorder required</p>
          </div>

          <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1">
            <span className="text-[10px] font-black uppercase text-indigo-700 tracking-wider">Doctor Requests</span>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-black text-indigo-700 font-mono">{stats.doctorRequests}</span>
              <Stethoscope className="w-4 h-4 text-indigo-500" />
            </div>
            <p className="text-[10px] text-indigo-600 font-medium">Physician shortages</p>
          </div>

          <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 space-y-1">
            <span className="text-[10px] font-black uppercase text-teal-700 tracking-wider">Debts / Billing</span>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-black text-teal-700 font-mono">{stats.debts}</span>
              <DollarSign className="w-4 h-4 text-teal-500" />
            </div>
            <p className="text-[10px] text-teal-600 font-medium">Overdue accounts</p>
          </div>

        </div>

        {/* ───────────────────────────────────────────────────────────────────
            3. FILTER TABS & SEARCH BAR
        ──────────────────────────────────────────────────────────────────── */}
        <div className="pt-2 flex flex-col md:flex-row md:items-center justify-between gap-3 border-t border-slate-100 flex-wrap">
          
          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'ALL', label: 'All Alerts', count: stats.total },
              { id: 'UNREAD', label: 'Unread Only', count: stats.unread },
              { id: 'EXPIRY', label: 'FEFO Expiry', count: stats.expiry },
              { id: 'STOCK', label: 'Stockout & Low', count: stats.stock },
              { id: 'DOCTOR_REQUEST', label: 'Doctor Requests', count: stats.doctorRequests },
              { id: 'PRESCRIPTION', label: 'Rx Queue', count: prescriptions.filter(p => p.status === 'Pending').length },
              { id: 'DEBT', label: 'Debts', count: stats.debts }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategoryTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  selectedCategoryTab === tab.id
                    ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-xs font-black border border-blue-400/40'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold border border-slate-200/80'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-black ${
                    selectedCategoryTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-800'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Right Controls: Priority Filter + Search Input */}
          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
            
            {/* Priority Selector */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
              <Filter className="w-3.5 h-3.5 text-slate-400 ml-1.5" />
              <select
                value={selectedPriority}
                onChange={e => setSelectedPriority(e.target.value)}
                className="bg-transparent border-0 text-xs font-bold text-slate-800 focus:outline-hidden cursor-pointer pr-1"
              >
                <option value="ALL">All Priorities</option>
                <option value="CRITICAL">Critical Only</option>
                <option value="HIGH">High Priority</option>
                <option value="WARNING">Warning</option>
                <option value="INFO">Informational</option>
              </select>
            </div>

            {/* Search Input */}
            <div className="relative min-w-[240px] flex-1 sm:flex-initial">
              <Search className="w-4 h-4 text-[#0047AB] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search medicine, batch, doctor..."
                className="w-full pl-9 pr-8 py-2 rounded-xl border-2 border-slate-300 text-xs font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-medium focus:outline-hidden focus:border-[#0047AB] focus:ring-2 focus:ring-[#0047AB]/20 bg-white shadow-xs transition-all font-['Poppins',sans-serif]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-0.5 rounded-md hover:bg-slate-100 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

          </div>

        </div>

      </div>

      {/* ─────────────────────────────────────────────────────────────────────
          4. NOTIFICATION CARDS LIST
      ────────────────────────────────────────────────────────────────────── */}
      <div className="space-y-3">
        {filteredAlerts.length === 0 ? (
          <div className="p-12 text-center rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <h3 className="text-base font-black text-slate-800">
              Zero Unresolved Clinical Notifications
            </h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              All pharmacy inventory batches, reorder thresholds, and physician supply requests are completely up to date and in healthy standing.
            </p>
          </div>
        ) : (
          filteredAlerts.map(alert => {
            const isCrit = alert.priority === 'CRITICAL'
            const isHigh = alert.priority === 'HIGH'
            const isWarn = alert.priority === 'WARNING'

            return (
              <div
                key={alert.id}
                className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  !alert.isRead 
                    ? isCrit 
                      ? 'bg-rose-50/60 border-rose-300/80 shadow-xs ring-1 ring-rose-300' 
                      : isHigh
                        ? 'bg-orange-50/60 border-orange-300/80 shadow-xs ring-1 ring-orange-200'
                        : isWarn
                          ? 'bg-amber-50/50 border-amber-300/80 shadow-xs'
                          : 'bg-blue-50/40 border-blue-200 shadow-xs'
                    : 'bg-white border-slate-200/70 opacity-85 hover:opacity-100'
                }`}
              >
                {/* Left Content Area */}
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  
                  {/* Icon Indicator */}
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                    isCrit 
                      ? 'bg-rose-600 text-white' 
                      : isHigh
                        ? 'bg-orange-500 text-white'
                        : isWarn
                          ? 'bg-amber-500 text-white'
                          : 'bg-[#0047AB] text-white'
                  }`}>
                    {alert.sourceType === 'EXPIRY' && <Clock className="w-5 h-5" />}
                    {alert.sourceType === 'STOCK' && <Package className="w-5 h-5" />}
                    {alert.sourceType === 'DOCTOR_REQUEST' && <Stethoscope className="w-5 h-5" />}
                    {alert.sourceType === 'PRESCRIPTION' && <ClipboardList className="w-5 h-5" />}
                    {alert.sourceType === 'DEBT' && <DollarSign className="w-5 h-5" />}
                    {alert.sourceType === 'SYSTEM' && <AlertTriangle className="w-5 h-5" />}
                  </div>

                  {/* Title & Description & Metadata */}
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider font-mono ${
                        isCrit 
                          ? 'bg-rose-100 text-rose-800 border border-rose-300' 
                          : isHigh
                            ? 'bg-orange-100 text-orange-800 border border-orange-300'
                            : isWarn
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : 'bg-blue-100 text-[#0047AB] border border-blue-200'
                      }`}>
                        {alert.priority}
                      </span>
                      
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600 uppercase font-mono">
                        {alert.sourceType.replace('_', ' ')}
                      </span>

                      {!alert.isRead && (
                        <span className="w-2 h-2 rounded-full bg-[#00E5FF] animate-pulse" title="Unread alert" />
                      )}

                      <span className="text-[11px] text-slate-400 font-medium ml-auto font-mono">
                        {new Date(alert.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <h4 className="text-sm font-black text-slate-900 tracking-tight leading-snug">
                      {alert.title}
                    </h4>

                    <p className="text-xs text-slate-600 leading-relaxed font-medium">
                      {alert.description}
                    </p>

                    {/* Metadata Chips */}
                    <div className="flex items-center gap-2 flex-wrap pt-1 text-[11px]">
                      {alert.medicineName && (
                        <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200/80 text-slate-700 font-bold font-mono">
                          Med: <strong>{alert.medicineName}</strong>
                        </span>
                      )}
                      {alert.batchNumber && (
                        <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200/80 text-slate-700 font-bold font-mono">
                          Batch: <strong>{alert.batchNumber}</strong>
                        </span>
                      )}
                      {alert.quantity !== undefined && (
                        <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200/80 text-slate-700 font-bold font-mono">
                          Stock: <strong>{alert.quantity} units</strong>
                        </span>
                      )}
                      {alert.doctorName && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold">
                          Doctor: <strong>Dr. {alert.doctorName}</strong>
                        </span>
                      )}
                      {alert.patientName && (
                        <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 font-bold">
                          Patient: <strong>{alert.patientName}</strong>
                        </span>
                      )}
                      {alert.department && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold">
                          Dept: {alert.department}
                        </span>
                      )}
                    </div>
                  </div>

                </div>

                {/* Right Action Buttons */}
                <div className="flex items-center gap-2 self-end sm:self-center shrink-0 pt-2 sm:pt-0">
                  
                  {/* Context-Specific Actions */}
                  {alert.sourceType === 'STOCK' && (
                    <button
                      type="button"
                      onClick={() => onAction?.('RECEIVE_STOCK', {
                        medicineId: alert.entityId,
                        medicine_id: alert.entityId,
                        medicineName: alert.medicineName,
                        medicine_name: alert.medicineName
                      })}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Receive Stock</span>
                    </button>
                  )}

                  {alert.sourceType === 'EXPIRY' && (
                    <button
                      type="button"
                      onClick={() => onAction?.('VIEW_BATCH_EXPIRY', { batchNumber: alert.batchNumber, medicineName: alert.medicineName, isExpired: alert.title.toLowerCase().includes('expired') })}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-700 hover:from-rose-700 hover:to-red-800 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Quarantine / FEFO</span>
                    </button>
                  )}

                  {alert.sourceType === 'DOCTOR_REQUEST' && alert.meta?.status === 'Pending' && onUpdatePharmacyRequest && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdatePharmacyRequest(String(alert.entityId), 'Approved')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer active:scale-95"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdatePharmacyRequest(String(alert.entityId), 'Rejected')}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-rose-600 text-xs font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer active:scale-95"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}

                  {alert.sourceType === 'PRESCRIPTION' && (
                    <button
                      type="button"
                      onClick={() => onAction?.('NAVIGATE_PRESCRIPTIONS')}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#0047AB] to-[#0052CC] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>Open Rx Queue</span>
                    </button>
                  )}

                  {alert.sourceType === 'DEBT' && (
                    <button
                      type="button"
                      onClick={() => onAction?.('NAVIGATE_DEBTS', { invoice: alert.entityId })}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-teal-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>Collect Debt</span>
                    </button>
                  )}

                  {/* Mark Read Button (if unread) */}
                  {!alert.isRead ? (
                    <button
                      type="button"
                      onClick={() => handleAcknowledgeAlert(alert.id)}
                      className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0047AB] border border-blue-200 text-xs font-bold transition-all shadow-2xs flex items-center gap-1 cursor-pointer active:scale-95"
                      title="Mark as read"
                    >
                      <Check className="w-3.5 h-3.5 text-[#0047AB]" />
                      <span>Mark Read</span>
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      Resolved
                    </span>
                  )}

                  {/* Delete Button (STRICT: Cannot delete if unread!) */}
                  <button
                    type="button"
                    onClick={() => handleDeleteAlert(alert)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                      !alert.isRead
                        ? 'bg-slate-100 text-slate-400 border border-slate-200 hover:bg-slate-200 hover:text-slate-600 cursor-not-allowed'
                        : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 active:scale-95'
                    }`}
                    title={
                      !alert.isRead
                        ? 'Fariintaan lama tiri karo ilaa marka hore la akhriyo! (Cannot delete unread notification. Must be marked as read first.)'
                        : 'Tir ogeysiiskan (Delete this notification)'
                    }
                  >
                    {!alert.isRead ? (
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                    )}
                    <span>Delete</span>
                  </button>

                </div>

              </div>
            )
          })
        )}
      </div>

    </div>
  )
}
