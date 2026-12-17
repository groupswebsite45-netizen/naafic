'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import UserAvatar from '@/components/UserAvatar'
import PortalPrivacyGuard from '@/components/PortalPrivacyGuard'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import HospitalNotificationCenter from '@/components/HospitalNotificationCenter'
import UserProfileSettingsModal from '@/components/UserProfileSettingsModal'
import pharmacyService from '@/services/pharmacyService'
import inventoryService from '@/services/inventoryService'
import MedicineDetailsModal from '@/components/MedicineDetailsModal'
import MedicineScannerModal, { ScannedMedicineData } from '@/components/MedicineScannerModal'
import { broadcastRealtimeEvent, useRealtimeSync, playRealtimeSound, HMS_EVENTS, RealtimePayload } from '@/lib/realtimeSync'
import { validateQuantity, validateAmount, validatePhone, validateEmail, validateText, validatePatientName, validateNonNumericText, validateFutureExpiryDate, getLocalIsoDate, blockNumberKeyDown, sanitizeNameInput, blockLetterKeyDown, sanitizePhoneInput, blockNonIntegerKeyDown, sanitizeIntegerInput, blockNonDecimalKeyDown, sanitizeDecimalInput } from '@/lib/validation'
import HospitalMessagingDashboard from '@/components/HospitalMessagingDashboard'
import { useUnreadMessagesCount } from '@/lib/useUnreadMessagesCount'
import { calculatePrescriptionQuantity, calculateRealisticRemainingDays, parseDurationInDays, findMatchingInventoryMedicine } from '@/lib/prescriptionUtils'
import PharmacyOverviewDashboard from '@/components/pharmacy/PharmacyOverviewDashboard'
import PharmacyReportsHub from '@/components/pharmacy/PharmacyReportsHub'
import PharmacyNotificationsHub from '@/components/pharmacy/PharmacyNotificationsHub'
import PrescriptionBillingModal from '@/components/pharmacy/PrescriptionBillingModal'
import { printPharmacyReceiptPure, PharmacyReceiptData } from '@/lib/pharmacyReceiptPrint'
import { printPatientPrescriptionPure, PatientPrescriptionPrintData } from '@/lib/patientPrescriptionPrint'
import { fetchAndPrintPatientTakeHomePacket } from '@/lib/patientTakeHomePrint'
import { getTabToken } from '@/lib/tabAuthStorage'
import { dialog } from '@/lib/dialog'
import * as XLSX from 'xlsx'
import {
  Eye, Printer, FileSpreadsheet, Download,
  Pill, CreditCard, Clock, TrendingUp, CalendarDays, AlertTriangle, BarChart3,
  ClipboardList, Package, Users, Trash2, Phone, MapPin, Pencil,
  CircleCheck, Ban, Lock, ShoppingCart, ShoppingBag, Tag, Receipt, Lightbulb,
  Banknote, UserRound, Shield, DoorOpen, Building2, Bell,
  Search, CheckCircle2, Inbox, History, Zap, Check, X, Info,
  ScanBarcode, FileText, FolderOpen, Save, Rocket, Plus, ChevronRight, ChevronDown, LogOut, Menu, PlusCircle,
  LayoutDashboard, MessageSquare, User, Stethoscope, Activity, Sparkles,
  PanelLeftClose, PanelLeftOpen, RefreshCw, KeyRound
} from 'lucide-react'
import { AdminMagneticButton } from '@/components/admin/AdminPremiumPrimitives'

// Types
export interface PrescriptionItem {
  id: number
  prescription_id: string
  patient_name: string
  patient_id: string
  visit_id?: string | null
  doctor_name: string
  medication: string
  strength?: string | null
  dosage: string
  frequency?: string | null
  duration: string
  quantity: number
  route?: string | null
  instructions?: string | null
  notes?: string | null
  payment_status?: string | null
  dispense_status?: string | null
  total_amount?: number | null
  items?: any[]
  reception_verified: boolean
  reception_stamped: boolean
  reception_staff?: string | null
  reception_verified_at?: string | null
  dispensed_by?: string | null
  dispensed_at?: string | null
  paid_amount?: number | null
  total_quantity?: number | null
  dispensed_quantity?: number | null
  remaining_balance?: number | null
  remaining_quantity?: number | null
  batch_number?: string | null
  status: string
  created_at: string
}


export interface MedicineItem {
  id: number
  medicine_id?: string
  name: string
  generic_name?: string
  brand?: string
  strength?: string
  dosage_form: string
  category: string
  quantity: number
  valid_stock?: number
  batches_count?: number
  batches?: any[]
  min_threshold: number
  expiry_date?: string
  supplier?: string
  barcode?: string
  image_url?: string
  purchase_price: number
  selling_price: number
  status: string
}

export interface BatchItem {
  id: number
  batch_id: string
  medicine_id?: number
  medicine_name: string
  batch_number: string
  quantity: number
  initial_quantity: number
  expiry_date: string
  supplier?: string
  purchase_price: number
  selling_price: number
  purchase_date?: string
  received_date: string
  created_at?: string | Date
  status: string
}

export interface SupplierItem {
  id: number
  supplier_id: string
  name: string
  contact_person?: string
  phone?: string
  email?: string
  address?: string
  status: string
}

export interface AlertItem {
  id: number
  alert_id: string
  alert_type: string
  medicine_name: string
  batch_number?: string
  message: string
  severity: string
  is_read: boolean
  created_at: string
}

export interface DispensingAuditRecord {
  id: number
  dispense_id: string
  prescription_id?: string
  patient_id: string
  patient_name: string
  doctor_name: string
  medicine_name: string
  dosage?: string
  batch_number: string
  quantity: number
  pharmacist_name: string
  reception_staff?: string
  dispensed_at: string
  status: string
}

const fmtD = (s: string | null | undefined) => {
  if (!s) return '—'
  try {
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split('-').map(Number)
      return new Date(y, m - 1, d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    }
    return new Date(s).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
  } catch {
    return s
  }
}

const normalizePharmacyCategory = (raw: string | null | undefined): string => {
  if (!raw) return 'dashboard'
  const clean = raw.trim().toLowerCase()
  if (clean === 'dashboard') return 'dashboard'
  if (clean === 'pos') return 'pos'
  if (clean === 'payments' || clean === 'payment') return 'payments'
  if (clean === 'debts' || clean === 'debt') return 'debts'
  if (clean === 'prescriptions' || clean === 'prescription') return 'prescriptions'
  if (clean === 'inventory' || clean === 'medicines') return 'inventory'
  if (clean === 'suppliers' || clean === 'supplier') return 'suppliers'
  if (clean === 'alerts' || clean === 'alert') return 'alerts'
  if (clean === 'reports' || clean === 'report') return 'reports'
  if (clean === 'messages' || clean === 'message') return 'messages'
  if (clean === 'notifications' || clean === 'notification') return 'notifications'
  return clean
}

const getPharmacyUrlPathForCategory = (cat: string): string => {
  return `/pharmacy/${cat}`
}

function getInitialPharmacyCategory(pathname?: string | null): 'dashboard' | 'pos' | 'payments' | 'debts' | 'prescriptions' | 'inventory' | 'suppliers' | 'alerts' | 'reports' | 'messages' | 'notifications' {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    const qTab = params.get('tab') || params.get('category')
    if (qTab) return normalizePharmacyCategory(qTab) as any
  }
  let path = pathname
  if (!path && typeof window !== 'undefined') {
    path = window.location.pathname
  }
  if (path) {
    const segments = path.split('/').filter(Boolean)
    if (segments.length >= 2) {
      return normalizePharmacyCategory(segments[1]) as any
    }
  }
  return 'dashboard'
}

export default function PharmacyDashboardPage() {
  const { user, isAuthenticated, updateUserProfile, logout } = useAuth()
  // Strictly locked inside the Pharmacy Portal — prices are managed exclusively in Admin Inventory (/admin/inventory)
  const canEditMedicinePrices = false
  const router = useRouter()
  const pathname = usePathname()

  const handleLogout = async () => {
    await logout()
    router.push('/login')
  }

  // Main Category Left-Navigation State synchronized with URL
  const [activeCategory, _setActiveCategory] = useState<
    'dashboard' | 'pos' | 'payments' | 'debts' | 'prescriptions' | 'inventory' | 'suppliers' | 'alerts' | 'reports' | 'messages' | 'notifications'
  >(() => getInitialPharmacyCategory(pathname))

  const setActiveCategory = useCallback((newCatOrFn: any, updateUrl: boolean = true) => {
    _setActiveCategory((prev: any) => {
      const nextCat = typeof newCatOrFn === 'function' ? newCatOrFn(prev) : newCatOrFn
      const norm = normalizePharmacyCategory(nextCat)
      if (updateUrl && typeof window !== 'undefined') {
        const targetPath = getPharmacyUrlPathForCategory(norm)
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ category: norm }, '', targetPath)
        }
      }
      return norm as any
    })
  }, [])
  const unreadMessagesCount = useUnreadMessagesCount()

  // Top Feature Tabs State (Context-Aware for each category)
  const [prescriptionTab, setPrescriptionTab] = useState<'queue' | 'pending' | 'ready' | 'dispensed' | 'active' | 'completed'>('queue')
  const [viewCompletedRx, setViewCompletedRx] = useState<any | null>(null)
  const [inventoryTab, setInventoryTab] = useState<'medicines' | 'batches' | 'low_stock' | 'out_of_stock' | 'expiring_soon' | 'expired'>('medicines')
  const [supplierTab, setSupplierTab] = useState<'all' | 'active' | 'inactive' | 'add'>('all')
  const [alertTab, setAlertTab] = useState<'all' | 'low_stock' | 'out_of_stock' | 'expiring_soon' | 'expired'>('all')
  const [reportTab, setReportTab] = useState<'dispensing' | 'inventory' | 'expiry' | 'stock_movement' | 'prescriptions' | 'financials'>('dispensing')

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem('naafic_pharmacy_sidebar_collapsed')
      if (saved === 'true') setSidebarCollapsed(true)
    } catch {}
  }, [])

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed(prev => {
      const next = !prev
      try {
        localStorage.setItem('naafic_pharmacy_sidebar_collapsed', String(next))
      } catch {}
      return next
    })
  }, [])
  useEffect(() => {
    setMounted(true)
    const handlePopState = () => {
      const cat = getInitialPharmacyCategory(window.location.pathname)
      _setActiveCategory(cat)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    const cat = getInitialPharmacyCategory(pathname)
    _setActiveCategory(cat)
  }, [pathname])
  const pharmacistName = (mounted && (user?.full_name || user?.name)) 
    ? (user?.full_name || user?.name) 
    : (mounted && user?.email ? user.email.split('@')[0] : 'Staff Pharmacist')
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false)
  const [headerDateString, setHeaderDateString] = useState('')
  const [toastMessage, setToastMessage] = useState('')

  // Data Collections
  const [prescriptions, setPrescriptions] = useState<PrescriptionItem[]>([])
  const [medicines, setMedicines] = useState<MedicineItem[]>([])
  const [batches, setBatches] = useState<BatchItem[]>([])
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([])
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [dispensingRecords, setDispensingRecords] = useState<DispensingAuditRecord[]>([])
  const [pharmacyRequests, setPharmacyRequests] = useState<any[]>([])
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null)

  const pendingRequestsCount = useMemo(() => {
    return pharmacyRequests.filter(r => r.status === 'Pending' || r.status === 'Pending Pharmacy').length
  }, [pharmacyRequests])

  const totalPharmacyNotificationsCount = useMemo(() => {
    const todayLocal = getLocalIsoDate(0)
    const in30Local = getLocalIsoDate(30)
    const unreadAlerts = alerts.filter(a => !a.is_read).length
    const pendingReqs = pharmacyRequests.filter(r => r.status === 'Pending' || r.status === 'Pending Pharmacy').length
    const pendingRx = prescriptions.filter(p => p.status === 'Pending' || p.dispense_status === 'PENDING').length
    const expiredCountLocal = batches.filter(b => {
      const exp = (b.expiry_date || '').trim().slice(0, 10)
      return exp !== '' && exp < todayLocal
    }).length
    const expiringSoonLocal = batches.filter(b => {
      const exp = (b.expiry_date || '').trim().slice(0, 10)
      return exp !== '' && exp >= todayLocal && exp <= in30Local && Number(b.quantity || 0) > 0
    }).length
    const lowStockCountTotal = medicines.filter(m => Number(m.quantity || 0) <= Number(m.min_threshold || 10)).length
    return unreadAlerts + pendingReqs + (pendingRx > 0 ? 1 : 0) + (expiredCountLocal > 0 ? 1 : 0) + (expiringSoonLocal > 0 ? 1 : 0) + (lowStockCountTotal > 0 ? 1 : 0)
  }, [alerts, pharmacyRequests, prescriptions, batches, medicines])

  // ================= 0. CUSTOMERS STATE =================
  const [customersList, setCustomersList] = useState<any[]>([])
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false)
  const [customerForm, setCustomerForm] = useState({
    full_name: '',
    phone: '',
    gender: 'Male',
    address: '',
    notes: ''
  })
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('')
  const [customerType, setCustomerType] = useState<'WALK_IN' | 'REGISTERED'>('WALK_IN')

  // ================= 0.1 PURCHASES STATE =================
  const [purchasesList, setPurchasesList] = useState<any[]>([])
  const [purchasesSummary, setPurchasesSummary] = useState({ total_spend: 0, total_purchased_units: 0, total_purchases_count: 0 })
  const [purchasesSubTab, setPurchasesSubTab] = useState<'admin_pos' | 'supplier_purchases'>('admin_pos')

  // ================= 0.1b ADMIN PURCHASE ORDERS STATE =================
  const [adminPurchaseOrders, setAdminPurchaseOrders] = useState<any[]>([])
  const [adminPOsLoading, setAdminPOsLoading] = useState(false)
  const [receivingPOId, setReceivingPOId] = useState<string | null>(null)
  const [showReceivePOModal, setShowReceivePOModal] = useState(false)
  const [viewingPharmacyPOItems, setViewingPharmacyPOItems] = useState<any>(null)
  const [viewingAdminPOManifest, setViewingAdminPOManifest] = useState<any>(null)
  const [selectedPOItemIds, setSelectedPOItemIds] = useState<{ [key: string]: boolean }>({})

  // Persist checked marks in localStorage so they remain checked across modal opens & page reloads
  useEffect(() => {
    try {
      const saved = localStorage.getItem('pharmacy_po_checked_marks')
      if (saved) {
        setSelectedPOItemIds(JSON.parse(saved))
      }
    } catch (e) {
      console.error('Failed to load pharmacy PO marks:', e)
    }
  }, [])
  const [activeReceivePO, setActiveReceivePO] = useState<any>(null)
  const [receiveItems, setReceiveItems] = useState<any[]>([])
  const [receivingSubmitting, setReceivingSubmitting] = useState(false)
  const [showAddPurchaseModal, setShowAddPurchaseModal] = useState(false)
  const [purchaseForm, setPurchaseForm] = useState({
    supplier: '',
    invoice_no: '',
    purchase_date: new Date().toISOString().split('T')[0],
    medicine_name: '',
    medicine_id: '',
    quantity: 100,
    cost_price: 0.10,
    selling_price: 0.20,
    expiry_date: '2028-12-31',
    batch_number: '',
    notes: ''
  })

  // Unified Supplier Purchases list: strictly 1 Purchase Order = 1 row (no item duplication)
  const allPurchases = useMemo(() => {
    const list: any[] = []

    // 1. Admin Purchase Orders (1 PO = 1 row) - strictly only those confirmed, prices applied, and in recalculate condition
    adminPurchaseOrders.forEach((po: any) => {
      // Must be received, prices applied, calculated and saved by admin (in recalculate condition)
      const isReceived = po.status === 'Received' || po.status === 'Completed'
      const isInRecalculateCondition = isReceived && Boolean(
        po.notes?.includes('Calculated') ||
        (po.items || []).some((i: any) => Number(i.selling_price) > 0)
      )
      if (!isInRecalculateCondition) return

      const items = po.items || []
      const totalQty = items.reduce((sum: number, it: any) => sum + (Number(it.quantity_ordered ?? it.quantity) || 0), 0)
      const totalSpend = items.reduce((sum: number, it: any) => {
        const cost = Number(it.unit_price) || 0
        const qty = Number(it.quantity_ordered ?? it.quantity) || 0
        return sum + (cost * qty)
      }, 0)

      list.push({
        id: `po-${po.id}`,
        raw_po: po,
        invoice_no: po.invoice_no || (po.po_number ? `INV-${po.po_number}` : 'INV-PO'),
        supplier: po.supplier_name || 'Admin Procurement',
        items: items,
        items_count: items.length,
        quantity: totalQty,
        unit: items[0]?.unit || 'Units',
        total_spend: totalSpend,
        status: po.status || 'Pending',
        date: po.received_date || po.order_date || po.created_at,
        created_at: po.created_at || new Date().toISOString()
      })
    })

    // 2. Manual purchases entered directly via "＋ New Purchase"
    purchasesList.forEach((p: any) => {
      const manualItem = {
        id: p.id || 1,
        item_name: p.medicine_name || 'Medical Supply',
        quantity_ordered: Number(p.quantity) || 1,
        quantity_received: Number(p.quantity) || 1,
        unit_price: Number(p.cost_price) || 0,
        selling_price: Number(p.selling_price) || 0,
        unit: p.unit || 'units',
        batch_number: p.batch_number || '',
        expiry_date: p.expiry_date || '',
        status: 'Received'
      }
      list.push({
        id: p.id || `manual-${Date.now()}`,
        raw_po: {
          id: p.id,
          po_number: p.invoice_no || 'MANUAL',
          supplier_name: p.supplier || 'Direct Supplier',
          items: [manualItem],
          status: 'Received'
        },
        invoice_no: p.invoice_no || 'INV-MANUAL',
        supplier: p.supplier || 'Direct Supplier',
        items: [manualItem],
        items_count: 1,
        quantity: Number(p.quantity) || 1,
        unit: p.unit || 'units',
        total_spend: (Number(p.cost_price) || 0) * (Number(p.quantity) || 1),
        status: 'Received',
        date: p.purchase_date || p.created_at || new Date().toISOString(),
        created_at: p.created_at || new Date().toISOString()
      })
    })

    // Sort newest first
    return list.sort((a, b) => new Date(b.date || b.created_at).getTime() - new Date(a.date || a.created_at).getTime())
  }, [adminPurchaseOrders, purchasesList])

  const purchasesTotalSpend = useMemo(() => {
    return allPurchases.reduce((sum, p) => sum + Number(p.total_spend || 0), 0)
  }, [allPurchases])

  // ================= 0.2 REPORTS EXECUTIVE SUMMARY STATE =================
  const [reportSummaryData, setReportSummaryData] = useState<any>(null)

  // ================= 1. POS & DIRECT SALES STATE =================
  const [salesList, setSalesList] = useState<any[]>([])
  const [posTab, setPosTab] = useState<'register' | 'cart' | 'customers' | 'purchases' | 'history'>('register')
  const [posSearch, setPosSearch] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [posCategoryFilter, setPosCategoryFilter] = useState('ALL')
  const [viewingSaleMedicines, setViewingSaleMedicines] = useState<{ invoice_no?: string, medicines: string[] } | null>(null)
  const [posCart, setPosCart] = useState<Array<{
    medicine_id: number
    name: string
    dosage_form: string
    batch_number?: string
    available_stock: number
    quantity: number
    unit_price: number
    discount: number
    line_total: number
  }>>([])
  const [posCustomerName, setPosCustomerName] = useState('Walk-in Customer')
  const [posCustomerId, setPosCustomerId] = useState('')
  const [posCustomerPhone, setPosCustomerPhone] = useState('')
  const [posPaymentMethod, setPosPaymentMethod] = useState<'Cash' | 'EVC Plus' | 'Credit Card' | 'Bank Transfer' | 'Credit / Debt'>('Cash')
  const [posSaleMode, setPosSaleMode] = useState<'PAID' | 'DEBT'>('PAID')
  const [posDebtUpfrontPaid, setPosDebtUpfrontPaid] = useState<string>('0')
  const [posDebtDueDate, setPosDebtDueDate] = useState<string>(() => {
    const d = new Date()
    d.setDate(d.getDate() + 14)
    return d.toISOString().split('T')[0]
  })
  const [posGlobalDiscount, setPosGlobalDiscount] = useState<number>(0)
  const [posPaidAmount, setPosPaidAmount] = useState<number>(0)
  const [posProcessing, setPosProcessing] = useState(false)
  const [selectedSaleReceipt, setSelectedSaleReceipt] = useState<any | null>(null)

  // ================= 2. DEBT & CREDIT STATE =================
  const [debtsList, setDebtsList] = useState<any[]>([])
  const [debtSummary, setDebtSummary] = useState<{ total_outstanding: number; total_collected: number; active_debtors: number }>({ total_outstanding: 0, total_collected: 0, active_debtors: 0 })
  const [debtTab, setDebtTab] = useState<'all' | 'unpaid' | 'partial' | 'cleared'>('all')
  const [debtSearch, setDebtSearch] = useState('')
  const [selectedDebtForRepayment, setSelectedDebtForRepayment] = useState<any | null>(null)
  const [selectedCustomerForDebtDetails, setSelectedCustomerForDebtDetails] = useState<any | null>(null)
  const [selectedTxForMedicineList, setSelectedTxForMedicineList] = useState<any | null>(null)
  const [customerLedgerTab, setCustomerLedgerTab] = useState<'debts' | 'payments'>('debts')
  const [editingDebtTx, setEditingDebtTx] = useState<any | null>(null)
  const [isEditDebtSaving, setIsEditDebtSaving] = useState(false)
  const [editDebtForm, setEditDebtForm] = useState({
    id: '' as string | number,
    invoice_no: '',
    borrow_date: '',
    due_date: '',
    amount: 0,
    paid_amount: 0,
    notes: '',
    items_summary: ''
  })
  // Edit debt – medicine picker state
  const [editDebtMedicineLines, setEditDebtMedicineLines] = useState<Array<{
    medicine_id: string
    medicine_name: string
    strength: string
    dosage_form: string
    available_stock: number
    unit_price: number
    quantity: number
    line_total: number
  }>>([])
  const [editDebtMedSearch, setEditDebtMedSearch] = useState('')
  const [editDebtMedDosageFilter, setEditDebtMedDosageFilter] = useState('All')
  const [editDebtMedDropdownOpen, setEditDebtMedDropdownOpen] = useState(false)
  const [editingPaymentTx, setEditingPaymentTx] = useState<any | null>(null)
  const [isEditPaymentSaving, setIsEditPaymentSaving] = useState(false)
  const [editPaymentForm, setEditPaymentForm] = useState({
    id: '' as string | number,
    ref_no: '',
    invoice_no: '',
    date: '',
    amount: 0,
    payment_method: 'Cash',
    cashier: '',
    reference_no: '',
    notes: ''
  })
  const [showCustomerPayModal, setShowCustomerPayModal] = useState(false)
  const [customerPayAmount, setCustomerPayAmount] = useState<number>(0)
  const [customerPayMethod, setCustomerPayMethod] = useState<string>('Cash')
  const [customerPayDate, setCustomerPayDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [customerPayReference, setCustomerPayReference] = useState<string>('')
  const [customerPayNotes, setCustomerPayNotes] = useState<string>('')
  const [customerPayProcessing, setCustomerPayProcessing] = useState(false)
  const [repaymentAmount, setRepaymentAmount] = useState<number>(0)
  const [repaymentMethod, setRepaymentMethod] = useState<string>('Cash')
  const [repaymentNotes, setRepaymentNotes] = useState<string>('')
  const [repaymentProcessing, setRepaymentProcessing] = useState(false)
  const [showAddDebtModal, setShowAddDebtModal] = useState(false)
  const [newDebtForm, setNewDebtForm] = useState({
    patient_name: '',
    patient_id: '',
    phone: '',
    amount: 0,
    initial_deposit: 0,
    items_summary: '',
    due_date: '',
    notes: ''
  })

  // Debt form – medicine picker state
  const [debtMedicineLines, setDebtMedicineLines] = useState<Array<{
    medicine_id: string
    medicine_name: string
    strength: string
    dosage_form: string
    available_stock: number
    unit_price: number
    quantity: number
    line_total: number
  }>>([])
  const [debtMedSearch, setDebtMedSearch] = useState('')
  const [debtMedDosageFilter, setDebtMedDosageFilter] = useState('All')
  const [debtMedDropdownOpen, setDebtMedDropdownOpen] = useState(false)
  const [debtCustomerSearch, setDebtCustomerSearch] = useState('')
  const [debtCustomerDropdownOpen, setDebtCustomerDropdownOpen] = useState(false)

  // ================= 3. PHARMACY PAYMENTS & BILLING STATE =================
  const [pharmacyPaymentsList, setPharmacyPaymentsList] = useState<any[]>([])
  const [paymentSectionTab, setPaymentSectionTab] = useState<'prescriptions' | 'ledger'>('prescriptions')
  const [paymentTab, setPaymentTab] = useState<'all' | 'unpaid' | 'paid'>('all')
  const [paymentSearch, setPaymentSearch] = useState('')
  const [selectedPrescriptionForPayment, setSelectedPrescriptionForPayment] = useState<any | null>(null)
  const [selectedPrescriptionForBilling, setSelectedPrescriptionForBilling] = useState<any | null>(null)
  const [rxPricingRows, setRxPricingRows] = useState<Array<{
    id: number
    medication: string
    strength?: string
    dosage_form?: string
    prescribed_quantity: number
    already_dispensed: number
    remaining_quantity: number
    quantity_to_dispense: number
    quantity: number
    unit_price: number
    available_stock: number
    is_shortage: boolean
    shortage: number
    discount: number
    line_total: number
  }>>([])
  const [rxPaymentInputAmount, setRxPaymentInputAmount] = useState<string>('')
  const [rxPaymentPrescriptionTotal, setRxPaymentPrescriptionTotal] = useState<number>(0)
  const [rxPaymentAlreadyPaid, setRxPaymentAlreadyPaid] = useState<number>(0)
  const [rxPaymentRemainingBalance, setRxPaymentRemainingBalance] = useState<number>(0)
  const [rxPaymentDiscount, setRxPaymentDiscount] = useState<number>(0)
  const [rxPaymentTax, setRxPaymentTax] = useState<number>(0)
  const [rxPaymentMethod, setRxPaymentMethod] = useState<string>('Cash')
  const [rxPaymentProcessing, setRxPaymentProcessing] = useState(false)
  const [selectedPharmacyReceipt, setSelectedPharmacyReceipt] = useState<any | null>(null)
  const [selectedLedgerPayment, setSelectedLedgerPayment] = useState<any | null>(null)

  // Modal States
    // Medication Tracking State
  const [selectedTrackingRx, setSelectedTrackingRx] = useState<any | null>(null)
  const [trackingModalSource, setTrackingModalSource] = useState<'prescriptions' | 'payments'>('prescriptions')
  const [trackingDoseQty, setTrackingDoseQty] = useState<number>(1)
  const [trackingBatchId, setTrackingBatchId] = useState<string>('')
  const [trackingNotes, setTrackingNotes] = useState<string>('')
  const [trackingProcessing, setTrackingProcessing] = useState<boolean>(false)
  const [selectedPrescription, setSelectedPrescription] = useState<PrescriptionItem | null>(null)
  const [selectedRxForViewDetails, setSelectedRxForViewDetails] = useState<any | null>(null)
  const [dispenseQty, setDispenseQty] = useState<number>(1)
  const [dispenseSelectedBatch, setDispenseSelectedBatch] = useState<string>('')
  const [dispenseNotes, setDispenseNotes] = useState<string>('')
  const [dispensingInProgress, setDispensingInProgress] = useState(false)

  // Details Modal (Eye Icon)
  const [selectedMedicineForDetails, setSelectedMedicineForDetails] = useState<number | null>(null)

  // Scanner Modal ( Icon)
  const [showScannerModal, setShowScannerModal] = useState(false)

  // Unified Add Medicine / Receive Stock Modal
  const [showUnifiedAddModal, setShowUnifiedAddModal] = useState(false)
  // Pharmacy Reorder Request to Admin Modal (Pharmacist requests restock; Admin creates PO)
  const [showReorderModal, setShowReorderModal] = useState(false)
  const [reorderSubmitting, setReorderSubmitting] = useState(false)
  const [reorderForm, setReorderForm] = useState({
    item_id: undefined as number | undefined,
    item_name: '',
    category: 'Medicine',
    quantity_requested: 50,
    unit: 'Units',
    urgency: 'High' as 'Normal' | 'High' | 'Urgent',
    reason: 'Low pharmacy stock — requesting restock from Administration',
    notes: ''
  })

  const openReorderModalForMedicine = (med?: any) => {
    if (med) {
      const currentQty = Number(med.quantity ?? 0)
      const threshold = Number(med.min_threshold ?? 20)
      const suggestedQty = Math.max(50, threshold * 2)
      setReorderForm({
        item_id: med.id ? Number(med.id) : undefined,
        item_name: med.name || '',
        category: med.category || 'Medicine',
        quantity_requested: suggestedQty,
        unit: med.dosage_form ? `${med.dosage_form}s` : 'Units',
        urgency: currentQty <= 0 ? 'Urgent' : (currentQty <= threshold ? 'High' : 'Normal'),
        reason: currentQty <= 0 ? 'Out of stock in Pharmacy — urgent restock required' : `Low stock (${currentQty} left, min ${threshold}) — requesting restock`,
        notes: ''
      })
    } else {
      setReorderForm({
        item_id: undefined,
        item_name: '',
        category: 'Medicine',
        quantity_requested: 50,
        unit: 'Units',
        urgency: 'High',
        reason: 'Low pharmacy stock — requesting restock from Administration',
        notes: ''
      })
    }
    setShowReorderModal(true)
  }

  const handleSubmitReorderRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reorderForm.item_name.trim()) {
      setToastMessage('Please choose or enter a medicine name to reorder.')
      setTimeout(() => setToastMessage(''), 4000)
      return
    }
    setReorderSubmitting(true)
    try {
      const res = await inventoryService.createPharmacyRequest({
        item_name: reorderForm.item_name.trim(),
        item_id: reorderForm.item_id,
        category: reorderForm.category || 'Medicine',
        quantity_requested: Math.max(1, Number(reorderForm.quantity_requested) || 1),
        unit: reorderForm.unit || 'Units',
        urgency: reorderForm.urgency,
        requested_by: pharmacistName || user?.full_name || 'Staff Pharmacist',
        reason: reorderForm.reason,
        notes: reorderForm.notes
      })
      if (res?.success) {
        setToastMessage(`✓ Reorder request for "${reorderForm.item_name}" (${reorderForm.quantity_requested}) sent to Hospital Administration!`)
        setTimeout(() => setToastMessage(''), 5500)
        setShowReorderModal(false)
      } else {
        setToastMessage(`Failed to send reorder request: ${res?.error || 'Server error'}`)
        setTimeout(() => setToastMessage(''), 5000)
      }
    } catch (err: any) {
      setToastMessage(`Error sending reorder request: ${err?.response?.data?.error || err.message}`)
      setTimeout(() => setToastMessage(''), 5000)
    } finally {
      setReorderSubmitting(false)
    }
  }
  const [modalViewMode, setModalViewMode] = useState<'RECEIVE_STOCK' | 'ADD_NEW' | 'IMPORT_EXCEL'>('RECEIVE_STOCK')
  const [isAddNewMedicineChecked, setIsAddNewMedicineChecked] = useState(false)
  const [selectedExistingMedId, setSelectedExistingMedId] = useState<string>('')
  const [existingMedSearch, setExistingMedSearch] = useState<string>('')

  // Excel / CSV Bulk Import State
  interface ParsedImportRow {
    rowNumber: number
    name: string
    generic_name: string
    category: string
    dosage_form: string
    strength: string
    batch_number: string
    expiry_date: string
    quantity: number
    purchase_price: number
    selling_price: number
    supplier: string
    min_threshold: number
    barcode: string
    errors: string[]
    isValid: boolean
    isExistingMedicine: boolean
    existingMedicineId?: number
  }

  const [importRows, setImportRows] = useState<ParsedImportRow[]>([])
  const [importFileName, setImportFileName] = useState<string>('')
  const [isImporting, setIsImporting] = useState(false)
  const [importFilter, setImportFilter] = useState<'all' | 'valid' | 'errors'>('all')

  // Detected duplicate when adding new medicine
  const [detectedDuplicate, setDetectedDuplicate] = useState<MedicineItem | null>(null)

  // New Medicine Form State
  const [newMedForm, setNewMedForm] = useState({
    name: '',
    generic_name: '',
    brand: '',
    strength: '',
    dosage_form: 'Tablet',
    category: 'Antibiotics',
    quantity: 100,
    min_threshold: 25,
    barcode: '',
    image_url: '',
    batch_number: '',
    expiry_date: '2028-12-31',
    supplier: '',
    purchase_date: new Date().toISOString().split('T')[0],
    purchase_price: 0.10,
    selling_price: 0.20
  })

  // Mobile Wizard Step for Add New Medicine (1: Basic Info, 2: Classification, 3: Initial Stock & Pricing)
  const [regMedWizardStep, setRegMedWizardStep] = useState<1 | 2 | 3>(1)
  const [regMedStepErrors, setRegMedStepErrors] = useState<{ [key: string]: string }>({})

  const validateRegMedStep = (step: 1 | 2 | 3): boolean => {
    const errors: { [key: string]: string } = {}
    if (step === 1) {
      if (!newMedForm.name.trim()) {
        errors.name = 'Medicine Name is required.'
      }
      if (!newMedForm.strength.trim()) {
        errors.strength = 'Strength is required (e.g. 500 mg).'
      }
      if (!newMedForm.dosage_form.trim()) {
        errors.dosage_form = 'Dosage Form is required.'
      }
    } else if (step === 2) {
      if (!newMedForm.category.trim()) {
        errors.category = 'Category / Therapeutic Class is required.'
      }
    } else if (step === 3) {
      if (!newMedForm.expiry_date) {
        errors.expiry_date = 'Expiry date is required.'
      } else {
        const todayDate = new Date().toISOString().split('T')[0]
        if (newMedForm.expiry_date <= todayDate) {
          errors.expiry_date = 'Expiry date must be in the future.'
        }
      }
      if (!newMedForm.quantity || Number(newMedForm.quantity) <= 0) {
        errors.quantity = 'Initial quantity must be at least 1.'
      }
      if (Number(newMedForm.purchase_price) < 0) {
        errors.purchase_price = 'Purchase cost cannot be negative.'
      }
      if (Number(newMedForm.selling_price) < 0) {
        errors.selling_price = 'Selling price cannot be negative.'
      }
      if (!newMedForm.min_threshold || Number(newMedForm.min_threshold) <= 0) {
        errors.min_threshold = 'Reorder level must be at least 1.'
      }
    }
    setRegMedStepErrors(errors)
    return Object.keys(errors).length === 0
  }

  // Receive Stock Form State (for selected existing medicine)
  const [receiveStockForm, setReceiveStockForm] = useState({
    batch_number: '',
    quantity: 100,
    min_threshold: 20,
    expiry_date: '2028-06-30',
    supplier: '',
    purchase_date: new Date().toISOString().split('T')[0],
    purchase_price: 0.15,
    selling_price: 0.30,
    invoice_number: '',
    notes: ''
  })

  // Add Supplier Form
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    contact_person: '',
    phone: '',
    email: '',
    address: '',
    status: 'Active'
  })

  // Edit Supplier Modal State
  const [editingSupplier, setEditingSupplier] = useState<any | null>(null)
  const [showEditSupplierModal, setShowEditSupplierModal] = useState(false)

  // Pharmacist Profile Modal & Dropdown State
  const [showProfileDropdown, setShowProfileDropdown] = useState(false)
  const [showNotificationDropdown, setShowNotificationDropdown] = useState(false)

  // Recent notifications preview for top bell dropdown
  const recentNotificationsPreview = useMemo(() => {
    const list: Array<{
      id: string
      title: string
      message: string
      time: string
      priority: 'CRITICAL' | 'WARNING' | 'INFO'
      is_read: boolean
      category: string
      raw_id?: string | number
    }> = []

    // 1. Raw DB Alerts
    alerts.forEach(a => {
      const isCrit = a.severity === 'CRITICAL' || a.alert_type === 'OUT_OF_STOCK' || a.alert_type === 'EXPIRED'
      list.push({
        id: `alert-${a.id || a.alert_id}`,
        raw_id: a.id || a.alert_id,
        title: a.alert_type === 'OUT_OF_STOCK'
          ? `Stockout: ${a.medicine_name}`
          : a.alert_type === 'EXPIRED'
            ? `Expired Batch: ${a.medicine_name}`
            : a.alert_type === 'LOW_STOCK'
              ? `Low Stock: ${a.medicine_name}`
              : a.alert_type === 'EXPIRING_SOON'
                ? `FEFO Expiry Soon: ${a.medicine_name}`
                : `Alert: ${a.medicine_name}`,
        message: a.message || 'Action required by pharmacist.',
        time: a.created_at || 'Recently',
        priority: isCrit ? 'CRITICAL' : 'WARNING',
        is_read: Boolean(a.is_read),
        category: 'inventory'
      })
    })

    // 2. Doctor Supply Requests
    pharmacyRequests.forEach(r => {
      const isPending = r.status === 'Pending' || r.status === 'Pending Pharmacy'
      list.push({
        id: `req-${r.requestId || r.id}`,
        title: `Dr Request: ${r.medicine || r.item_name || 'Supply'}`,
        message: `Requested by ${/^dr\.?\s/i.test(String(r.doctorName || r.doctor || '')) ? (r.doctorName || r.doctor) : `Dr. ${r.doctorName || r.doctor || 'Staff'}`}. Patient: ${r.patientName || 'Ward'}`,
        time: r.timestamp || r.created_at || 'Recently',
        priority: isPending ? 'CRITICAL' : 'INFO',
        is_read: !isPending,
        category: 'requests'
      })
    })

    // Sort unread first, then newest
    return list.sort((a, b) => {
      if (a.is_read !== b.is_read) return a.is_read ? 1 : -1
      return 0
    }).slice(0, 8)
  }, [alerts, pharmacyRequests])
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [profileModalTab, setProfileModalTab] = useState<'profile' | 'password'>('profile')
  const [profileTab, setProfileTab] = useState<'info' | 'security'>('info')
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    avatar_url: '',
    department: 'Hospital Central Pharmacy'
  })
  const [securityForm, setSecurityForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: ''
  })
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileSuccessMsg, setProfileSuccessMsg] = useState('')

  useEffect(() => {
    if (user) {
      setProfileForm({
        full_name: user.full_name || user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        avatar_url: user.avatar_url || '',
        department: user.department || 'Hospital Central Pharmacy'
      })
    }
  }, [user])

  useEffect(() => {
    const now = new Date()
    setHeaderDateString(now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))
    loadAllPharmacyData()
    fetchAdminPurchaseOrders()

    // Real-time automatic polling every 45s
    const interval = setInterval(() => {
      loadAllPharmacyData()
      fetchAdminPurchaseOrders()
    }, 45000)
    return () => clearInterval(interval)
  }, [])

  const loadAllPharmacyData = async () => {
    setLoading(true)
    try {
      const [rxRes, medRes, batchRes, supRes, alertRes, dispRes, debtsRes, custRes, salesRes, payRes, reqRes] = await Promise.allSettled([
        pharmacyService.getPrescriptionQueue(),
        pharmacyService.getMedicines(),
        pharmacyService.getBatches(),
        pharmacyService.getSuppliers(),
        pharmacyService.getAlerts(),
        pharmacyService.getReports('dispensing'),
        pharmacyService.getDebts(),
        pharmacyService.getCustomers(),
        pharmacyService.getSales(),
        pharmacyService.getPharmacyPayments(),
        pharmacyService.getPharmacyRequests()
      ])

      if (rxRes.status === 'fulfilled' && Array.isArray(rxRes.value)) setPrescriptions(rxRes.value)
      if (medRes.status === 'fulfilled' && Array.isArray(medRes.value)) setMedicines(medRes.value)
      if (batchRes.status === 'fulfilled' && Array.isArray(batchRes.value)) setBatches(batchRes.value)
      if (supRes.status === 'fulfilled' && Array.isArray(supRes.value)) setSuppliers(supRes.value)
      let fetchedAlerts: any[] = []
      if (alertRes.status === 'fulfilled' && Array.isArray(alertRes.value)) fetchedAlerts = [...alertRes.value]
      if (dispRes.status === 'fulfilled' && Array.isArray(dispRes.value)) setDispensingRecords(dispRes.value)

      if (debtsRes.status === 'fulfilled' && debtsRes.value) {
        const dData = debtsRes.value
        const list = Array.isArray(dData) ? dData : (dData.debts || dData.data || [])
        setDebtsList(list)
        if (dData.summary) {
          setDebtSummary(dData.summary)
        } else {
          const totalOut = list.reduce((sum: number, d: any) => sum + (Number(d.remaining_balance) || 0), 0)
          const totalCol = list.reduce((sum: number, d: any) => sum + (Number(d.paid_amount) || 0), 0)
          setDebtSummary({
            total_outstanding: totalOut,
            total_collected: totalCol,
            active_debtors: list.filter((d: any) => (Number(d.remaining_balance) || 0) > 0).length
          })
        }

        // Automatic Debt Reminders: Any unpaid invoice with <= 3 days remaining before Due Date
        const todayStr = getLocalIsoDate(0)
        const in3DaysStr = getLocalIsoDate(3)
        const debtAlerts = list
          .filter((d: any) => {
            const rem = Number(d.remaining_balance !== undefined ? d.remaining_balance : (Number(d.total_debt || d.amount || 0) - Number(d.paid_amount || 0)))
            return rem > 0 && d.due_date && d.due_date <= in3DaysStr
          })
          .map((d: any) => ({
            id: `debt-due-${d.id || d.invoice_no}`,
            alert_type: 'DEBT_REMINDER',
            medicine_id: d.id,
            medicine_name: `${d.patient_name} (${d.invoice_no})`,
            batch_number: d.invoice_no,
            alert_date: d.due_date,
            description: `Payment due on ${d.due_date}. Balance: $${Number(d.remaining_balance || d.amount || 0).toFixed(2)}`,
            severity: d.due_date < todayStr ? 'CRITICAL' : 'WARNING'
          }))

        fetchedAlerts = [...fetchedAlerts, ...debtAlerts]
      }
      setAlerts(fetchedAlerts)

      if (custRes.status === 'fulfilled' && custRes.value) {
        const cData = custRes.value
        const cList = Array.isArray(cData) ? cData : (cData.customers || cData.data || [])
        setCustomersList(cList)
      }

      if (salesRes.status === 'fulfilled' && salesRes.value) {
        const sData = salesRes.value
        const sList = Array.isArray(sData) ? sData : (sData.sales || sData.data || [])
        setSalesList(sList)
      }

      if (payRes.status === 'fulfilled' && payRes.value) {
        const pData = payRes.value
        const pList = Array.isArray(pData) ? pData : (pData.payments || pData.data || [])
        setPharmacyPaymentsList(pList)
      }

      if (reqRes.status === 'fulfilled' && Array.isArray(reqRes.value)) {
        setPharmacyRequests(reqRes.value)
      }
    } catch (err: any) {
      console.error('Error loading pharmacy dashboard data:', err)
    } finally {
      setLoading(false)
    }
  }

  // ================= ADMIN PURCHASE ORDERS (PHARMACY RECEIVE) =================
  const fetchAdminPurchaseOrders = async () => {
    setAdminPOsLoading(true)
    try {
      const res = await inventoryService.getPurchaseOrders()
      if (res?.data) {
        setAdminPurchaseOrders(res.data)
      }
    } catch (err) {
      console.error('Failed to fetch admin purchase orders:', err)
    } finally {
      setAdminPOsLoading(false)
    }
  }

  const openReceivePOModal = (po: any) => {
    setActiveReceivePO(po)
    setReceiveItems(
      (po.items || []).map((item: any) => ({
        id: item.id,
        item_name: item.item_name,
        quantity_ordered: item.quantity_ordered,
        quantity_received: item.quantity_ordered - (item.quantity_received || 0),
        quantity_damaged: 0,
        batch_number: item.batch_number || '',
        expiry_date: item.expiry_date || '2028-12-31',
        unit_price: item.unit_price,
        selling_price: item.selling_price
      }))
    )
    setShowReceivePOModal(true)
  }

  const handleConfirmReceivePO = async () => {
    if (!activeReceivePO) return
    for (const item of receiveItems) {
      if (Number(item.quantity_received || 0) > 0) {
        const expRes = validateFutureExpiryDate(item.expiry_date, true, `Expiry date for ${item.item_name || 'item'}`)
        if (!expRes.valid) {
          alert(`⚠️ ${expRes.error}`)
          return
        }
      }
    }
    setReceivingSubmitting(true)
    try {
      const payload = {
        received_items: receiveItems.map(i => ({
          id: i.id,
          quantity_ordered: i.quantity_ordered,
          quantity_received: Number(i.quantity_received) || 0,
          quantity_damaged: Number(i.quantity_damaged) || 0,
          batch_number: i.batch_number || `BAT-${Date.now().toString().slice(-4)}`,
          expiry_date: i.expiry_date || '2028-12-31',
          unit_price: i.unit_price,
          selling_price: i.selling_price
        })),
        received_date: new Date().toISOString().split('T')[0],
        received_by: pharmacistName || 'Pharmacist',
        location: 'Pharmacy Store',
        notes: 'Received by Pharmacist'
      }
      const res = await inventoryService.receivePurchaseOrder(activeReceivePO.id, payload)
      if (res?.success) {
        setToastMessage(`✓ PO ${activeReceivePO.po_number} received! Stock & Admin-approved prices are now LIVE in Inventory & Sales/POS.`)
        setTimeout(() => setToastMessage(''), 6000)
        setShowReceivePOModal(false)
        setActiveReceivePO(null)
        await Promise.all([fetchAdminPurchaseOrders(), loadAllPharmacyData()])
      } else {
        setToastMessage(`Failed: ${res?.error || 'Could not receive order.'}`)
        setTimeout(() => setToastMessage(''), 5000)
      }
    } catch (err: any) {
      setToastMessage(`Error: ${err?.response?.data?.error || err.message || 'Failed to receive order.'}`)
      setTimeout(() => setToastMessage(''), 5000)
    } finally {
      setReceivingSubmitting(false)
    }
  }

  // Open large View Items Modal
  const openViewItemsModal = (po: any) => {
    if (!po) return
    setViewingPharmacyPOItems(po)
  }

  // Toggle item checkmark (persists in localStorage until explicitly unchecked)
  const togglePOItemCheck = (key: string) => {
    setSelectedPOItemIds(prev => {
      const updated = { ...prev, [key]: !prev[key] }
      try {
        localStorage.setItem('pharmacy_po_checked_marks', JSON.stringify(updated))
      } catch (e) {
        console.error('Failed to save pharmacy PO marks:', e)
      }
      return updated
    })
  }

  // Toggle Mark All / Unmark All for currently viewed PO
  const toggleMarkAllInPO = (po: any) => {
    if (!po || !po.items) return
    const poKey = po.id || po.po_number || 'po'
    const items = po.items || []
    const anyUnchecked = items.some((it: any, idx: number) => !selectedPOItemIds[`${poKey}_${it.id ?? idx}`])
    setSelectedPOItemIds(prev => {
      const updated = { ...prev }
      items.forEach((it: any, idx: number) => {
        updated[`${poKey}_${it.id ?? idx}`] = anyUnchecked
      })
      try {
        localStorage.setItem('pharmacy_po_checked_marks', JSON.stringify(updated))
      } catch (e) {
        console.error('Failed to save pharmacy PO marks:', e)
      }
      return updated
    })
  }

  // Determine Payment Status condition: 'Paid' | 'Partial Paid' | 'Not Paid'
  const getPOPaymentCondition = (po: any): 'Paid' | 'Partial Paid' | 'Not Paid' => {
    if (!po) return 'Not Paid'
    const raw = (po.payment_status || '').toUpperCase().trim()
    const amountPaid = Number(po.amount_paid) || 0
    const totalAmount = Number(po.total_amount) || 0
    const debtBalance = Number(po.debt_balance)

    if (
      raw === 'PAID' ||
      (totalAmount > 0 && amountPaid >= totalAmount) ||
      (amountPaid > 0 && debtBalance === 0)
    ) {
      return 'Paid'
    }
    if (
      raw === 'PARTIALLY PAID' ||
      raw === 'PARTIAL PAID' ||
      raw === 'PARTIAL' ||
      (amountPaid > 0 && (totalAmount > amountPaid || debtBalance > 0))
    ) {
      return 'Partial Paid'
    }
    return 'Not Paid'
  }

  // Print Medicines & Quantity Manifest for Pharmacy PO
  const handlePrintPharmacyPOItems = (po: any) => {
    if (!po) return
    const printWindow = window.open('', '_blank', 'width=850,height=700')
    if (!printWindow) {
      window.print()
      return
    }
    const items = po.items || []
    const totalQty = items.reduce((s: number, i: any) => s + (Number(i.quantity_ordered ?? i.quantity) || 1), 0)
    const isRec = po.status === 'Received' || po.status === 'Completed'

    const rowsHtml = items.map((item: any, idx: number) => `
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 10px 12px; text-align: center; color: #64748b;">${idx + 1}</td>
        <td style="padding: 10px 12px; font-weight: bold; color: #0f172a;">${item.item_name}</td>
        <td style="padding: 10px 12px; color: #475569;">${item.category || 'Medicines'}</td>
        <td style="padding: 10px 12px; text-align: center; color: #64748b;">${item.unit || 'Boxes'}</td>
        <td style="padding: 10px 12px; text-align: center; font-weight: 800; font-size: 13px; color: #0284c7;">${item.quantity_ordered ?? item.quantity ?? 1}</td>
      </tr>
    `).join('')

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>PO_${po.po_number}_Medicines_List</title>
          <style>
            @media print {
              body { margin: 0; padding: 16px; }
              .no-print { display: none; }
            }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; padding: 28px; color: #1e293b; background: #fff; }
            .header { border-bottom: 2px solid #0284c7; padding-bottom: 16px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
            .hospital-name { font-size: 22px; font-weight: 900; color: #0f172a; letter-spacing: -0.5px; }
            .badge { display: inline-block; padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: 800; text-transform: uppercase; background: ${isRec ? '#ecfdf5; color: #047857;' : '#fffbeb; color: #b45309;'}; }
            .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; background: #f8fafc; padding: 16px; border-radius: 12px; margin-bottom: 24px; border: 1px solid #e2e8f0; font-size: 12px; }
            .grid-label { color: #64748b; font-size: 10px; font-weight: 800; text-transform: uppercase; margin-bottom: 2px; }
            .grid-val { font-weight: 800; color: #0f172a; font-size: 13px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th { background: #f1f5f9; padding: 10px 12px; text-align: left; font-size: 10.5px; text-transform: uppercase; color: #475569; font-weight: 800; letter-spacing: 0.5px; }
            .total-row { background: #f8fafc; font-weight: 800; border-top: 2px solid #cbd5e1; }
            .footer { margin-top: 40px; padding-top: 14px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="hospital-name">HOSPITAL MANAGEMENT SYSTEM</div>
              <div style="font-size: 12px; color: #64748b; margin-top: 3px;">Purchase Order Medicines & Quantity Manifest</div>
            </div>
            <div>
              <span class="badge">${isRec ? 'Received' : 'Pending'}</span>
            </div>
          </div>
          <div class="grid">
            <div><div class="grid-label">PO Number</div><div class="grid-val">${po.po_number}</div></div>
            <div><div class="grid-label">Supplier</div><div class="grid-val">${po.supplier_name}</div></div>
            <div><div class="grid-label">Order Date</div><div class="grid-val">${fmtD(po.order_date)}</div></div>
            <div><div class="grid-label">Expected Delivery</div><div class="grid-val">${fmtD(po.expected_delivery)}</div></div>
            <div><div class="grid-label">Payment Terms</div><div class="grid-val">${po.payment_method || 'Credit'}</div></div>
            <div><div class="grid-label">Status</div><div class="grid-val">${po.status || 'Ordered'}</div></div>
            <div><div class="grid-label">Total Items</div><div class="grid-val">${items.length} Medicines</div></div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width: 40px; text-align: center;">#</th>
                <th>Medicine / Supply Name</th>
                <th>Category</th>
                <th style="text-align: center;">Unit</th>
                <th style="text-align: center;">Quantity</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr class="total-row">
                <td colspan="4" style="padding: 12px; text-align: right; font-size: 12px; color: #334155;">TOTAL QUANTITY ORDERED:</td>
                <td style="padding: 12px; text-align: center; color: #0284c7; font-size: 15px; font-weight: 900;">${totalQty}</td>
              </tr>
            </tbody>
          </table>
          <div class="footer">
            <span>Printed on: ${new Date().toLocaleString()}</span>
            <span>Hospital Inventory & Pharmacy Supply Chain</span>
          </div>
        </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => {
      printWindow.print()
    }, 250)
  }

  // Export Medicines & Quantity to Excel CSV
  const handleExportPharmacyPOItemsExcel = (po: any) => {
    if (!po) return
    const isRec = po.status === 'Received' || po.status === 'Completed'
    const headers = ['#', 'PO Number', 'Supplier', 'Order Date', 'Expected Delivery', 'Medicine Name', 'Category', 'Unit', 'Quantity Ordered', 'Delivery Status', 'Payment Terms']
    const rows = (po.items || []).map((item: any, idx: number) => [
      idx + 1,
      `"${po.po_number}"`,
      `"${(po.supplier_name || '').replace(/"/g, '""')}"`,
      `"${po.order_date || ''}"`,
      `"${po.expected_delivery || ''}"`,
      `"${(item.item_name || '').replace(/"/g, '""')}"`,
      `"${(item.category || 'Medicines').replace(/"/g, '""')}"`,
      `"${(item.unit || 'Boxes').replace(/"/g, '""')}"`,
      item.quantity_ordered ?? item.quantity ?? 1,
      isRec ? 'Received' : 'Pending',
      `"${po.payment_method || 'Credit'}"`
    ])
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.setAttribute('download', `PO_${po.po_number}_Medicines_Manifest.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }


  // Real-time synchronization listener for physician shortage & restock requests
  useRealtimeSync({
    onEvent: (payload: RealtimePayload) => {
      if (
        payload.type === 'PHARMACY_PRESCRIPTION_REQUEST' ||
        payload.type === HMS_EVENTS.PRESCRIPTION_UPDATED ||
        payload.type === HMS_EVENTS.PAYMENT_UPDATED ||
        payload.type === 'PRESCRIPTION_CREATED'
      ) {
        loadAllPharmacyData()
        try {
          playRealtimeSound('ping')
        } catch (e) {}
        if (payload.type === 'PHARMACY_PRESCRIPTION_REQUEST') {
          showToast(`New Prescription Supply Request from ${payload.sender || 'Doctor'}: ${payload.data?.medicine || 'Medication'} for ${payload.patientName || 'Patient'}`)
        } else {
          showToast(`📋 New Prescription received for ${payload.patientName || 'Patient'}: Pending Payment (Ready to Collect)`)
        }
      }
    }
  })

  // Action handler for approving or rejecting a physician's supply request
  const handleUpdatePharmacyRequest = async (requestId: string, newStatus: 'Approved' | 'Rejected') => {
    setProcessingRequestId(requestId)
    try {
      await pharmacyService.updatePharmacyRequest(requestId, newStatus)
      showToast(`✓ Prescription supply request marked as ${newStatus}`)
      setPharmacyRequests(prev => prev.map(r => (r.requestId === requestId || r.id === requestId) ? { ...r, status: newStatus } : r))
    } catch (err: any) {
      alert(`Error updating request: ${err.message || 'Failed to update request'}`)
    } finally {
      setProcessingRequestId(null)
    }
  }

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(''), 4500)
  }

  const todayStr = useMemo(() => getLocalIsoDate(0), [])
  const tomorrowStr = useMemo(() => getLocalIsoDate(1), [])
  const in30DaysStr = useMemo(() => getLocalIsoDate(30), [])

  // Duplicate detection when user is typing in Add New Medicine
  useEffect(() => {
    if (!newMedForm.name.trim() || (modalViewMode !== 'ADD_NEW' && !isAddNewMedicineChecked)) {
      setDetectedDuplicate(null)
      return
    }

    const normInputName = newMedForm.name.trim().toLowerCase().replace(/\s+/g, ' ')
    const normInputStrength = (newMedForm.strength || '').trim().toLowerCase().replace(/\s+/g, '').replace(/(\d+)\s*(mg|g|mcg|ml|iu|iu\/ml|%)/gi, '$1$2')
    const normInputForm = (newMedForm.dosage_form || 'tablet').trim().toLowerCase().replace(/\s+/g, ' ')

    const match = medicines.find(m => {
      const mName = m.name.trim().toLowerCase().replace(/\s+/g, ' ')
      const mStrength = (m.strength || '').trim().toLowerCase().replace(/\s+/g, '').replace(/(\d+)\s*(mg|g|mcg|ml|iu|iu\/ml|%)/gi, '$1$2')
      const mForm = (m.dosage_form || 'tablet').trim().toLowerCase().replace(/\s+/g, ' ')

      return (
        mName === normInputName &&
        mForm === normInputForm &&
        (!normInputStrength || mStrength === normInputStrength)
      )
    })

    setDetectedDuplicate(match || null)
  }, [newMedForm.name, newMedForm.strength, newMedForm.dosage_form, modalViewMode, isAddNewMedicineChecked, medicines])

  // Selected Existing Medicine object in modal
  const selectedExistingMedicine = useMemo(() => {
    if (!selectedExistingMedId) return null
    return medicines.find(m => m.id === Number(selectedExistingMedId)) || null
  }, [selectedExistingMedId, medicines])

  // Existing batches for the selected existing medicine
  const selectedMedExistingBatches = useMemo(() => {
    if (!selectedExistingMedicine) return []
    return batches.filter(b => 
      b.medicine_id === selectedExistingMedicine.id ||
      b.medicine_name.toLowerCase() === selectedExistingMedicine.name.toLowerCase()
    ).sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
  }, [selectedExistingMedicine, batches])

  // Group all debts by customer so each customer appears ONLY ONCE in the main table
  const customerDebtsSummaryList = useMemo(() => {
    const customerMap = new Map<string, {
      customer_id: string
      customer_name: string
      phone: string
      registration_date: string
      total_debt: number
      total_paid: number
      remaining_balance: number
      invoices: any[]
      active_invoices_count: number
      cleared_invoices_count: number
      next_due_date: string | null
      status: 'Cleared' | 'Partially Paid' | 'Unpaid'
    }>()

    // 1. Process all debt records
    for (const debt of debtsList) {
      const cId = debt.patient_id || 'UNKNOWN'
      const cName = debt.patient_name || 'Customer'
      const phone = debt.phone || ''
      const isPayment = (debt.service_type === 'DEBT_REPAYMENT') ||
                        (debt.invoice_no || '').startsWith('TX-') ||
                        (debt.services_summary || '').toLowerCase().startsWith('debt repayment') ||
                        (debt.services_summary || '').toLowerCase().startsWith('repayment')

      if (!customerMap.has(cId)) {
        const matchingCust = customersList.find(c => c.patient_id === cId || c.full_name === cName)
        customerMap.set(cId, {
          customer_id: cId,
          customer_name: cName,
          phone: phone && phone !== 'N/A' ? phone : (matchingCust?.phone || 'N/A'),
          registration_date: matchingCust?.created_at || debt.created_at || debt.borrow_date || new Date().toISOString(),
          total_debt: 0,
          total_paid: 0,
          remaining_balance: 0,
          invoices: [],
          active_invoices_count: 0,
          cleared_invoices_count: 0,
          next_due_date: null,
          status: 'Unpaid'
        })
      }

      const custEntry = customerMap.get(cId)!
      custEntry.invoices.push(debt)

      if (!isPayment) {
        const totalAmt = Number(debt.total_debt || debt.amount || 0)
        const paidAmt = Number(debt.paid_amount || 0)
        const remAmt = Number(debt.remaining_balance !== undefined ? debt.remaining_balance : Math.max(0, totalAmt - paidAmt))

        custEntry.total_debt += totalAmt
        custEntry.total_paid += paidAmt
        custEntry.remaining_balance += remAmt
        if (remAmt > 0) {
          custEntry.active_invoices_count += 1
        } else {
          custEntry.cleared_invoices_count += 1
        }
      }
    }

    // 2. Finalize status and nearest unpaid due date for each customer
    const result = Array.from(customerMap.values()).map(cust => {
      const unpaidInvoices = cust.invoices.filter(i => {
        const isPayment = (i.service_type === 'DEBT_REPAYMENT') ||
                          (i.invoice_no || '').startsWith('TX-') ||
                          (i.services_summary || '').toLowerCase().startsWith('debt repayment') ||
                          (i.services_summary || '').toLowerCase().startsWith('repayment')
        if (isPayment) return false
        const total = Number(i.total_debt || i.amount || 0)
        const paid = Number(i.paid_amount || 0)
        const rem = Number(i.remaining_balance !== undefined ? i.remaining_balance : Math.max(0, total - paid))
        return rem > 0 && i.due_date
      })

      let nextDue: string | null = null
      if (unpaidInvoices.length > 0) {
        const sorted = [...unpaidInvoices].sort((a, b) => {
          const dateA = new Date(a.due_date).getTime()
          const dateB = new Date(b.due_date).getTime()
          if (isNaN(dateA)) return 1
          if (isNaN(dateB)) return -1
          return dateA - dateB
        })
        nextDue = sorted[0]?.due_date || null
      }

      let status: 'Cleared' | 'Partially Paid' | 'Unpaid' = 'Unpaid'
      if (cust.remaining_balance <= 0) {
        status = 'Cleared'
      } else if (cust.total_paid > 0) {
        status = 'Partially Paid'
      } else {
        status = 'Unpaid'
      }

      // 3. Build unified chronological transactions (both Debt and Payment transactions)
      const txList: any[] = []
      for (const inv of cust.invoices) {
        const isPayment = (inv.service_type === 'DEBT_REPAYMENT') ||
                          (inv.invoice_no || '').startsWith('TX-') ||
                          (inv.services_summary || '').toLowerCase().startsWith('debt repayment') ||
                          (inv.services_summary || '').toLowerCase().startsWith('repayment')

        if (isPayment) {
          txList.push({
            tx_type: 'PAYMENT',
            id: inv.id || inv.invoice_no,
            ref_no: inv.invoice_no,
            date: inv.borrow_date || inv.created_at,
            raw_date: new Date(inv.borrow_date || inv.created_at).getTime(),
            amount: Number(inv.total_debt || inv.amount || 0),
            payment_method: inv.payment_method || 'Cash',
            cashier: inv.recorded_by || inv.cashier || 'Staff Pharmacist',
            reference_no: inv.reference_no || '—',
            notes: inv.notes || '',
            status: 'Paid',
            original_record: inv
          })
        } else {
          txList.push({
            tx_type: 'DEBT',
            id: inv.id || inv.invoice_no,
            ref_no: inv.invoice_no,
            date: inv.borrow_date || inv.created_at,
            raw_date: new Date(inv.borrow_date || inv.created_at).getTime(),
            items: inv.items || [],
            services_summary: inv.services_summary || 'Medications on Credit',
            amount: Number(inv.total_debt || inv.amount || 0),
            paid_amount: Number(inv.paid_amount || 0),
            remaining_balance: Number(inv.remaining_balance !== undefined ? inv.remaining_balance : Math.max(0, (inv.total_debt || inv.amount || 0) - (inv.paid_amount || 0))),
            due_date: inv.due_date,
            status: inv.status,
            original_record: inv
          })
        }

        if (Array.isArray(inv.repayments)) {
          for (const rep of inv.repayments) {
            // Do NOT duplicate initial down payment as a separate payment transaction row
            if (rep.payment_method === 'Initial Deposit' || rep.notes?.toLowerCase().includes('initial')) {
              continue
            }
            txList.push({
              tx_type: 'PAYMENT',
              id: rep.transaction_id || `rep-${rep.date}-${rep.amount}`,
              ref_no: rep.transaction_id || rep.reference_no || `TX-${inv.invoice_no}`,
              date: rep.date,
              raw_date: new Date(rep.date).getTime(),
              amount: Number(rep.amount || 0),
              payment_method: rep.payment_method || 'Cash',
              cashier: rep.recorded_by || rep.cashier || 'Staff Pharmacist',
              reference_no: rep.reference_no || '—',
              notes: rep.notes || `Repayment for invoice #${inv.invoice_no}`,
              status: 'Paid',
              original_record: rep
            })
          }
        }
      }

      // Also check pharmacyPaymentsList for standalone payments of this customer
      const matchingPayments = pharmacyPaymentsList.filter(p => 
        p.patient_id === cust.customer_id && 
        (p.service_type === 'DEBT_REPAYMENT' || (p.invoice_no || '').startsWith('TX-')) &&
        !p.services_summary?.toLowerCase().includes('initial deposit') &&
        !p.notes?.toLowerCase().includes('initial deposit')
      )
      for (const pay of matchingPayments) {
        let meta: any = {}
        try {
          if (pay.items_json) {
            const parsed = JSON.parse(pay.items_json)
            meta = Array.isArray(parsed) ? {} : parsed
          }
        } catch (e) {}

        if (meta.payment_method === 'Initial Deposit' || meta.notes?.toLowerCase().includes('initial deposit')) {
          continue
        }

        const txId = meta.transaction_id || pay.invoice_no
        txList.push({
          tx_type: 'PAYMENT',
          id: pay.id || txId,
          ref_no: txId,
          date: meta.payment_date || pay.created_at,
          raw_date: new Date(meta.payment_date || pay.created_at).getTime(),
          amount: Number(meta.payment_amount || pay.amount || 0),
          payment_method: meta.payment_method || pay.payment_method || 'Cash',
          cashier: meta.cashier || pay.cashier || 'Staff Pharmacist',
          reference_no: meta.reference_no || '—',
          notes: meta.notes || pay.services_summary || '',
          status: 'Paid',
          original_record: pay
        })
      }

      // Deduplicate and merge transactions by unique identifier
      const mergedTxMap = new Map<string, any>()
      for (const tx of txList) {
        let key: string
        if (tx.tx_type === 'DEBT') {
          key = `DEBT-${(tx.ref_no || tx.id || '').toString().trim()}`
        } else {
          // Payment deduplication: match transaction ID/reference e.g. TX-174320, REF-174320, or raw ref
          const rawRef = (tx.ref_no || tx.id || '').toString().trim()
          const match = rawRef.match(/(?:TX|REF)-?(\d+)/i) || (tx.reference_no || '').toString().match(/(?:TX|REF)-?(\d+)/i)
          if (match) {
            key = `PAYMENT-${match[1]}`
          } else if (rawRef && rawRef !== '—') {
            key = `PAYMENT-${rawRef}`
          } else {
            const dayStr = tx.date ? new Date(tx.date).toISOString().slice(0, 10) : ''
            key = `PAYMENT-${tx.amount}-${dayStr}`
          }
        }

        if (!mergedTxMap.has(key)) {
          mergedTxMap.set(key, { ...tx })
        } else {
          // Merge to preserve the most complete metadata
          const existing = mergedTxMap.get(key)
          const cashier = (existing.cashier && existing.cashier !== 'Staff Pharmacist')
            ? existing.cashier
            : (tx.cashier || existing.cashier)
          const refNo = (existing.reference_no && existing.reference_no !== '—')
            ? existing.reference_no
            : (tx.reference_no && tx.reference_no !== '—' ? tx.reference_no : existing.reference_no)
          const notes = (existing.notes && existing.notes.trim() && !existing.notes.startsWith('Repayment for invoice'))
            ? existing.notes
            : (tx.notes && tx.notes.trim() ? tx.notes : existing.notes)
          const paymentMethod = (existing.payment_method && existing.payment_method !== 'Cash')
            ? existing.payment_method
            : (tx.payment_method || existing.payment_method)
          const displayRef = (existing.ref_no && existing.ref_no.startsWith('TX-'))
            ? existing.ref_no
            : (tx.ref_no && tx.ref_no.startsWith('TX-') ? tx.ref_no : existing.ref_no)

          mergedTxMap.set(key, {
            ...existing,
            ...tx,
            ref_no: displayRef,
            cashier,
            reference_no: refNo,
            notes,
            payment_method: paymentMethod,
            amount: existing.amount || tx.amount,
            date: existing.date || tx.date,
            raw_date: Math.max(existing.raw_date || 0, tx.raw_date || 0)
          })
        }
      }

      const dedupedTx = Array.from(mergedTxMap.values())

      // Sort chronological descending (latest transaction at top)
      dedupedTx.sort((a, b) => (b.raw_date || 0) - (a.raw_date || 0))

      return {
        ...cust,
        next_due_date: nextDue,
        status,
        transactions: dedupedTx
      }
    })

    return result
  }, [debtsList, customersList, pharmacyPaymentsList])

  // Current active customer statement details for the View Details modal
  const currentActiveCustomerDetails = useMemo(() => {
    if (!selectedCustomerForDebtDetails) return null
    return customerDebtsSummaryList.find(c => c.customer_id === selectedCustomerForDebtDetails.customer_id) || selectedCustomerForDebtDetails
  }, [selectedCustomerForDebtDetails, customerDebtsSummaryList])

  // Computed KPIs & Helpers
  const isRxCompleted = (p: any) => {
    const s = (p.status || '').toUpperCase()
    const ds = (p.dispense_status || '').toUpperCase()
    return s === 'DISPENSED' || s === 'COMPLETED' || s === 'MEDICATION COMPLETED' || s.includes('EXTERNAL') || ds === 'COMPLETED' || ds === 'FULLY DISPENSED' || ds === 'EXTERNAL_PHARMACY'
  }
  const isRxReady = (p: any) => {
    const isPaidOrStamped = (p.payment_status || '').toUpperCase() === 'PAID' || Boolean(p.reception_stamped) || Boolean(p.reception_verified)
    return !isRxCompleted(p) && isPaidOrStamped
  }

  const awaitingVerificationCount = useMemo(() => prescriptions.filter(p => !isRxCompleted(p) && !isRxReady(p)).length, [prescriptions])
  const readyToDispenseCount = useMemo(() => prescriptions.filter(p => isRxReady(p)).length, [prescriptions])
  const dispensedTodayCount = useMemo(() => prescriptions.filter(p => isRxCompleted(p)).length, [prescriptions])
  const lowStockCount = useMemo(() => medicines.filter(m => (m.valid_stock !== undefined ? m.valid_stock : m.quantity) > 0 && (m.valid_stock !== undefined ? m.valid_stock : m.quantity) <= m.min_threshold).length, [medicines])
  const outOfStockCount = useMemo(() => medicines.filter(m => (m.valid_stock !== undefined ? m.valid_stock : m.quantity) === 0).length, [medicines])
  const expiringSoonCount = useMemo(() => batches.filter(b => {
    const exp = (b.expiry_date || '').trim().slice(0, 10)
    return exp !== '' && exp >= todayStr && exp <= in30DaysStr && Number(b.quantity || 0) > 0
  }).length, [batches, todayStr, in30DaysStr])
  const expiredCount = useMemo(() => batches.filter(b => {
    const exp = (b.expiry_date || '').trim().slice(0, 10)
    return exp !== '' && exp < todayStr
  }).length, [batches, todayStr])

  // Helper: Identify prescriptions referred to an External Pharmacy ("Banaanka ka soo iibso")
  // External prescriptions are NEVER billed inside Hospital Medication Payments
  const isExternalPharmacyRx = (p: any): boolean => {
    const s = String(p?.status || '').toUpperCase()
    const ds = String(p?.dispense_status || '').toUpperCase()
    const ps = String(p?.payment_status || '').toUpperCase()
    const n = String(p?.notes || '').toUpperCase()
    return (
      ds === 'EXTERNAL_PHARMACY' ||
      ps.includes('EXTERNAL') ||
      s.includes('EXTERNAL') ||
      n.includes('[EXTERNAL PHARMACY]') ||
      (Array.isArray(p?.items) &&
        p.items.length > 0 &&
        p.items.every((it: any) => String(it?.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY'))
    )
  }

  // Only hospital-billable prescriptions appear in Medication Payments (excludes External Pharmacy & Cancelled)
  const billablePrescriptions = useMemo(
    () => prescriptions.filter(p => !isExternalPharmacyRx(p) && String(p?.status || '').toUpperCase() !== 'CANCELLED'),
    [prescriptions]
  )

  // Count of prescriptions with pending payment (patients who owe medication fees)
  const pendingMedicationPaymentsCount = useMemo(() => {
    return billablePrescriptions.filter(p => {
      const s = (p.status || '').toUpperCase()
      const ds = (p.dispense_status || '').toUpperCase()
      if (s === 'CANCELLED') return false

      const pPaid = Number(p.paid_amount || 0)
      const pItemsSum = (p.items && p.items.length > 0)
        ? p.items.reduce((sum: number, it: any) => {
            const uPrice = (Number(it.unit_price) > 0 && Number(it.unit_price) !== 5.0 && Number(it.unit_price) !== 12.0)
              ? Number(it.unit_price)
              : (() => {
                  const m = findMatchingInventoryMedicine(it.medicine_name || it.medication || '', medicines, { strength: it.strength, dosage_form: it.dosage_form })
                  return m ? Number(m.selling_price) : (Number(it.unit_price) > 0 ? Number(it.unit_price) : 0.50)
                })()
            return sum + ((Number(it.quantity) || 1) * uPrice)
          }, 0)
        : 0
      const pTotal = pItemsSum > 0 ? pItemsSum : Number(p.total_amount || 0)
      const pRem = Number(p.remaining_balance !== undefined ? p.remaining_balance : Math.max(0, Number((pTotal - pPaid).toFixed(2))))
      const payStatus = (p.payment_status || '').toUpperCase()

      if (payStatus === 'PAID' && pRem <= 0) return false
      const isCompleted = s === 'COMPLETED' || s === 'DISPENSED' || ds === 'COMPLETED' || ds === 'FULLY DISPENSED'
      if (isCompleted && pRem <= 0) return false

      return pRem > 0 || payStatus === 'UNPAID' || payStatus === 'PENDING' || payStatus === 'PARTIALLY_PAID' || !payStatus
    }).length
  }, [prescriptions, medicines])

  // 6 Financial Summary KPIs for Pharmacy Payments & Financial Management
  const paymentFinancialSummary = useMemo(() => {
    const curDate = new Date()
    const currentYear = curDate.getFullYear()
    const currentMonth = curDate.getMonth()
    const todayDateStr = curDate.toISOString().split('T')[0]
    const yestDate = new Date(curDate)
    yestDate.setDate(yestDate.getDate() - 1)
    const yestDateStr = yestDate.toISOString().split('T')[0]

    let totalIncome = 0
    let todayIncome = 0
    let yesterdayIncome = 0
    let thisMonthIncome = 0
    let lastMonthIncome = 0

    pharmacyPaymentsList.forEach(p => {
      const amt = Number(p.amount || 0)
      totalIncome += amt

      const pDate = p.created_at ? new Date(p.created_at) : null
      if (pDate && !isNaN(pDate.getTime())) {
        const dStr = pDate.toISOString().split('T')[0]
        if (dStr === todayDateStr) todayIncome += amt
        if (dStr === yestDateStr) yesterdayIncome += amt

        const pYear = pDate.getFullYear()
        const pMonth = pDate.getMonth()
        if (pYear === currentYear && pMonth === currentMonth) {
          thisMonthIncome += amt
        } else if (
          (currentMonth === 0 && pYear === currentYear - 1 && pMonth === 11) ||
          (pYear === currentYear && pMonth === currentMonth - 1)
        ) {
          lastMonthIncome += amt
        }
      }
    })

    const todayTrend = yesterdayIncome > 0
      ? { pct: Math.round((Math.abs(todayIncome - yesterdayIncome) / yesterdayIncome) * 100), isUp: todayIncome >= yesterdayIncome }
      : { pct: todayIncome > 0 ? 100 : 0, isUp: true }

    const monthTrend = lastMonthIncome > 0
      ? { pct: Math.round((Math.abs(thisMonthIncome - lastMonthIncome) / lastMonthIncome) * 100), isUp: thisMonthIncome >= lastMonthIncome }
      : { pct: thisMonthIncome > 0 ? 100 : 0, isUp: true }

    const totalDebtIssued = debtsList.reduce((sum, d) => sum + Number(d.total_debt || d.amount || 0), 0)
    const totalOutstandingDebt = debtsList.reduce((sum, d) => sum + Number(d.remaining_balance || 0), 0)
    const activeDebtorsCount = debtsList.filter(d => Number(d.remaining_balance || 0) > 0).length

    return {
      totalIncome,
      todayIncome,
      todayTrend,
      thisMonthIncome,
      monthTrend,
      lastMonthIncome,
      totalDebtIssued,
      totalOutstandingDebt,
      activeDebtorsCount
    }
  }, [pharmacyPaymentsList, debtsList])

  // Helper to parse purchased medicine cards for a ledger payment
  const parseLedgerPaymentMedicines = (payment: any, formularyMeds: any[] = []) => {
    if (!payment) return []

    let rawItems: any[] = []

    // 1. Array in payment.items
    if (Array.isArray(payment.items) && payment.items.length > 0) {
      rawItems = payment.items
    } else if (payment.items_json) {
      try {
        const parsed = typeof payment.items_json === 'string' ? JSON.parse(payment.items_json) : payment.items_json
        if (Array.isArray(parsed)) {
          rawItems = parsed
        } else if (parsed && Array.isArray(parsed.items)) {
          rawItems = parsed.items
        } else if (parsed && Array.isArray(parsed.itemsList)) {
          rawItems = parsed.itemsList
        }
      } catch (e) {}
    }

    if (rawItems.length > 0) {
      return rawItems.map(it => {
        let rawName = ''
        let itStrength = ''
        let itForm = ''
        let itQty = 1
        let itUnitPrice = 0
        let itSubtotal = 0

        if (typeof it === 'string') {
          rawName = it
          const medMatch = it.match(/medication=([^;]+)/i)
          if (medMatch) rawName = medMatch[1].trim()
          const qtyMatch = it.match(/(?:quantity_dispensed|quantity|qty)=(\d+)/i)
          if (qtyMatch) itQty = Number(qtyMatch[1])
          const subMatch = it.match(/subtotal=([\d.]+)/i)
          if (subMatch) itSubtotal = Number(subMatch[1])
        } else if (typeof it === 'object' && it !== null) {
          rawName = String(it.medication || it.name || it.medicine_name || it.medicine || it.item_name || 'Prescription Medicine').trim()
          itStrength = it.strength || ''
          itForm = it.dosage_form || it.form || ''
          itQty = Number(it.quantity_dispensed ?? it.quantity ?? it.qty ?? 1) || 1
          itUnitPrice = Number(it.unit_price ?? it.price ?? 0)
          itSubtotal = Number(it.subtotal ?? it.total_price ?? it.line_total ?? it.total ?? 0)
        }

        // Clean name of embedded form/strength in parentheses or suffix
        let cleanName = rawName
          .replace(/\((Tablet|Capsule|Syrup|Suspension|Injection|Vial|Ampoule|Ointment|Cream|Gel|Drops|Solution|Inhaler|Suppository|Sachet|Powder|Pills)\)/gi, '')
          .replace(/\b(Tablet|Capsule|Syrup|Suspension|Injection|Vial|Ampoule|Ointment|Cream|Gel|Drops|Solution|Inhaler|Suppository|Sachet|Powder|Pills)\b/gi, '')
          .replace(/(\d+(?:\.\d+)?\s*(?:mg|g|mcg|ml|iu|%)(?:\/\d+\s*(?:ml|g))?)/gi, '')
          .trim()
        if (!cleanName) cleanName = rawName

        // Extract Strength from rawName if missing
        if (!itStrength) {
          const strMatch = rawName.match(/(\d+(?:\.\d+)?\s*(?:mg|g|mcg|ml|iu|%)(?:\/\d+\s*(?:ml|g))?)/i)
          if (strMatch) {
            itStrength = strMatch[1]
          } else {
            const foundInFormulary = formularyMeds.find(m => (m.name || '').toLowerCase().includes(cleanName.toLowerCase()))
            if (foundInFormulary?.strength) itStrength = foundInFormulary.strength
          }
        }

        // Extract Form from rawName if missing
        if (!itForm) {
          const formMatch = rawName.match(/\b(Tablet|Capsule|Syrup|Suspension|Injection|Vial|Ampoule|Ointment|Cream|Gel|Drops|Solution|Inhaler|Suppository|Sachet|Powder|Pills)\b/i)
          if (formMatch) {
            itForm = formMatch[1]
          } else {
            const foundInFormulary = formularyMeds.find(m => (m.name || '').toLowerCase().includes(cleanName.toLowerCase()))
            if (foundInFormulary?.dosage_form) itForm = foundInFormulary.dosage_form
            else itForm = 'Tablet'
          }
        }

        if (itUnitPrice > 0 && itSubtotal === 0) {
          itSubtotal = itUnitPrice * itQty
        } else if (itSubtotal > 0 && itUnitPrice === 0) {
          itUnitPrice = itSubtotal / itQty
        } else if (itUnitPrice === 0 && itSubtotal === 0) {
          itSubtotal = Number(payment.amount || 0)
          itUnitPrice = itSubtotal / itQty
        }

        return {
          name: cleanName,
          strength: itStrength || 'Standard',
          form: itForm,
          quantity: itQty,
          unit_price: itUnitPrice,
          line_total: itSubtotal
        }
      })
    }

    // 2. Parse services_summary
    if (payment.services_summary && typeof payment.services_summary === 'string' && payment.services_summary !== 'Pharmacy Services & Medication') {
      const parts = payment.services_summary.split(',').map((s: string) => s.trim()).filter(Boolean)
      if (parts.length > 0) {
        const parsedParts = parts.map((part: string) => {
          let name = part
          let qty = 1
          const qtyMatch = part.match(/^(.*?)\s*\(x(\d+)\)$/i)
          if (qtyMatch) {
            name = qtyMatch[1].trim()
            qty = parseInt(qtyMatch[2], 10) || 1
          }

          let strength = ''
          const strMatch = name.match(/(\d+(?:\.\d+)?\s*(?:mg|g|mcg|ml|iu|%)(?:\/\d+\s*(?:ml|g))?)/i)
          if (strMatch) strength = strMatch[1]

          let form = 'Tablet'
          const formMatch = name.match(/\b(Tablet|Capsule|Syrup|Suspension|Injection|Vial|Ampoule|Ointment|Cream|Gel|Drops|Solution|Inhaler|Suppository|Sachet|Powder|Pills)\b/i)
          if (formMatch) form = formMatch[1]

          let cleanName = name
            .replace(/\((Tablet|Capsule|Syrup|Suspension|Injection|Vial|Ampoule|Ointment|Cream|Gel|Drops|Solution|Inhaler|Suppository|Sachet|Powder|Pills)\)/gi, '')
            .replace(/\b(Tablet|Capsule|Syrup|Suspension|Injection|Vial|Ampoule|Ointment|Cream|Gel|Drops|Solution|Inhaler|Suppository|Sachet|Powder|Pills)\b/gi, '')
            .replace(/(\d+(?:\.\d+)?\s*(?:mg|g|mcg|ml|iu|%)(?:\/\d+\s*(?:ml|g))?)/gi, '')
            .trim()
          if (!cleanName) cleanName = name

          if (!strength) {
            const foundInFormulary = formularyMeds.find(m => (m.name || '').toLowerCase().includes(cleanName.toLowerCase()))
            if (foundInFormulary?.strength) strength = foundInFormulary.strength
          }

          return {
            name: cleanName,
            strength: strength || 'Standard',
            form: form,
            quantity: qty
          }
        })

        const totalQty = parsedParts.reduce((acc: number, p: any) => acc + p.quantity, 0) || 1
        const totalAmt = Number(payment.amount || payment.total || 0)

        return parsedParts.map((p: any) => {
          const itemTotal = (totalAmt * (p.quantity / totalQty))
          const uPrice = itemTotal / p.quantity
          return {
            ...p,
            unit_price: uPrice,
            line_total: itemTotal
          }
        })
      }
    }

    // 3. Fallback
    const isDebt = payment.source === 'Debt Repayment' || payment.service_type === 'PHARMACY_DEBT'
    const isOTC = payment.source?.toLowerCase().includes('otc')
    const fallbackTitle = isDebt
      ? 'Customer Debt Account Repayment'
      : isOTC
        ? 'Direct OTC Pharmacy Sale'
        : (payment.services_summary || 'Pharmacy Medication Fulfillment')

    return [{
      name: fallbackTitle,
      strength: isDebt ? 'Installment' : 'Standard',
      form: isDebt ? 'Repayment' : 'Dispensation',
      quantity: 1,
      unit_price: Number(payment.amount || 0),
      line_total: Number(payment.amount || 0)
    }]
  }

  // Resolve Complete Official Receipt Information for Prescription Payments
  const resolvePharmacyReceiptData = (receipt: any): PharmacyReceiptData => {
    if (!receipt) return {}

    const invoiceNo = receipt.invoice_no || receipt.receipt_no || receipt.invoice || `INV-RX-${Date.now().toString().slice(-6)}`
    
    // Check if matching payment exists in pharmacyPaymentsList
    const matchingPayment = pharmacyPaymentsList.find(p => 
      (p.invoice_no && p.invoice_no === invoiceNo) || 
      (p.invoice && p.invoice === invoiceNo) || 
      (p.receipt_no && p.receipt_no === invoiceNo) ||
      (p.patient_id && p.patient_id === receipt.patient_id && Math.abs(Number(p.amount) - Number(receipt.amount)) < 0.01)
    )

    // Check if matching prescription exists in prescriptions
    const matchingPrescription = prescriptions.find(rx => 
      (receipt.prescription_id && (rx.id === Number(receipt.prescription_id) || rx.prescription_id === receipt.prescription_id)) ||
      (receipt.patient_id && (rx.patient_id === receipt.patient_id || rx.patient_name === receipt.patient_name))
    )

    // Patient info
    const patientName = receipt.patient_name || matchingPayment?.patient_name || matchingPrescription?.patient_name || 'Hospital Patient'
    const patientId = receipt.patient_id || matchingPayment?.patient_id || matchingPrescription?.patient_id || 'P-000'
    const doctorName = receipt.doctor_name || matchingPayment?.doctor_name || matchingPrescription?.doctor_name || 'Hospital Physician'
    const pharmacist = receipt.pharmacist_name || receipt.cashier || matchingPayment?.cashier || pharmacistName || 'Hassan Omar (Pharmacist)'
    const rxId = receipt.prescription_id || matchingPrescription?.prescription_id || (matchingPrescription?.id ? `RX-${matchingPrescription.id}` : '')

    // Payment & items
    const paymentMethod = receipt.payment_method || matchingPayment?.payment_method || 'Cash'
    const amountPaid = Number(receipt.amount !== undefined ? receipt.amount : (matchingPayment?.amount || receipt.total || 0))
    const totalAmount = Number(receipt.total_amount || matchingPayment?.total || matchingPrescription?.total_amount || amountPaid)
    const remainingBalance = Number(receipt.remaining_balance !== undefined ? receipt.remaining_balance : Math.max(0, totalAmount - amountPaid))

    // Items resolution
    let resolvedItems: any[] = []
    if (Array.isArray(receipt.items) && receipt.items.length > 0) {
      resolvedItems = receipt.items.map((it: any) => ({
        medication: it.medication || it.name || it.medicine_name || 'Prescription Item',
        strength: it.strength || '',
        dosage_form: it.dosage_form || it.form || '',
        quantity_dispensed: Number(it.quantity_dispensed ?? it.quantity ?? 1),
        unit_price: Number(it.unit_price ?? it.price ?? 0),
        subtotal: Number(it.subtotal ?? it.line_total ?? 0)
      }))
    } else if (matchingPayment) {
      const parsed = parseLedgerPaymentMedicines(matchingPayment, medicines)
      resolvedItems = parsed.map((it: any) => ({
        medication: it.name || it.medication,
        strength: it.strength || '',
        dosage_form: it.form || it.dosage_form || '',
        quantity_dispensed: it.quantity,
        unit_price: it.unit_price,
        subtotal: it.line_total
      }))
    }

    if (resolvedItems.length === 0 && matchingPrescription) {
      if (Array.isArray(matchingPrescription.items) && matchingPrescription.items.length > 0) {
        resolvedItems = matchingPrescription.items.map((it: any) => ({
          medication: it.medicine_name || it.medication || 'Medication Item',
          strength: it.strength || '',
          dosage_form: it.dosage_form || 'Unit',
          quantity_dispensed: it.quantity || 1,
          unit_price: Number(it.unit_price) > 0 ? Number(it.unit_price) : 0.50,
          subtotal: Number(it.total_price || (it.quantity * (Number(it.unit_price) || 0.50)))
        }))
      } else if (matchingPrescription.medication) {
        const qty = Number(matchingPrescription.dispensed_quantity || matchingPrescription.quantity || 1)
        const unit = amountPaid > 0 ? (amountPaid / qty) : 0.50
        resolvedItems = [{
          medication: matchingPrescription.medication,
          strength: matchingPrescription.strength || '',
          dosage_form: (matchingPrescription as any).dosage_form || 'Dose',
          quantity_dispensed: qty,
          unit_price: unit,
          subtotal: amountPaid > 0 ? amountPaid : (unit * qty)
        }]
      }
    }

    if (resolvedItems.length === 0) {
      resolvedItems = [{
        medication: receipt.reason || receipt.notes || 'Prescription Medication Dispensation',
        strength: '',
        dosage_form: 'Prescription Item',
        quantity_dispensed: 1,
        unit_price: amountPaid,
        subtotal: amountPaid
      }]
    }

    // Reason / Purpose
    const reasonText = receipt.reason || receipt.notes || matchingPayment?.notes || 
      (rxId ? `Prescription Dispensation & Medication Payment (${rxId})` : 'Prescription Medication Dispensation & Billing')

    return {
      invoice_no: invoiceNo,
      receipt_no: invoiceNo,
      created_at: receipt.created_at || receipt.date || matchingPayment?.created_at || matchingPayment?.date || new Date().toISOString(),
      patient_name: patientName,
      patient_id: patientId,
      doctor_name: doctorName,
      pharmacist_name: pharmacist,
      payment_method: paymentMethod,
      prescription_id: rxId,
      reason: reasonText,
      items: resolvedItems,
      amount: amountPaid,
      total_amount: totalAmount,
      remaining_balance: remainingBalance,
      status: remainingBalance <= 0 ? 'Paid' : 'Partial'
    }
  }

  // Resolve Complete Official Receipt Information for POS OTC Sales
  const resolveSaleReceiptData = (sale: any): PharmacyReceiptData => {
    if (!sale) return {}
    const invoiceNo = sale.invoice_no || sale.invoice || sale.receipt_no || `INV-POS-${Date.now().toString().slice(-6)}`
    const customerName = sale.customer_name || sale.patient_name || 'Walk-in Customer (OTC)'
    const customerId = sale.customer_id || sale.patient_id || 'OTC-GUEST'
    const cashier = sale.cashier || sale.pharmacist_name || pharmacistName || 'Staff Pharmacist'
    const paymentMethod = sale.payment_method || 'Cash'
    const totalAmount = Number(sale.total_amount || sale.total || sale.amount || 0)
    const amountPaid = Number(sale.paid_amount !== undefined ? sale.paid_amount : (sale.amount || totalAmount))
    const discount = Number(sale.discount || 0)
    const remainingBalance = Number(sale.remaining_balance !== undefined ? sale.remaining_balance : Math.max(0, totalAmount - amountPaid))

    let items: any[] = []
    if (Array.isArray(sale.items) && sale.items.length > 0) {
      items = sale.items.map((it: any) => ({
        medication: it.medication || it.name || it.medicine_name || 'Medicine Item',
        strength: it.strength || '',
        dosage_form: it.dosage_form || it.form || '',
        quantity_dispensed: Number(it.quantity_dispensed ?? it.quantity ?? 1),
        unit_price: Number(it.unit_price ?? it.price ?? 0),
        subtotal: Number(it.subtotal ?? it.line_total ?? 0)
      }))
    } else if (sale.items_json) {
      try {
        const parsed = typeof sale.items_json === 'string' ? JSON.parse(sale.items_json) : sale.items_json
        const rawArr = Array.isArray(parsed) ? parsed : (parsed.items || [])
        items = rawArr.map((it: any) => ({
          medication: it.medication || it.name || it.medicine_name || 'Medicine Item',
          strength: it.strength || '',
          dosage_form: it.dosage_form || it.form || '',
          quantity_dispensed: Number(it.quantity_dispensed ?? it.quantity ?? 1),
          unit_price: Number(it.unit_price ?? it.price ?? 0),
          subtotal: Number(it.subtotal ?? it.line_total ?? 0)
        }))
      } catch (e) {}
    }

    if (items.length === 0) {
      items = [{
        medication: sale.notes || 'OTC Medicine Direct Sale',
        quantity_dispensed: 1,
        unit_price: amountPaid,
        subtotal: amountPaid
      }]
    }

    return {
      invoice_no: invoiceNo,
      receipt_no: invoiceNo,
      created_at: sale.created_at || sale.sale_date || sale.date || new Date().toISOString(),
      patient_name: customerName,
      patient_id: customerId,
      doctor_name: 'Over-the-Counter (OTC)',
      pharmacist_name: cashier,
      payment_method: paymentMethod,
      reason: sale.notes || 'Direct Over-the-Counter (OTC) Pharmacy Sale',
      items: items,
      amount: amountPaid,
      total_amount: totalAmount,
      discount: discount,
      remaining_balance: remainingBalance,
      status: 'Paid'
    }
  }

  // Filtered Prescriptions - Active Medication vs Medication Completed Archive
  const filteredPrescriptions = useMemo(() => {
    return prescriptions.filter(rx => {
      const isPaid = (rx.payment_status || '').toUpperCase() === 'PAID' || rx.reception_verified || rx.reception_stamped || rx.status === 'Active Medication'
      const remainingQty = (rx as any).remaining_quantity !== undefined ? (rx as any).remaining_quantity : (rx.quantity || 1)
      const isCompleted = isRxCompleted(rx)
      const isReady = isRxReady(rx)
      const isPendingReception = !isCompleted && !isReady

      if (prescriptionTab === 'ready' || prescriptionTab === 'active') {
        // Only show prescriptions that are ready to dispense (reception stamped/verified and not dispensed)
        if (!isReady) return false
      } else if (prescriptionTab === 'pending') {
        // Only show prescriptions awaiting reception verification/payment
        if (!isPendingReception) return false
      } else if (prescriptionTab === 'dispensed' || prescriptionTab === 'completed') {
        // Only show completed/dispensed prescriptions in the archive
        if (!isCompleted) return false
      }
      // If prescriptionTab === 'queue', show all prescriptions in the queue

      if (searchQuery) {
        const q = searchQuery.toLowerCase()
        return (
          (rx.patient_name || '').toLowerCase().includes(q) ||
          (rx.patient_id || '').toLowerCase().includes(q) ||
          (rx.prescription_id || '').toLowerCase().includes(q) ||
          (rx.medication || '').toLowerCase().includes(q) ||
          (rx.doctor_name || '').toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [prescriptions, prescriptionTab, searchQuery])

  // Filtered Medicines
  const filteredMedicines = useMemo(() => {
    return medicines.filter(m => {
      const currentValidStock = m.valid_stock !== undefined ? m.valid_stock : m.quantity
      if (inventoryTab === 'low_stock' && (currentValidStock <= 0 || currentValidStock > m.min_threshold)) return false
      if (inventoryTab === 'out_of_stock' && currentValidStock > 0) return false

      if (searchQuery) {
        const q = searchQuery.toLowerCase()
        return (
          m.name.toLowerCase().includes(q) ||
          m.generic_name?.toLowerCase().includes(q) ||
          m.brand?.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.supplier?.toLowerCase().includes(q) ||
          m.barcode?.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [medicines, inventoryTab, searchQuery])

  // Filtered Batches
  const filteredBatches = useMemo(() => {
    return batches.filter(b => {
      const exp = (b.expiry_date || '').trim().slice(0, 10)
      if (inventoryTab === 'expiring_soon' && (!exp || exp < todayStr || exp > in30DaysStr || Number(b.quantity || 0) <= 0)) return false
      if (inventoryTab === 'expired' && (!exp || exp >= todayStr)) return false

      if (searchQuery) {
        const q = searchQuery.toLowerCase()
        return (
          b.batch_number.toLowerCase().includes(q) ||
          b.medicine_name.toLowerCase().includes(q) ||
          b.supplier?.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [batches, inventoryTab, searchQuery, todayStr, in30DaysStr])

  // Filtered Suppliers
  const filteredSuppliers = useMemo(() => {
    return suppliers.filter(s => {
      if (supplierTab === 'active' && s.status !== 'Active') return false
      if (supplierTab === 'inactive' && s.status === 'Active') return false

      if (searchQuery) {
        const q = searchQuery.toLowerCase()
        return (
          s.name.toLowerCase().includes(q) ||
          s.contact_person?.toLowerCase().includes(q) ||
          s.supplier_id?.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [suppliers, supplierTab, searchQuery])

  // Filtered Alerts
  const filteredAlerts = useMemo(() => {
    return alerts.filter(a => {
      if (alertTab === 'low_stock' && a.alert_type !== 'LOW_STOCK') return false
      if (alertTab === 'out_of_stock' && a.alert_type !== 'OUT_OF_STOCK') return false
      if (alertTab === 'expiring_soon' && a.alert_type !== 'EXPIRING_SOON') return false
      if (alertTab === 'expired' && a.alert_type !== 'EXPIRED') return false
      return true
    })
  }, [alerts, alertTab])

  // FEFO Available Batches for Selected Prescription
  const availableFEFOBatches = useMemo(() => {
    if (!selectedPrescription) return []
    return batches.filter(b => 
      b.medicine_name.toLowerCase().includes(selectedPrescription.medication.toLowerCase()) ||
      selectedPrescription.medication.toLowerCase().includes(b.medicine_name.toLowerCase())
    ).sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
  }, [selectedPrescription, batches])

  // Handle Open Dispense Modal
  const openDispenseModal = (rx: PrescriptionItem) => {
    setSelectedPrescription(rx)
    setDispenseQty(rx.quantity || 1)
    setDispenseNotes('')

    const medBatches = batches.filter(b => 
      b.medicine_name.toLowerCase().includes(rx.medication.toLowerCase()) ||
      rx.medication.toLowerCase().includes(b.medicine_name.toLowerCase())
    ).sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))

    if (medBatches.length > 0) {
      setDispenseSelectedBatch(medBatches[0].batch_id)
    } else {
      setDispenseSelectedBatch('')
    }
  }



  // Handle Dispense Submit (Strict Payment verification, FEFO, & Reception Stamped)
  const handleDispenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPrescription) return

    const isPaid = (selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped
    if (!isPaid) {
      alert('Dispensing Blocked: Payment for this prescription is still pending. Please collect medication payment in Pharmacy Billing before dispensing.')
      return
    }

    const qtyRes = validateQuantity(dispenseQty, 'Dispensed medication quantity')
    if (!qtyRes.valid) {
      alert(qtyRes.error || 'Please enter a valid whole number for dispensed quantity.')
      return
    }

    setDispensingInProgress(true)
    try {
      const rxId = selectedPrescription.prescription_id || selectedPrescription.id
      const pharmacistName = user?.name || 'Staff Pharmacist'
      const dispenseDate = new Date().toISOString()
      const officialRemarks = dispenseNotes 
        ? `${dispenseNotes} [STAMP: OFFICIAL NAAFIC SPECIALIST HOSPITAL PHARMACY DISPENSED]` 
        : '[STAMP: OFFICIAL NAAFIC SPECIALIST HOSPITAL PHARMACY DISPENSED]'

      await pharmacyService.dispensePrescription({
        prescription_id: rxId,
        patient_id: selectedPrescription.patient_id,
        pharmacist_name: pharmacistName,
        batch_id: dispenseSelectedBatch || undefined,
        quantity: dispenseQty,
        notes: officialRemarks
      })

      // Broadcast completion event across hospital system
      broadcastRealtimeEvent({
        type: HMS_EVENTS.PRESCRIPTION_UPDATED,
        sender: `${pharmacistName} (Pharmacy)`,
        patientName: selectedPrescription.patient_name,
        patientId: selectedPrescription.patient_id,
        message: `Medication ${selectedPrescription.medication} officially DISPENSED for ${selectedPrescription.patient_name}. Treatment completed.`
      })

      showToast(`✓ Prescription ${rxId} dispensed and stamped successfully! Treatment complete.`)
      setSelectedPrescription(null)
      loadAllPharmacyData()
    } catch (err: any) {
      alert(`Dispensing error: ${err?.response?.data?.detail || err?.message || 'Failed to dispense medication'}`)
    } finally {
      setDispensingInProgress(false)
    }
  }


  // Open Unified Add / Receive Stock Modal
  const openAddStockModalForMedicine = (med: any) => {
    setSelectedMedicineForDetails(null)
    setModalViewMode('RECEIVE_STOCK')
    setIsAddNewMedicineChecked(false)
    setSelectedExistingMedId(String(med.id))
    setExistingMedSearch('')
    setReceiveStockForm({
      batch_number: `BAT-${Date.now().toString().slice(-4)}`,
      quantity: 100,
      min_threshold: med.min_threshold || 20,
      expiry_date: '2028-06-30',
      supplier: med.supplier || '',
      purchase_date: new Date().toISOString().split('T')[0],
      purchase_price: med.purchase_price || 0.10,
      selling_price: med.selling_price || 0.20,
      invoice_number: '',
      notes: ''
    })
    setShowUnifiedAddModal(true)
  }

  // Handle Submit for Receiving Stock on Existing Medicine
  const handleReceiveStockSubmit = async (e?: React.FormEvent, receiveAnother: boolean = false) => {
    if (e) e.preventDefault()
    if (!selectedExistingMedicine) {
      alert('Please select an existing medicine.')
      return
    }

    const batchRes = validateText(receiveStockForm.batch_number, 'Batch number', 1, 50, true)
    if (!batchRes.valid) {
      alert(batchRes.error || 'Batch number is required.')
      return
    }

    if (!receiveStockForm.expiry_date) {
      alert('Expiry Date is required.')
      return
    }

    const todayDate = new Date().toISOString().split('T')[0]
    if (receiveStockForm.expiry_date <= todayDate) {
      alert('Expiry date must be in the future.')
      return
    }

    const qtyRes = validateQuantity(receiveStockForm.quantity, 'Quantity received')
    if (!qtyRes.valid || qtyRes.value <= 0) {
      alert('Quantity received must be greater than zero.')
      return
    }

    const buyPriceRes = validateAmount(receiveStockForm.purchase_price, 'Unit purchase cost', 0)
    if (!buyPriceRes.valid || buyPriceRes.value < 0) {
      alert('Unit purchase cost cannot be negative.')
      return
    }

    const sellPriceRes = validateAmount(receiveStockForm.selling_price, 'Selling price', 0)
    if (!sellPriceRes.valid || sellPriceRes.value < 0) {
      alert('Selling price cannot be negative.')
      return
    }

    if (sellPriceRes.value < buyPriceRes.value) {
      const confirmSellLower = window.confirm(
        `Warning: The selling price ($${sellPriceRes.value.toFixed(2)}) is lower than the unit purchase cost ($${buyPriceRes.value.toFixed(2)}).\n\nDo you wish to proceed with saving this stock?`
      )
      if (!confirmSellLower) return
    }

    try {
      if (receiveStockForm.min_threshold && selectedExistingMedicine && receiveStockForm.min_threshold !== selectedExistingMedicine.min_threshold) {
        try {
          await pharmacyService.updateMedicine(selectedExistingMedicine.id, { min_threshold: receiveStockForm.min_threshold })
        } catch (_) {}
      }
      const res = await pharmacyService.receiveStock({
        medicine_id: selectedExistingMedicine.id,
        medicine_name: selectedExistingMedicine.name,
        batch_number: batchRes.value,
        quantity: qtyRes.value,
        min_threshold: receiveStockForm.min_threshold,
        expiry_date: receiveStockForm.expiry_date,
        supplier: receiveStockForm.supplier,
        purchase_date: receiveStockForm.purchase_date,
        purchase_price: buyPriceRes.value,
        selling_price: sellPriceRes.value,
        invoice_number: receiveStockForm.invoice_number,
        notes: receiveStockForm.notes
      })

      showToast(res.message || `✓ Stock received for ${selectedExistingMedicine.name} (+${qtyRes.value} Units).`)
      await loadAllPharmacyData()

      if (receiveAnother) {
        // Reset stock receive form to receive another batch, keeping the modal open
        setReceiveStockForm(prev => ({
          ...prev,
          batch_number: `BAT-${Date.now().toString().slice(-4)}`,
          quantity: 100,
          invoice_number: prev.invoice_number,
          notes: ''
        }))
      } else {
        setShowUnifiedAddModal(false)
        setSelectedExistingMedId('')
      }
    } catch (err: any) {
      alert(`Error receiving stock: ${err.message}`)
    }
  }

  // Handle Submit for Adding New Medicine Master
  const handleAddNewMedicineSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const nameRes = validateNonNumericText(newMedForm.name, 'Medicine name', 2, 100, true)
    if (!nameRes.valid) {
      alert(nameRes.error || 'Medicine name must contain text letters (numbers alone are not allowed).')
      return
    }
    if (newMedForm.category && newMedForm.category.trim() !== '') {
      const catRes = validateNonNumericText(newMedForm.category, 'Category', 2, 80, false)
      if (!catRes.valid) { alert(catRes.error); return }
    }
    const minThrRes = validateQuantity(newMedForm.min_threshold, 'Minimum stock alert threshold')
    if (!minThrRes.valid) { alert(minThrRes.error); return }

    if (!newMedForm.expiry_date) {
      alert('Expiry date is required for stock entry.')
      return
    }

    const todayDate = new Date().toISOString().split('T')[0]
    if (newMedForm.expiry_date <= todayDate) {
      alert('Expiry date must be in the future.')
      return
    }

    const qtyRes = validateQuantity(newMedForm.quantity, 'Initial quantity')
    if (!qtyRes.valid || qtyRes.value <= 0) {
      alert('Initial quantity must be greater than zero.')
      return
    }

    const buyPriceRes = validateAmount(newMedForm.purchase_price, 'Purchase price', 0)
    if (!buyPriceRes.valid || buyPriceRes.value < 0) {
      alert('Purchase price cannot be negative.')
      return
    }

    const sellPriceRes = validateAmount(newMedForm.selling_price, 'Selling price', 0)
    if (!sellPriceRes.valid || sellPriceRes.value < 0) {
      alert('Selling price cannot be negative.')
      return
    }

    if (sellPriceRes.value < buyPriceRes.value) {
      const confirmSellLower = window.confirm(
        `Warning: The selling price ($${sellPriceRes.value.toFixed(2)}) is lower than the purchase cost ($${buyPriceRes.value.toFixed(2)}).\n\nDo you wish to proceed?`
      )
      if (!confirmSellLower) return
    }

    try {
      const res = await pharmacyService.createMedicine({
        ...newMedForm,
        name: nameRes.value,
        quantity: qtyRes.value,
        purchase_price: buyPriceRes.value,
        selling_price: sellPriceRes.value,
        allow_merge: true
      })

      showToast(res.message || `✓ Medicine '${nameRes.value}' registered successfully!`)
      await loadAllPharmacyData()

      // Requirement 4: After saving, automatically select the new medicine and continue directly to Receive Stock
      const newMedId = res.medicine?.id ? String(res.medicine.id) : ''
      if (newMedId) {
        setSelectedExistingMedId(newMedId)
      } else {
        const found = medicines.find(m => m.name.toLowerCase() === nameRes.value.toLowerCase())
        if (found) setSelectedExistingMedId(String(found.id))
      }

      setModalViewMode('RECEIVE_STOCK')
      setIsAddNewMedicineChecked(false)
      setDetectedDuplicate(null)

      setReceiveStockForm({
        batch_number: `BAT-${Date.now().toString().slice(-4)}`,
        quantity: 100,
        min_threshold: newMedForm.min_threshold || 20,
        expiry_date: '2028-06-30',
        supplier: newMedForm.supplier || '',
        purchase_date: new Date().toISOString().split('T')[0],
        purchase_price: buyPriceRes.value,
        selling_price: sellPriceRes.value,
        invoice_number: '',
        notes: ''
      })

      setNewMedForm({
        name: '',
        generic_name: '',
        brand: '',
        strength: '',
        dosage_form: 'Tablet',
        category: 'Antibiotics',
        quantity: 100,
        min_threshold: 25,
        barcode: '',
        image_url: '',
        batch_number: '',
        expiry_date: '2028-12-31',
        supplier: '',
        purchase_date: new Date().toISOString().split('T')[0],
        purchase_price: 0.10,
        selling_price: 0.20
      })
    } catch (err: any) {
      alert(`Error creating medicine: ${err.message}`)
    }
  }

  // Handle Package Scan Complete from Scanner Modal
  // Handle Package Scan Complete from AI Medicine Recognition Modal
  const handleScanComplete = (scanned: ScannedMedicineData) => {
    setShowScannerModal(false)
    const scannedBarcode = (scanned.barcode || '').trim()

    // 1. Check if matched_medicine_id was passed or scanned barcode exists in current medicines
    let match = scanned.matched_medicine_id 
      ? medicines.find(m => m.id === scanned.matched_medicine_id)
      : (scannedBarcode ? medicines.find(m => m.barcode && m.barcode.trim() === scannedBarcode) : null)

    // 2. Fallback check by normalized name + strength + form
    if (!match && scanned.name) {
      const normScannedName = scanned.name.trim().toLowerCase().replace(/\s+/g, ' ')
      const normScannedBrand = (scanned.brand || '').trim().toLowerCase().replace(/\s+/g, ' ')
      const normScannedStrength = (scanned.strength || '').trim().toLowerCase().replace(/\s+/g, '').replace(/(\d+)\s*(mg|g|mcg|ml|iu|iu\/ml|%)/gi, '$1$2')
      const normScannedForm = (scanned.dosage_form || 'tablet').trim().toLowerCase().replace(/\s+/g, ' ')

      match = medicines.find(m => {
        const mName = m.name.trim().toLowerCase().replace(/\s+/g, ' ')
        const mStrength = (m.strength || '').trim().toLowerCase().replace(/\s+/g, '').replace(/(\d+)\s*(mg|g|mcg|ml|iu|iu\/ml|%)/gi, '$1$2')
        const mForm = (m.dosage_form || 'tablet').trim().toLowerCase().replace(/\s+/g, ' ')
        return (mName === normScannedName || (normScannedBrand && mName.includes(normScannedBrand))) && mForm === normScannedForm && (!normScannedStrength || mStrength === normScannedStrength)
      })
    }

    if (match) {
      // Medicine exists: Auto-select the medicine and load its stock information
      setModalViewMode('RECEIVE_STOCK')
      setIsAddNewMedicineChecked(false)
      setSelectedExistingMedId(String(match.id))
      setReceiveStockForm(prev => ({
        ...prev,
        batch_number: scanned.batch_number || `BAT-${Date.now().toString().slice(-4)}`,
        quantity: Number(scanned.quantity) > 0 ? Number(scanned.quantity) : 100,
        min_threshold: Number(scanned.min_threshold) > 0 ? Number(scanned.min_threshold) : (match.min_threshold || 20),
        expiry_date: scanned.expiry_date || prev.expiry_date || '2028-06-30',
        supplier: scanned.supplier || match.supplier || prev.supplier || '',
        purchase_date: scanned.purchase_date || new Date().toISOString().split('T')[0],
        purchase_price: scanned.purchase_price !== undefined && scanned.purchase_price > 0 ? scanned.purchase_price : (match.purchase_price || 0.15),
        selling_price: scanned.selling_price !== undefined && scanned.selling_price > 0 ? scanned.selling_price : (match.selling_price || 0.30),
        invoice_number: prev.invoice_number || '',
        notes: prev.notes || ''
      }))
      showToast(`✓ AI Match (${scanned.recognition_method || 'Vision'}): ${match.name} auto-selected. Ready to receive stock!`)
    } else {
      // Medicine does not exist: Open the "Add New Medicine" form, prefill extracted AI fields
      setModalViewMode('ADD_NEW')
      setIsAddNewMedicineChecked(true)
      setSelectedExistingMedId('')
      setNewMedForm(prev => ({
        ...prev,
        name: scanned.brand ? `${scanned.brand} ${scanned.strength} (${scanned.dosage_form})` : (scanned.name || ''),
        generic_name: scanned.generic_name || '',
        brand: scanned.brand || '',
        strength: scanned.strength || '',
        dosage_form: scanned.dosage_form || 'Tablet',
        category: scanned.category || 'General',
        quantity: Number(scanned.quantity) > 0 ? Number(scanned.quantity) : 100,
        min_threshold: Number(scanned.min_threshold) > 0 ? Number(scanned.min_threshold) : 20,
        barcode: scannedBarcode || scanned.barcode || '',
        batch_number: scanned.batch_number || '',
        expiry_date: scanned.expiry_date || '2028-12-31',
        supplier: scanned.supplier || '',
        purchase_date: scanned.purchase_date || new Date().toISOString().split('T')[0],
        purchase_price: scanned.purchase_price || 0.15,
        selling_price: scanned.selling_price || 0.30
      }))
      showToast(`✓ AI Extracted: ${scanned.brand || scanned.name || 'Medicine'} details populated in registration form!`)
    }
    setShowUnifiedAddModal(true)
  }

  // Handle Excel/CSV File Upload & Validation
  const handleExcelOrCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setImportFileName(file.name)
    try {
      const buffer = await file.arrayBuffer()
      const wb = XLSX.read(buffer, { type: 'array' })
      const firstSheetName = wb.SheetNames[0]
      const worksheet = wb.Sheets[firstSheetName]
      const rawRows: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' })

      const todayDate = new Date().toISOString().split('T')[0]
      const parsedRows: ParsedImportRow[] = []
      const seenFileKeys = new Set<string>()

      rawRows.forEach((row, index) => {
        const getVal = (aliases: string[]) => {
          for (const key of Object.keys(row)) {
            const cleanKey = key.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
            for (const alias of aliases) {
              if (cleanKey === alias.toLowerCase().replace(/[^a-z0-9]/g, '')) {
                return String(row[key] || '').trim()
              }
            }
          }
          return ''
        }

        const name = getVal(['medicinename', 'name', 'medicine', 'drugname', 'itemname'])
        const generic_name = getVal(['genericname', 'generic', 'molecule'])
        const category = getVal(['category', 'drugclass', 'class']) || 'General'
        const dosage_form = getVal(['dosageform', 'form', 'type']) || 'Tablet'
        const strength = getVal(['strength', 'dosage', 'dose'])
        const batch_number = getVal(['batchnumber', 'batch', 'batchno', 'lot', 'lotnumber']) || `BAT-${Date.now().toString().slice(-4)}-${index + 1}`

        let rawExp = getVal(['expirydate', 'expiry', 'expdate', 'exp'])
        let expiry_date = ''
        if (rawExp) {
          if (!isNaN(Number(rawExp)) && Number(rawExp) > 30000) {
            const dateObj = XLSX.SSF.parse_date_code(Number(rawExp))
            if (dateObj) {
              const y = dateObj.y
              const m = String(dateObj.m).padStart(2, '0')
              const d = String(dateObj.d).padStart(2, '0')
              expiry_date = `${y}-${m}-${d}`
            }
          } else {
            const parsedDate = new Date(rawExp)
            if (!isNaN(parsedDate.getTime())) {
              expiry_date = parsedDate.toISOString().split('T')[0]
            } else {
              expiry_date = rawExp
            }
          }
        }

        const qtyStr = getVal(['quantity', 'qty', 'units', 'stock', 'quantityreceived'])
        const quantity = Number(qtyStr)

        const costStr = getVal(['unitpurchasecost', 'purchasecost', 'purchaseprice', 'buyprice', 'costprice', 'cost'])
        const purchase_price = costStr !== '' ? Number(costStr) : -1

        const priceStr = getVal(['sellingprice', 'saleprice', 'price', 'unitprice'])
        const selling_price = priceStr !== '' ? Number(priceStr) : -1

        const supplier = getVal(['supplier', 'vendor', 'distributor'])
        const minThresholdStr = getVal(['reorderlevel', 'minthreshold', 'minlevel', 'minstock'])
        const min_threshold = Number(minThresholdStr) || 20
        const barcode = getVal(['barcode', 'upc', 'ean', 'sku'])

        const errors: string[] = []

        // Required validations
        if (!name) errors.push('Missing medicine name')
        if (!expiry_date) {
          errors.push('Missing expiry date')
        } else if (expiry_date <= todayDate) {
          errors.push('Expiry date must be in future')
        }

        if (qtyStr === '' || isNaN(quantity) || quantity <= 0) {
          errors.push('Quantity must be > 0')
        }

        if (costStr === '' || isNaN(purchase_price) || purchase_price < 0) {
          errors.push('Invalid purchase cost')
        }

        if (priceStr === '' || isNaN(selling_price) || selling_price < 0) {
          errors.push('Invalid selling price')
        }

        // Duplicate within file
        const normKey = `${name.toLowerCase()}_${strength.toLowerCase()}_${dosage_form.toLowerCase()}`
        if (seenFileKeys.has(normKey)) {
          errors.push('Duplicate medicine in file')
        } else if (name) {
          seenFileKeys.add(normKey)
        }

        // Duplicate check in existing catalog
        const existingMed = medicines.find(m => {
          if (barcode && m.barcode && m.barcode.trim() === barcode) return true
          return m.name.toLowerCase().trim() === name.toLowerCase().trim() &&
            (m.dosage_form || '').toLowerCase().trim() === dosage_form.toLowerCase().trim() &&
            (!strength || (m.strength || '').toLowerCase().trim() === strength.toLowerCase().trim())
        })

        parsedRows.push({
          rowNumber: index + 1,
          name,
          generic_name,
          category,
          dosage_form,
          strength,
          batch_number,
          expiry_date,
          quantity: Math.max(0, quantity || 0),
          purchase_price: Math.max(0, purchase_price || 0),
          selling_price: Math.max(0, selling_price || 0),
          supplier,
          min_threshold,
          barcode,
          errors,
          isValid: errors.length === 0,
          isExistingMedicine: !!existingMed,
          existingMedicineId: existingMed?.id
        })
      })

      setImportRows(parsedRows)
    } catch (err: any) {
      alert(`Failed to parse file: ${err.message}`)
    }
  }

  // Execute Bulk Import for all valid rows
  const handleExecuteImportAll = async () => {
    const validRows = importRows.filter(r => r.isValid)
    if (validRows.length === 0) {
      alert('No valid rows found to import.')
      return
    }

    setIsImporting(true)
    let successCount = 0
    let failCount = 0

    for (const row of validRows) {
      try {
        if (row.isExistingMedicine && row.existingMedicineId) {
          await pharmacyService.receiveStock({
            medicine_id: row.existingMedicineId,
            medicine_name: row.name,
            batch_number: row.batch_number,
            quantity: row.quantity,
            expiry_date: row.expiry_date,
            supplier: row.supplier,
            purchase_date: new Date().toISOString().split('T')[0],
            purchase_price: row.purchase_price,
            selling_price: row.selling_price
          })
        } else {
          await pharmacyService.createMedicine({
            name: row.name,
            generic_name: row.generic_name,
            category: row.category,
            dosage_form: row.dosage_form,
            strength: row.strength,
            batch_number: row.batch_number,
            expiry_date: row.expiry_date,
            quantity: row.quantity,
            purchase_price: row.purchase_price,
            selling_price: row.selling_price,
            supplier: row.supplier,
            min_threshold: row.min_threshold,
            barcode: row.barcode,
            allow_merge: true
          })
        }
        successCount++
      } catch (err) {
        failCount++
      }
    }

    setIsImporting(false)
    showToast(`✓ Bulk Import completed: ${successCount} imported successfully${failCount > 0 ? `, ${failCount} failed` : ''}.`)
    await loadAllPharmacyData()
    setImportRows([])
    setImportFileName('')
    setModalViewMode('RECEIVE_STOCK')
  }

  // Handle Add Supplier Submit
  const handleAddSupplierSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const nameRes = validateNonNumericText(supplierForm.name, 'Supplier name', 2, 100, true)
    if (!nameRes.valid) {
      alert(nameRes.error || 'Supplier name is required.')
      return
    }
    if (supplierForm.contact_person && supplierForm.contact_person.trim() !== '') {
      const cpRes = validatePatientName(supplierForm.contact_person, 'Contact person name')
      if (!cpRes.valid) { alert(cpRes.error); return }
    }
    if (supplierForm.address && supplierForm.address.trim() !== '') {
      const addrRes = validateNonNumericText(supplierForm.address, 'Address', 2, 200, false)
      if (!addrRes.valid) { alert(addrRes.error); return }
    }

    if (supplierForm.phone) {
      const phoneRes = validatePhone(supplierForm.phone, false)
      if (!phoneRes.valid) {
        alert(phoneRes.error || 'Please enter a valid phone number.')
        return
      }
    }

    if (supplierForm.email) {
      const emailRes = validateEmail(supplierForm.email, false)
      if (!emailRes.valid) {
        alert(emailRes.error || 'Please enter a valid email address.')
        return
      }
    }

    try {
      await pharmacyService.createSupplier({
        ...supplierForm,
        name: nameRes.value
      })
      showToast(`✓ Supplier '${supplierForm.name}' created.`)
      setSupplierForm({
        name: '',
        contact_person: '',
        phone: '',
        email: '',
        address: '',
        status: 'Active'
      })
      setSupplierTab('all')
      loadAllPharmacyData()
    } catch (err: any) {
      alert(`Error creating supplier: ${err.message}`)
    }
  }

  // Handle Update Supplier Submit
  const handleUpdateSupplierSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingSupplier || !editingSupplier.id) return

    const nameRes = validateNonNumericText(editingSupplier.name, 'Supplier name', 2, 100, true)
    if (!nameRes.valid) {
      alert(nameRes.error || 'Supplier name is required.')
      return
    }
    if (editingSupplier.contact_person && editingSupplier.contact_person.trim() !== '') {
      const cpRes = validatePatientName(editingSupplier.contact_person, 'Contact person name')
      if (!cpRes.valid) { alert(cpRes.error); return }
    }
    if (editingSupplier.address && editingSupplier.address.trim() !== '') {
      const addrRes = validateNonNumericText(editingSupplier.address, 'Address', 2, 200, false)
      if (!addrRes.valid) { alert(addrRes.error); return }
    }

    if (editingSupplier.phone) {
      const phoneRes = validatePhone(editingSupplier.phone, false)
      if (!phoneRes.valid) {
        alert(phoneRes.error || 'Please enter a valid phone number.')
        return
      }
    }

    if (editingSupplier.email) {
      const emailRes = validateEmail(editingSupplier.email, false)
      if (!emailRes.valid) {
        alert(emailRes.error || 'Please enter a valid email address.')
        return
      }
    }

    try {
      await pharmacyService.updateSupplier(editingSupplier.id, {
        ...editingSupplier,
        name: nameRes.value
      })
      showToast(`✓ Supplier '${editingSupplier.name}' updated successfully!`)
      setShowEditSupplierModal(false)
      setEditingSupplier(null)
      loadAllPharmacyData()
    } catch (err: any) {
      alert(`Error updating supplier: ${err.message}`)
    }
  }

  // Handle Delete Supplier
  const handleDeleteSupplier = async (supplierId: number | string, supplierName: string) => {
    const ok = await dialog.delete(
      'Delete Medicine Supplier',
      `Are you sure you want to delete supplier "${supplierName}"?\n\nThis action cannot be undone.`
    )
    if (!ok) return

    try {
      await pharmacyService.deleteSupplier(supplierId)
      showToast(`✓ Supplier "${supplierName}" deleted.`)
      loadAllPharmacyData()
    } catch (err: any) {
      await dialog.error('Failed to Delete Supplier', err.message || 'Server error occurred.')
    }
  }

  // Handle Delete Medicine Master & Batches
  const handleDeleteMedicine = async (medId: number | string, medName: string) => {
    const ok = await dialog.delete(
      'Permanently Delete Medicine',
      `Are you sure you want to delete medicine "${medName}"?\n\nThis will remove the medicine master record, all associated stock batches, and transaction history. This action cannot be undone.`
    )
    if (!ok) return

    try {
      await pharmacyService.deleteMedicine(medId)
      showToast(`✓ Medicine "${medName}" and its batch records deleted.`)
      if (selectedMedicineForDetails === medId) {
        setSelectedMedicineForDetails(null)
      }
      loadAllPharmacyData()
    } catch (err: any) {
      await dialog.error('Failed to Delete Medicine', err.message || 'Server error occurred.')
    }
  }

  // Handle Update Pharmacist Profile
  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (profileTab === 'info') {
      const nameRes = validatePatientName(profileForm.full_name, 'Full name')
      if (!nameRes.valid) {
        alert(nameRes.error || 'Full name must contain letters only.')
        return
      }
      if (profileForm.department && profileForm.department.trim() !== '') {
        const deptRes = validateNonNumericText(profileForm.department, 'Department', 2, 100, false)
        if (!deptRes.valid) { alert(deptRes.error); return }
      }

      const emailRes = validateEmail(profileForm.email, true)
      if (!emailRes.valid) {
        alert(emailRes.error || 'Please enter a valid email address.')
        return
      }

      if (profileForm.phone) {
        const phoneRes = validatePhone(profileForm.phone, false)
        if (!phoneRes.valid) {
          alert(phoneRes.error || 'Please enter a valid phone number.')
          return
        }
      }
    }

    setProfileSaving(true)
    setProfileSuccessMsg('')

    try {
      if (profileTab === 'info') {
        if (user?.id) {
          try {
            await fetch(`/api/v1/users/${user.id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                full_name: profileForm.full_name,
                email: profileForm.email,
                phone: profileForm.phone,
                avatar_url: profileForm.avatar_url,
                department: profileForm.department
              })
            })
          } catch (e) {
            console.warn('Backend user API update fallback:', e)
          }
        }
        updateUserProfile({
          full_name: profileForm.full_name,
          email: profileForm.email,
          phone: profileForm.phone,
          avatar_url: profileForm.avatar_url,
          department: profileForm.department
        })
        setProfileSuccessMsg('✓ Profile details updated successfully!')
        showToast('✓ Pharmacist profile updated.')
      } else {
        if (!securityForm.new_password) {
          alert('Please enter a new password.')
          setProfileSaving(false)
          return
        }
        if (securityForm.new_password !== securityForm.confirm_password) {
          alert('New password and confirmation do not match.')
          setProfileSaving(false)
          return
        }
        if (securityForm.new_password.length < 6) {
          alert('Password must be at least 6 characters long.')
          setProfileSaving(false)
          return
        }

        if (user?.id) {
          const res = await fetch(`/api/v1/users/${user.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: securityForm.new_password })
          })
          if (!res.ok) {
            const errData = await res.json()
            throw new Error(errData.detail || 'Failed to update password')
          }
        }
        setSecurityForm({ current_password: '', new_password: '', confirm_password: '' })
        setProfileSuccessMsg('✓ Password updated securely!')
        showToast('✓ Password updated successfully.')
      }

      setTimeout(() => {
        setProfileSuccessMsg('')
        setShowProfileModal(false)
      }, 1500)
    } catch (err: any) {
      alert(`Error updating profile: ${err.message}`)
    } finally {
      setProfileSaving(false)
    }
  }

  // Handle Logout with confirmation
  const handleLogoutClick = () => {
    if (window.confirm('Are you sure you want to log out of the Pharmacy module?')) {
      logout()
    }
  }

  // ================= ACTION HANDLERS FOR CUSTOMERS, SALES, PURCHASES, DEBTS, AND PAYMENTS =================
  
  // Handle Register New Customer Submit
  const handleCreateCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const custNameRes = validatePatientName(customerForm.full_name, 'Customer full name')
    if (!custNameRes.valid) {
      alert(custNameRes.error || 'Please enter a valid customer full name (letters only).')
      return
    }
    if (customerForm.phone && customerForm.phone.trim() !== '') {
      const phRes = validatePhone(customerForm.phone, false)
      if (!phRes.valid) { alert(phRes.error || 'Please enter a valid phone number.'); return }
    }
    if (customerForm.address && customerForm.address.trim() !== '') {
      const addrRes = validateNonNumericText(customerForm.address, 'Address', 2, 200, false)
      if (!addrRes.valid) { alert(addrRes.error); return }
    }

    try {
      const res = await pharmacyService.createCustomer(customerForm)
      showToast(res.message || `✓ Customer '${customerForm.full_name}' registered successfully.`)
      setShowAddCustomerModal(false)
      const registeredCust = res.customer || res.data
      setCustomerForm({ full_name: '', phone: '', gender: 'Male', address: '', notes: '' })
      
      // Auto-select newly created customer in POS or Debt form
      if (registeredCust) {
        setCustomersList(prev => {
          const exists = prev.some(c => c.id === registeredCust.id || c.patient_id === registeredCust.patient_id)
          return exists ? prev : [registeredCust, ...prev]
        })
        setSelectedCustomerId(registeredCust.patient_id)
        setPosCustomerName(registeredCust.full_name)
        setPosCustomerId(registeredCust.patient_id)
        setPosCustomerPhone(registeredCust.phone || '')
        setNewDebtForm(prev => ({ ...prev, patient_name: registeredCust.full_name, patient_id: registeredCust.patient_id, phone: registeredCust.phone || '' }))
      }
      loadAllPharmacyData()
    } catch (err: any) {
      alert(`Error registering customer: ${err.message || 'Server error'}`)
    }
  }

  // Handle Record Supplier Purchase Submit (Increases stock)
  const handleCreatePurchaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const medRes = validateNonNumericText(purchaseForm.medicine_name, 'Medicine name', 2, 120, true)
    if (!medRes.valid) { alert(medRes.error || 'Please enter or select a valid medicine name.'); return }
    const qtyRes = validateQuantity(purchaseForm.quantity, 'Purchase quantity')
    if (!qtyRes.valid) { alert(qtyRes.error || 'Please enter a valid positive whole number quantity.'); return }
    const costRes = validateAmount(purchaseForm.cost_price ?? 0, 'Cost price', 0)
    if (!costRes.valid) { alert(costRes.error); return }
    const sellRes = validateAmount(purchaseForm.selling_price ?? 0, 'Selling price', 0)
    if (!sellRes.valid) { alert(sellRes.error); return }
    const expRes = validateFutureExpiryDate(purchaseForm.expiry_date, true, 'Purchase expiry date')
    if (!expRes.valid) { alert(`⚠️ ${expRes.error}`); return }

    try {
      const res = await pharmacyService.createPurchase({
        ...purchaseForm,
        received_by: pharmacistName
      })
      showToast(res.message || `✓ Purchase recorded! ${purchaseForm.quantity} units added to stock.`)
      setShowAddPurchaseModal(false)
      setPurchaseForm({
        supplier: '',
        invoice_no: '',
        purchase_date: new Date().toISOString().split('T')[0],
        medicine_name: '',
        medicine_id: '',
        quantity: 100,
        cost_price: 0.10,
        selling_price: 0.20,
        expiry_date: '2028-12-31',
        batch_number: '',
        notes: ''
      })
      loadAllPharmacyData()
    } catch (err: any) {
      alert(`Error recording purchase: ${err.message || 'Server error'}`)
    }
  }

  // Handle Add Item to POS Cart
  const handleAddToCart = (medicine: MedicineItem) => {
    const available = medicine.valid_stock !== undefined ? medicine.valid_stock : medicine.quantity
    if (available <= 0) {
      alert(`'${medicine.name}' is out of stock.`)
      return
    }

    setPosCart(prev => {
      const existing = prev.find(i => i.medicine_id === medicine.id)
      if (existing) {
        if (existing.quantity + 1 > available) {
          alert(`Cannot add more units. Only ${available} units available in stock.`)
          return prev
        }
        return prev.map(i => i.medicine_id === medicine.id ? {
          ...i,
          quantity: i.quantity + 1,
          line_total: (i.quantity + 1) * i.unit_price - i.discount
        } : i)
      } else {
        const unitPrice = Number(medicine.selling_price || 0.5)
        return [...prev, {
          medicine_id: medicine.id,
          name: medicine.name,
          dosage_form: medicine.dosage_form,
          batch_number: (medicine as any).batch_no || (medicine as any).batch_number || 'POS-STD',
          available_stock: available,
          quantity: 1,
          unit_price: unitPrice,
          discount: 0,
          line_total: unitPrice
        }]
      }
    })
  }

  // Handle Remove from Cart
  const handleRemoveFromCart = (medId: number) => {
    setPosCart(prev => prev.filter(i => i.medicine_id !== medId))
  }

  // Handle Update Cart Item Quantity
  const handleUpdateCartQty = (medId: number, newQty: number) => {
    if (newQty <= 0) {
      handleRemoveFromCart(medId)
      return
    }
    setPosCart(prev => prev.map(i => {
      if (i.medicine_id === medId) {
        if (newQty > i.available_stock) {
          alert(`Cannot select ${newQty} units. Only ${i.available_stock} available in stock.`)
          return i
        }
        return {
          ...i,
          quantity: newQty,
          line_total: (newQty * i.unit_price) - i.discount
        }
      }
      return i
    }))
  }

  // POS Totals Computation
  const posCartSubtotal = useMemo(() => posCart.reduce((sum, i) => sum + (i.quantity * i.unit_price), 0), [posCart])
  const posCartTotal = useMemo(() => Math.max(0, posCartSubtotal - posGlobalDiscount), [posCartSubtotal, posGlobalDiscount])

  // Handle Process POS Sale Submit (Automatic stock deduction)
  const handleProcessPosSale = async (e: React.FormEvent) => {
    e.preventDefault()
    if (posCart.length === 0) {
      alert('Cart is empty. Please add medicines first.')
      return
    }
    if (posCustomerName && posCustomerName.trim() !== '' && posCustomerName.trim().toLowerCase() !== 'walk-in customer') {
      const custRes = validatePatientName(posCustomerName, 'Customer name')
      if (!custRes.valid) { alert(custRes.error); return }
    }
    const discRes = validateAmount(posGlobalDiscount ?? 0, 'Discount', 0, posCartSubtotal)
    if (!discRes.valid) { alert(discRes.error); return }

    const isDebtSale = customerType === 'REGISTERED' && (posSaleMode === 'DEBT' || posPaymentMethod === 'Credit / Debt')
    if (isDebtSale && (!posCustomerId || posCustomerId === 'WALK-IN' || !posCustomerName || posCustomerName.trim().toLowerCase() === 'walk-in customer')) {
      alert('Please select a Registered Customer before issuing a Credit / Debt (Dayn) sale.')
      return
    }
    const upfrontPaidNum = isDebtSale ? Math.min(posCartTotal, Math.max(0, Number(posDebtUpfrontPaid) || 0)) : posCartTotal
    const remainingDebtNum = isDebtSale ? Math.max(0, Number((posCartTotal - upfrontPaidNum).toFixed(2))) : 0

    setPosProcessing(true)
    try {
      const payload = {
        customer_type: customerType,
        customer_name: customerType === 'REGISTERED' ? posCustomerName : (posCustomerName || 'Walk-in Customer'),
        patient_id: customerType === 'REGISTERED' ? (posCustomerId || 'CUST-REG') : 'WALK-IN',
        customer_phone: posCustomerPhone,
        cashier_name: pharmacistName,
        pharmacist_name: pharmacistName,
        items: posCart.map(i => ({
          medicine_id: i.medicine_id,
          name: i.name,
          dosage_form: i.dosage_form,
          batch_number: i.batch_number,
          quantity: i.quantity,
          unit_price: i.unit_price,
          subtotal: i.line_total
        })),
        subtotal: posCartSubtotal,
        discount: posGlobalDiscount,
        tax: 0,
        total_amount: posCartTotal,
        paid_amount: upfrontPaidNum,
        is_debt: isDebtSale && remainingDebtNum > 0,
        due_date: isDebtSale ? posDebtDueDate : undefined,
        payment_method: isDebtSale && remainingDebtNum > 0 ? 'Credit / Debt' : posPaymentMethod,
        payment_status: isDebtSale && remainingDebtNum > 0 ? (upfrontPaidNum > 0 ? 'Partially Paid' : 'Unpaid') : 'Paid',
        status: isDebtSale && remainingDebtNum > 0 ? (upfrontPaidNum > 0 ? 'Partially Paid' : 'Unpaid') : 'Paid',
        notes: isDebtSale && remainingDebtNum > 0
          ? `POS Credit/Debt (Dayn) to ${posCustomerName} — Paid $${upfrontPaidNum.toFixed(2)}, Debt $${remainingDebtNum.toFixed(2)} (Due: ${posDebtDueDate})`
          : `POS direct sale to ${posCustomerName} (${customerType})`
      }

      const res = await pharmacyService.createSale(payload)
      showToast(
        isDebtSale && remainingDebtNum > 0
          ? `✓ Credit / Debt (Dayn) recorded ($${remainingDebtNum.toFixed(2)} balance) in Customer Debt Ledger! Invoice #${res.data?.invoice_no || res.sale?.invoice_no}`
          : `✓ Sale completed! Invoice #${res.data?.invoice_no || res.sale?.invoice_no}`
      )
      setSelectedSaleReceipt(res.sale || res.data || payload)
      setPosCart([])
      setPosGlobalDiscount(0)
      setPosSaleMode('PAID')
      setPosDebtUpfrontPaid('0')
      if (posPaymentMethod === 'Credit / Debt') setPosPaymentMethod('Cash')
      loadAllPharmacyData()
    } catch (err: any) {
      alert(`Sale Error: ${err.message || 'Failed to complete sale'}`)
    } finally {
      setPosProcessing(false)
    }
  }

  // Handle Create Debt Submit (RESTRICTED TO REGISTERED CUSTOMERS ONLY)
  const handleCreateDebtSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newDebtForm.patient_id || newDebtForm.patient_id === 'WALK-IN' || newDebtForm.patient_id === 'OTC-GUEST') {
      alert('Debt & Credit can ONLY be issued to registered customers. Please select or register a customer first.')
      return
    }
    if (!newDebtForm.patient_name.trim()) {
      alert('Please select or enter customer name.')
      return
    }
    if (debtMedicineLines.length === 0) {
      alert('Please add at least one medicine to the debt invoice.')
      return
    }
    // Stock validation
    for (const line of debtMedicineLines) {
      if (line.quantity > line.available_stock) {
        alert(`Insufficient stock for "${line.medicine_name}". Available: ${line.available_stock}, Requested: ${line.quantity}`)
        return
      }
      if (line.quantity <= 0) {
        alert(`Quantity must be at least 1 for "${line.medicine_name}".`)
        return
      }
    }

    const totalDebtAmount = debtMedicineLines.reduce((sum, l) => sum + l.line_total, 0)
    const depRes = validateAmount(newDebtForm.initial_deposit ?? 0, 'Initial deposit', 0, totalDebtAmount)
    if (!depRes.valid) { alert(depRes.error); return }
    const itemsSummary = debtMedicineLines.map(l => `${l.medicine_name}${l.strength ? ' ' + l.strength : ''} (x${l.quantity})`).join(', ')

    try {
      // Reduce inventory for each medicine line
      for (const line of debtMedicineLines) {
        await fetch('/api/v1/pharmacy/inventory/' + encodeURIComponent(line.medicine_id), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'REDUCE_STOCK',
            quantity: line.quantity,
            notes: `Issued on credit/debt to ${newDebtForm.patient_name}`
          })
        })
      }

      const res = await pharmacyService.createDebt({
        ...newDebtForm,
        amount: totalDebtAmount,
        customer_id: newDebtForm.patient_id,
        phone: newDebtForm.phone,
        items_summary: itemsSummary,
        items: debtMedicineLines.map(l => ({
          medicine_id: l.medicine_id,
          medicine_name: l.medicine_name,
          strength: l.strength,
          dosage_form: l.dosage_form,
          quantity: l.quantity,
          unit_price: l.unit_price,
          subtotal: l.line_total
        }))
      })
      showToast(res.message || `✓ Credit debt issued to ${newDebtForm.patient_name}.`)
      setShowAddDebtModal(false)
      const createdDebt = res.debt || res.data
      if (createdDebt) {
        setDebtsList(prev => [createdDebt, ...prev])
        setDebtSummary(prev => ({
          ...prev,
          total_outstanding: prev.total_outstanding + (Number(createdDebt.remaining_balance) || Number(createdDebt.amount) || 0),
          active_debtors: prev.active_debtors + 1
        }))
      }
      setNewDebtForm({
        patient_name: '',
        patient_id: '',
        phone: '',
        amount: 0,
        initial_deposit: 0,
        items_summary: '',
        due_date: '',
        notes: ''
      })
      setDebtMedicineLines([])
      setDebtMedSearch('')
      setDebtMedDosageFilter('All')
      setDebtCustomerSearch('')
      setDebtCustomerDropdownOpen(false)
      loadAllPharmacyData()
    } catch (err: any) {
      const msg = err.response?.data?.error || err.response?.data?.detail || err.response?.data?.message || err.message || 'Failed to issue debt'
      alert(`Debt Error: ${msg}`)
    }
  }

  // Handle Record Debt Repayment Submit
  const handleRecordDebtRepaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedDebtForRepayment) return
    if (repaymentAmount <= 0) {
      alert('Please enter a valid repayment amount.')
      return
    }

    setRepaymentProcessing(true)
    try {
      const res = await pharmacyService.recordDebtPayment({
        payment_id: selectedDebtForRepayment.id,
        installment_amount: repaymentAmount,
        payment_method: repaymentMethod,
        recorded_by: pharmacistName,
        notes: repaymentNotes
      })

      showToast(res.message || `✓ Repayment of $${repaymentAmount.toFixed(2)} recorded.`)
      const updatedDebt = res.debt || res.data
      if (updatedDebt) {
        setDebtsList(prev => prev.map(d => d.id === updatedDebt.id ? { ...d, ...updatedDebt } : d))
      }
      setSelectedDebtForRepayment(null)
      setRepaymentAmount(0)
      setRepaymentNotes('')
      loadAllPharmacyData()
    } catch (err: any) {
      alert(`Repayment Error: ${err.message || 'Failed to record repayment'}`)
    } finally {
      setRepaymentProcessing(false)
    }
  }

  // Handle Customer Level Debt Payment Submit
  const handleCustomerLevelPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentActiveCustomerDetails) return
    if (customerPayAmount <= 0) {
      alert('Please enter a valid payment amount greater than $0.')
      return
    }
    if (customerPayAmount > currentActiveCustomerDetails.remaining_balance + 0.001) {
      alert(`Payment amount ($${customerPayAmount.toFixed(2)}) cannot exceed the outstanding remaining balance of $${currentActiveCustomerDetails.remaining_balance.toFixed(2)}.`)
      return
    }

    setCustomerPayProcessing(true)
    try {
      const res = await pharmacyService.recordCustomerDebtPayment({
        customer_id: currentActiveCustomerDetails.customer_id,
        customer_name: currentActiveCustomerDetails.customer_name,
        payment_amount: customerPayAmount,
        payment_method: customerPayMethod,
        payment_date: customerPayDate || new Date().toISOString(),
        reference_no: customerPayReference,
        recorded_by: pharmacistName,
        notes: customerPayNotes
      })

      showToast(res.message || `✓ Payment of $${customerPayAmount.toFixed(2)} processed successfully!`)
      setShowCustomerPayModal(false)
      setCustomerPayAmount(0)
      setCustomerPayReference('')
      setCustomerPayNotes('')
      loadAllPharmacyData()
    } catch (err: any) {
      alert(`Payment Error: ${err.message || 'Failed to process customer payment'}`)
    } finally {
      setCustomerPayProcessing(false)
    }
  }

  // Handle Edit Debt Submit
  const handleSaveEditDebt = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editDebtForm.invoice_no && !editDebtForm.id) return
    const computedTotalPreview = editDebtMedicineLines.length > 0
      ? editDebtMedicineLines.reduce((sum, l) => sum + l.line_total, 0)
      : Number(editDebtForm.amount)
    const paidRes = validateAmount(editDebtForm.paid_amount ?? 0, 'Paid amount', 0, Math.max(0, computedTotalPreview))
    if (!paidRes.valid) { alert(paidRes.error); return }
    setIsEditDebtSaving(true)
    try {
      const computedTotal = computedTotalPreview
      const computedItemsSummary = editDebtMedicineLines.length > 0
        ? editDebtMedicineLines.map(l => `${l.medicine_name}${l.strength ? ' ' + l.strength : ''} (x${l.quantity})`).join(', ')
        : editDebtForm.items_summary
      const res = await pharmacyService.updateDebt({
        id: editDebtForm.id,
        invoice_no: editDebtForm.invoice_no,
        amount: computedTotal,
        paid_amount: Number(editDebtForm.paid_amount),
        borrow_date: editDebtForm.borrow_date,
        due_date: editDebtForm.due_date,
        notes: editDebtForm.notes,
        items_summary: computedItemsSummary
      })
      showToast(res.message || `✓ Debt invoice #${editDebtForm.invoice_no} updated successfully.`)
      setEditingDebtTx(null)
      loadAllPharmacyData()
    } catch (err: any) {
      alert(`Error updating debt invoice: ${err.response?.data?.error || err.message || 'Server error'}`)
    } finally {
      setIsEditDebtSaving(false)
    }
  }

  // Handle Edit Payment Submit
  const handleSaveEditPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editPaymentForm.ref_no && !editPaymentForm.id) return
    const amtRes = validateAmount(editPaymentForm.amount, 'Payment amount', 0.01)
    if (!amtRes.valid) { alert(amtRes.error); return }
    if (editPaymentForm.cashier && editPaymentForm.cashier.trim() !== '') {
      const cashRes = validatePatientName(editPaymentForm.cashier, 'Cashier name')
      if (!cashRes.valid) { alert(cashRes.error); return }
    }
    setIsEditPaymentSaving(true)
    try {
      const res = await pharmacyService.updatePayment({
        id: editPaymentForm.id,
        invoice_no: editPaymentForm.invoice_no || editPaymentForm.ref_no,
        amount: Number(editPaymentForm.amount),
        payment_method: editPaymentForm.payment_method,
        cashier: editPaymentForm.cashier,
        reference_no: editPaymentForm.reference_no,
        notes: editPaymentForm.notes,
        date: editPaymentForm.date
      })
      showToast(res.message || `✓ Payment transaction #${editPaymentForm.ref_no} updated successfully.`)
      setEditingPaymentTx(null)
      loadAllPharmacyData()
    } catch (err: any) {
      alert(`Error updating payment transaction: ${err.response?.data?.error || err.message || 'Server error'}`)
    } finally {
      setIsEditPaymentSaving(false)
    }
  }

  // Extract first medicine name only
  const extractFirstMedicineName = (servicesSummary?: string, items?: any[]) => {
    if (Array.isArray(items) && items.length > 0) {
      const first = items[0]
      const raw = first.name || first.medicine_name || ''
      const clean = raw.split(',')[0].split('(')[0].trim()
      if (clean && !clean.toLowerCase().includes('repayment')) return clean
    }
    if (servicesSummary) {
      const trimmed = servicesSummary.trim()
      if (trimmed.toLowerCase().startsWith('debt repayment') || trimmed.toLowerCase().startsWith('repayment')) {
        return ''
      }
      const clean = trimmed.split(',')[0].split('(')[0].trim()
      return clean
    }
    return ''
  }

  // Extract clean medicine names for POS Sales History (names only, no quantity/pricing)
  const getSaleMedicineNames = (s: any): string[] => {
    if (!s) return []
    let itemsList: any[] = []
    const rawItems = s.items || s.original_record?.items
    if (Array.isArray(rawItems) && rawItems.length > 0) {
      itemsList = rawItems
    } else if (typeof rawItems === 'string') {
      try {
        const parsed = JSON.parse(rawItems)
        if (Array.isArray(parsed)) itemsList = parsed
        else if (parsed.items && Array.isArray(parsed.items)) itemsList = parsed.items
      } catch {}
    }

    if (itemsList.length > 0) {
      return itemsList.map((item: any, idx: number) => {
        let name = item.medication || item.name || item.medicine_name || `Medicine ${idx + 1}`
        name = name.replace(/\s*\(x\d+\)/gi, '').replace(/\s*\(Qty:.*?\)/gi, '').trim()
        const form = item.dosage_form || item.form
        if (form && !name.toLowerCase().includes(form.toLowerCase())) {
          name = `${name} (${form})`
        }
        return name
      })
    }

    // Fallback: parse services_summary
    const summary = s.services_summary || s.original_record?.services_summary || ''
    if (summary) {
      const cleanSummary = summary.replace(/^Prescribed Medications:\s*/i, '').trim()
      const parts = cleanSummary.split(',').map((p: string) => p.trim()).filter(Boolean)
      const extracted: string[] = []
      for (const p of parts) {
        if (/^\d+\s+Medicines\b/i.test(p)) continue
        let nameOnly = p.replace(/\s*\(x\d+\)/gi, '').replace(/\s*\(Qty:.*?\)/gi, '').replace(/\s*\(Price:.*?\)/gi, '').trim()
        if (nameOnly) extracted.push(nameOnly)
      }
      if (extracted.length > 0) return extracted

      const countMatch = summary.match(/^(\d+)\s+Medicines/i)
      if (countMatch) {
        const count = parseInt(countMatch[1], 10)
        return Array.from({ length: count }, (_, idx) => `Medicine #${idx + 1}`)
      }
      if (summary && summary !== 'Pharmacy POS Sale') {
        return [summary.replace(/\s*\(x\d+\)/gi, '').trim()]
      }
    }

    return ['Unspecified Medication']
  }

  // Extract list of all medicines taken for the medicine list view modal
  const extractMedList = (tx: any) => {
    if (!tx) return []
    const items = tx.items || tx.original_record?.items
    if (Array.isArray(items) && items.length > 0) {
      return items.map((m: any, idx: number) => ({
        name: m.name || m.medicine_name || `Medicine ${idx + 1}`,
        quantity: Number(m.quantity || 1),
        price: Number(m.subtotal || m.total_price || m.amount || (Number(m.unit_price || 0) * Number(m.quantity || 1)) || 0)
      }))
    }
    const summary = tx.services_summary || tx.original_record?.services_summary || ''
    if (summary && !summary.toLowerCase().startsWith('debt repayment') && !summary.toLowerCase().startsWith('repayment')) {
      const parts = summary.split(',').map((s: string) => s.trim()).filter(Boolean)
      const total = Number(tx.amount || tx.total_debt || 0)
      const splitPrice = parts.length > 0 && total > 0 ? total / parts.length : total
      return parts.map((part: string) => {
        const matchQty = part.match(/\(x(\d+)\)/i) || part.match(/x(\d+)/i)
        const qty = matchQty ? parseInt(matchQty[1], 10) : 1
        const cleanName = part.split('(')[0].trim() || part
        return {
          name: cleanName,
          quantity: qty,
          price: splitPrice
        }
      })
    }
    return []
  }

  // Handle Open Prescription Payment & Approval Modal
  const openPrescriptionPaymentModal = (rx: any) => {
    setSelectedPrescriptionForPayment(rx)
    setRxPaymentDiscount(0)
    setRxPaymentTax(0)

    const dbTotalRaw = Number(rx.total_amount || 0)
    const fallbackQty = Number(rx.quantity) || 1
    const fallbackUnitPrice = dbTotalRaw > 0 && fallbackQty > 0 ? Number((dbTotalRaw / fallbackQty).toFixed(2)) : 0

    const rawItems = (rx.items && rx.items.length > 0) ? rx.items : [{
      id: rx.id,
      medicine_name: rx.medication || 'Prescription Medicine',
      strength: rx.strength || '',
      dosage_form: rx.dosage_form || 'Capsules',
      quantity: fallbackQty,
      dispensed_quantity: rx.dispensed_quantity || 0,
      unit_price: fallbackUnitPrice,
      total_price: dbTotalRaw
    }]

    const totalRawPrescribedQty = rawItems.reduce((s: number, it: any) => s + (Number(it.quantity) || 1), 0)

    const rows = rawItems.map((it: any, idx: number) => {
      const medName = (it.medicine_name || it.medicine || it.name || 'Medicine').trim()
      const matched = findMatchingInventoryMedicine(medName, medicines, {
        strength: it.strength,
        dosage_form: it.dosage_form
      })

      const availableStock = matched ? Number(matched.quantity) : (it.available_stock !== undefined ? Number(it.available_stock) : 0)
      const invPrice = matched ? Number(matched.selling_price) : 0
      const prescribedQty = Number(it.quantity) || 1
      const itemSavedPrice = Number(it.unit_price) > 0
        ? Number(it.unit_price)
        : (Number(it.total_price) > 0 && prescribedQty > 0 ? Number((Number(it.total_price) / prescribedQty).toFixed(2)) : 0)
      const rxHasPaymentHistory = Number(rx.paid_amount || 0) > 0 || dbTotalRaw > 0

      // Unit price: Honor locked price saved on prescription/items first; fall back to inventory selling_price or DB total
      const uPrice = rxHasPaymentHistory && itemSavedPrice > 0
        ? itemSavedPrice
        : (itemSavedPrice > 0 && itemSavedPrice !== 5.0 && itemSavedPrice !== 12.0)
          ? itemSavedPrice
          : (invPrice > 0
              ? invPrice
              : (itemSavedPrice > 0
                  ? itemSavedPrice
                  : (dbTotalRaw > 0 && totalRawPrescribedQty > 0 ? Number((dbTotalRaw / totalRawPrescribedQty).toFixed(2)) : 0.50)))

      const alreadyDisp = Number(it.dispensed_quantity) || 0
      const remainingQty = Math.max(0, prescribedQty - alreadyDisp)

      // Default quantity to dispense today: starts at 0 so user can enter amount ($) OR select units/percentage
      const qtyToDispense = 0
      const isShortage = false
      const shortage = 0

      return {
        id: it.id || idx,
        medication: medName,
        strength: it.strength || matched?.strength || '',
        dosage_form: it.dosage_form || matched?.dosage_form || 'Capsules',
        prescribed_quantity: prescribedQty,
        already_dispensed: alreadyDisp,
        remaining_quantity: remainingQty,
        quantity_to_dispense: qtyToDispense,
        quantity: prescribedQty,
        unit_price: uPrice,
        available_stock: availableStock,
        is_shortage: isShortage,
        shortage: shortage,
        discount: 0,
        line_total: 0.00
      }
    })

    const rowsTotal = Number(rows.reduce((sum, r) => sum + (r.prescribed_quantity * r.unit_price), 0).toFixed(2))
    const grandTotal = Number(Math.max(rowsTotal, dbTotalRaw).toFixed(2))

    // Keep single-item unit_price aligned with DB total_amount when DB total is authoritative
    if (dbTotalRaw > rowsTotal + 0.01 && rows.length === 1 && rows[0].prescribed_quantity > 0) {
      rows[0].unit_price = Number((dbTotalRaw / rows[0].prescribed_quantity).toFixed(2))
    }

    setRxPricingRows(rows)

    const payStatusUpper = String(rx.payment_status || '').trim().toUpperCase()
    const isExplicitlyPaidInFull = payStatusUpper === 'PAID'

    let alreadyPaidTotal = Number(rx.paid_amount || 0)
    if (isExplicitlyPaidInFull && alreadyPaidTotal <= 0) {
      alreadyPaidTotal = grandTotal
    }

    const remainingBal = (isExplicitlyPaidInFull && alreadyPaidTotal >= grandTotal - 0.01)
      ? 0
      : Math.max(0, Number((grandTotal - alreadyPaidTotal).toFixed(2)))

    setRxPaymentPrescriptionTotal(grandTotal)
    setRxPaymentAlreadyPaid(Number(alreadyPaidTotal.toFixed(2)))
    setRxPaymentRemainingBalance(remainingBal)
    setRxPaymentInputAmount('0.00')
  }

  // Preset Percentage Selection (25%, 50%, 75%, 100%)
  const handleRxPercentagePreset = (fraction: number) => {
    const isAlreadyPaid = rxPaymentRemainingBalance <= 0.005

    const updated = rxPricingRows.map(item => {
      const baseQty = item.remaining_quantity
      if (baseQty <= 0) return item

      let targetQty = Math.round(baseQty * fraction)
      if (fraction === 1.0) targetQty = baseQty
      else if (fraction > 0 && targetQty === 0 && baseQty > 0) targetQty = 1
      targetQty = Math.min(baseQty, Math.max(0, targetQty))

      const cost = Number((targetQty * item.unit_price).toFixed(2))
      return {
        ...item,
        quantity_to_dispense: targetQty,
        line_total: cost,
        is_shortage: targetQty > item.available_stock,
        shortage: Math.max(0, targetQty - item.available_stock)
      }
    })

    setRxPricingRows(updated)
    if (isAlreadyPaid) {
      setRxPaymentInputAmount('0.00')
    } else if (fraction >= 1.0) {
      // Full remaining selection settles the exact remaining balance
      setRxPaymentInputAmount(rxPaymentRemainingBalance.toFixed(2))
    } else {
      const cumulativeValueAfter = Number(
        updated.reduce((sum, r) => sum + ((r.already_dispensed + r.quantity_to_dispense) * r.unit_price), 0).toFixed(2)
      )
      const netAdditionalDue = Math.max(0, Number((cumulativeValueAfter - rxPaymentAlreadyPaid).toFixed(2)))
      const fallbackBalancePortion = Number((rxPaymentRemainingBalance * fraction).toFixed(2))
      const newPayAmt = cumulativeValueAfter > 0
        ? Math.min(rxPaymentRemainingBalance, netAdditionalDue)
        : Math.min(rxPaymentRemainingBalance, fallbackBalancePortion)
      setRxPaymentInputAmount(newPayAmt.toFixed(2))
    }
  }

  // Bidirectional Calculation: Pharmacist enters Payment Amount
  // Automatically calculate dispensable quantity accounting for any prepaid credit from prior partial visits!
  const handleRxPaymentAmountChange = (amountStr: string) => {
    setRxPaymentInputAmount(amountStr)
    const enteredAmt = Math.max(0, parseFloat(amountStr) || 0)
    const isSettlingFullBalance = rxPaymentRemainingBalance > 0 && enteredAmt >= rxPaymentRemainingBalance - 0.005

    setRxPricingRows(prev => {
      const alreadyDispensedValue = prev.reduce(
        (sum, item) => sum + (item.already_dispensed * (item.unit_price > 0 ? item.unit_price : 0.50)),
        0
      )
      // Total effective credit available for today's remaining units = (alreadyPaid + enteredAmt) - alreadyDispensedValue
      let fundsRemaining = Math.max(0, Number(((rxPaymentAlreadyPaid + enteredAmt) - alreadyDispensedValue).toFixed(4)))

      return prev.map(item => {
        const unitPrice = item.unit_price > 0 ? item.unit_price : 0.50
        const calculatedQty = isSettlingFullBalance
          ? item.remaining_quantity
          : Math.floor((fundsRemaining + 0.0001) / unitPrice)
        const cappedQty = Math.min(item.remaining_quantity, Math.max(0, calculatedQty))
        const cost = Number((cappedQty * unitPrice).toFixed(2))
        fundsRemaining = Math.max(0, Number((fundsRemaining - cost).toFixed(4)))
        return {
          ...item,
          quantity_to_dispense: cappedQty,
          line_total: cost,
          is_shortage: cappedQty > item.available_stock,
          shortage: Math.max(0, cappedQty - item.available_stock)
        }
      })
    })
  }

  // Bidirectional Calculation: Pharmacist adjusts Quantity to Dispense
  // Automatically calculate required additional payment accounting for prior prepaid credit
  const handleRxQuantityToDispenseChange = (rowIndex: number, newQty: number) => {
    const isAlreadyPaid = rxPaymentRemainingBalance <= 0.005

    const updated = rxPricingRows.map((item, idx) => {
      if (idx !== rowIndex) return item
      const validQty = Math.min(item.remaining_quantity, Math.max(0, newQty))
      return {
        ...item,
        quantity_to_dispense: validQty,
        line_total: Number((validQty * item.unit_price).toFixed(2)),
        is_shortage: validQty > item.available_stock,
        shortage: Math.max(0, validQty - item.available_stock)
      }
    })

    setRxPricingRows(updated)
    if (!isAlreadyPaid) {
      const isDispensingAllRemaining = updated.every(r => r.quantity_to_dispense >= r.remaining_quantity) && updated.some(r => r.remaining_quantity > 0)
      if (isDispensingAllRemaining) {
        setRxPaymentInputAmount(rxPaymentRemainingBalance.toFixed(2))
      } else {
        const cumulativeValueAfter = Number(
          updated.reduce((sum, r) => sum + ((r.already_dispensed + r.quantity_to_dispense) * r.unit_price), 0).toFixed(2)
        )
        const netAdditionalDue = Math.max(0, Number((cumulativeValueAfter - rxPaymentAlreadyPaid).toFixed(2)))
        const cappedAmt = Math.min(rxPaymentRemainingBalance, netAdditionalDue)
        setRxPaymentInputAmount(cappedAmt.toFixed(2))
      }
    } else {
      setRxPaymentInputAmount('0.00')
    }
  }

  // Handle Prescription Payment Approval & Partial Dispensing Submit
  const handleApproveAndPayPrescription = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPrescriptionForPayment) return

    const isAlreadyPaid = rxPaymentRemainingBalance <= 0.005

    const rawPayAmt = Number(rxPaymentInputAmount) || 0
    const payAmt = isAlreadyPaid ? 0 : Math.min(rxPaymentRemainingBalance, Math.max(0, Number(rawPayAmt.toFixed(2))))
    const cumulativeValueAfter = Number(
      rxPricingRows.reduce((sum, r) => sum + ((r.already_dispensed + r.quantity_to_dispense) * r.unit_price), 0).toFixed(2)
    )
    const prepaidCoversSelected = rxPricingRows.some(r => r.quantity_to_dispense > 0) && (rxPaymentAlreadyPaid + 0.01 >= cumulativeValueAfter)

    if (!isAlreadyPaid && !prepaidCoversSelected && payAmt <= 0 && rxPaymentRemainingBalance > 0) {
      alert('Please enter a valid payment amount greater than $0.00.')
      return
    }

    const totalRemainingUnits = rxPricingRows.reduce((sum, r) => sum + r.remaining_quantity, 0)
    const totalToDispense = rxPricingRows.reduce((sum, r) => sum + r.quantity_to_dispense, 0)
    if (totalRemainingUnits > 0 && totalToDispense <= 0 && payAmt <= 0) {
      alert('Please enter a payment amount ($) or select at least 1 unit to dispense today.')
      return
    }

    setRxPaymentProcessing(true)
    try {
      const targetRxId = selectedPrescriptionForPayment.id ?? selectedPrescriptionForPayment.prescription_id
      const res = await pharmacyService.processPrescriptionPayment({
        prescription_ids: [targetRxId],
        prescription_id: targetRxId,
        patient_name: selectedPrescriptionForPayment.patient_name,
        patient_id: selectedPrescriptionForPayment.patient_id,
        doctor_name: selectedPrescriptionForPayment.doctor_name,
        pharmacist_name: pharmacistName,
        total_amount: rxPaymentPrescriptionTotal,
        paid_amount: isAlreadyPaid ? 0 : payAmt,
        payment_method: rxPaymentMethod,
        items: rxPricingRows.map(r => ({
          id: r.id,
          medication: r.medication,
          strength: r.strength,
          dosage_form: r.dosage_form,
          quantity: r.quantity_to_dispense, // Only dispense the affordable quantity!
          unit_price: r.unit_price,
          subtotal: r.line_total
        })),
        notes: isAlreadyPaid
          ? `Prescription dispensation: Dispensed ${totalToDispense} units by ${pharmacistName} (Pre-paid).`
          : `Partial/Full prescription payment: $${payAmt.toFixed(2)} received. Dispensed ${totalToDispense} units by ${pharmacistName}.`
      })

      showToast(res.message || `✓ Prescription approved and ${totalToDispense} units dispensed!`)
      const paymentData = res.payment || res.data || {}
      const receiptInvoice = paymentData.invoice_no || res.invoiceNo || `INV-RX-${Date.now().toString().slice(-6)}`
      const receiptItems = (res.items && res.items.length > 0)
        ? res.items
        : rxPricingRows.map(r => ({
            medication: r.medication,
            strength: r.strength,
            dosage_form: r.dosage_form,
            quantity: r.quantity_to_dispense,
            quantity_dispensed: r.quantity_to_dispense,
            unit_price: r.unit_price,
            subtotal: r.line_total
          }))

      setSelectedPharmacyReceipt({
        ...paymentData,
        invoice_no: receiptInvoice,
        receipt_no: paymentData.receipt_no || receiptInvoice,
        patient_name: paymentData.patient_name || selectedPrescriptionForPayment.patient_name,
        patient_id: paymentData.patient_id || selectedPrescriptionForPayment.patient_id,
        doctor_name: paymentData.doctor_name || selectedPrescriptionForPayment.doctor_name || 'Hospital Physician',
        pharmacist_name: pharmacistName || 'Staff Pharmacist',
        payment_method: rxPaymentMethod || paymentData.payment_method || 'Cash',
        amount: payAmt > 0 ? payAmt : Number(paymentData.amount || 0),
        total_amount: rxPaymentPrescriptionTotal || Number(paymentData.amount || payAmt || 0),
        remaining_balance: res.remainingBalance !== undefined ? res.remainingBalance : Math.max(0, rxPaymentRemainingBalance - payAmt),
        reason: isAlreadyPaid 
          ? `Prescription Medication Dispensation (${totalToDispense} units dispensed)` 
          : `Prescription Dispensation & Medication Payment (${totalToDispense} units dispensed)`,
        prescription_id: selectedPrescriptionForPayment.prescription_number || `RX-${selectedPrescriptionForPayment.id}`,
        created_at: paymentData.created_at || new Date().toISOString(),
        items: receiptItems,
        notes: isAlreadyPaid
          ? `Prescription dispensation: Dispensed ${totalToDispense} units by ${pharmacistName} (Pre-paid).`
          : `Partial/Full prescription payment: $${payAmt.toFixed(2)} received. Dispensed ${totalToDispense} units by ${pharmacistName}.`
      })
      setSelectedPrescriptionForPayment(null)
      loadAllPharmacyData()
    } catch (err: any) {
      const serverMsg = err?.response?.data?.error || err?.response?.data?.detail || err?.message || 'Failed to approve payment'
      alert(`Payment Approval Error: ${serverMsg}`)
    } finally {
      setRxPaymentProcessing(false)
    }
  }



  // Handle Print Completed Prescription Record
  const handlePrintCompletedPrescription = (rx: any) => {
    const printWindow = window.open('', '_blank', 'width=800,height=600')
    if (!printWindow) return

    const historyRows = (rx.dispensing_history || []).map((v: any) => `
      <tr>
        <td style="padding: 8px; border: 1px solid #e2e8f0; font-weight: bold;">Visit ${v.visit}</td>
        <td style="padding: 8px; border: 1px solid #e2e8f0;">${new Date(v.date).toLocaleDateString()} ${new Date(v.date).toLocaleTimeString()}</td>
        <td style="padding: 8px; border: 1px solid #e2e8f0; font-weight: bold; color: #0091EA;">${v.quantity} units</td>
        <td style="padding: 8px; border: 1px solid #e2e8f0;">${v.pharmacist}</td>
        <td style="padding: 8px; border: 1px solid #e2e8f0;">${v.notes || '-'}</td>
      </tr>
    `).join('')

    printWindow.document.write(`
      <html>
        <head>
          <title>Dispensing Record - ${rx.prescription_id || rx.id}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #1e293b; }
            .header { text-align: center; border-bottom: 2px solid #0091EA; padding-bottom: 12px; margin-bottom: 20px; }
            .badge { display: inline-block; background: #ecfdf5; color: #047857; padding: 4px 10px; border-radius: 6px; font-weight: bold; font-size: 12px; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; }
            th { background: #f8fafc; text-align: left; padding: 8px; border: 1px solid #cbd5e1; }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>HOSPITAL PHARMACY - OFFICIAL DISPENSING CERTIFICATE</h2>
            <p>Clinical Dispensary & Permanent Medical Record</p>
          </div>
          <div>
            <p><strong>Prescription ID:</strong> ${rx.prescription_id || `RX-${rx.id}`}</p>
            <p><strong>Patient Name:</strong> ${rx.patient_name} (ID: ${rx.patient_id})</p>
            <p><strong>Prescribing Doctor:</strong> ${rx.doctor_name}</p>
            <p><strong>Medication:</strong> ${rx.medication} ${rx.strength || ''}</p>
            <p><strong>Dosage Regimen:</strong> ${rx.dosage} • ${rx.frequency || ''} • ${rx.duration || ''}</p>
            <p><strong>Total Quantity Prescribed:</strong> ${rx.total_quantity || rx.quantity} units</p>
            <p><strong>Total Quantity Dispensed:</strong> ${rx.dispensed_quantity || rx.quantity} units</p>
            <p><strong>Status:</strong> <span class="badge">✓ ${rx.status || 'Medication Completed'}</span></p>
          </div>
          <h3>Dispensing History Log</h3>
          <table>
            <thead>
              <tr>
                <th>Visit</th>
                <th>Date & Time</th>
                <th>Quantity</th>
                <th>Pharmacist</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              ${historyRows || '<tr><td colspan="5" style="text-align: center; padding: 12px;">Standard Single Dispensing Complete</td></tr>'}
            </tbody>
          </table>
          <div style="margin-top: 30px; border-top: 1px dashed #cbd5e1; padding-top: 12px; font-size: 11px; color: #64748b; text-align: center;">
            This medication record has been permanently synchronized with the Patient Medical Record.
          </div>
        </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.print()
  }


  // Handle Print Patient Prescription Sheet (Official Doctor Rx — supports External Pharmacy Referral)
  const handlePrintPatientPrescription = (
    rx: any,
    opts?: { isExternalPharmacy?: boolean; filterItemIds?: number[]; externalReason?: string }
  ) => {
    if (!rx) return

    const allRawItems = (rx.items && Array.isArray(rx.items) && rx.items.length > 0)
      ? rx.items
      : [{
          medicine_name: rx.medication || 'Prescription Medication',
          strength: rx.strength || null,
          quantity: rx.quantity || 1,
          dose: rx.dosage || rx.dose || '1 unit',
          frequency: rx.frequency || null,
          duration: rx.duration || '7 Days',
          instructions: rx.instructions || rx.notes || 'Take as directed by physician',
          dispense_status: rx.dispense_status
        }]

    const filteredRaw = (opts?.filterItemIds && opts.filterItemIds.length > 0)
      ? allRawItems.filter((it: any) => opts.filterItemIds!.includes(Number(it.id)))
      : allRawItems
    const finalItems = filteredRaw.length > 0 ? filteredRaw : allRawItems

    const hasExternalFlag = Boolean(
      opts?.isExternalPharmacy ||
      (rx.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY' ||
      (rx.status || '').toUpperCase().includes('EXTERNAL') ||
      finalItems.some((it: any) => (it.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY')
    )

    const medications = finalItems.map((item: any) => ({
      medicine_name: (item.medicine_name || item.medicine || item.name || rx.medication || 'Medicine').trim(),
      strength: item.strength || null,
      quantity: item.quantity || 1,
      dose: item.dose || item.dosage || rx.dosage || '1 dose',
      frequency: item.frequency || rx.frequency || 'Regular',
      duration: item.duration || rx.duration || '7 Days',
      instructions: item.instructions || item.notes || item.route || rx.instructions || 'Take as prescribed with water',
      dispense_status: item.dispense_status || null,
      isExternal: Boolean(opts?.isExternalPharmacy || (item.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY')
    }))

    const printData: PatientPrescriptionPrintData = {
      prescriptionNo: rx.prescription_id || (rx.id ? `RX-${rx.id}` : 'RX-10025'),
      date: rx.created_at || rx.date || new Date().toISOString(),
      patientName: rx.patient_name || 'Patient Name',
      patientId: rx.patient_id || 'PAT-001',
      age: rx.patient_age || rx.age || null,
      sex: rx.patient_gender || rx.gender || rx.sex || null,
      doctorName: rx.doctor_name || 'Dr. Attending Physician',
      department: rx.department || rx.specialty || 'Outpatient Department',
      medications,
      doctorInstructions: rx.doctor_instructions || rx.doctor_notes || rx.instructions || null,
      notes: rx.notes || null,
      followUp: rx.follow_up || rx.review_date || null,
      isExternalPharmacy: hasExternalFlag,
      externalReason: opts?.externalReason || null
    }

    printPatientPrescriptionPure(printData)
  }

  // Print Complete Take-Home Patient Packet: Doctor's Prescription + Lab Results + Radiology Report
  const handlePrintFullTakeHomePacket = async (rx: any, isExternalOverride?: boolean) => {
    if (!rx) return
    showToast('🖨️ Preparing complete take-home packet (Prescription + Lab + Radiology)...')
    await fetchAndPrintPatientTakeHomePacket({
      patientId: rx.patient_id,
      patientName: rx.patient_name,
      prescriptionId: rx.id,
      isExternalPharmacy: isExternalOverride,
      fallbackRx: rx
    })
  }

  // Allow ANY unpaid prescribed medicine(s) to be purchased outside (External Pharmacy — $0 hospital fee)
  // and immediately print the patient's Complete Take-Home Packet (Doctor's Rx + Lab + Radiology)
  const handleReferExternalAndPrint = async (rx: any, targetItemIds?: number[], customReason?: string) => {
    if (!rx?.id) return
    const ok = await dialog.confirm(
      'Buy Outside (External Pharmacy)',
      `Authorize ${rx.patient_name || 'this patient'} to purchase prescribed medication at an external pharmacy ($0.00 hospital pharmacy fee) and print their complete Doctor Prescription + Lab + Radiology take-home packet?`
    )
    if (!ok) return

    setTrackingProcessing(true)
    try {
      const token = typeof window !== 'undefined' ? getTabToken() : null
      const res = await fetch(`/api/v1/prescriptions/${rx.id}/external`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          item_ids: targetItemIds && targetItemIds.length > 0 ? targetItemIds : undefined,
          reason: customReason || 'Patient opted to buy prescribed medication at an external pharmacy ($0.00 hospital pharmacy fee)'
        })
      })
      const data = await res.json()
      if (!res.ok) {
        showToast(`⚠️ ${data.detail || 'Failed to refer prescription to external pharmacy'}`)
        return
      }
      const updatedRx = data.prescription || rx
      setPrescriptions(prev => prev.map(p => p.id === updatedRx.id ? { ...p, ...updatedRx } : p))
      setSelectedTrackingRx((prev: any) => (prev && prev.id === updatedRx.id ? { ...prev, ...updatedRx } : prev))
      showToast(`✓ ${data.message || 'Authorized for External Pharmacy ($0) — Printing Prescription + Lab + Radiology...'}`)

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PRESCRIPTION_UPDATED,
        sender: 'Pharmacy Dispensary',
        patientId: updatedRx.patient_id,
        patientName: updatedRx.patient_name,
        message: `Medication for ${updatedRx.patient_name} authorized for External Pharmacy purchase ($0 hospital fee).`
      })
      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: 'Pharmacy Dispensary',
        patientId: updatedRx.patient_id,
        patientName: updatedRx.patient_name,
        message: `Adjusted hospital prescription billing ($0 External Pharmacy) for ${updatedRx.patient_name}.`
      })

      // Print complete take-home packet (Doctor's Rx + Lab Results + Radiology Report) immediately
      await fetchAndPrintPatientTakeHomePacket({
        patientId: updatedRx.patient_id,
        patientName: updatedRx.patient_name,
        prescriptionId: updatedRx.id,
        isExternalPharmacy: true,
        fallbackRx: updatedRx
      })
      loadAllPharmacyData()
    } catch (err: any) {
      showToast(`⚠️ ${err?.message || 'Failed to refer to external pharmacy'}`)
    } finally {
      setTrackingProcessing(false)
    }
  }

  // Open Medication Tracking Modal
  const openTrackingModal = (rx: any, source?: 'prescriptions' | 'payments') => {
    setSelectedTrackingRx(rx)
    setTrackingModalSource(source || (activeCategory === 'payments' ? 'payments' : 'prescriptions'))
    setTrackingDoseQty(1)
    setTrackingNotes('')
    
    // Select default FEFO batch with available stock
    const cleanMed = (rx.medication || '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\d+\s*(mg|g|ml|mcg|iu|%)\b/gi, '')
      .trim()
      .toLowerCase()
    const firstWord = cleanMed.split(/\s+/)[0] || (rx.medication || '').toLowerCase()

    const medBatches = batches.filter(b => {
      const bName = (b.medicine_name || '').toLowerCase()
      const matches = bName.includes(cleanMed) || 
                      bName.includes(firstWord) ||
                      (rx.medication || '').toLowerCase().includes(bName)
      return matches && b.quantity > 0
    }).sort((a, b) => (a.expiry_date || '').localeCompare(b.expiry_date || ''))

    if (medBatches.length > 0) {
      setTrackingBatchId(medBatches[0].batch_id || String(medBatches[0].id))
    } else {
      setTrackingBatchId('')
    }
  }

  // Handle Start Medication Regimen
  const handleStartMedication = async (rx: any) => {
    setTrackingProcessing(true)
    try {
      const rxId = rx.prescription_id || rx.id
      const pName = user?.name || user?.full_name || 'Staff Pharmacist'
      const res = await pharmacyService.dispensePrescription({
        prescription_id: rxId,
        patient_id: rx.patient_id,
        pharmacist_name: pName,
        action: 'START_MEDICATION'
      })

      showToast(res.message || '✓ Medication regimen officially started!')
      await loadAllPharmacyData()
      
      // Update modal selected object
      const updatedList = await pharmacyService.getPrescriptionQueue()
      if (Array.isArray(updatedList)) {
        const found = updatedList.find((p: any) => p.id === rx.id || p.prescription_id === rxId)
        if (found) setSelectedTrackingRx(found)
      }
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.response?.data?.message || err.message || 'Failed to start medication'
      alert(`Error starting medication: ${msg}`)
    } finally {
      setTrackingProcessing(false)
    }
  }

  // Handle Dispense Individual Medicine Item
  const handleDispenseItem = async (rx: any, item: any) => {
    setTrackingProcessing(true)
    try {
      const rxId = rx.prescription_id || rx.id
      const pName = user?.name || user?.full_name || 'Staff Pharmacist'
      const res = await pharmacyService.dispensePrescription({
        prescription_id: rxId,
        patient_id: rx.patient_id,
        pharmacist_name: pName,
        medicine_name: item.medicine_name || item.name,
        item_id: item.id,
        quantity: item.quantity || 1,
        notes: `Dispensed ${item.medicine_name || item.name} (${item.quantity || 1} units)`
      })

      showToast(res.message || `✓ Dispensed ${item.medicine_name || item.name}`)
      await loadAllPharmacyData()

      const updatedList = await pharmacyService.getPrescriptionQueue()
      if (Array.isArray(updatedList)) {
        const found = updatedList.find((p: any) => p.id === rx.id || p.prescription_id === rxId)
        if (found) setSelectedTrackingRx(found)
      }
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.response?.data?.message || err.message || 'Failed to dispense item'
      alert(`Dispense Error: ${msg}`)
    } finally {
      setTrackingProcessing(false)
    }
  }

  // Handle Record Dose Visit
  const handleRecordDose = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTrackingRx) return
    if (trackingDoseQty <= 0) {
      alert('Please specify a positive dose quantity.')
      return
    }

    setTrackingProcessing(true)
    try {
      const rxId = selectedTrackingRx.prescription_id || selectedTrackingRx.id
      const pName = user?.name || user?.full_name || 'Staff Pharmacist'
      const res = await pharmacyService.dispensePrescription({
        prescription_id: rxId,
        patient_id: selectedTrackingRx.patient_id,
        pharmacist_name: pName,
        batch_id: trackingBatchId || undefined,
        quantity: Number(trackingDoseQty),
        notes: trackingNotes || 'Patient visit: Dose administered & tracked by Pharmacy'
      })

      showToast(res.message || '✓ Dose recorded successfully and inventory deducted.')
      await loadAllPharmacyData()

      const updatedList = await pharmacyService.getPrescriptionQueue()
      if (Array.isArray(updatedList)) {
        const found = updatedList.find((p: any) => p.id === selectedTrackingRx.id || p.prescription_id === rxId)
        if (found) setSelectedTrackingRx(found)
      }
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.response?.data?.message || err.message || 'Failed to record dose'
      alert(`Dose recording error: ${msg}`)
    } finally {
      setTrackingProcessing(false)
    }
  }

  // Handle Mark Medication Completed
  const handleCompleteMedication = async (rx: any) => {
    const totalDoses = rx.total_doses || rx.total_quantity || rx.quantity || 1
    const dosesTaken = rx.doses_taken || rx.dispensed_quantity || 0
    const remainingDoses = rx.remaining_doses !== undefined ? rx.remaining_doses : Math.max(0, totalDoses - dosesTaken)

    if (remainingDoses > 0) {
      alert(`Cannot complete medication yet. ${remainingDoses} doses still remaining. All prescribed doses must be taken before completing the prescription.`)
      return
    }

    setTrackingProcessing(true)
    try {
      const rxId = rx.prescription_id || rx.id
      const pName = user?.name || user?.full_name || 'Staff Pharmacist'
      const res = await pharmacyService.dispensePrescription({
        prescription_id: rxId,
        patient_id: rx.patient_id,
        pharmacist_name: pName,
        action: 'COMPLETE',
        quantity: 0,
        notes: 'Prescription fully completed: All doses taken. Saved to Patient Permanent Medical Record.'
      })

      showToast(res.message || '✓ Prescription completed and archived to Medical Record!')
      await loadAllPharmacyData()
      setSelectedTrackingRx(null)
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.response?.data?.message || err.message || 'Failed to complete prescription'
      alert(`Completion error: ${msg}`)
    } finally {
      setTrackingProcessing(false)
    }
  }

  // Handle Complete Prescription (Finalizes and saves into Patient Medical Record)
  const handleCompletePrescription = async (rx: any) => {
    try {
      const rxId = rx.prescription_id || rx.id
      const pName = pharmacistName || 'Staff Pharmacist'

      if (rx.status === 'Medication Completed' || rx.status === 'COMPLETED') {
        showToast('✓ Prescription regimen already finalized and recorded in Patient Medical Record.')
        setSelectedRxForViewDetails(rx)
        return
      }

      const res = await pharmacyService.dispensePrescription({
        prescription_id: rxId,
        patient_id: rx.patient_id,
        pharmacist_name: pName,
        action: 'COMPLETE',
        quantity: 0,
        notes: 'Prescription regimen fully finalized as Medication Completed by Pharmacy'
      })

      showToast(res.message || '✓ Medication Completed! Full history recorded in Patient Medical Record.')
      loadAllPharmacyData()
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.response?.data?.message || err.message || 'Failed to complete prescription'
      alert(`Completion error: ${msg}`)
    }
  }

  // Handle Mark Alert Read
  const handleMarkAlertRead = async (alertId: string) => {
    try {
      await pharmacyService.markAlertRead(alertId)
      setAlerts(prev => prev.map(a => a.alert_id === alertId ? { ...a, is_read: true } : a))
      showToast('Alert dismissed')
    } catch (err: any) {
      console.error('Dismiss alert error:', err)
    }
  }

  // Handle Mark All Alerts Read
  const handleMarkAllAlertsRead = async () => {
    try {
      const unreadAlerts = alerts.filter(a => !a.is_read)
      await Promise.all(unreadAlerts.map(a => pharmacyService.markAlertRead(a.alert_id || String(a.id)).catch(() => {})))
      setAlerts(prev => prev.map(a => ({ ...a, is_read: true })))
      showToast('✓ All notifications & alerts marked as read')
    } catch (err: any) {
      console.error('Mark all read error:', err)
      setAlerts(prev => prev.map(a => ({ ...a, is_read: true })))
      showToast('✓ All marked as read')
    }
  }

  // Handle Delete Alert (STRICT: Unread cannot be deleted!)
  const handleDeleteAlert = async (alertId: string | number) => {
    const alertItem = alerts.find(a => String(a.alert_id) === String(alertId) || String(a.id) === String(alertId))
    if (alertItem && !alertItem.is_read) {
      alert('Fariintaan lama tiri karo ilaa marka hore la akhriyo ama la xaliyo!\n\n(Cannot delete unread notification. Please mark as read first.)')
      return false
    }
    setAlerts(prev => prev.filter(a => String(a.alert_id) !== String(alertId) && String(a.id) !== String(alertId)))
    showToast('✓ Notification deleted')
    return true
  }

  // Handle Delete All Read Alerts
  const handleDeleteAllReadAlerts = async () => {
    const readCount = alerts.filter(a => a.is_read).length
    if (readCount === 0) {
      showToast('No read notifications to delete.')
      return
    }
    setAlerts(prev => prev.filter(a => !a.is_read))
    showToast(`✓ ${readCount} read notifications deleted`)
  }

  return (
    <PortalPrivacyGuard allowedRoles={['PHARMACIST']} portalName="Pharmacy and Dispensary">
      <div className="flex h-screen bg-[#F5F7FC] text-[#061B3A] overflow-hidden font-sans selection:bg-[#F50078] selection:text-white">

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-[70] bg-[#061B3A] text-white px-5 py-3 rounded-2xl shadow-2xl border border-[#F50078]/60 flex items-center gap-3 text-xs font-bold">
          <span className="w-5 h-5 rounded-full bg-[#F50078] text-white flex items-center justify-center text-xs font-black shrink-0">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Mobile Sidebar Backdrop Overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-[#041229]/70 backdrop-blur-sm z-40 lg:hidden transition-opacity duration-200 cursor-pointer"
          aria-hidden="true"
        />
      )}

      {/* ================= LEFT CATEGORY SIDEBAR: DEEP NAVY COLLAPSIBLE STICKY ================= */}
      <aside
        aria-label="Pharmacy Navigation"
        style={{
          background: 'linear-gradient(180deg, #061B3A 0%, #09234B 52%, #041229 100%)',
        }}
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen max-w-[85vw] text-white border-r border-white/10 flex flex-col transition-all duration-300 ease-out shrink-0 shadow-[12px_0_40px_-16px_rgba(6,27,58,0.55)] overflow-hidden font-['Poppins',sans-serif] ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${sidebarCollapsed ? 'w-72 lg:w-[84px]' : 'w-72 lg:w-[276px]'}`}
      >
        {/* Top Hot-Pink Signature Accent Line */}
        <div
          className="h-1 w-full shrink-0"
          style={{ background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 50%, #061B3A 100%)' }}
        />

        {/* Brand / Logo Header */}
        <div className="p-3.5 border-b border-white/10 bg-[#041229]/60 shrink-0">
          <div className={`flex items-center ${sidebarCollapsed ? 'lg:justify-center justify-between' : 'justify-between'} gap-2`}>
            <Link
              href="/pharmacy/dashboard"
              prefetch={true}
              onClick={() => { setActiveCategory('dashboard'); setSidebarOpen(false); }}
              className={`flex items-center justify-center rounded-2xl bg-white border border-white/90 shadow-md overflow-hidden transition-all duration-300 group ${
                sidebarCollapsed ? 'lg:w-12 lg:h-12 lg:p-1.5 flex-1 px-2.5 py-2' : 'flex-1 px-2.5 py-2'
              }`}
            >
              <img
                src="/naafic-logo.png"
                alt="NAAFIC Hospital Logo"
                height={40}
                style={{ maxHeight: '40px', width: 'auto' }}
                className={`${sidebarCollapsed ? 'lg:hidden' : ''} h-10 w-auto max-w-full object-contain transition-transform duration-150 group-hover:scale-105`}
              />
              {sidebarCollapsed && (
                <img
                  src="/hospital-emblem-color.png"
                  alt="NAAFIC"
                  className="hidden lg:block w-8 h-8 object-contain"
                />
              )}
            </Link>

            <button
              onClick={() => setSidebarOpen(false)}
              aria-label="Close Navigation"
              className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!sidebarCollapsed && (
            <div className="mt-2.5 px-1 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#F50078] animate-pulse" />
                <span className="text-[10px] font-extrabold text-white/75 tracking-wider uppercase">
                  Pharmacy Station
                </span>
              </div>
              <span className="text-[9.5px] font-black text-white bg-[#F50078] px-2 py-0.5 rounded-md font-mono">
                DISPENSARY
              </span>
            </div>
          )}

          {/* Desktop Collapse / Expand Toggle */}
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`hidden lg:flex mt-2.5 w-full items-center ${
              sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3'
            } py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] font-bold text-white/80 hover:text-white transition-all cursor-pointer`}
          >
            {!sidebarCollapsed && <span className="uppercase tracking-[0.14em]">Collapse Menu</span>}
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4 text-[#FF2A92]" />
            ) : (
              <PanelLeftClose className="w-4 h-4 text-[#FF2A92]" />
            )}
          </button>
        </div>

        {/* Navigation Categories */}
        <nav className="flex-1 p-3 space-y-4 overflow-y-auto pharm-navy-scroll">
          {[
            {
              group: 'Main Desk',
              items: [
                { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, badge: null as number | null, hasPulse: false },
                { id: 'notifications', label: 'Alerts & Notifications', icon: Bell, badge: totalPharmacyNotificationsCount > 0 ? totalPharmacyNotificationsCount : null, hasPulse: true }
              ]
            },
            {
              group: 'Clinical Operations',
              items: [
                { id: 'prescriptions', label: 'Prescriptions Queue', icon: ClipboardList, badge: awaitingVerificationCount > 0 ? awaitingVerificationCount : null, hasPulse: false },
                { id: 'pos', label: 'Sales & POS (OTC)', icon: ShoppingBag, badge: null as number | null, hasPulse: false }
              ]
            },
            {
              group: 'Formulary & Supply',
              items: [
                { id: 'inventory', label: 'Formulary Master', icon: Pill, badge: (lowStockCount + outOfStockCount) > 0 ? (lowStockCount + outOfStockCount) : null, hasPulse: false },
                { id: 'suppliers', label: 'Suppliers & Vendors', icon: Building2, badge: null as number | null, hasPulse: false }
              ]
            },
            {
              group: 'Financial & Ledger',
              items: [
                { id: 'payments', label: 'Medication Payments', icon: CreditCard, badge: pendingMedicationPaymentsCount > 0 ? pendingMedicationPaymentsCount : null, hasPulse: pendingMedicationPaymentsCount > 0 },
                { id: 'debts', label: 'Customer Debt Ledger', icon: Users, badge: debtSummary.active_debtors > 0 ? debtSummary.active_debtors : null, hasPulse: false },
                { id: 'reports', label: 'Reports & Audit Hub', icon: History, badge: null as number | null, hasPulse: false }
              ]
            }
          ].map(section => (
            <div key={section.group}>
              {!sidebarCollapsed && (
                <div className="px-3 mb-2 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                  <h3 className="text-[10.5px] font-extrabold text-white/60 uppercase tracking-[0.15em]">
                    {section.group}
                  </h3>
                </div>
              )}
              <div className="space-y-1.5">
                {section.items.map(cat => {
                  const isActive = activeCategory === cat.id
                  const IconComp = cat.icon
                  return (
                    <button
                      key={cat.id}
                      title={sidebarCollapsed ? cat.label : undefined}
                      onClick={() => {
                        setActiveCategory(cat.id as any)
                        setSidebarOpen(false)
                      }}
                      style={
                        isActive
                          ? { background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 100%)' }
                          : undefined
                      }
                      className={`group relative w-full flex items-center ${
                        sidebarCollapsed ? 'lg:justify-center justify-between lg:px-2 px-3' : 'justify-between px-3'
                      } py-2.5 rounded-xl transition-all duration-200 text-[13px] font-semibold active:scale-[0.98] text-left cursor-pointer ${
                        isActive
                          ? 'text-white font-bold shadow-[0_10px_24px_-8px_rgba(245,0,120,0.75)] ring-1 ring-white/25'
                          : 'bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/5 hover:border-white/15'
                      }`}
                    >
                      <div className={`flex items-center ${sidebarCollapsed ? 'lg:justify-center gap-3 lg:gap-0' : 'gap-3'} min-w-0`}>
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-all duration-200 ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-white/10 text-white/85 group-hover:bg-[#F50078]/25 group-hover:text-white'
                          }`}
                        >
                          <IconComp className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                        </div>
                        <span className={`${sidebarCollapsed ? 'lg:hidden' : ''} tracking-wide truncate font-semibold`}>
                          {cat.label}
                        </span>
                      </div>

                      <div className={`${sidebarCollapsed ? 'lg:hidden' : ''} flex items-center gap-1.5 shrink-0`}>
                        {cat.hasPulse && !cat.badge && (
                          <span className="w-2 h-2 rounded-full bg-[#F50078] animate-pulse" />
                        )}
                        {cat.badge !== null && cat.badge > 0 && (
                          <span
                            className={`px-2 py-0.5 text-[10.5px] font-black rounded-full font-mono ${
                              isActive ? 'bg-white text-[#F50078]' : 'bg-[#F50078] text-white'
                            }`}
                          >
                            {cat.badge}
                          </span>
                        )}
                        <ChevronRight
                          className={`w-3.5 h-3.5 transition-transform duration-200 ${
                            isActive ? 'text-white translate-x-0.5' : 'text-white/40 group-hover:text-white group-hover:translate-x-0.5'
                          }`}
                        />
                      </div>

                      {sidebarCollapsed && cat.badge !== null && cat.badge > 0 && (
                        <span className="hidden lg:flex absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 items-center justify-center rounded-full bg-[#F50078] text-white text-[9px] font-black ring-2 ring-[#061B3A]">
                          {cat.badge > 99 ? '99+' : cat.badge}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Magnetic Logout Button */}
        <div className="p-3.5 border-t border-white/10 bg-[#041229]/70 shrink-0">
          <AdminMagneticButton
            onClick={handleLogout}
            title="Log Out"
            className={`w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#F50078] to-[#C80062] text-white font-bold text-xs py-2.5 ${sidebarCollapsed ? 'lg:px-0 px-3' : 'px-3'} rounded-xl border border-white/15 shadow-[0_10px_24px_-8px_rgba(245,0,120,0.65)] hover:shadow-[0_14px_28px_-6px_rgba(245,0,120,0.85)] transition-all cursor-pointer font-['Poppins',sans-serif]`}
          >
            <LogOut className="w-4 h-4 shrink-0" strokeWidth={2.2} />
            <span className={`${sidebarCollapsed ? 'lg:hidden' : ''} tracking-wider uppercase`}>Log Out</span>
          </AdminMagneticButton>
        </div>
      </aside>

      {/* ================= MAIN CONTENT WRAPPER ================= */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <AdminViewOnlyBanner portalName="Pharmacy & Dispensary" />

        {/* Sticky Frosted-Glass Navy Top Header */}
        <header
          style={{
            background: 'linear-gradient(90deg, rgba(6, 27, 58, 0.94) 0%, rgba(9, 35, 75, 0.92) 55%, rgba(6, 27, 58, 0.94) 100%)',
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(18px)',
          }}
          className="sticky top-0 z-30 w-full border-b border-white/15 px-3 sm:px-5 lg:px-7 py-2.5 shadow-[0_10px_30px_-14px_rgba(6,27,58,0.65)] shrink-0"
        >
          {/* Main Top Header Row */}
          <div className="flex items-center justify-between gap-2 sm:gap-3 w-full">
            {/* Left: Mobile Menu + Title */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                onClick={() => setSidebarOpen(true)}
                aria-label="Open Navigation"
                className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white border border-white/15 transition-colors shrink-0 cursor-pointer active:scale-95"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0 flex-1 overflow-hidden">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    style={{ background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 100%)' }}
                    className="text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider text-white px-2.5 py-0.5 rounded-full shadow-xs shrink-0 whitespace-nowrap"
                  >
                    {activeCategory.toUpperCase()}
                  </span>
                  <span className="text-[11px] text-white/70 font-semibold hidden xl:inline shrink-0">• {headerDateString}</span>
                </div>
                <h2 className="text-xs sm:text-sm lg:text-base font-black text-white tracking-tight truncate mt-0.5 leading-tight">
                  {activeCategory === 'dashboard' && 'Pharmacy Overview & Clinical Metrics'}
                  {activeCategory === 'pos' && 'Point of Sale (POS) & Direct OTC Sales'}
                  {activeCategory === 'payments' && 'Pharmacy Payments & Medication Billing'}
                  {activeCategory === 'debts' && 'Pharmacy Debt & Credit Customer Ledger'}
                  {activeCategory === 'prescriptions' && 'Prescriptions & Verification Queue'}
                  {activeCategory === 'inventory' && 'Formulary Master & FEFO Batch Inventory'}
                  {activeCategory === 'suppliers' && 'Suppliers & Pharmaceutical Vendors'}
                  {activeCategory === 'alerts' && 'Clinical & Stock Expiration Alerts'}
                  {activeCategory === 'reports' && 'Pharmacy Clinical & Stock Reports'}
                  {activeCategory === 'messages' && 'Hospital Staff & Clinical Messaging'}
                  {activeCategory === 'notifications' && 'Pharmacy Clinical Notifications & Sentinel Alerts'}
                </h2>
              </div>
            </div>

            {/* Right: Action Bar — fixed width, no wrapping */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

              {/* Search Input — visible only on md+ with high-contrast sharp text */}
              <div className="relative hidden md:block w-40 lg:w-56 xl:w-72 transition-all">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#F50078] pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search RX, patient, med..."
                  style={{ paddingLeft: '2.4rem' }}
                  className="w-full !pl-9 pr-8 py-1.5 sm:py-2 rounded-xl !bg-white text-xs font-semibold !text-[#061B3A] placeholder:!text-[#061B3A]/45 focus:outline-none shadow-sm transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#061B3A]/50 hover:text-[#F50078] p-0.5 rounded-md cursor-pointer transition-colors"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Mobile Search Toggle Button (< md screens) */}
              <button
                type="button"
                onClick={() => setIsMobileSearchOpen(prev => !prev)}
                className={`md:hidden p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-center active:scale-95 ${
                  isMobileSearchOpen || searchQuery
                    ? 'bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white border-white/25 shadow-xs'
                    : 'bg-white/10 hover:bg-[#F50078] text-white border-white/15'
                }`}
                title="Search RX, Medicines, Patients"
                aria-label="Toggle mobile search"
              >
                <Search className="w-4 h-4" />
              </button>

              {/* Quick Action: Request Reorder from Admin (No manual registration allowed in Pharmacy) */}
              <AdminMagneticButton
                onClick={() => openReorderModalForMedicine()}
                className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white border border-white/20 shadow-[0_10px_24px_-8px_rgba(245,0,120,0.7)] flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-all shrink-0"
                title="Request Medicine Restock / Reorder from Hospital Administration"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline whitespace-nowrap">Request Reorder</span>
              </AdminMagneticButton>

            {/* Dedicated Pharmacy Notification Bell & Interactive Dropdown */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowNotificationDropdown(prev => !prev)}
                className={`relative p-2 sm:p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-center shrink-0 active:scale-95 ${
                  showNotificationDropdown || activeCategory === 'notifications'
                    ? 'bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white border-white/30 shadow-md'
                    : 'bg-white/10 hover:bg-[#F50078] text-white border-white/15'
                }`}
                title="Notifications & Sentinel Alerts"
                aria-label="Notifications & Sentinel Alerts"
              >
                <Bell className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                {totalPharmacyNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 sm:-top-1.5 sm:-right-1.5 min-w-[17px] h-[17px] sm:min-w-[19px] sm:h-[19px] px-1 bg-[#F50078] text-white text-[9px] sm:text-[10px] font-black rounded-full flex items-center justify-center border-2 border-[#061B3A] shadow-md animate-pulse font-mono">
                    {totalPharmacyNotificationsCount > 99 ? '99+' : totalPharmacyNotificationsCount}
                  </span>
                )}
              </button>

              {/* Dropdown Popover Preview */}
              {showNotificationDropdown && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-[#041229]/40 sm:bg-transparent backdrop-blur-xs sm:backdrop-blur-none"
                    onClick={() => setShowNotificationDropdown(false)}
                  />
                  <div className="fixed sm:absolute left-2.5 right-2.5 sm:left-auto sm:right-0 top-[60px] sm:top-full sm:mt-2 w-auto sm:w-96 max-w-sm sm:max-w-none mx-auto sm:mx-0 bg-white border border-[#061B3A]/15 rounded-2xl shadow-2xl z-50 overflow-hidden font-['Poppins',sans-serif]">

                    {/* Dropdown Header */}
                    <div className="p-3.5 sm:p-4 bg-[#061B3A] text-white border-b border-white/10 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-[#FF2A92]" />
                        <span className="text-xs font-black text-white tracking-wide">Notifications &amp; Alerts</span>
                        {totalPharmacyNotificationsCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#F50078] text-white font-mono">
                            {totalPharmacyNotificationsCount}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            handleMarkAllAlertsRead()
                          }}
                          className="text-[10px] font-bold text-white/85 hover:text-white px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#F50078] border border-white/15 cursor-pointer transition-colors"
                          title="Mark all notifications as read"
                        >
                          Mark all read
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowNotificationDropdown(false)}
                          className="text-white/70 hover:text-white p-1 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Dropdown List */}
                    <div className="max-h-72 overflow-y-auto pharm-light-scroll divide-y divide-[#061B3A]/10">
                      {recentNotificationsPreview.length === 0 ? (
                        <div className="p-6 text-center text-xs font-semibold text-[#061B3A]/55">
                          All systems healthy. No active alerts or notifications.
                        </div>
                      ) : (
                        recentNotificationsPreview.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => {
                              if (!item.is_read && item.raw_id) {
                                handleMarkAlertRead(String(item.raw_id))
                              }
                              setShowNotificationDropdown(false)
                              setActiveCategory('notifications')
                            }}
                            className={`p-3 transition-colors cursor-pointer hover:bg-[#FFF0F7]/60 flex items-start gap-3 ${
                              !item.is_read ? 'bg-[#FFF0F7]/30' : 'opacity-75'
                            }`}
                          >
                            <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                              item.priority === 'CRITICAL' ? 'bg-[#F50078] animate-pulse' : 'bg-[#061B3A]'
                            }`} />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center justify-between gap-1">
                                <h4 className="text-xs font-black text-[#061B3A] truncate">{item.title}</h4>
                                <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded font-mono ${
                                  item.priority === 'CRITICAL' ? 'bg-[#F50078] text-white' : 'bg-[#061B3A] text-white'
                                }`}>
                                  {item.priority}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#061B3A]/70 line-clamp-2 leading-relaxed">
                                {item.message}
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Dropdown Footer: See More Button */}
                    <div className="p-2.5 bg-[#F5F7FC] border-t border-[#061B3A]/10">
                      <button
                        type="button"
                        onClick={() => {
                          setShowNotificationDropdown(false)
                          setActiveCategory('notifications')
                        }}
                        style={{ background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 100%)' }}
                        className="w-full py-2.5 px-3 rounded-xl text-white text-xs font-black tracking-wide flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all hover:opacity-95 active:scale-[0.98]"
                      >
                        <span>See More / View All Notifications Hub</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                  </div>
                </>
              )}
            </div>

            {/* Top Right Profile with Dropdown */}
            <div className="relative">
              <div
                onClick={() => setShowProfileDropdown(prev => !prev)}
                className="flex items-center gap-2 sm:gap-2.5 p-1 sm:p-1.5 pr-2 sm:pr-2.5 rounded-2xl bg-white/5 hover:bg-white/15 border border-white/10 hover:border-[#F50078]/60 transition-all cursor-pointer"
              >
                <UserAvatar
                  name={pharmacistName}
                  src={user?.avatar_url}
                  role="PHARMACIST"
                  size="sm"
                />
                <div className="hidden sm:block text-left">
                  <div suppressHydrationWarning className="text-xs font-bold text-white truncate max-w-[110px] lg:max-w-[130px]">
                    {pharmacistName}
                  </div>
                  <div suppressHydrationWarning className="text-[10px] font-extrabold text-[#FF2A92] tracking-wider">
                    PHARMACIST
                  </div>
                </div>
                <ChevronDown className={`w-3.5 h-3.5 text-white/75 hidden sm:block transition-transform duration-200 ${showProfileDropdown ? 'rotate-180' : ''}`} />
              </div>

              {/* Profile Dropdown Menu */}
              {showProfileDropdown && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setShowProfileDropdown(false)}
                  />
                  <div className="absolute right-0 mt-2.5 w-60 bg-white border border-[#061B3A]/15 rounded-2xl shadow-2xl p-2 z-50 text-xs text-[#061B3A]">
                    <div className="px-3 py-2.5 rounded-xl bg-[#061B3A] text-white mb-1.5">
                      <div suppressHydrationWarning className="font-bold text-xs truncate">{pharmacistName}</div>
                      <div className="text-[10px] text-white/70 truncate">{user?.email || 'pharmacy@naafic.com'}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileModalTab('profile')
                        setShowProfileDropdown(false)
                        setShowProfileModal(true)
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors group"
                    >
                      <User className="w-4 h-4 text-[#061B3A] group-hover:text-[#F50078] shrink-0 transition-colors" />
                      <span>Edit Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileModalTab('password')
                        setShowProfileDropdown(false)
                        setShowProfileModal(true)
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors group"
                    >
                      <KeyRound className="w-4 h-4 text-[#F50078] shrink-0" />
                      <span>Change Password</span>
                    </button>
                    <div className="pt-1.5 mt-1.5 border-t border-[#061B3A]/10">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full px-3 py-2 text-left rounded-xl bg-[#FFF0F7] hover:bg-[#F50078] font-extrabold text-[#F50078] hover:text-white flex items-center gap-2.5 cursor-pointer transition-all"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

          {/* Mobile Search Expanded Bar (< md) */}
          {isMobileSearchOpen && (
            <div className="md:hidden w-full pt-2.5 pb-1 border-t border-white/10 mt-2 px-0.5">
              <div className="relative w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#F50078] pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search RX, medicine, patient..."
                  autoFocus
                  style={{ paddingLeft: '2.5rem' }}
                  className="w-full !pl-10 pr-9 py-2 rounded-xl !bg-white text-xs font-semibold !text-[#061B3A] placeholder:!text-[#061B3A]/45 focus:outline-none shadow-sm transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#061B3A]/50 hover:text-[#F50078] p-0.5 rounded-md cursor-pointer transition-colors"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </header>

        {/* ================= MAIN CONTENT BODY ================= */}
      <main className="flex-1 overflow-y-auto pharm-light-scroll px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-8 space-y-5 sm:space-y-6 max-w-[1720px] mx-auto w-full">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-[#061B3A]/60 space-y-3">
            <div className="w-10 h-10 border-4 border-[#F50078] border-t-transparent rounded-full animate-spin"></div>
            <p className="text-xs font-bold">Loading pharmacy records...</p>
          </div>
        ) : (
          <>
            {/* DYNAMIC TOP CATEGORY FEATURE TABS BAR (Sub-Filters for Current Category) */}
        {['pos', 'prescriptions', 'payments', 'debts', 'inventory', 'suppliers', 'reports'].includes(activeCategory) && (
          <div className="rounded-2xl border border-slate-200/80 bg-white/95 backdrop-blur-md p-3 sm:p-4 shadow-xs">
          
          {/* POS & DIRECT SALES TOP TABS */}
          {activeCategory === 'pos' && (
            <div className="space-y-3.5 py-1 text-xs font-bold">
              {/* Row 1: Main Workflows (Equal Width) */}
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => setPosTab('register')}
                  className={`h-11 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 sm:gap-2 text-center text-[11px] sm:text-xs ${
                    posTab === 'register' ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-md shadow-blue-900/20 font-extrabold border border-blue-400/30' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
                  }`}
                >
                  <ShoppingCart className="w-4 h-4 shrink-0" />
                  <span className="truncate">POS Register</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPosTab('cart')}
                  className={`h-11 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 sm:gap-2 text-center text-[11px] sm:text-xs ${
                    posTab === 'cart' ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-md shadow-blue-900/20 font-extrabold border border-blue-400/30' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  <span className="truncate">Cart ({posCart.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPosTab('customers')}
                  className={`h-11 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 sm:gap-2 text-center col-span-2 lg:col-span-1 text-[11px] sm:text-xs ${
                    posTab === 'customers' ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-md shadow-blue-900/20 font-extrabold border border-blue-400/30' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span className="truncate">Customers ({customersList.length})</span>
                </button>
              </div>

              {/* Row 2: Reports & History (Equal Width) */}
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => setPosTab('purchases')}
                  className={`h-11 px-4 py-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 text-center ${
                    posTab === 'purchases' ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-md shadow-blue-900/20 font-extrabold border border-blue-400/30' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
                  }`}
                >
                  <Package className="w-4 h-4" />
                  <span>Supplier Purchase Center</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPosTab('history')}
                  className={`h-11 px-4 py-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 text-center ${
                    posTab === 'history' ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-md shadow-blue-900/20 font-extrabold border border-blue-400/30' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
                  }`}
                >
                  <History className="w-4 h-4" />
                  <span>Sales History ({salesList.length})</span>
                </button>
              </div>
            </div>
          )}

          {/* PRESCRIPTIONS TOP TABS */}
          {activeCategory === 'prescriptions' && (
            <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar scroll-smooth text-xs font-bold pt-0.5">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
                {[
                  { id: 'queue', label: `All Queue (${prescriptions.length})` },
                  { id: 'pending', label: `Pending Payment (${awaitingVerificationCount})` },
                  { id: 'ready', label: `Ready to Dispense (${readyToDispenseCount})` },
                  { id: 'dispensed', label: `Dispensed Archive (${dispensedTodayCount})` }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setPrescriptionTab(tab.id as any)}
                    className={`px-3 sm:px-3.5 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      prescriptionTab === tab.id
                        ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-sm font-extrabold border border-blue-400/30'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-400 font-semibold hidden md:inline shrink-0">
                Showing {filteredPrescriptions.length} prescriptions
              </span>
            </div>
          )}

          {/* PHARMACY PAYMENTS TOP TABS */}
          {activeCategory === 'payments' && (
            <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar scroll-smooth text-xs font-bold pt-0.5">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
                <button
                  type="button"
                  onClick={() => setPaymentSectionTab('prescriptions')}
                  className={`px-3 sm:px-4 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    paymentSectionTab === 'prescriptions'
                      ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-sm font-extrabold border border-blue-400/30'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <ClipboardList className="w-4 h-4 shrink-0" />
                  <span>Billing Queue ({billablePrescriptions.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentSectionTab('ledger')}
                  className={`px-3 sm:px-4 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    paymentSectionTab === 'ledger'
                      ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-sm font-extrabold border border-blue-400/30'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <CreditCard className="w-4 h-4 shrink-0" />
                  <span>Payments Ledger ({pharmacyPaymentsList.length})</span>
                </button>
              </div>

              <Link
                href="/pharmacy/reports/payments"
                className="px-3 sm:px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0047AB] border border-blue-200 transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 text-xs font-extrabold shadow-2xs shrink-0"
              >
                <BarChart3 className="w-4 h-4" />
                <span className="hidden sm:inline">Payment Reports →</span>
                <span className="sm:hidden">Reports</span>
              </Link>
            </div>
          )}

          {/* DEBT & CREDIT TOP TABS */}
          {activeCategory === 'debts' && (
            <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar scroll-smooth text-xs font-bold pt-0.5">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
                {[
                  { id: 'all', label: `All Customers (${customerDebtsSummaryList.length})` },
                  { id: 'unpaid', label: `Unpaid (${customerDebtsSummaryList.filter(d => d.status === 'Unpaid').length})` },
                  { id: 'partial', label: `Partially Paid (${customerDebtsSummaryList.filter(d => d.status === 'Partially Paid').length})` },
                  { id: 'cleared', label: `Cleared (${customerDebtsSummaryList.filter(d => d.status === 'Cleared').length})` }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setDebtTab(tab.id as any)}
                    className={`px-3 sm:px-3.5 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      debtTab === tab.id ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-sm font-extrabold border border-blue-400/30' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setShowAddDebtModal(true)}
                className="px-3 sm:px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#E11D2A] to-[#B91C1C] hover:from-[#C81E2E] hover:to-[#991B1B] text-white font-black text-xs shadow-md shadow-rose-900/20 flex items-center gap-1 cursor-pointer transition-all active:scale-95 shrink-0"
              >
                <span>＋</span>
                <span className="hidden sm:inline">Issue Credit / Debt</span>
                <span className="sm:hidden">Issue Debt</span>
              </button>
            </div>
          )}

          {/* INVENTORY TOP TABS */}
          {activeCategory === 'inventory' && (
            <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar scroll-smooth text-xs font-bold pt-0.5">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
                {[
                  { id: 'medicines', label: `Medicines Catalog (${medicines.length})` },
                  { id: 'batches', label: `FEFO Batches (${batches.length})` },
                  { id: 'low_stock', label: `Low Stock (${lowStockCount})` },
                  { id: 'out_of_stock', label: `Out of Stock (${outOfStockCount})` },
                  { id: 'expiring_soon', label: `Expiring Soon (${expiringSoonCount})` },
                  { id: 'expired', label: `Expired Medicines (${expiredCount})` }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setInventoryTab(tab.id as any)}
                    className={`px-3 sm:px-4 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      inventoryTab === tab.id
                        ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-sm font-extrabold border border-blue-400/30'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* SUPPLIERS TOP TABS */}
          {activeCategory === 'suppliers' && (
            <div className="flex items-center justify-between gap-3 overflow-x-auto text-xs font-bold">
              <div className="flex items-center gap-2">
                {[
                  { id: 'all', label: `All Suppliers (${suppliers.length})` },
                  { id: 'active', label: `Active (${suppliers.filter(s => s.status === 'Active').length})` },
                  { id: 'inactive', label: `Inactive (${suppliers.filter(s => s.status !== 'Active').length})` },
                  { id: 'add', label: '+ Add Supplier' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setSupplierTab(tab.id as any)}
                    className={`px-4 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                      supplierTab === tab.id
                        ? (tab.id === 'add' ? 'bg-gradient-to-r from-[#E11D2A] to-[#B91C1C] text-white shadow-sm font-extrabold' : 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-sm font-extrabold border border-blue-400/30')
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* REPORTS TOP TABS */}
          {activeCategory === 'reports' && (() => {
            const effectiveDispenseCount = dispensingRecords.length > 0
              ? dispensingRecords.length
              : (prescriptions.filter(p => (p.status || '').toLowerCase() === 'completed' || p.dispense_status === 'COMPLETED').length + salesList.length)
            const effectiveMovementCount = batches.length + effectiveDispenseCount

            return (
              <div className="flex items-center gap-2 overflow-x-auto text-xs font-bold pb-1 font-['Poppins',sans-serif]">
                {[
                  { id: 'dispensing', label: `Dispensing Audit (${effectiveDispenseCount})` },
                  { id: 'inventory', label: `Formulary Stock (${medicines.length})` },
                  { id: 'expiry', label: `FEFO Expiry (${batches.length})` },
                  { id: 'stock_movement', label: `Stock Movement (${effectiveMovementCount})` },
                  { id: 'prescriptions', label: `Doctor Prescriptions (${prescriptions.length})` },
                  { id: 'financials', label: `Financials & Debts (${salesList.length})` }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setReportTab(tab.id as any)}
                    className={`px-4 py-2.5 rounded-xl transition-all cursor-pointer whitespace-nowrap font-['Poppins',sans-serif] ${
                      reportTab === tab.id
                        ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-sm font-black border border-blue-400/40'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold border border-slate-200/80'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )
          })()}

          {/* DASHBOARD STATUS BAR */}
          {activeCategory === 'dashboard' && (
            <div className="flex items-center justify-between text-xs text-slate-600 font-bold">
              <span>Overview of hospital dispensing throughput, clinical alerts, and formulary balance.</span>
              <button
                type="button"
                onClick={loadAllPharmacyData}
                className="text-xs text-[#0047AB] hover:text-[#0A2558] hover:underline flex items-center gap-1 cursor-pointer font-extrabold"
              >
                <span>↻</span>
                <span>Refresh Live Feeds</span>
              </button>
            </div>
          )}

        </div>
      )}

            {/* ================= HOSPITAL-WIDE MESSAGING SYSTEM ================= */}
            {activeCategory === 'messages' && (
              <div className="space-y-4">
                <HospitalMessagingDashboard
                  portalRole="PHARMACIST"
                  portalDepartment="Pharmacy"
                />
              </div>
            )}

            {/* ================= A. DASHBOARD VIEW ================= */}
            {activeCategory === 'dashboard' && (
              <PharmacyOverviewDashboard
                prescriptions={prescriptions}
                medicines={medicines}
                batches={batches}
                suppliers={suppliers}
                alerts={alerts}
                dispensingRecords={dispensingRecords}
                debtsList={debtsList}
                debtSummary={debtSummary}
                customersList={customersList}
                salesList={salesList}
                pharmacyPaymentsList={pharmacyPaymentsList}
                pharmacyRequests={pharmacyRequests}
                onNavigate={(category, tab, filter, search) => {
                  setActiveCategory(category as any)
                  if (category === 'prescriptions') {
                    if (tab === 'completed' || tab === 'dispensed') {
                      setPrescriptionTab('dispensed')
                    } else if (filter === 'pending_payment' || tab === 'pending') {
                      setPrescriptionTab('pending')
                    } else if (filter === 'ready' || tab === 'ready' || tab === 'active') {
                      setPrescriptionTab('ready')
                    } else {
                      setPrescriptionTab('queue')
                    }
                    if (search) setSearchQuery(search)
                  } else if (category === 'inventory') {
                    if (tab) setInventoryTab(tab as any)
                    if (search) setSearchQuery(search)
                  } else if (category === 'reports') {
                    if (tab) setReportTab(tab as any)
                  } else if (category === 'pos') {
                    if (tab === 'customers') {
                      setActiveCategory('debts')
                    } else if (tab === 'purchases' || tab === 'history') {
                      setPosTab(tab as any)
                    } else {
                      setPosTab('register')
                    }
                  }
                }}
                onAction={(actionType, payload) => {
                  if (actionType === 'RECEIVE_STOCK') {
                    let med = null
                    const targetId = payload?.medicineId || payload?.medicine_id || payload?.id
                    if (targetId) {
                      med = medicines.find(m => String(m.id) === String(targetId))
                    }
                    if (!med && (payload?.medicineName || payload?.medicine_name)) {
                      const searchName = String(payload?.medicineName || payload?.medicine_name).trim().toLowerCase()
                      med = medicines.find(m =>
                        m.name.toLowerCase() === searchName ||
                        (m.generic_name && m.generic_name.toLowerCase() === searchName) ||
                        m.name.toLowerCase().includes(searchName) ||
                        searchName.includes(m.name.toLowerCase())
                      )
                    }
                    openReorderModalForMedicine(med || (payload?.medicineName || payload?.medicine_name ? { name: payload.medicineName || payload.medicine_name } : undefined))
                  } else if (actionType === 'RECORD_DEBT_PAYMENT') {
                    setActiveCategory('debts')
                  } else if (actionType === 'SEARCH_PRESCRIPTION') {
                    setActiveCategory('prescriptions')
                  } else if (actionType === 'POS_SCANNER') {
                    setShowScannerModal(true)
                  } else if (actionType === 'TRACK_PRESCRIPTION' && payload) {
                    openTrackingModal(payload)
                  }
                }}
                onRefresh={loadAllPharmacyData}
                onUpdatePharmacyRequest={handleUpdatePharmacyRequest}
                processingRequestId={processingRequestId}
                loading={loading}
              />
            )}

            {/* ================= POS & DIRECT SALES VIEW ================= */}
              {activeCategory === 'pos' && (
                <div className="space-y-6 animate-fade-in">
                  
                  {/* SUB-VIEW 1: FULL-WIDTH POINT OF SALE REGISTER */}
                  {posTab === 'register' && (
                    <div className="space-y-4 animate-fade-in">
                      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                              <ShoppingCart className="w-4 h-4" />
                              <span>Pharmacy Point of Sale Register</span>
                            </h3>
                            <p className="text-xs text-slate-500 font-medium">Select medications for immediate dispensing and OTC sale</p>
                          </div>
                          <div className="flex items-center gap-2">
                            {posCart.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setPosTab('cart')}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs transition-all hover:scale-105 active:scale-95"
                              >
                                <ShoppingBag className="w-4 h-4" /><span>View Cart ({posCart.length})</span>
                                <span className="font-mono bg-white/20 px-1.5 py-0.5 rounded text-[10px]">${posCartTotal.toFixed(2)}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Search bar */}
                        <div className="relative">
                          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                          <input
                            type="text"
                            placeholder="Search medicine by name, generic, brand, or barcode..."
                            value={posSearch}
                            onChange={(e) => setPosSearch(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                          />
                        </div>

                        {/* Medicine Grid: Responsive 1 (mobile), 2-3 (tablet), 3-4 (laptop), 4-6 (desktop) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3.5 max-h-[calc(100vh-270px)] overflow-y-auto pr-1 custom-scrollbar">
                          {medicines
                            .filter(m => {
                              if (posCategoryFilter !== 'ALL' && m.category !== posCategoryFilter) return false
                              if (posSearch) {
                                const q = posSearch.toLowerCase()
                                return (
                                  m.name.toLowerCase().includes(q) ||
                                  m.generic_name?.toLowerCase().includes(q) ||
                                  m.brand?.toLowerCase().includes(q) ||
                                  m.barcode?.toLowerCase().includes(q)
                                )
                              }
                              return true
                            })
                            .map(m => {
                              const avail = m.valid_stock !== undefined ? m.valid_stock : m.quantity
                              const isOut = avail <= 0
                              return (
                                <div
                                  key={m.id}
                                  onClick={() => !isOut && handleAddToCart(m)}
                                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                                    isOut
                                      ? 'bg-slate-50/70 border-slate-200 opacity-60 cursor-not-allowed'
                                      : 'bg-white hover:bg-sky-50/40 border-slate-200/80 hover:border-sky-300 hover:shadow-sm'
                                  }`}
                                >
                                  <div>
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0 flex-1">
                                        <h4 className="text-xs font-black text-slate-900 truncate" title={m.name}>{m.name}</h4>
                                        <p className="text-[10px] text-slate-500 font-medium truncate">{m.dosage_form} • {m.strength || 'Standard'}</p>
                                      </div>
                                      <span className="text-xs font-black font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 whitespace-nowrap">
                                        ${Number(m.selling_price || 0).toFixed(2)}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
                                    <span className={`font-extrabold ${isOut ? 'text-rose-600' : avail <= m.min_threshold ? 'text-amber-600' : 'text-slate-600'}`}>
                                      {isOut ? 'Out of Stock' : `Stock: ${avail} units`}
                                    </span>
                                    <span className="font-bold text-[#0091EA] hover:underline">
                                      {isOut ? 'Unavailable' : '+ Add to Cart'}
                                    </span>
                                  </div>
                                </div>
                              )
                            })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SUB-VIEW 2: ACTIVE CART */}
                  {posTab === 'cart' && (
                    <div className="max-w-4xl mx-auto space-y-4 animate-fade-in">
                      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setPosTab('register')}
                              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                              title="Return to medicine catalog"
                            >
                              <span>←</span>
                              <span>Browse Medicines</span>
                            </button>
                            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                              <ShoppingBag className="w-4 h-4" />
                              <span>Active Cart ({posCart.length})</span>
                            </h3>
                          </div>
                          {posCart.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setPosCart([])}
                              className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                            >
                              Clear Cart
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                          {/* Left 7 cols: Customer Selection & Cart Items */}
                          <div className="md:col-span-7 space-y-4">
                            {/* Customer Selection: Registered vs Walk-in */}
                            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                                  CUSTOMER TYPE
                                </span>
                                <div className="flex items-center gap-3">
                                  <label className="flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                                    <input
                                      type="radio"
                                      name="custType"
                                      checked={customerType === 'WALK_IN'}
                                      onChange={() => {
                                        setCustomerType('WALK_IN')
                                        setPosSaleMode('PAID')
                                        setPosDebtUpfrontPaid('0')
                                        if (posPaymentMethod === 'Credit / Debt') setPosPaymentMethod('Cash')
                                        setPosCustomerName('Walk-in Customer')
                                        setPosCustomerId('WALK-IN')
                                      }}
                                    />
                                    <span>Walk-in</span>
                                  </label>
                                  <label className="flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                                    <input
                                      type="radio"
                                      name="custType"
                                      checked={customerType === 'REGISTERED'}
                                      onChange={() => setCustomerType('REGISTERED')}
                                    />
                                    <span>Registered</span>
                                  </label>
                                </div>
                              </div>

                              {customerType === 'REGISTERED' ? (
                                <div className="space-y-2 pt-1">
                                  <select
                                    value={posCustomerId}
                                    onChange={(e) => {
                                      const cId = e.target.value
                                      setPosCustomerId(cId)
                                      const cust = customersList.find(c => c.patient_id === cId)
                                      if (cust) {
                                        setPosCustomerName(cust.full_name)
                                        setPosCustomerPhone(cust.phone || '')
                                      }
                                    }}
                                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-bold text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                                  >
                                    <option value="">-- Select Registered Customer --</option>
                                    {customersList.map(c => (
                                      <option key={c.id} value={c.patient_id}>
                                        {c.full_name} ({c.patient_id}) - {c.phone}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => setShowAddCustomerModal(true)}
                                    className="text-[11px] font-black text-[#0091EA] hover:underline flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>＋ Register New Customer</span>
                                  </button>
                                </div>
                              ) : (
                                <div>
                                  <input
                                    type="text"
                                    placeholder="Walk-in Customer Name (Optional)"
                                    value={posCustomerName}
                                    onKeyDown={blockNumberKeyDown}
                                    onChange={(e) => setPosCustomerName(sanitizeNameInput(e.target.value))}
                                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                                  />
                                </div>
                              )}
                            </div>

                            {/* Cart Items List */}
                            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1 custom-scrollbar">
                              {posCart.length === 0 ? (
                                <div className="p-8 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 text-center text-slate-400 text-xs font-semibold space-y-2">
                                  <div><ShoppingBag className="w-7 h-7" /></div>
                                  <p>Cart is empty. Click any medicine in the catalog to add it.</p>
                                  <button
                                    type="button"
                                    onClick={() => setPosTab('register')}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0091EA] hover:bg-[#0081cb] text-white text-xs font-bold transition-all cursor-pointer"
                                  >
                                    Browse Medicine Register
                                  </button>
                                </div>
                              ) : (
                                posCart.map(item => (
                                  <div key={item.medicine_id} className="p-3 bg-slate-50/80 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs">
                                    <div className="flex-1 min-w-0">
                                      <div className="font-black text-slate-900 truncate">{item.name}</div>
                                      <div className="text-[10px] text-slate-500 font-mono">${item.unit_price.toFixed(2)} each</div>
                                    </div>

                                    {/* Quantity Controls */}
                                    <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-slate-200">
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateCartQty(item.medicine_id, item.quantity - 1)}
                                        className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 font-black text-slate-700 flex items-center justify-center cursor-pointer"
                                      >
                                        -
                                      </button>
                                      <span className="font-black text-slate-900 w-6 text-center">{item.quantity}</span>
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateCartQty(item.medicine_id, item.quantity + 1)}
                                        className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 font-black text-slate-700 flex items-center justify-center cursor-pointer"
                                      >
                                        +
                                      </button>
                                    </div>

                                    <div className="text-right">
                                      <div className="font-black font-mono text-slate-900">${item.line_total.toFixed(2)}</div>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveFromCart(item.medicine_id)}
                                        className="text-[10px] text-rose-600 hover:underline font-bold"
                                      >
                                        Remove
                                      </button>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>

                          {/* Right 5 cols: Cart Summary & Checkout */}
                          <div className="md:col-span-5 space-y-4">
                            {posCart.length > 0 ? (
                              <form onSubmit={handleProcessPosSale} className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3.5 text-xs">
                                <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400">Order Summary</h4>
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between text-slate-600">
                                    <span>Subtotal</span>
                                    <span className="font-mono font-bold text-slate-900">${posCartSubtotal.toFixed(2)}</span>
                                  </div>
                                  <div className="flex items-center justify-between text-slate-600">
                                    <span>Discount ($)</span>
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      min="0"
                                      step="0.1"
                                      value={posGlobalDiscount}
                                      onKeyDown={blockNonDecimalKeyDown}
                                      onChange={(e) => setPosGlobalDiscount(Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0))}
                                      className="w-24 px-2.5 py-1 rounded bg-white border border-slate-200 text-right font-mono font-bold"
                                    />
                                  </div>
                                  <div className="flex items-center justify-between text-sm font-black text-slate-900 pt-2 border-t border-slate-200">
                                    <span>Total Payable</span>
                                    <span className="font-mono text-emerald-700 text-base">${posCartTotal.toFixed(2)}</span>
                                  </div>
                                </div>

                                {/* Sale Type Toggle for Registered Customers: Pay Now vs Credit / Debt (Dayn) */}
                                {customerType === 'REGISTERED' && (
                                  <div className="space-y-2 pt-1">
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                      PAYMENT TYPE (NOOCA BIXINTA)
                                    </label>
                                    <div className="grid grid-cols-2 gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPosSaleMode('PAID')
                                          if (posPaymentMethod === 'Credit / Debt') setPosPaymentMethod('Cash')
                                        }}
                                        className={`py-2 px-2.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer ${
                                          posSaleMode === 'PAID'
                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                        }`}
                                      >
                                        ✓ Pay Now (Paid)
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPosSaleMode('DEBT')
                                          setPosDebtUpfrontPaid('0')
                                        }}
                                        className={`py-2 px-2.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer ${
                                          posSaleMode === 'DEBT'
                                            ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                                            : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50'
                                        }`}
                                      >
                                        📋 Take on Credit (Dayn)
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {customerType === 'REGISTERED' && posSaleMode === 'DEBT' ? (
                                  <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2.5">
                                    <div className="flex items-center justify-between text-[11px] font-bold text-amber-900">
                                      <span>Upfront Paid Today ($)</span>
                                      <input
                                        type="number"
                                        inputMode="decimal"
                                        min="0"
                                        max={posCartTotal}
                                        step="0.5"
                                        value={posDebtUpfrontPaid}
                                        onKeyDown={blockNonDecimalKeyDown}
                                        onChange={(e) => setPosDebtUpfrontPaid(sanitizeDecimalInput(e.target.value, posCartTotal))}
                                        className="w-24 px-2 py-1 rounded-lg bg-white border border-amber-300 text-right font-mono font-extrabold text-slate-900 text-xs"
                                      />
                                    </div>
                                    <div className="flex items-center justify-between text-[11px] font-bold text-amber-900">
                                      <span>Due Date (Taariikhda Bixinta)</span>
                                      <input
                                        type="date"
                                        min={todayStr}
                                        value={posDebtDueDate}
                                        onChange={(e) => setPosDebtDueDate(e.target.value)}
                                        className="px-2 py-1 rounded-lg bg-white border border-amber-300 font-mono font-bold text-slate-900 text-[11px]"
                                      />
                                    </div>
                                    <div className="flex items-center justify-between pt-2 border-t border-amber-200 text-xs font-black text-rose-700">
                                      <span>Recorded as Debt (Dayn):</span>
                                      <span className="font-mono text-sm">
                                        ${Math.max(0, posCartTotal - (Number(posDebtUpfrontPaid) || 0)).toFixed(2)}
                                      </span>
                                    </div>
                                  </div>
                                ) : (
                                  /* Payment Method Selector */
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                                      PAYMENT METHOD
                                    </label>
                                    <select
                                      value={posPaymentMethod}
                                      onChange={(e) => setPosPaymentMethod(e.target.value as any)}
                                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-bold text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                                    >
                                      <option value="Cash">Cash</option>
                                      <option value="EVC Plus">EVC Plus / Mobile Money</option>
                                      <option value="Credit Card">Credit / Debit Card</option>
                                      <option value="Bank Transfer">Bank Transfer</option>
                                    </select>
                                  </div>
                                )}

                                <button
                                  type="submit"
                                  disabled={posProcessing}
                                  className={`w-full py-3 rounded-xl text-white font-black text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50 hover:scale-[1.02] active:scale-[0.98] ${
                                    customerType === 'REGISTERED' && posSaleMode === 'DEBT'
                                      ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/25'
                                      : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25'
                                  }`}
                                >
                                  <span>{customerType === 'REGISTERED' && posSaleMode === 'DEBT' ? '📋' : '✓'}</span>
                                  <span>
                                    {posProcessing
                                      ? 'Processing Sale & Stock Deduction...'
                                      : customerType === 'REGISTERED' && posSaleMode === 'DEBT'
                                        ? `Record Credit / Debt Sale ($${Math.max(0, posCartTotal - (Number(posDebtUpfrontPaid) || 0)).toFixed(2)} Dayn)`
                                        : `Complete Sale ($${posCartTotal.toFixed(2)})`}
                                  </span>
                                </button>
                              </form>
                            ) : (
                              <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 text-center text-xs text-slate-400 font-medium">
                                Add items from the medicine register to proceed to checkout.
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SUB-VIEW 3: CUSTOMERS DIRECTORY */}
                  {posTab === 'customers' && (
                    <div className="space-y-4 animate-fade-in">
                      {/* Customer Summary Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
                          <span className="w-10 h-10 rounded-xl bg-sky-50 text-[#0091EA] flex items-center justify-center"><Users className="w-5 h-5" /></span>
                          <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Customers</p>
                            <h4 className="text-lg font-black text-slate-900">{customersList.length} registered</h4>
                          </div>
                        </div>
                        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
                          <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><ShoppingCart className="w-5 h-5" /></span>
                          <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Direct POS Sales</p>
                            <h4 className="text-lg font-black text-emerald-700 font-mono">{salesList.length} sales</h4>
                          </div>
                        </div>
                        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
                          <span className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center"><Tag className="w-5 h-5" /></span>
                          <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Account Types</p>
                            <h4 className="text-xs font-bold text-slate-700">Walk-in &amp; Registered</h4>
                          </div>
                        </div>
                      </div>

                      {/* Customers Table Container */}
                      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                              <Users className="w-4 h-4" />
                              <span>Registered Pharmacy Customers</span>
                            </h3>
                            <p className="text-xs text-slate-500 font-medium">Manage customer profiles, contact info, and start instant OTC dispensing</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowAddCustomerModal(true)}
                              className="px-3.5 py-1.5 rounded-xl bg-[#0091EA] hover:bg-[#0081cb] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs"
                            >
                              <span>＋</span>
                              <span>New Customer</span>
                            </button>
                          </div>
                        </div>

                        {/* Customer Search bar */}
                        <div className="relative">
                          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                          <input
                            type="text"
                            placeholder="Search customer by name, phone, or patient ID..."
                            value={customerSearch}
                            onChange={(e) => setCustomerSearch(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                          />
                        </div>

                        {/* Customers List Table */}
                        <div className="border border-slate-200/80 rounded-2xl overflow-x-auto shadow-2xs">
                          <table className="w-full text-left text-xs text-slate-700 border-collapse">
                            <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                              <tr>
                                <th className="py-3 px-4">Customer ID</th>
                                <th className="py-3 px-4">Customer Name</th>
                                <th className="py-3 px-4 hidden md:table-cell">Gender</th>
                                <th className="py-3 px-4 hidden md:table-cell">Phone Number</th>
                                <th className="py-3 px-4 hidden md:table-cell">Address / City</th>
                                <th className="py-3 px-4 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-medium">
                              {customersList
                                .filter(c => {
                                  if (!customerSearch) return true
                                  const q = customerSearch.toLowerCase()
                                  return (
                                    (c.full_name && c.full_name.toLowerCase().includes(q)) ||
                                    (c.phone && c.phone.toLowerCase().includes(q)) ||
                                    (c.patient_id && c.patient_id.toLowerCase().includes(q)) ||
                                    (c.address && c.address.toLowerCase().includes(q))
                                  )
                                })
                                .map(c => (
                                  <tr key={c.id || c.patient_id} className="hover:bg-slate-50/80 transition-colors">
                                    <td className="py-3 px-4 font-mono font-bold text-[#0091EA]">
                                      {c.patient_id || `CUST-${String(c.id).padStart(4, '0')}`}
                                    </td>
                                    <td className="py-3 px-4 font-bold text-slate-900">
                                      <div className="flex items-center gap-2">
                                        <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 font-bold flex items-center justify-center text-[10px]">
                                          {c.full_name ? c.full_name.charAt(0).toUpperCase() : 'C'}
                                        </span>
                                        <span>{c.full_name}</span>
                                      </div>
                                    </td>
                                    <td className="py-3 px-4 hidden md:table-cell">
                                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                        c.gender === 'Female' ? 'bg-pink-50 text-pink-700 border border-pink-200' : 'bg-blue-50 text-blue-700 border border-blue-200'
                                      }`}>
                                        {c.gender || 'Not Specified'}
                                      </span>
                                    </td>
                                    <td className="py-3 px-4 font-mono text-slate-600 font-medium hidden md:table-cell">
                                      {c.phone || 'No phone'}
                                    </td>
                                    <td className="py-3 px-4 text-slate-600 hidden md:table-cell">
                                      {c.address || 'Abudwak, Somalia'}
                                    </td>
                                    <td className="py-3 px-4 text-right">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setCustomerType('REGISTERED')
                                          setPosCustomerId(c.patient_id)
                                          setPosCustomerName(c.full_name)
                                          setPosCustomerPhone(c.phone || '')
                                          setPosTab('register')
                                        }}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-extrabold text-xs transition-all cursor-pointer shadow-2xs hover:scale-105 active:scale-95"
                                        title="Start POS sale with this customer selected"
                                      >
                                        <ShoppingCart className="w-4 h-4" />
                                        <span>Start Sale</span>
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              {customersList.length === 0 && (
                                <tr>
                                  <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                                    No registered customers found. Click &quot;＋ New Customer&quot; above to create one.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SUB-VIEW 4: PURCHASES LEDGER */}
                  {(posTab as any) === 'purchases' && (
                    <div className="space-y-5">

                      {/* Filter Switcher for the 2 tables under Supplier Purchases */}
                      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100/90 rounded-2xl border border-slate-200/90 w-fit">
                        <button
                          type="button"
                          onClick={() => setPurchasesSubTab('admin_pos')}
                          className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 ${
                            purchasesSubTab === 'admin_pos'
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                          }`}
                        >
                          <ClipboardList className="w-4 h-4" />
                          <span>Purchase Orders from Admin</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            purchasesSubTab === 'admin_pos'
                              ? 'bg-white/20 text-white'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {adminPurchaseOrders.filter(po => po.status === 'Ordered' || po.status === 'Pending' || po.status === 'Partially Received').length} Pending
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setPurchasesSubTab('supplier_purchases')}
                          className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 ${
                            purchasesSubTab === 'supplier_purchases'
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                          }`}
                        >
                          <Package className="w-4 h-4" />
                          <span>Received Purchases</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            purchasesSubTab === 'supplier_purchases'
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}>
                            {allPurchases.length} Records
                          </span>
                        </button>
                      </div>

                      {/* FILTER 1: ADMIN PURCHASE ORDERS TABLE */}
                      {purchasesSubTab === 'admin_pos' && (
                        <div className="bg-white rounded-2xl border border-blue-200 shadow-sm overflow-hidden">
                          <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-blue-600 to-blue-500 text-white">
                            <div className="flex items-center gap-2.5">
                              <ClipboardList className="w-5 h-5" />
                              <div>
                                <h3 className="text-sm font-extrabold tracking-tight">Purchase Orders from Admin</h3>
                                <p className="text-[10px] text-blue-100 font-medium">Click "Receive Order" to confirm goods received into pharmacy stock</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-400 text-amber-900">
                                {adminPurchaseOrders.filter(po => po.status === 'Ordered' || po.status === 'Pending' || po.status === 'Partially Received').length} Pending
                              </span>
                              <button
                                type="button"
                                onClick={fetchAdminPurchaseOrders}
                                disabled={adminPOsLoading}
                                className="px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold cursor-pointer transition-all"
                              >
                                {adminPOsLoading ? '⟳ Loading...' : '⟳ Refresh'}
                              </button>
                            </div>
                          </div>

                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs text-slate-700 border-collapse">
                              <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-extrabold uppercase text-[10.5px]">
                                <tr>
                                  <th className="py-3 px-4">PO Number</th>
                                  <th className="py-3 px-4">Supplier</th>
                                  <th className="py-3 px-4">Order Date</th>
                                  <th className="py-3 px-4">Expected Delivery</th>
                                  <th className="py-3 px-4">Medicines & Quantity</th>
                                  <th className="py-3 px-4">Status</th>
                                  <th className="py-3 px-4 text-center">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 font-medium">
                                {adminPOsLoading ? (
                                  <tr>
                                    <td colSpan={7} className="py-10 text-center text-blue-400 font-bold">
                                      <span className="animate-pulse">Loading orders from admin...</span>
                                    </td>
                                  </tr>
                                ) : adminPurchaseOrders.length === 0 ? (
                                  <tr>
                                    <td colSpan={7} className="py-10 text-center text-slate-400 font-bold">
                                      No purchase orders found from admin.
                                    </td>
                                  </tr>
                                ) : (
                                  [...adminPurchaseOrders]
                                    .sort((a, b) => {
                                      const aRec = a.status === 'Received' || a.status === 'Completed'
                                      const bRec = b.status === 'Received' || b.status === 'Completed'
                                      if (aRec && !bRec) return 1
                                      if (!aRec && bRec) return -1
                                      return (b.id || 0) - (a.id || 0)
                                    })
                                    .map(po => {
                                      const isReceived = po.status === 'Received' || po.status === 'Completed'
                                      const itemsCount = (po.items || []).length
                                      return (
                                        <tr key={po.id} className="hover:bg-slate-50/80 transition-colors">
                                          <td className="py-3.5 px-4 font-mono font-bold text-sky-700">
                                            <div>{po.po_number}</div>
                                            {po.invoice_no && (
                                              <div className="text-[10px] text-slate-400 font-mono font-normal">{po.invoice_no}</div>
                                            )}
                                          </td>
                                          <td className="py-3.5 px-4 font-bold text-slate-900">{po.supplier_name}</td>
                                          <td className="py-3.5 px-4 text-slate-600 font-medium whitespace-nowrap">
                                            {fmtD(po.order_date)}
                                          </td>
                                          <td className="py-3.5 px-4 text-slate-600 font-medium whitespace-nowrap">
                                            {fmtD(po.expected_delivery)}
                                          </td>
                                          <td className="py-3.5 px-4">
                                            <button
                                              type="button"
                                              onClick={() => setViewingAdminPOManifest(po)}
                                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 hover:text-sky-900 border border-sky-200 text-xs font-black shadow-2xs hover:shadow-xs transition-all cursor-pointer group active:scale-95"
                                              title="Click to view medicines and quantities"
                                            >
                                              <Eye className="w-3.5 h-3.5 text-sky-600 group-hover:scale-110 transition-transform" />
                                              <span>View Items</span>
                                              <span className="px-1.5 py-0.2 rounded-full bg-sky-200/90 text-sky-900 text-[10px] font-black">
                                                {itemsCount}
                                              </span>
                                            </button>
                                          </td>
                                          <td className="py-3.5 px-4">
                                            {isReceived ? (
                                              <span className="px-2.5 py-1 rounded-full text-[10.5px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1">
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                                Received
                                              </span>
                                            ) : po.status === 'Partially Received' ? (
                                              <span className="px-2.5 py-1 rounded-full text-[10.5px] font-black bg-amber-100 text-amber-700 border border-amber-200 inline-flex items-center gap-1">
                                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                                Partial
                                              </span>
                                            ) : (
                                              <span className="px-2.5 py-1 rounded-full text-[10.5px] font-black bg-orange-100 text-orange-700 border border-orange-200 inline-flex items-center gap-1">
                                                <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
                                                {po.status === 'Pending' ? 'Pending' : 'Ordered'}
                                              </span>
                                            )}
                                          </td>
                                          <td className="py-3.5 px-4 text-center">
                                            {isReceived ? (
                                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-black">
                                                <span>✓</span>
                                                <span>Received</span>
                                              </span>
                                            ) : (
                                              <button
                                                type="button"
                                                onClick={() => openReceivePOModal(po)}
                                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition-all cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                                              >
                                                <span>✓</span>
                                                <span>Receive Order</span>
                                              </button>
                                            )}
                                          </td>
                                        </tr>
                                      )
                                    })
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {/* FILTER 2: SUPPLIER PURCHASES & SUMMARY TABLE */}
                      {purchasesSubTab === 'supplier_purchases' && (
                        <div className="space-y-5">
                          {/* Purchases Summary Banner */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
                              <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center"><Package className="w-5 h-5" /></span>
                              <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Received Purchases</p>
                                <h4 className="text-lg font-black text-slate-900">{allPurchases.length} records</h4>
                              </div>
                            </div>
                            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
                              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><Banknote className="w-5 h-5" /></span>
                              <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Spend</p>
                                <h4 className="text-lg font-black text-emerald-700 font-mono">${purchasesTotalSpend.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h4>
                              </div>
                            </div>
                          </div>

                          {/* Purchases Table */}
                          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs text-slate-700 border-collapse">
                                <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                                  <tr>
                                    <th className="py-3.5 px-4">Invoice #</th>
                                    <th className="py-3.5 px-4">Supplier</th>
                                    <th className="py-3.5 px-4">Items</th>
                                    <th className="py-3.5 px-4">Qty Added</th>
                                    <th className="py-3.5 px-4 text-right">Date</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 font-medium">
                                  {allPurchases.length === 0 ? (
                                    <tr>
                                      <td colSpan={5} className="py-12 text-center text-slate-400 font-bold">
                                        No received purchase records recorded yet.
                                      </td>
                                    </tr>
                                  ) : (
                                    allPurchases.map(p => (
                                      <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                                        <td className="py-3.5 px-4 font-mono font-bold text-sky-700">{p.invoice_no}</td>
                                        <td className="py-3.5 px-4 font-bold text-slate-900">{p.supplier}</td>
                                        <td className="py-3.5 px-4">
                                          <button
                                            type="button"
                                            onClick={() => openViewItemsModal(p.raw_po || p)}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 hover:text-sky-900 border border-sky-200 text-xs font-black shadow-2xs hover:shadow-xs transition-all cursor-pointer group active:scale-95"
                                            title="Click to view items"
                                          >
                                            <Eye className="w-3.5 h-3.5 text-sky-600 group-hover:scale-110 transition-transform" />
                                            <span>View Items</span>
                                            <span className="px-1.5 py-0.2 rounded-full bg-sky-200/90 text-sky-900 text-[10px] font-black">
                                              {p.items_count || (p.items || []).length}
                                            </span>
                                          </button>
                                        </td>
                                        <td className="py-3.5 px-4 font-black text-emerald-700">+{p.quantity} {p.unit || 'units'}</td>
                                        <td className="py-3.5 px-4 text-slate-500 text-[11px] text-right font-medium whitespace-nowrap">{fmtD(p.date || p.created_at)}</td>
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      )}

                    </div>
                  )}


                  {/* SUB-VIEW 3: SALES HISTORY */}
                  {posTab === 'history' && (
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-700 border-collapse">
                          <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                            <tr>
                              <th className="py-3.5 px-4">Invoice #</th>
                              <th className="py-3.5 px-4">Customer</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Type</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Medicines Sold</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Amount</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Method</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Cashier</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Date</th>
                              <th className="py-3.5 px-4 text-right">Receipt</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {salesList.length === 0 ? (
                              <tr>
                                <td colSpan={9} className="py-12 text-center text-slate-400 font-bold">
                                  No sales transactions found.
                                </td>
                              </tr>
                            ) : (
                              salesList.map(s => (
                                <tr key={s.id} className="hover:bg-slate-50">
                                  <td className="py-3 px-4 font-mono font-bold text-[#0091EA]">{s.invoice_no}</td>
                                  <td className="py-3 px-4">
                                    <div className="font-bold text-slate-900">{s.customer_name || s.patient_name}</div>
                                    <div className="text-[10px] text-slate-400 font-mono">{s.customer_id || s.patient_id}</div>
                                  </td>
                                  <td className="py-3 px-4 hidden md:table-cell">
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                      s.customer_type === 'REGISTERED' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-slate-100 text-slate-700'
                                    }`}>
                                      {s.customer_type || 'WALK_IN'}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 font-medium text-slate-700 hidden md:table-cell">
                                    {(() => {
                                      const medNames = getSaleMedicineNames(s)
                                      return (
                                        <button
                                          type="button"
                                          onClick={() => setViewingSaleMedicines({ invoice_no: s.invoice_no, medicines: medNames })}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-sky-400 bg-sky-50/60 hover:bg-sky-100 text-[#0091EA] hover:text-sky-700 text-xs font-bold transition-all cursor-pointer shadow-2xs hover:scale-105 active:scale-95 whitespace-nowrap"
                                          title="View medicines sold"
                                        >
                                          <Eye className="w-4 h-4" />
                                          <span>View ({medNames.length})</span>
                                        </button>
                                      )
                                    })()}
                                  </td>
                                  <td className="py-3 px-4 font-mono font-black text-emerald-700 hidden md:table-cell">${Number(s.amount || s.total || 0).toFixed(2)}</td>
                                  <td className="py-3 px-4 font-semibold text-slate-700 hidden md:table-cell">{s.payment_method}</td>
                                  <td className="py-3 px-4 text-slate-600 hidden md:table-cell">{s.cashier || s.doctor_name || 'Pharmacist'}</td>
                                  <td className="py-3 px-4 text-slate-500 text-[11px] hidden md:table-cell">{new Date(s.created_at || s.sale_date).toLocaleDateString()}</td>
                                  <td className="py-3 px-4 text-right">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedSaleReceipt(s)}
                                      className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0091EA] font-bold text-[11px] cursor-pointer"
                                    >
                                      Receipt
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                </div>
              )}

              {/* ================= DEBT & CREDIT VIEW ================= */}
              {activeCategory === 'debts' && (
                <div className="space-y-6 animate-fade-in">
                  
                  {/* Summary Metric Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3.5">
                      <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center text-xl font-bold">
                        
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Outstanding Debt</p>
                        <h3 className="text-xl font-black text-rose-600 font-mono">${debtSummary.total_outstanding.toFixed(2)}</h3>
                        <span className="text-[10px] text-rose-700 font-semibold">{debtSummary.active_debtors} active debtors</span>
                      </div>
                    </div>

                    <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3.5">
                      <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-xl font-bold">
                        ✓
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Collected</p>
                        <h3 className="text-xl font-black text-emerald-600 font-mono">${debtSummary.total_collected.toFixed(2)}</h3>
                        <span className="text-[10px] text-emerald-700 font-semibold">Repaid installments</span>
                      </div>
                    </div>

                    <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3.5">
                      <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-xl font-bold">
                        
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Registered Debtors</p>
                        <h3 className="text-xl font-black text-indigo-600">{customerDebtsSummaryList.length} customers</h3>
                        <span className="text-[10px] text-indigo-700 font-semibold">{debtSummary.active_debtors} active accounts</span>
                      </div>
                    </div>
                  </div>

                  {/* Customer Debt Summary Table (One Row Per Customer) */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-slate-700 border-collapse">
                        <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                          <tr>
                            <th className="py-3.5 px-4">Customer ID</th>
                            <th className="py-3.5 px-4">Customer Name</th>
                            <th className="py-3.5 px-4 hidden md:table-cell">Phone Number</th>
                            <th className="py-3.5 px-4 hidden md:table-cell">Total Debt</th>
                            <th className="py-3.5 px-4 hidden md:table-cell">Total Paid</th>
                            <th className="py-3.5 px-4 hidden md:table-cell">Remaining Balance</th>
                            <th className="py-3.5 px-4 hidden md:table-cell">Next Due Date</th>
                            <th className="py-3.5 px-4 hidden md:table-cell">Debt Status</th>
                            <th className="py-3.5 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium">
                          {customerDebtsSummaryList.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="py-12 text-center text-slate-400 font-bold">
                                No registered customer debts found in this ledger.
                              </td>
                            </tr>
                          ) : (
                            customerDebtsSummaryList
                              .filter(c => {
                                if (debtTab === 'unpaid' && c.status !== 'Unpaid') return false
                                if (debtTab === 'partial' && c.status !== 'Partially Paid') return false
                                if (debtTab === 'cleared' && c.status !== 'Cleared') return false
                                if (debtSearch) {
                                  const q = debtSearch.toLowerCase()
                                  return (c.customer_name || '').toLowerCase().includes(q) ||
                                         (c.customer_id || '').toLowerCase().includes(q) ||
                                         (c.phone || '').toLowerCase().includes(q)
                                }
                                return true
                              })
                              .map(c => (
                                <tr key={c.customer_id} className="hover:bg-slate-50 transition-colors">
                                  <td className="py-3 px-4 font-mono font-bold text-[#0091EA]">{c.customer_id}</td>
                                  <td className="py-3 px-4">
                                    <div className="font-bold text-slate-900">{c.customer_name}</div>
                                    <div className="text-[11px] text-slate-500 font-medium md:hidden mt-0.5 flex items-center gap-1.5 flex-wrap">
                                      <span className="font-mono font-bold text-rose-600">${c.remaining_balance.toFixed(2)} Bal</span>
                                      <span>•</span>
                                      <span className={`px-1.5 py-0.2 rounded text-[9.5px] font-black ${
                                        c.status === 'Cleared'
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : c.status === 'Partially Paid'
                                          ? 'bg-amber-50 text-amber-700'
                                          : 'bg-rose-50 text-rose-700'
                                      }`}>{c.status}</span>
                                      {c.phone && <span className="text-slate-400">• {c.phone}</span>}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 font-semibold text-slate-600 hidden md:table-cell">{c.phone || 'N/A'}</td>
                                  <td className="py-3 px-4 font-mono font-bold text-slate-900 hidden md:table-cell">${c.total_debt.toFixed(2)}</td>
                                  <td className="py-3 px-4 font-mono font-bold text-emerald-700 hidden md:table-cell">${c.total_paid.toFixed(2)}</td>
                                  <td className="py-3 px-4 font-mono font-black text-rose-600 hidden md:table-cell">${c.remaining_balance.toFixed(2)}</td>
                                  <td className="py-3 px-4 text-slate-700 font-semibold hidden md:table-cell">
                                    {c.remaining_balance <= 0 || c.status === 'Cleared' ? (
                                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                                        Completed
                                      </span>
                                    ) : c.next_due_date ? (
                                      <span className="inline-flex items-center gap-1 font-mono text-slate-700 font-bold">
                                        {c.next_due_date}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 hidden md:table-cell">
                                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                                      c.status === 'Cleared'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : c.status === 'Partially Paid'
                                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                                    }`}>
                                      {c.status}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-right">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedCustomerForDebtDetails(c)
                                        setCustomerLedgerTab('debts')
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0091EA] font-bold text-[11px] cursor-pointer"
                                    >
                                      Statement
                                    </button>
                                  </td>
                                </tr>
                              ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ================= PAYMENTS VIEW ================= */}
              {activeCategory === 'payments' && (
                <div className="space-y-6 animate-fade-in">
                  
                  {/* 6 Financial Summary Cards: 2x3 on small screens, 6 on desktop */}
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5">
                    
                    {/* 1. Total Income */}
                    <div
                      onClick={() => setPaymentSectionTab('ledger')}
                      className="bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200/80 rounded-2xl p-4 transition-all cursor-pointer shadow-xs group"
                    >
                      <div className="flex items-center justify-between">
                        <Banknote className="w-6 h-6 group-hover:scale-110 transition-transform" />
                        <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">Lifetime</span>
                      </div>
                      <p className="text-[11px] font-extrabold text-emerald-900 uppercase tracking-wider mt-2.5">Total Income</p>
                      <h4 className="text-xl font-black text-emerald-700 font-mono mt-0.5">
                        ${paymentFinancialSummary.totalIncome.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </h4>
                      <p className="text-[10px] text-emerald-700 font-bold mt-1.5 flex items-center gap-1">
                        <span>↑</span>
                        <span>All pharmacy revenue</span>
                      </p>
                    </div>

                    {/* 2. Today's Income */}
                    <div
                      onClick={() => setPaymentSectionTab('ledger')}
                      className="bg-sky-50/70 hover:bg-sky-100/70 border border-sky-200/80 rounded-2xl p-4 transition-all cursor-pointer shadow-xs group"
                    >
                      <div className="flex items-center justify-between">
                        <Banknote className="w-6 h-6 group-hover:scale-110 transition-transform" />
                        <span className="text-[10px] font-black uppercase text-sky-800 tracking-wider">Today</span>
                      </div>
                      <p className="text-[11px] font-extrabold text-sky-900 uppercase tracking-wider mt-2.5">Today's Income</p>
                      <h4 className="text-xl font-black text-[#0091EA] font-mono mt-0.5">
                        ${paymentFinancialSummary.todayIncome.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </h4>
                      <p className="text-[10px] text-sky-700 font-bold mt-1.5 flex items-center gap-1">
                        <span>{paymentFinancialSummary.todayTrend.isUp ? '↑' : '↓'}</span>
                        <span>{paymentFinancialSummary.todayTrend.pct}% vs yesterday</span>
                      </p>
                    </div>

                    {/* 3. This Month Income */}
                    <div
                      onClick={() => router.push('/pharmacy/reports/payments')}
                      className="bg-teal-50/70 hover:bg-teal-100/70 border border-teal-200/80 rounded-2xl p-4 transition-all cursor-pointer shadow-xs group"
                    >
                      <div className="flex items-center justify-between">
                        <TrendingUp className="w-6 h-6 group-hover:scale-110 transition-transform" />
                        <span className="text-[10px] font-black uppercase text-teal-800 tracking-wider">Current Month</span>
                      </div>
                      <p className="text-[11px] font-extrabold text-teal-900 uppercase tracking-wider mt-2.5">This Month Income</p>
                      <h4 className="text-xl font-black text-teal-700 font-mono mt-0.5">
                        ${paymentFinancialSummary.thisMonthIncome.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </h4>
                      <p className="text-[10px] text-teal-700 font-bold mt-1.5 flex items-center gap-1">
                        <span>{paymentFinancialSummary.monthTrend.isUp ? '↑' : '↓'}</span>
                        <span>{paymentFinancialSummary.monthTrend.pct}% vs last month</span>
                      </p>
                    </div>

                    {/* 4. Last Month Income */}
                    <div
                      onClick={() => router.push('/pharmacy/reports/payments')}
                      className="bg-indigo-50/70 hover:bg-indigo-100/70 border border-indigo-200/80 rounded-2xl p-4 transition-all cursor-pointer shadow-xs group"
                    >
                      <div className="flex items-center justify-between">
                        <CalendarDays className="w-6 h-6 group-hover:scale-110 transition-transform" />
                        <span className="text-[10px] font-black uppercase text-indigo-800 tracking-wider">Prior Month</span>
                      </div>
                      <p className="text-[11px] font-extrabold text-indigo-900 uppercase tracking-wider mt-2.5">Last Month Income</p>
                      <h4 className="text-xl font-black text-indigo-700 font-mono mt-0.5">
                        ${paymentFinancialSummary.lastMonthIncome.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </h4>
                      <p className="text-[10px] text-indigo-700 font-bold mt-1.5 flex items-center gap-1">
                        <span>•</span>
                        <span>Full month total</span>
                      </p>
                    </div>

                    {/* 5. Total Debt */}
                    <div
                      onClick={() => setActiveCategory('debts')}
                      className="bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200/80 rounded-2xl p-4 transition-all cursor-pointer shadow-xs group"
                    >
                      <div className="flex items-center justify-between">
                        <CreditCard className="w-6 h-6 group-hover:scale-110 transition-transform" />
                        <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider">Issued</span>
                      </div>
                      <p className="text-[11px] font-extrabold text-amber-900 uppercase tracking-wider mt-2.5">Total Debt</p>
                      <h4 className="text-xl font-black text-amber-700 font-mono mt-0.5">
                        ${paymentFinancialSummary.totalDebtIssued.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </h4>
                      <p className="text-[10px] text-amber-700 font-bold mt-1.5 flex items-center gap-1">
                        <span>•</span>
                        <span>Total credit extended</span>
                      </p>
                    </div>

                    {/* 6. Outstanding (Unpaid) Debt */}
                    <div
                      onClick={() => setPaymentTab('unpaid')}
                      className="bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200/80 rounded-2xl p-4 transition-all cursor-pointer shadow-xs group"
                    >
                      <div className="flex items-center justify-between">
                        <AlertTriangle className="w-6 h-6 group-hover:scale-110 transition-transform" />
                        <span className="text-[10px] font-black uppercase text-rose-800 tracking-wider">Unpaid</span>
                      </div>
                      <p className="text-[11px] font-extrabold text-rose-900 uppercase tracking-wider mt-2.5">Outstanding Debt</p>
                      <h4 className="text-xl font-black text-rose-600 font-mono mt-0.5">
                        ${paymentFinancialSummary.totalOutstandingDebt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </h4>
                      <p className="text-[10px] text-rose-700 font-bold mt-1.5 flex items-center gap-1">
                        <span>•</span>
                        <span>{paymentFinancialSummary.activeDebtorsCount} debt customers</span>
                      </p>
                    </div>

                  </div>

                  {/* CATEGORY 1: PRESCRIPTION BILLING & APPROVAL QUEUE */}
                  {paymentSectionTab === 'prescriptions' && (
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                      
                      {/* Section Heading & Sub-Filters Directly Below Heading */}
                      <div className="p-5 border-b border-slate-100 space-y-3.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-black text-slate-900">Prescription Billing & Approval Queue</h3>
                            <p className="text-xs text-slate-500 font-medium">Pharmacist reviews medication, collects payment, and completes dispensing</p>
                          </div>
                          <Link
                            href="/pharmacy/reports/payments"
                            className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-sky-50 text-[#0091EA] hover:text-[#0080FF] border border-slate-200 hover:border-sky-200 text-xs font-bold transition-all flex items-center gap-1.5 shrink-0"
                          >
                            <BarChart3 className="w-4 h-4" />
                            <span>Full Payment Reports →</span>
                          </Link>
                        </div>

                        {/* Filters placed directly below heading */}
                        <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                          {[
                            { id: 'all', label: 'All', count: billablePrescriptions.length },
                            {
                              id: 'unpaid',
                              label: 'Pending Payment',
                              count: pendingMedicationPaymentsCount
                            },
                            {
                              id: 'paid',
                              label: 'Paid & Dispensed',
                              count: billablePrescriptions.filter(p => {
                                const pPaid = Number(p.paid_amount || 0)
                                const pTotal = Number(p.total_amount || 0)
                                const pRem = Number(p.remaining_balance !== undefined ? p.remaining_balance : Math.max(0, pTotal - pPaid))
                                const pDisp = Number(p.dispensed_quantity || 0)
                                const pPresc = Number(p.total_quantity || p.quantity || 1)
                                return p.status === 'Completed' || (pRem <= 0 && pDisp >= pPresc && pDisp > 0)
                              }).length
                            }
                          ].map(f => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setPaymentTab(f.id as any)}
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                paymentTab === f.id
                                  ? 'bg-[#0091EA] text-white shadow-xs font-black'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                              }`}
                            >
                              <span>{f.label}</span>
                              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                                paymentTab === f.id ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                              }`}>
                                {f.count}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-700 border-collapse">
                          <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                            <tr>
                              <th className="py-3.5 px-4">RX ID</th>
                              <th className="py-3.5 px-4">Patient</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Doctor</th>
                              <th className="py-3.5 px-4 text-center hidden md:table-cell">Billing</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Status</th>
                              <th className="py-3.5 px-4 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {billablePrescriptions
                              .filter(p => {
                                const pPaid = Number(p.paid_amount || 0)
                                const pItemsSum = (p.items && p.items.length > 0)
                                  ? p.items.reduce((sum: number, it: any) => {
                                      const uPrice = (Number(it.unit_price) > 0 && Number(it.unit_price) !== 5.0 && Number(it.unit_price) !== 12.0)
                                        ? Number(it.unit_price)
                                        : (() => {
                                            const m = findMatchingInventoryMedicine(it.medicine_name || it.medication || '', medicines, { strength: it.strength, dosage_form: it.dosage_form })
                                            return m ? Number(m.selling_price) : (Number(it.unit_price) > 0 ? Number(it.unit_price) : 0.50)
                                          })()
                                      return sum + ((Number(it.quantity) || 1) * uPrice)
                                    }, 0)
                                  : 0
                                const pTotal = pItemsSum > 0 ? pItemsSum : Number(p.total_amount || 0)
                                const pRem = Math.max(0, Number((pTotal - pPaid).toFixed(2)))
                                const pDisp = Number(p.dispensed_quantity || 0)
                                const pPresc = (p.items && p.items.length > 0)
                                  ? p.items.reduce((sum: number, it: any) => sum + Number(it.quantity || 1), 0)
                                  : Number(p.total_quantity || p.quantity || 1)
                                const pDone = p.status === 'Completed' || (pRem <= 0 && pDisp >= pPresc && pDisp > 0)
                                if (paymentTab === 'unpaid') return !pDone
                                if (paymentTab === 'paid') return pDone
                                return true
                              })
                              .map(rx => {
                                const medCount = (rx.items && rx.items.length > 0) ? rx.items.length : 1
                                const itemsSum = (rx.items && rx.items.length > 0)
                                  ? rx.items.reduce((sum: number, it: any) => {
                                      const uPrice = (Number(it.unit_price) > 0 && Number(it.unit_price) !== 5.0 && Number(it.unit_price) !== 12.0)
                                        ? Number(it.unit_price)
                                        : (() => {
                                            const m = findMatchingInventoryMedicine(it.medicine_name || it.medication || '', medicines, { strength: it.strength, dosage_form: it.dosage_form })
                                            return m ? Number(m.selling_price) : (Number(it.unit_price) > 0 ? Number(it.unit_price) : 0.50)
                                          })()
                                      return sum + ((Number(it.quantity) || 1) * uPrice)
                                    }, 0)
                                  : 0

                                const totalAmt = Number(rx.total_amount !== undefined ? rx.total_amount : (itemsSum > 0 ? itemsSum : 0))
                                const paidAmt = Number(rx.paid_amount || 0)
                                const remainingBal = Number(rx.remaining_balance !== undefined ? rx.remaining_balance : Math.max(0, Number((totalAmt - paidAmt).toFixed(2))))

                                const prescribedUnits = (rx.items && rx.items.length > 0)
                                  ? rx.items.reduce((sum: number, it: any) => sum + Number(it.quantity || 1), 0)
                                  : Number(rx.total_quantity || rx.quantity || 1)
                                const dispensedUnits = Number(rx.dispensed_quantity || 0)
                                const remainingUnits = Number(rx.remaining_quantity !== undefined ? rx.remaining_quantity : Math.max(0, prescribedUnits - dispensedUnits))

                                const isCompleted = remainingBal <= 0 && remainingUnits <= 0 && prescribedUnits > 0
                                const isExternalRx = (rx.payment_status || '').toUpperCase().includes('EXTERNAL') || (rx.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY' || (rx.status || '').toUpperCase().includes('EXTERNAL')
                                const isPaidInFullAwaiting = !isExternalRx && remainingBal <= 0 && remainingUnits > 0
                                const isPartiallyPaid = !isExternalRx && !isCompleted && !isPaidInFullAwaiting && paidAmt > 0 && remainingBal > 0
                                const isPendingPayment = !isExternalRx && !isCompleted && !isPaidInFullAwaiting && !isPartiallyPaid

                                return (
                                  <tr key={rx.id} className="hover:bg-slate-50">
                                    <td className="py-3 px-4 font-mono font-bold text-[#0091EA]">{rx.prescription_id || `RX-${rx.id}`}</td>
                                    <td className="py-3 px-4 font-bold text-slate-900">{rx.patient_name} <span className="text-[10px] text-slate-400 font-mono">({rx.patient_id})</span></td>
                                    <td className="py-3 px-4 text-slate-600 font-medium hidden md:table-cell">{rx.doctor_name}</td>
                                    <td className="py-3 px-4 text-center hidden md:table-cell">
                                      <button
                                        type="button"
                                        onClick={() => setSelectedPrescriptionForBilling(rx)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0091EA] font-extrabold text-xs transition-all cursor-pointer border border-sky-200 shadow-2xs hover:scale-105 active:scale-95"
                                        title="View complete prescription billing breakdown & transactions"
                                      >
                                        <Eye className="w-4 h-4" />
                                        <span>View Billing</span>
                                      </button>
                                    </td>
                                    <td className="py-3 px-4 hidden md:table-cell">
                                      {isExternalRx ? (
                                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                                          <Printer className="w-3.5 h-3.5" />
                                          <span>External Pharmacy ($0)</span>
                                        </span>
                                      ) : isCompleted ? (
                                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                          <span>✓</span>
                                          <span>Completed</span>
                                        </span>
                                      ) : isPaidInFullAwaiting ? (
                                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-sky-50 text-[#0091EA] border border-sky-200 inline-flex items-center gap-1">
                                          <span>✓</span>
                                          <span>Paid in Full</span>
                                        </span>
                                      ) : isPartiallyPaid ? (
                                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-1">
                                          <CreditCard className="w-4 h-4" />
                                          <span>Partially Paid</span>
                                        </span>
                                      ) : (
                                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200 inline-flex items-center gap-1">
                                          <CreditCard className="w-4 h-4" />
                                          <span>⏳ Pending Payment (Collect)</span>
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-3 px-4 text-right">
                                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                        <button
                                          type="button"
                                          onClick={() => handlePrintFullTakeHomePacket(rx, isExternalRx)}
                                          className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[11px] shadow-xs cursor-pointer inline-flex items-center gap-1 transition-colors"
                                          title="Print complete take-home packet: Doctor Prescription + Lab Results + Radiology Report"
                                        >
                                          <Printer className="w-3.5 h-3.5" />
                                          <span>Print Rx+Lab+Rad</span>
                                        </button>
                                        {isExternalRx ? (
                                          <span className="text-indigo-700 font-extrabold text-[11px] px-2 py-1 rounded-lg bg-indigo-50 border border-indigo-200">
                                            Buy Outside ($0)
                                          </span>
                                        ) : isCompleted ? (
                                          <span className="text-emerald-700 font-bold text-xs flex items-center gap-1">
                                            <span>✓</span>
                                            <span>Fully Dispensed</span>
                                          </span>
                                        ) : isPaidInFullAwaiting ? (
                                          <button
                                            type="button"
                                            onClick={() => openPrescriptionPaymentModal(rx)}
                                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-xs cursor-pointer flex items-center gap-1 transition-colors"
                                          >
                                            <Pill className="w-4 h-4" />
                                            <span>Dispense Remaining</span>
                                          </button>
                                        ) : (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => openPrescriptionPaymentModal(rx)}
                                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-xs cursor-pointer flex items-center gap-1 transition-colors"
                                              title="Collect payment and dispense prescribed medication"
                                            >
                                              <CreditCard className="w-4 h-4" />
                                              <span>Collect &amp; Dispense</span>
                                            </button>
                                            <button
                                              type="button"
                                              disabled={trackingProcessing}
                                              onClick={() => handleReferExternalAndPrint(rx)}
                                              className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[11px] shadow-xs cursor-pointer inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                                              title="Allow patient to buy medication outside without paying hospital pharmacy & print Rx + Lab + Radiology"
                                            >
                                              <ShoppingBag className="w-3.5 h-3.5" />
                                              <span>Buy Outside ($0)</span>
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )
                              })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* CATEGORY 2: ALL PHARMACY PAYMENTS LEDGER */}
                  {paymentSectionTab === 'ledger' && (
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                      <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-black text-slate-900">All Pharmacy Payments Ledger</h3>
                          <p className="text-xs text-slate-500 font-medium">Unified record of OTC sales, registered sales, prescription payments, and debt repayments</p>
                        </div>
                        <span className="text-xs font-black text-slate-900 bg-sky-50 text-[#0091EA] px-3 py-1 rounded-xl border border-sky-200">
                          Total Records: {pharmacyPaymentsList.length}
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-700 border-collapse">
                          <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                            <tr>
                              <th className="py-3.5 px-4">Invoice / Receipt</th>
                              <th className="py-3.5 px-4">Patient / Customer</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Source</th>
                              <th className="py-3.5 px-4 text-center hidden md:table-cell">Details</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Amount</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Payment Method</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Cashier</th>
                              <th className="py-3.5 px-4 hidden md:table-cell">Date</th>
                              <th className="py-3.5 px-4 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {pharmacyPaymentsList.length === 0 ? (
                              <tr>
                                <td colSpan={9} className="py-12 text-center text-slate-400 font-bold">
                                  No payment records logged yet.
                                </td>
                              </tr>
                            ) : (
                              pharmacyPaymentsList.map(p => (
                                <tr key={p.id} className="hover:bg-slate-50">
                                  <td className="py-3 px-4 font-mono font-bold text-[#0091EA]">{p.invoice || p.invoice_no}</td>
                                  <td className="py-3 px-4">
                                    <div className="font-bold text-slate-900">{p.patient_name || p.customer_name}</div>
                                    <div className="text-[10px] text-slate-400 font-mono">{p.patient_id || p.customer_id}</div>
                                  </td>
                                  <td className="py-3 px-4 font-bold text-slate-700 hidden md:table-cell">
                                    <span className="px-2 py-0.5 rounded bg-sky-50 text-[#0091EA] text-[10px] font-black border border-sky-200">
                                      {p.source || p.service_type}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-center whitespace-nowrap hidden md:table-cell">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedLedgerPayment(p)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0091EA] hover:text-[#0070BA] font-extrabold text-xs border border-sky-200 transition-colors shadow-2xs cursor-pointer active:scale-95"
                                      title="View payment transaction details"
                                    >
                                      <Eye className="w-4 h-4" />
                                      <span>View</span>
                                    </button>
                                  </td>
                                  <td className="py-3 px-4 font-mono font-black text-emerald-700 hidden md:table-cell">${Number(p.amount || 0).toFixed(2)}</td>
                                  <td className="py-3 px-4 font-semibold text-slate-700 hidden md:table-cell">{p.payment_method}</td>
                                  <td className="py-3 px-4 text-slate-600 hidden md:table-cell">{p.cashier}</td>
                                  <td className="py-3 px-4 text-slate-500 text-[11px] hidden md:table-cell">{new Date(p.date || p.created_at).toLocaleDateString()}</td>
                                  <td className="py-3 px-4 text-right">
                                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      {p.status}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                </div>
              )}

              {/* ================= B. PRESCRIPTIONS VIEW ================= */}
              {activeCategory === 'prescriptions' && (
                <div className="space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-slate-700 border-collapse">
                        <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] sm:text-[11px] border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-2.5 sm:px-4 w-16 sm:w-24">RX ID</th>
                            <th className="py-2.5 px-2.5 sm:px-4">Patient Details</th>
                            <th className="py-2.5 px-4 hidden md:table-cell">Doctor</th>
                            <th className="py-2.5 px-4 hidden md:table-cell">Medication &amp; Regimen</th>
                            <th className="py-2.5 px-4 hidden md:table-cell">Payments</th>
                            <th className="py-2.5 px-2.5 sm:px-4 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium">
                          {filteredPrescriptions.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-12 text-center text-slate-400">
                                <div className="mb-2"><ClipboardList className="w-8 h-8 mx-auto text-slate-400" /></div>
                                <p className="text-sm font-bold text-slate-600">No prescriptions found in this view.</p>
                              </td>
                            </tr>
                          ) : (
                            filteredPrescriptions.map(rx => (
                              <tr key={rx.id} className="hover:bg-sky-50/30 transition-colors">
                                <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-mono font-bold text-[#0091EA] text-[11px] sm:text-xs">
                                  {rx.prescription_id || `RX-${rx.id}`}
                                </td>
                                <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 text-[12px] sm:text-[13px] md:text-sm line-clamp-2 leading-tight">{rx.patient_name}</div>
                                    <div className="text-[10px] sm:text-[11px] text-slate-400 font-mono mt-0.5">
                                      {rx.patient_id}
                                      {rx.doctor_name && <span className="md:hidden text-slate-500 font-sans font-medium"> • {rx.doctor_name}</span>}
                                    </div>
                                    
                                    {/* Mobile Quick Medicines Tracking & Payment Indicators */}
                                    <div className="mt-1.5 flex items-center gap-1.5 md:hidden flex-wrap">
                                      {(() => {
                                        const medCount = (rx.items && rx.items.length > 0) ? rx.items.length : 1
                                        return (
                                          <button
                                            type="button"
                                            onClick={() => openTrackingModal(rx)}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 hover:bg-sky-100 text-[#0091EA] font-extrabold text-[10px] transition-colors border border-sky-200"
                                            title="Click to view medicines"
                                          >
                                            <span>{medCount} {medCount === 1 ? 'Med' : 'Meds'}</span>
                                            <Eye className="w-3 h-3" />
                                          </button>
                                        )
                                      })()}
                                      {((rx.payment_status || '').toUpperCase() === 'PAID' || rx.reception_stamped || rx.reception_verified) ? (
                                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                                          ✓ Paid
                                        </span>
                                      ) : (
                                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-50 text-amber-800 border border-amber-300">
                                          Pending
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3.5 px-4 font-semibold text-slate-700 hidden md:table-cell">
                                  {rx.doctor_name}
                                </td>
                                <td className="py-3.5 px-4 hidden md:table-cell">
                                  {(() => {
                                    const medCount = (rx.items && rx.items.length > 0) ? rx.items.length : 1
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => openTrackingModal(rx)}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0091EA] font-extrabold text-xs transition-colors cursor-pointer border border-sky-200"
                                        title="Click to view all prescribed medicines"
                                      >
                                        <span>{medCount} {medCount === 1 ? 'Medicine' : 'Medicines'}</span>
                                        <><Eye className="w-4 h-4" /><span>View</span></>
                                      </button>
                                    )
                                  })()}
                                </td>
                                <td className="py-3.5 px-4 hidden md:table-cell">
                                  {((rx.payment_status || '').toUpperCase().includes('EXTERNAL') || (rx.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY') ? (
                                    <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                                      External Pharmacy ($0)
                                    </span>
                                  ) : ((rx.payment_status || '').toUpperCase() === 'PAID') ? (
                                    <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                      ✓ Paid
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-300 inline-flex items-center gap-1 animate-pulse">
                                      Pending Payment
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right whitespace-nowrap">
                                  <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => handlePrintFullTakeHomePacket(rx)}
                                      className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[10px] shadow-2xs cursor-pointer inline-flex items-center gap-1"
                                      title="Print Patient Take-Home Packet (Prescription + Lab + Radiology)"
                                    >
                                      <Printer className="w-3 h-3" />
                                      <span>Print Rx+Lab+Rad</span>
                                    </button>
                                    {!isRxCompleted(rx) && !((rx.payment_status || '').toUpperCase() === 'PAID') && !((rx.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY') && (
                                      <button
                                        type="button"
                                        disabled={trackingProcessing}
                                        onClick={() => handleReferExternalAndPrint(rx)}
                                        className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[10px] shadow-2xs cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                                        title="Let patient buy medication outside without paying hospital pharmacy"
                                      >
                                        <ShoppingBag className="w-3 h-3" />
                                        <span>Buy Outside</span>
                                      </button>
                                    )}
                                    {((rx.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY' || (rx.payment_status || '').toUpperCase().includes('EXTERNAL')) ? (
                                      <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                                        External Rx
                                      </span>
                                    ) : isRxCompleted(rx) ? (
                                      <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                        ✓ Completed
                                      </span>
                                    ) : isRxReady(rx) ? (
                                      <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-sky-50 text-[#0091EA] border border-sky-200 inline-flex items-center gap-1">
                                        Ready to Dispense
                                      </span>
                                    ) : (
                                      <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-amber-50 text-amber-800 border border-amber-300 inline-flex items-center gap-1">
                                        Awaiting Payment
                                      </span>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ================= C. INVENTORY VIEW ================= */}
              {activeCategory === 'inventory' && (
                <div className="space-y-4">
                  
                  {/* Main Medicine Master Catalog Table (for medicines / low_stock / out_of_stock) */}
                  {(inventoryTab === 'medicines' || inventoryTab === 'low_stock' || inventoryTab === 'out_of_stock') && (
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-700 border-collapse">
                          <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] sm:text-[11px] border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-2.5 sm:px-4">Medicine &amp; Generic</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Brand &amp; Strength</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Form &amp; Category</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Purchase Cost</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Selling Price</th>
                              <th className="py-2.5 px-2.5 sm:px-4">Valid Stock</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Batches</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Min Level</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Status</th>
                              <th className="py-2.5 px-2.5 sm:px-4 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {filteredMedicines.length === 0 ? (
                              <tr>
                                <td colSpan={10} className="py-12 text-center text-slate-400 font-bold">
                                  No medicines found in this filter.
                                </td>
                              </tr>
                            ) : (
                              filteredMedicines.map(m => (
                                <tr key={m.id} className="hover:bg-sky-50/30 transition-colors">
                                  <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                    <div className="min-w-0">
                                      <div className="font-bold text-slate-900 text-[12px] sm:text-[13px] md:text-sm line-clamp-2 leading-tight">{m.name}</div>
                                      <div className="text-[10px] sm:text-[11px] text-slate-400">{m.generic_name || '—'}</div>
                                      {/* Mobile subtitle: Form, Strength & Selling Price */}
                                      <div className="text-[10.5px] text-slate-500 font-semibold md:hidden mt-0.5 flex items-center gap-1.5 flex-wrap">
                                        <span>{m.dosage_form}</span>
                                        {m.strength && <span>• {m.strength}</span>}
                                        <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-1 py-0.2 rounded border border-emerald-200">
                                          ${Number(m.selling_price || 0).toFixed(2)}
                                        </span>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4 hidden md:table-cell">
                                    <div className="font-semibold text-slate-800">{m.brand || 'Standard'}</div>
                                    <div className="text-[10px] font-mono font-bold text-[#0091EA]">{m.strength || 'N/A'}</div>
                                  </td>
                                  <td className="py-3.5 px-4 hidden md:table-cell">
                                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                                      {m.dosage_form} • {m.category}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4 font-mono font-bold text-amber-900 hidden md:table-cell">
                                    <span className="px-2 py-0.5 bg-amber-50 rounded border border-amber-200">
                                      ${Number(m.purchase_price || 0).toFixed(2)}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4 font-mono font-black text-emerald-800 hidden md:table-cell">
                                    <span className="px-2 py-0.5 bg-emerald-50 rounded border border-emerald-200">
                                      ${Number(m.selling_price || 0).toFixed(2)}
                                    </span>
                                    {m.purchase_price > 0 && (
                                      <span className="text-[9px] text-[#0091EA] font-extrabold block mt-0.5">
                                        +{Math.round(((m.selling_price - m.purchase_price) / m.purchase_price) * 100)}% margin
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                    <span className="font-black text-slate-900 text-xs sm:text-sm">
                                      {(m.valid_stock !== undefined ? m.valid_stock : m.quantity).toLocaleString()}
                                    </span>
                                    <span className="text-[10px] text-slate-400 block font-medium">
                                      Total: {m.quantity}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4 hidden md:table-cell">
                                    <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-[#0091EA] font-mono font-bold text-[10px] border border-sky-200">
                                      {m.batches_count || (m.batches ? m.batches.length : 1)} Batches
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4 text-slate-500 font-semibold hidden md:table-cell">
                                    {m.min_threshold}
                                  </td>
                                  <td className="py-3.5 px-4 hidden md:table-cell">
                                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                                      m.status === 'In Stock'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : m.status === 'Low Stock'
                                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                                    }`}>
                                      {m.status}
                                    </span>
                                  </td>
                                  <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right whitespace-nowrap">
                                    <div className="flex items-center justify-end gap-1 sm:gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setSelectedMedicineForDetails(m.id)}
                                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg md:rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0091EA] hover:text-[#0070BA] border border-sky-200/90 flex items-center justify-center cursor-pointer transition-all shadow-2xs hover:shadow-xs active:scale-95 group"
                                        title={`View Medicine Details & Batches: ${m.name}`}
                                        aria-label="View Medicine Details"
                                      >
                                        <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0091EA] group-hover:scale-110 transition-transform" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openReorderModalForMedicine(m)}
                                        className={`px-2.5 h-7 sm:h-8 rounded-lg md:rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer transition-all shadow-2xs active:scale-95 ${
                                          m.status === 'Out of Stock' || m.status === 'Low Stock'
                                            ? 'bg-gradient-to-r from-amber-500 to-rose-600 text-white hover:brightness-110'
                                            : 'bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200'
                                        }`}
                                        title={`Request Reorder from Admin: ${m.name}`}
                                      >
                                        <RefreshCw className="w-3 h-3" />
                                        <span className="hidden sm:inline">Reorder</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Batches Table (for batches / expiring_soon / expired) */}
                  {(inventoryTab === 'batches' || inventoryTab === 'expiring_soon' || inventoryTab === 'expired') && (
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-700 border-collapse">
                          <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] sm:text-[11px] border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-2.5 sm:px-4 w-16 sm:w-24">Batch Number</th>
                              <th className="py-2.5 px-2.5 sm:px-4">Medicine Master</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Remaining Qty</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Initial Qty</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Purchase Cost</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Selling Price</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Entry Date</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Expiry Date (FEFO)</th>
                              <th className="py-2.5 px-4 hidden md:table-cell">Supplier</th>
                              <th className="py-2.5 px-2.5 sm:px-4 text-right">Batch Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {filteredBatches.length === 0 && (
                              <tr>
                                <td colSpan={10} className="py-10 px-4 text-center text-slate-400 font-semibold">
                                  {inventoryTab === 'expiring_soon'
                                    ? '✓ No batches expiring within the next 30 days.'
                                    : inventoryTab === 'expired'
                                      ? '✓ No expired medicine batches found.'
                                      : 'No medicine batches match your filter.'}
                                </td>
                              </tr>
                            )}
                            {filteredBatches.map(b => {
                              const exp = (b.expiry_date || '').trim().slice(0, 10)
                              const isExp = exp !== '' && exp < todayStr
                              const isNearExp = !isExp && exp !== '' && exp >= todayStr && exp <= in30DaysStr && Number(b.quantity || 0) > 0
                              const daysLeft = exp && /^\d{4}-\d{2}-\d{2}$/.test(exp)
                                ? Math.round((new Date(`${exp}T00:00:00`).getTime() - new Date(`${todayStr}T00:00:00`).getTime()) / 86400000)
                                : null
                              const entryDate = b.received_date || b.purchase_date || (b.created_at ? (typeof b.created_at === 'string' ? b.created_at.split('T')[0] : new Date(b.created_at).toISOString().split('T')[0]) : '—')
                              return (
                                <tr key={b.id} className="hover:bg-slate-50">
                                  <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-mono font-bold text-[#0091EA] text-[11px] sm:text-xs">{b.batch_number}</td>
                                  <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                    <div className="font-bold text-slate-900 text-[12px] sm:text-[13px] md:text-sm line-clamp-2 leading-tight">{b.medicine_name}</div>
                                  </td>
                                  <td className="py-3.5 px-4 font-black text-slate-900 hidden md:table-cell">{b.quantity}</td>
                                  <td className="py-3.5 px-4 text-slate-400 font-semibold hidden md:table-cell">{b.initial_quantity}</td>
                                  <td className="py-3.5 px-4 font-mono font-bold text-amber-900 hidden md:table-cell">${Number(b.purchase_price || 0).toFixed(2)}</td>
                                  <td className="py-3.5 px-4 font-mono font-black text-emerald-800 hidden md:table-cell">${Number(b.selling_price || 0).toFixed(2)}</td>
                                  <td className="py-3.5 px-4 font-bold text-slate-700 whitespace-nowrap hidden md:table-cell">{entryDate}</td>
                                  <td className="py-3.5 px-4 font-semibold hidden md:table-cell">
                                    <span className={isExp ? 'text-red-700 font-bold' : isNearExp ? 'text-orange-600 font-bold' : 'text-slate-800'}>
                                      {exp || b.expiry_date}
                                    </span>
                                    {isNearExp && daysLeft !== null && (
                                      <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-black">
                                        {daysLeft === 0 ? 'Today' : `${daysLeft}d left`}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3.5 px-4 text-slate-600 hidden md:table-cell">{b.supplier || 'Standard Supplier'}</td>
                                  <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right whitespace-nowrap">
                                    <span className={`px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black ${
                                      isExp
                                        ? 'bg-rose-100 text-rose-800'
                                        : isNearExp
                                        ? 'bg-orange-100 text-orange-800'
                                        : b.quantity === 0
                                        ? 'bg-slate-100 text-slate-600'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}>
                                      {isExp ? 'Expired' : isNearExp ? 'Expiring Soon' : b.quantity === 0 ? 'Depleted' : 'Active'}
                                    </span>
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                </div>
              )}

              {/* ================= D. SUPPLIERS VIEW ================= */}
              {activeCategory === 'suppliers' && (
                <div className="space-y-4">
                  {supplierTab === 'add' ? (
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs max-w-xl">
                      <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide mb-4">
                        Register New Pharmaceutical Supplier
                      </h3>
                      <form onSubmit={handleAddSupplierSubmit} className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Company / Vendor Name *</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Apex Pharma International"
                            value={supplierForm.name}
                            onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Contact Person</label>
                            <input
                              type="text"
                              placeholder="e.g. David Vance"
                              value={supplierForm.contact_person}
                              onKeyDown={blockNumberKeyDown}
                              onChange={(e) => setSupplierForm({ ...supplierForm, contact_person: sanitizeNameInput(e.target.value) })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Phone Number</label>
                            <input
                              type="tel"
                              inputMode="tel"
                              placeholder="e.g. +252 61 999 8888"
                              value={supplierForm.phone}
                              onKeyDown={blockLetterKeyDown}
                              onChange={(e) => setSupplierForm({ ...supplierForm, phone: sanitizePhoneInput(e.target.value) })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Email Address</label>
                            <input
                              type="email"
                              placeholder="e.g. sales@apexpharma.com"
                              value={supplierForm.email}
                              onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Address / Location</label>
                            <input
                              type="text"
                              placeholder="e.g. Industrial Area, Mogadishu"
                              value={supplierForm.address}
                              onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          className="w-full py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-extrabold shadow-md shadow-[#0091EA]/25 text-xs transition-all cursor-pointer mt-2"
                        >
                          Save Supplier
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {filteredSuppliers.map(s => (
                        <div key={s.id} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-mono font-bold text-[#0091EA] bg-sky-50 px-2 py-0.5 rounded">
                              {s.supplier_id}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                              {s.status}
                            </span>
                          </div>
                          <div>
                            <h4 className="text-sm font-black text-slate-900">{s.name}</h4>
                            <p className="text-xs text-slate-500 font-medium">{s.contact_person || 'Key Account Rep'}</p>
                          </div>
                          <div className="text-[11px] text-slate-600 space-y-1 border-t border-slate-100 pt-2">
                            <div>{s.phone || 'N/A'}</div>
                            <div>{s.email || 'N/A'}</div>
                            {s.address && <div className="text-slate-400">{s.address}</div>}
                          </div>
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSupplier({ ...s })
                                setShowEditSupplierModal(true)
                              }}
                              className="p-1.5 px-2.5 rounded-xl bg-slate-100 hover:bg-sky-50 text-slate-700 hover:text-[#0091EA] border border-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer transition-all"
                              title="Edit Supplier"
                            >
                              <Pencil className="w-4 h-4" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSupplier(s.id, s.name)}
                              className="p-1.5 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer transition-all"
                              title="Delete Supplier"
                            >
                              <Trash2 className="w-4 h-4" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ================= E. SENTINEL ALERTS & NOTIFICATIONS HUB ================= */}
              {(activeCategory === 'alerts' || activeCategory === 'notifications') && (
                <PharmacyNotificationsHub
                  alerts={alerts}
                  medicines={medicines}
                  batches={batches}
                  prescriptions={prescriptions}
                  pharmacyRequests={pharmacyRequests}
                  debtsList={debtsList}
                  onMarkAlertRead={handleMarkAlertRead}
                  onMarkAllAlertsRead={handleMarkAllAlertsRead}
                  onDeleteAlert={handleDeleteAlert}
                  onDeleteAllReadAlerts={handleDeleteAllReadAlerts}
                  onUpdatePharmacyRequest={async (reqId, status) => {
                    try {
                      const res = await fetch('/api/v1/pharmacy/requests', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ requestId: reqId, status })
                      })
                      if (res.ok) {
                        setPharmacyRequests(prev => prev.map(r => String(r.id) === String(reqId) ? { ...r, status } : r))
                        showToast(`✓ Doctor request marked as ${status}`)
                        await loadAllPharmacyData()
                      } else {
                        const errData = await res.json().catch(() => ({}))
                        showToast(`⚠️ ${errData.detail || `Failed to update doctor request (${res.status})`}`)
                      }
                    } catch (e: any) {
                      showToast(`⚠️ ${e?.message || 'Failed to update doctor request'}`)
                    }
                  }}
                  onAction={(actionType, payload) => {
                    if (actionType === 'RECEIVE_STOCK') {
                      let med = null
                      const targetId = payload?.medicineId || payload?.medicine_id || payload?.id
                      if (targetId) {
                        med = medicines.find(m => String(m.id) === String(targetId))
                      }
                      if (!med && (payload?.medicineName || payload?.medicine_name)) {
                        const searchName = String(payload?.medicineName || payload?.medicine_name).trim().toLowerCase()
                        med = medicines.find(m =>
                          m.name.toLowerCase() === searchName ||
                          (m.generic_name && m.generic_name.toLowerCase() === searchName) ||
                          m.name.toLowerCase().includes(searchName) ||
                          searchName.includes(m.name.toLowerCase())
                        )
                      }
                      openReorderModalForMedicine(med || (payload?.medicineName || payload?.medicine_name ? { name: payload.medicineName || payload.medicine_name } : undefined))
                    } else if (actionType === 'VIEW_PRESCRIPTION') {
                      setActiveCategory('prescriptions')
                      setPrescriptionTab('ready')
                      if (payload?.search) setSearchQuery(payload.search)
                    } else if (actionType === 'COLLECT_DEBT') {
                      setActiveCategory('debts')
                      if (payload?.search) setDebtCustomerSearch(payload.search)
                    } else if (actionType === 'VIEW_BATCH_EXPIRY') {
                      setActiveCategory('inventory')
                      setInventoryTab(payload?.isExpired ? 'expired' : 'expiring_soon')
                      if (payload?.batchNumber || payload?.medicineName) {
                        setSearchQuery(payload.batchNumber || payload.medicineName || '')
                      }
                    } else if (actionType === 'NAVIGATE_INVENTORY') {
                      setActiveCategory('inventory')
                      if (payload?.tab) setInventoryTab(payload.tab)
                      if (payload?.search) setSearchQuery(payload.search)
                    }
                  }}
                  onRefresh={loadAllPharmacyData}
                />
              )}

              {/* ================= G. REPORTS VIEW ================= */}
              {activeCategory === 'reports' && (
                <PharmacyReportsHub
                  prescriptions={prescriptions}
                  medicines={medicines}
                  batches={batches}
                  dispensingRecords={dispensingRecords}
                  debtsList={debtsList}
                  debtSummary={debtSummary}
                  customersList={customersList}
                  salesList={salesList}
                  pharmacyPaymentsList={pharmacyPaymentsList}
                  suppliers={suppliers}
                  initialTab={reportTab}
                  onNavigate={(category, tab, filter, search) => {
                    if (category) setActiveCategory(category as any)
                    if (tab) {
                      if (category === 'prescriptions') {
                        if (tab === 'completed' || tab === 'dispensed') setPrescriptionTab('dispensed')
                        else if (tab === 'ready' || tab === 'active') setPrescriptionTab('ready')
                        else if (tab === 'pending') setPrescriptionTab('pending')
                        else setPrescriptionTab('queue')
                      } else if (category === 'inventory') {
                        setInventoryTab(tab as any)
                      } else if (category === 'reports') {
                        setReportTab(tab as any)
                      }
                    }
                    if (search) setSearchQuery(search)
                  }}
                />
              )}

            </>
          )}
        </main>

      </div>

      {/* ================= MODAL: VIEW COMPLETED PRESCRIPTION ARCHIVE (READ ONLY) ================= */}
      {viewCompletedRx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl border border-slate-100 space-y-4 my-8 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded font-mono border border-emerald-200">
                  {viewCompletedRx.prescription_id || `RX-${viewCompletedRx.id}`} • READ ONLY ARCHIVE
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1">Medication Completed Record</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewCompletedRx(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">PATIENT DETAILS</span>
                <span className="font-extrabold text-slate-900 mt-0.5 block">{viewCompletedRx.patient_name}</span>
                <span className="text-[10px] font-mono text-slate-500">{viewCompletedRx.patient_id}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">PRESCRIBING DOCTOR</span>
                <span className="font-extrabold text-slate-900 mt-0.5 block">{viewCompletedRx.doctor_name}</span>
                <span className="text-[10px] text-slate-500">Duration: {viewCompletedRx.duration || '7 Days'}</span>
              </div>
            </div>

            <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-black text-slate-900">{viewCompletedRx.medication} {viewCompletedRx.strength || ''}</span>
                <span className="text-xs font-black text-emerald-700 bg-white px-2.5 py-0.5 rounded-lg border border-emerald-200">
                  Total Dispensed: {viewCompletedRx.dispensed_quantity || viewCompletedRx.quantity || 1} units
                </span>
              </div>
              <p className="text-slate-700 font-medium">Dosage: {viewCompletedRx.dosage} • {viewCompletedRx.frequency || 'Regular'}</p>
              <p className="text-[11px] text-emerald-800 font-bold">
                ✓ Regimen Completed on: {viewCompletedRx.completion_date ? new Date(viewCompletedRx.completion_date).toLocaleString() : 'Recent'} (Pharmacist: {viewCompletedRx.dispensed_by || 'Staff Pharmacist'})
              </p>
            </div>

            {/* Dispensing Visit History Log */}
            <div className="space-y-2 text-xs">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                DISPENSING VISIT LOGS (EVERY DISPENSING EVENT)
              </span>
              <div className="bg-slate-50 rounded-2xl border border-slate-200/80 overflow-hidden">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-100/80 text-[10px] uppercase tracking-wider font-extrabold text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Visit</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3 hidden md:table-cell">Quantity</th>
                      <th className="py-2.5 px-3 text-right">Pharmacist</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 font-medium">
                    {Array.isArray(viewCompletedRx.dispensing_history) && viewCompletedRx.dispensing_history.length > 0 ? (
                      viewCompletedRx.dispensing_history.map((v: any, idx: number) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-bold text-[#0091EA]">Visit {v.visit || idx + 1}</td>
                          <td className="py-2 px-3 text-slate-600">{new Date(v.date).toLocaleDateString()} {new Date(v.date).toLocaleTimeString()}</td>
                          <td className="py-2 px-3 font-black text-emerald-700 hidden md:table-cell">{v.quantity} units</td>
                          <td className="py-2 px-3 text-slate-600 text-right">{v.pharmacist}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-3 px-3 text-center text-slate-400">
                          Completed in single full dispensation ({viewCompletedRx.quantity} units).
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Permanent Medical Record Banner */}
            <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-[#0091EA] text-xs font-semibold flex items-center gap-2">
              <ClipboardList className="w-4 h-4" />
              <span>Automatically synchronized and appended to patient's permanent Medical Record.</span>
            </div>

            <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setViewCompletedRx(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
              >
                Close Archive
              </button>
              <button
                type="button"
                onClick={() => handlePrintCompletedPrescription(viewCompletedRx)}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Print Official Certificate</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: VIEW COMPLETE PRESCRIPTION DETAILS (EYE BUTTON) ================= */}
      {selectedRxForViewDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl border border-slate-100 space-y-4 my-8 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#0091EA] bg-sky-50 px-2.5 py-0.5 rounded font-mono border border-sky-200">
                  {selectedRxForViewDetails.prescription_id || `RX-${selectedRxForViewDetails.id}`} • READ ONLY VIEW
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1">Prescription &amp; Clinical Regimen Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRxForViewDetails(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Patient & Doctor */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">PATIENT DETAILS</span>
                <span className="font-extrabold text-slate-900 mt-0.5 block">{selectedRxForViewDetails.patient_name}</span>
                <span className="text-[10px] font-mono text-slate-500">ID: {selectedRxForViewDetails.patient_id}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">PRESCRIBING DOCTOR</span>
                <span className="font-extrabold text-slate-900 mt-0.5 block">{selectedRxForViewDetails.doctor_name}</span>
                <span className="text-[10px] text-slate-500">Date: {selectedRxForViewDetails.created_at ? new Date(selectedRxForViewDetails.created_at).toLocaleDateString() : 'Today'}</span>
              </div>
            </div>

            {/* Diagnosis */}
            <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200 text-xs">
              <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">DIAGNOSIS</span>
              <p className="font-bold text-slate-900 mt-0.5">
                {selectedRxForViewDetails.diagnosis || selectedRxForViewDetails.clinical_reason || 'Outpatient Clinical Consultation & Medication Order'}
              </p>
            </div>

            {/* Medication List, Dose, Frequency, Duration & Instructions */}
            <div className="bg-sky-50/50 p-4 rounded-2xl border border-sky-100 text-xs space-y-2">
              <span className="text-[10px] font-bold text-[#0091EA] uppercase tracking-wider block">MEDICATION LIST &amp; REGIMEN</span>
              <div className="flex items-center justify-between">
                <span className="text-sm font-black text-slate-900">
                  {selectedRxForViewDetails.medication} {selectedRxForViewDetails.strength || ''}
                </span>
                <span className="text-xs font-bold text-slate-700 bg-white px-2.5 py-0.5 rounded-lg border border-sky-200">
                  Route: {selectedRxForViewDetails.route || 'Oral'}
                </span>
              </div>
              
              <div className="grid grid-cols-3 gap-2 pt-1 text-slate-700">
                <div><span className="font-bold">Dose:</span> {selectedRxForViewDetails.dosage}</div>
                <div><span className="font-bold">Frequency:</span> {selectedRxForViewDetails.frequency || 'Daily'}</div>
                <div><span className="font-bold">Duration:</span> {selectedRxForViewDetails.duration || '7 Days'}</div>
              </div>

              {selectedRxForViewDetails.instructions && (
                <div className="bg-white p-2.5 rounded-xl border border-slate-100 text-[11px] text-slate-700">
                  <span className="font-bold">Administration Instructions:</span> {selectedRxForViewDetails.instructions}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600 bg-white/80 p-2 rounded-xl">
                <div><span className="font-bold">Medication Schedule:</span> {selectedRxForViewDetails.dosage} • {selectedRxForViewDetails.frequency || 'Daily'}</div>
                <div><span className="font-bold">Timeline:</span> {selectedRxForViewDetails.start_date || 'Today'} → {selectedRxForViewDetails.expected_completion_date || 'N/A'}</div>
              </div>
            </div>

            {/* Quantities (Total Prescribed, Total Dispensed, Remaining) */}
            <div className="grid grid-cols-3 gap-3 text-center text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">TOTAL PRESCRIBED</span>
                <span className="text-base font-black text-slate-900 mt-0.5 block">
                  {(selectedRxForViewDetails as any).total_quantity !== undefined ? (selectedRxForViewDetails as any).total_quantity : (selectedRxForViewDetails.quantity || 1)} units
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">TOTAL DISPENSED</span>
                <span className="text-base font-black text-emerald-700 mt-0.5 block">
                  {(selectedRxForViewDetails as any).dispensed_quantity || 0} units
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200">
                <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider block">REMAINING</span>
                <span className="text-base font-black text-rose-600 mt-0.5 block">
                  {(selectedRxForViewDetails as any).remaining_quantity !== undefined ? (selectedRxForViewDetails as any).remaining_quantity : 0} units
                </span>
              </div>
            </div>

            {/* Dispensing History */}
            <div className="space-y-2 text-xs">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                DISPENSING HISTORY
              </span>
              <div className="bg-slate-50 rounded-2xl border border-slate-200/80 overflow-hidden">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-100 text-[10px] uppercase tracking-wider font-extrabold text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Visit</th>
                      <th className="py-2.5 px-3">Date &amp; Time</th>
                      <th className="py-2.5 px-3 hidden md:table-cell">Quantity</th>
                      <th className="py-2.5 px-3 hidden md:table-cell">Pharmacist</th>
                      <th className="py-2.5 px-3 text-right">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 font-medium">
                    {Array.isArray(selectedRxForViewDetails.dispensing_history) && selectedRxForViewDetails.dispensing_history.length > 0 ? (
                      selectedRxForViewDetails.dispensing_history.map((v: any, idx: number) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-bold text-[#0091EA]">Visit {v.visit || idx + 1}</td>
                          <td className="py-2 px-3 text-slate-600">{new Date(v.date).toLocaleDateString()} {new Date(v.date).toLocaleTimeString()}</td>
                          <td className="py-2 px-3 font-black text-emerald-700 hidden md:table-cell">{v.quantity} units</td>
                          <td className="py-2 px-3 text-slate-600 hidden md:table-cell">{v.pharmacist}</td>
                          <td className="py-2 px-3 text-slate-500 text-[11px] text-right">{v.notes || '-'}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-3 px-3 text-center text-slate-400">
                          No dispensing events logged yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pharmacist Notes */}
            <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">PHARMACIST NOTES</span>
              <p className="text-slate-700 font-medium mt-0.5">
                {selectedRxForViewDetails.notes && !selectedRxForViewDetails.notes.startsWith('{') 
                  ? selectedRxForViewDetails.notes 
                  : 'Verified by Pharmacy department against formulary guidelines, batch expiry, and available inventory.'}
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedRxForViewDetails(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}

      
      {/* ================= MODAL: VIEW PRESCRIPTION CLINICAL & DISPENSING AUDIT (READ ONLY) ================= */}
      {selectedRxForViewDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl border border-slate-100 space-y-4 my-8 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#0091EA] bg-sky-50 px-2.5 py-0.5 rounded font-mono border border-sky-200">
                  {selectedRxForViewDetails.prescription_id || `RX-${selectedRxForViewDetails.id}`} • CLINICAL AUDIT RECORD
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1">Prescription &amp; Dispensing Overview</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRxForViewDetails(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center text-sm font-bold cursor-pointer transition-colors"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Patient, Doctor & Diagnosis */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">PATIENT DETAILS</span>
                <span className="font-extrabold text-slate-900 mt-0.5 block">{selectedRxForViewDetails.patient_name}</span>
                <span className="text-[10px] font-mono text-slate-500">{selectedRxForViewDetails.patient_id}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">PRESCRIBING DOCTOR</span>
                <span className="font-extrabold text-slate-900 mt-0.5 block">{selectedRxForViewDetails.doctor_name}</span>
                <span className="text-[10px] text-slate-500">Date: {selectedRxForViewDetails.created_at ? new Date(selectedRxForViewDetails.created_at).toLocaleDateString() : 'Active Order'}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">DIAGNOSIS</span>
                <span className="font-extrabold text-slate-900 mt-0.5 block">{selectedRxForViewDetails.diagnosis || selectedRxForViewDetails.chief_complaint || 'Clinical Prescription'}</span>
                <span className="text-[10px] text-slate-500">Priority: Normal</span>
              </div>
            </div>

            {/* Clinical Regimen Details */}
            <div className="bg-sky-50/50 p-4 rounded-2xl border border-sky-100 text-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-[#0091EA] uppercase tracking-wider block">MEDICATION LIST &amp; STRENGTH</span>
                  <span className="text-sm font-black text-slate-900">{selectedRxForViewDetails.medication} {selectedRxForViewDetails.strength || ''}</span>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {((selectedRxForViewDetails.payment_status || '').toUpperCase() === 'PAID' || selectedRxForViewDetails.reception_verified || selectedRxForViewDetails.reception_stamped) ? 'Paid' : 'Pending Payment'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-sky-100/80">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 block">DOSE</span>
                  <span className="font-bold text-slate-800">{selectedRxForViewDetails.dosage}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 block">FREQUENCY</span>
                  <span className="font-bold text-slate-800">{selectedRxForViewDetails.frequency || 'Standard'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 block">DURATION</span>
                  <span className="font-bold text-slate-800">{selectedRxForViewDetails.duration || '7 Days'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 block">SCHEDULE</span>
                  <span className="font-bold text-slate-800">{selectedRxForViewDetails.schedule || `${selectedRxForViewDetails.frequency || 'Daily'} x ${selectedRxForViewDetails.duration || '7d'}`}</span>
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 block">ADMINISTRATION INSTRUCTIONS</span>
                <p className="text-slate-700 font-medium mt-0.5">{selectedRxForViewDetails.instructions || selectedRxForViewDetails.instruction || 'Take after meals with water as directed.'}</p>
              </div>
            </div>

            {/* Quantity Metrics Card */}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">TOTAL PRESCRIBED</span>
                <span className="text-base font-black text-slate-900 mt-0.5 block">
                  {selectedRxForViewDetails.total_quantity || selectedRxForViewDetails.quantity || 1} units
                </span>
              </div>
              <div className="bg-emerald-50 p-3 rounded-2xl border border-emerald-200">
                <span className="text-[10px] font-bold text-emerald-600 block uppercase tracking-wider">TOTAL DISPENSED</span>
                <span className="text-base font-black text-emerald-700 mt-0.5 block">
                  {selectedRxForViewDetails.dispensed_quantity || (selectedRxForViewDetails.status === 'DISPENSED' ? selectedRxForViewDetails.quantity : 0)} units
                </span>
              </div>
              <div className="bg-rose-50 p-3 rounded-2xl border border-rose-200">
                <span className="text-[10px] font-bold text-rose-600 block uppercase tracking-wider">REMAINING QUANTITY</span>
                <span className="text-base font-black text-rose-700 mt-0.5 block">
                  {selectedRxForViewDetails.remaining_quantity !== undefined ? selectedRxForViewDetails.remaining_quantity : Math.max(0, (selectedRxForViewDetails.quantity || 1) - (selectedRxForViewDetails.dispensed_quantity || 0))} units
                </span>
              </div>
            </div>

            {/* Dispensing History Log */}
            <div className="space-y-2 text-xs">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                DISPENSING VISIT HISTORY
              </span>
              <div className="bg-slate-50 rounded-2xl border border-slate-200/80 overflow-hidden max-h-40 overflow-y-auto">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-100 text-[10px] uppercase tracking-wider font-extrabold text-slate-500 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Visit</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3 hidden md:table-cell">Qty</th>
                      <th className="py-2 px-3 hidden md:table-cell">Pharmacist</th>
                      <th className="py-2 px-3 hidden md:table-cell">Batch</th>
                      <th className="py-2 px-3 text-right">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 font-medium">
                    {Array.isArray(selectedRxForViewDetails.dispensing_history) && selectedRxForViewDetails.dispensing_history.length > 0 ? (
                      selectedRxForViewDetails.dispensing_history.map((v: any, idx: number) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-bold text-[#0091EA]">Visit {v.visit || idx + 1}</td>
                          <td className="py-2 px-3 text-slate-600">{new Date(v.date).toLocaleDateString()}</td>
                          <td className="py-2 px-3 font-black text-emerald-700 hidden md:table-cell">{v.quantity} units</td>
                          <td className="py-2 px-3 text-slate-600 hidden md:table-cell">{v.pharmacist}</td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-500 hidden md:table-cell">{v.batch_number || '-'}</td>
                          <td className="py-2 px-3 text-slate-500 truncate max-w-xs text-right">{v.notes || '-'}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="py-3 px-3 text-center text-slate-400">
                          {selectedRxForViewDetails.status === 'DISPENSED'
                            ? `Dispensed in full (${selectedRxForViewDetails.quantity} units) by ${selectedRxForViewDetails.dispensed_by || 'Pharmacist'}.`
                            : 'No dispensing events recorded yet. Ready for first dispensing visit.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pharmacist Notes */}
            <div className="bg-amber-50/60 p-3 rounded-2xl border border-amber-200/80 text-xs">
              <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">PHARMACIST CLINICAL NOTES</span>
              <p className="text-slate-700 font-medium mt-0.5">
                {selectedRxForViewDetails.notes || selectedRxForViewDetails.pharmacist_notes || 'Verified against hospital drug formulary & patient allergy profile.'}
              </p>
            </div>

            {/* Footer */}
            <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedRxForViewDetails(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Close View
              </button>
              <button
                type="button"
                onClick={() => {
                  window.print()
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-black text-xs shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Print Record</span>
              </button>
            </div>
          </div>
        </div>
      )}

      
      {/* ================= MODAL: MEDICATION TRACKING & CLINICAL LIFECYCLE / PAYMENT VIEW ================= */}
      {selectedTrackingRx && (() => {
        const isPaymentView = trackingModalSource === 'payments' || activeCategory === 'payments'
        const historyList = Array.isArray(selectedTrackingRx.dispensing_history) ? selectedTrackingRx.dispensing_history : []
        const historySum = historyList.reduce((s: number, h: any) => s + (Number(h.quantity) || 0), 0)

        const rawTotalDoses = (selectedTrackingRx.items && selectedTrackingRx.items.length > 0)
          ? selectedTrackingRx.items.reduce((s: number, it: any) => s + (Number(it.quantity) || 1), 0)
          : (selectedTrackingRx.total_doses || selectedTrackingRx.total_quantity || selectedTrackingRx.quantity || 1)

        const rxItems = (selectedTrackingRx.items && selectedTrackingRx.items.length > 0)
          ? selectedTrackingRx.items
          : [{
              id: selectedTrackingRx.id,
              medicine_name: selectedTrackingRx.medication || 'Prescription Medication',
              strength: selectedTrackingRx.strength || 'Standard',
              dosage_form: 'Tablet',
              quantity: selectedTrackingRx.quantity || selectedTrackingRx.total_quantity || 1,
              dose: selectedTrackingRx.dosage || '1 unit',
              frequency: selectedTrackingRx.frequency || 'Regular',
              duration: selectedTrackingRx.duration || '7 Days',
              instructions: selectedTrackingRx.instructions || selectedTrackingRx.notes || 'Take as prescribed with water',
              dispense_status: selectedTrackingRx.dispense_status || (selectedTrackingRx.status === 'Medication Completed' ? 'DISPENSED' : 'PENDING'),
              unit_price: 12.0,
              total_price: (Number(selectedTrackingRx.quantity) || 1) * 12.0
            }]

        const clinicalUnits = calculatePrescriptionQuantity({
          dosage_form: selectedTrackingRx.dosage_form || (rxItems[0]?.dosage_form),
          dose: selectedTrackingRx.dosage || (rxItems[0]?.dose),
          frequency: selectedTrackingRx.frequency || (rxItems[0]?.frequency),
          duration: selectedTrackingRx.duration || (rxItems[0]?.duration),
          quantity: rawTotalDoses > 1 ? rawTotalDoses : null
        })

        const totalDoses = Math.max(rawTotalDoses, clinicalUnits)
        const dosesTaken = Math.max(
          Number(selectedTrackingRx.doses_taken) || 0,
          Number(selectedTrackingRx.dispensed_quantity) || 0,
          historySum
        )
        const remainingDoses = Math.max(0, totalDoses - dosesTaken)
        const isCompleted = selectedTrackingRx.status === 'Medication Completed' || selectedTrackingRx.status === 'COMPLETED' || selectedTrackingRx.status === 'DISPENSED' || remainingDoses === 0

        const rxItemsCalculatedSum = rxItems.reduce((sum: number, it: any) => {
          const medName = (it.medicine_name || it.medicine || it.name || 'Medicine').trim()
          const matched = findMatchingInventoryMedicine(medName, medicines, {
            strength: it.strength,
            dosage_form: it.dosage_form
          })
          const invPrice = matched ? Number(matched.selling_price) : 0
          const unitPrice = (Number(it.unit_price) && Number(it.unit_price) > 0 && Number(it.unit_price) !== 5.0 && Number(it.unit_price) !== 12.0)
            ? Number(it.unit_price)
            : (invPrice > 0 ? invPrice : (Number(it.unit_price) > 0 ? Number(it.unit_price) : 0.50))
          const lineTotal = Number(it.total_price) || ((Number(it.quantity) || 1) * unitPrice)
          return sum + lineTotal
        }, 0)

        const computedTotalAmount = rxItemsCalculatedSum > 0
          ? rxItemsCalculatedSum
          : (Number(selectedTrackingRx.total_amount) || 0)

        const trackingPaidAmount = Number(selectedTrackingRx.paid_amount) || 0
        const trackingRemaining = Math.max(0, computedTotalAmount - trackingPaidAmount)
        const isDbPaid = (selectedTrackingRx.payment_status || '').toUpperCase() === 'PAID' ||
                         (selectedTrackingRx.payment_status || '').toLowerCase() === 'paid' ||
                         selectedTrackingRx.reception_verified === true ||
                         selectedTrackingRx.reception_stamped === true ||
                         selectedTrackingRx.status === 'Completed' ||
                         selectedTrackingRx.status === 'Medication Completed' ||
                         selectedTrackingRx.status === 'DISPENSED' ||
                         selectedTrackingRx.dispense_status === 'DISPENSED' ||
                         selectedTrackingRx.dispense_status === 'COMPLETED'
        const isFullyPaid = isDbPaid || trackingRemaining <= 0 || (computedTotalAmount > 0 && trackingPaidAmount >= computedTotalAmount)
        const isPartiallyPaid = !isFullyPaid && (trackingPaidAmount > 0 && trackingRemaining > 0 || (selectedTrackingRx.payment_status || '').toUpperCase() === 'PARTIALLY_PAID')
        const isPaid = isFullyPaid

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto font-poppins">
            <div className="bg-white rounded-3xl w-[98vw] max-w-6xl xl:max-w-7xl 2xl:max-w-[1450px] max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden text-slate-800 my-auto animate-in fade-in zoom-in-95 duration-200">
              {/* Modern Symmetrical Dark Header */}
              <div className="shrink-0 p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white relative overflow-hidden">
                <div className="absolute inset-0 bg-radial-at-top-right from-indigo-500/10 via-transparent to-transparent pointer-events-none" />
                <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20 shrink-0 border border-white/10">
                      <Pill className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-mono text-xs font-bold text-sky-300 bg-sky-950/80 px-2.5 py-0.5 rounded-full border border-sky-400/30">
                          {selectedTrackingRx.prescription_id || `RX-${selectedTrackingRx.id}`}
                        </span>
                        {isPaymentView ? (
                          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1.5 ${
                            isFullyPaid
                              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/30'
                              : isPartiallyPaid
                                ? 'bg-amber-950/80 text-amber-300 border-amber-500/30'
                                : 'bg-sky-950/80 text-sky-300 border-sky-500/30'
                          }`}>
                            {isFullyPaid ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Paid in Full</span>
                              </>
                            ) : isPartiallyPaid ? (
                              <>
                                <Clock className="w-3.5 h-3.5 text-amber-400" />
                                <span>Partially Paid (${trackingRemaining.toFixed(2)} Bal)</span>
                              </>
                            ) : (
                              <>
                                <Clock className="w-3.5 h-3.5 text-sky-400" />
                                <span>Payment Pending</span>
                              </>
                            )}
                          </span>
                        ) : (
                          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1.5 ${
                            !isFullyPaid && !isPartiallyPaid
                              ? 'bg-sky-950/80 text-sky-300 border-sky-500/30'
                              : isPartiallyPaid
                                ? 'bg-amber-950/80 text-amber-300 border-amber-500/30'
                                : isCompleted
                                  ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/30'
                                  : (dosesTaken > 0 || selectedTrackingRx.start_date || selectedTrackingRx.status === 'On Medication')
                                    ? 'bg-indigo-950/80 text-indigo-300 border-indigo-500/30'
                                    : 'bg-slate-800/80 text-slate-300 border-slate-700/50'
                          }`}>
                            {!isFullyPaid && !isPartiallyPaid ? (
                              <>
                                <Clock className="w-3.5 h-3.5 text-sky-400" />
                                <span>Payment Pending</span>
                              </>
                            ) : isPartiallyPaid ? (
                              <>
                                <Clock className="w-3.5 h-3.5 text-amber-400" />
                                <span>Partially Paid</span>
                              </>
                            ) : isCompleted ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Medication Completed</span>
                              </>
                            ) : (dosesTaken > 0 || selectedTrackingRx.start_date || selectedTrackingRx.status === 'On Medication') ? (
                              <>
                                <Activity className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
                                <span>On Medication</span>
                              </>
                            ) : (
                              <>
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                <span>Waiting to Start</span>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-bold text-white tracking-tight">
                        {isPaymentView ? 'Prescription Bill & Medication Breakdown' : 'Prescription Medication Details & Clinical Workflow'}
                      </h3>
                      <p className="text-xs text-slate-300">Prescribed regimen tracking and patient dispensing workflow</p>
                    </div>
                  </div>

                  {/* Top Balanced Identity Summary Cards */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="bg-white/10 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/15 text-left">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-slate-300">Patient</p>
                      <p className="text-xs font-bold text-white truncate max-w-[130px]">{selectedTrackingRx.patient_name || 'Patient'}</p>
                    </div>
                    <div className="bg-white/10 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/15 text-left">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-slate-300">Doctor</p>
                      <p className="text-xs font-bold text-white truncate max-w-[130px]">{selectedTrackingRx.doctor_name || 'Dr. Attending'}</p>
                    </div>
                    <div className="bg-white/10 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/15 text-left">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-slate-300">Medications</p>
                      <p className="text-xs font-black text-sky-300">{rxItems.length} Item(s)</p>
                    </div>
                    <div className="flex items-center gap-1.5 ml-1">
                      <button
                        type="button"
                        onClick={() => handlePrintPatientPrescription(selectedTrackingRx)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs border border-white/20 cursor-pointer transition-all shadow-sm"
                        title="Print Patient Prescription Sheet (A5)"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Print</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTrackingRx(null)}
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/15"
                        title="Close"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Scrollable Unified Form Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
                {/* 1. Unified Patient & Clinical Particulars Form */}
                <div className="bg-slate-50/70 rounded-2xl border border-slate-200/80 p-4 sm:p-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 divide-y md:divide-y-0 md:divide-x divide-slate-200/80">
                    
                    {/* Patient Details */}
                    <div className="space-y-3 md:pr-4">
                      <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                        <User className="w-3.5 h-3.5 text-[#0091EA]" />
                        <span>Patient Particulars</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Patient Name</span>
                          <span className="font-extrabold text-slate-900 text-sm block mt-0.5">{selectedTrackingRx.patient_name}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Patient ID</span>
                          <span className="font-mono font-bold text-[#0091EA] bg-sky-50 px-2 py-0.5 rounded border border-sky-200 inline-block mt-0.5">
                            {selectedTrackingRx.patient_id}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Age &amp; Gender</span>
                          <span className="font-bold text-slate-800 block mt-0.5">
                            {selectedTrackingRx.patient_age || selectedTrackingRx.age || '32'} yrs • {selectedTrackingRx.patient_gender || selectedTrackingRx.gender || 'Male'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Prescription ID</span>
                          <span className="font-mono font-bold text-slate-700 block mt-0.5">
                            {selectedTrackingRx.prescription_id || `RX-${selectedTrackingRx.id}`}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Clinical Order Details */}
                    <div className="space-y-3 pt-3 md:pt-0 md:pl-4">
                      <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                        <Stethoscope className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Clinical Order</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Prescribing Doctor</span>
                          <span className="font-bold text-slate-900 block mt-0.5">{selectedTrackingRx.doctor_name || 'Dr. Attending'}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Department</span>
                          <span className="font-bold text-slate-800 block mt-0.5">{selectedTrackingRx.department || 'Outpatient Pharmacy'}</span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Diagnosis / Indication</span>
                          <span className="font-bold text-slate-800 block mt-0.5 truncate" title={selectedTrackingRx.diagnosis || selectedTrackingRx.chief_complaint || 'Clinical Outpatient Care'}>
                            {selectedTrackingRx.diagnosis || selectedTrackingRx.chief_complaint || 'Clinical Outpatient Care'}
                          </span>
                        </div>
                      </div>
                    </div>

                  </div>
                </div>

                {/* 2. Prescribed Medicines Section */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Pill className="w-4 h-4 text-[#0091EA]" />
                      <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                        Prescribed Medicines ({rxItems.length})
                      </span>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                      isFullyPaid ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : isPartiallyPaid ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}>
                      {isFullyPaid ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Paid</span>
                        </>
                      ) : isPartiallyPaid ? (
                        <>
                          <Clock className="w-3 h-3 text-amber-600" />
                          <span>Partially Paid (${trackingRemaining.toFixed(2)} Bal)</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3 h-3 text-blue-600" />
                          <span>Pending Payment</span>
                        </>
                      )}
                    </span>
                  </div>

                  {/* Complete Take-Home Print (Rx + Lab + Radiology) & External Pharmacy Option */}
                  {(() => {
                    const pendingExternalEligibleItems = rxItems.filter((it: any) => {
                      const dispSt = (it.dispense_status || '').toUpperCase()
                      return dispSt !== 'DISPENSED' && dispSt !== 'EXTERNAL_PHARMACY'
                    })
                    const outOfStockItems = pendingExternalEligibleItems.filter((it: any) => {
                      const mName = (it.medicine_name || it.medicine || it.name || '').trim()
                      const m = findMatchingInventoryMedicine(mName, medicines, { strength: it.strength, dosage_form: it.dosage_form })
                      const avail = m ? Number(m.quantity) : (it.available_stock !== undefined ? Number(it.available_stock) : 0)
                      return avail < (Number(it.quantity) || 1)
                    })
                    const isAllExternal = (selectedTrackingRx.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY' || (selectedTrackingRx.payment_status || '').toUpperCase().includes('EXTERNAL')
                    return (
                      <div className="p-3.5 rounded-2xl bg-indigo-50/90 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="flex items-start gap-2.5">
                          <Printer className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-black text-indigo-950">
                              Patient Take-Home Documents (Prescription + Lab + Radiology)
                            </div>
                            <p className="text-[11px] text-indigo-800 font-medium">
                              {outOfStockItems.length > 0
                                ? `${outOfStockItems.length} item(s) out of stock — patient can buy outside ($0 hospital fee) with their full printed Rx + Lab + Radiology reports.`
                                : 'Print the patient’s complete Prescription + Lab + Radiology packet, or authorize buying outside ($0 hospital pharmacy fee) without paying here.'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          <button
                            type="button"
                            onClick={() => handlePrintFullTakeHomePacket(selectedTrackingRx, isAllExternal)}
                            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-[11px] shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print Rx + Lab + Rad</span>
                          </button>
                          {!isAllExternal && pendingExternalEligibleItems.length > 0 && (
                            <button
                              type="button"
                              disabled={trackingProcessing}
                              onClick={() => handleReferExternalAndPrint(
                                selectedTrackingRx,
                                pendingExternalEligibleItems.map((it: any) => Number(it.id)).filter((n: number) => !isNaN(n))
                              )}
                              className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span>Buy Outside ($0) &amp; Print All</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })()}

                  <div className="divide-y divide-slate-100 border border-slate-200/90 rounded-2xl overflow-hidden bg-white shadow-xs">
                    {rxItems.map((item: any, iIdx: number) => {
                      const isItemExternal = (item.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY'
                      const isItemDispensed = item.dispense_status === 'DISPENSED' || selectedTrackingRx.status === 'Medication Completed' || selectedTrackingRx.status === 'COMPLETED'
                      const medName = (item.medicine_name || item.medicine || item.name || 'Medicine').trim()
                      const matched = findMatchingInventoryMedicine(medName, medicines, {
                        strength: item.strength,
                        dosage_form: item.dosage_form
                      })
                      const invPrice = matched ? Number(matched.selling_price) : 0
                      const itemUnitPrice = (Number(item.unit_price) && Number(item.unit_price) > 0 && Number(item.unit_price) !== 5.0 && Number(item.unit_price) !== 12.0)
                        ? Number(item.unit_price)
                        : (invPrice > 0 ? invPrice : (Number(item.unit_price) > 0 ? Number(item.unit_price) : 0.50))
                      const itemTotalPrice = Number(item.total_price) || ((Number(item.quantity) || 1) * itemUnitPrice)
                      const availableStock = matched ? Number(matched.quantity) : (item.available_stock !== undefined ? Number(item.available_stock) : 0)
                      const isShortage = (Number(item.quantity) || 1) > availableStock
                      const shortageUnits = Math.max(0, (Number(item.quantity) || 1) - availableStock)

                      return (
                        <div key={item.id || iIdx} className="p-4 hover:bg-slate-50/70 transition-colors space-y-3">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2.5">
                              <span className="w-6 h-6 rounded-lg bg-sky-100 text-[#0091EA] flex items-center justify-center font-black text-xs">
                                {iIdx + 1}
                              </span>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-black text-slate-900 text-sm">
                                    {medName}
                                  </span>
                                  {item.strength && (
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                                      {item.strength}
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 rounded-md bg-sky-50 text-[#0091EA] text-[10px] font-bold border border-sky-100">
                                    {item.dosage_form || 'Tablet'}
                                  </span>
                                </div>
                                <div className="mt-1">
                                  {isShortage ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-black text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                                      <AlertTriangle className="w-3 h-3 text-rose-600" />
                                      <span>Only {availableStock} available (Shortage: {shortageUnits})</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                      <span>In Stock ({availableStock} units)</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <span className="font-black text-slate-900 text-xs">
                                Qty: <span className="text-[#0091EA]">{item.quantity || 1}</span>
                              </span>
                              <span className="font-mono text-slate-500 text-xs font-bold bg-slate-100 px-2 py-1 rounded-md" title="Unit price from formulary inventory">
                                ${itemUnitPrice.toFixed(2)} / unit
                              </span>
                              {isPaymentView ? (
                                <span className="font-mono font-black text-slate-900 text-xs bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
                                  ${itemTotalPrice.toFixed(2)}
                                </span>
                              ) : (
                                <>
                                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                                    isItemExternal
                                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                      : isItemDispensed
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                                  }`}>
                                    {isItemExternal ? (
                                      <>
                                        <Printer className="w-3 h-3 text-indigo-600" />
                                        <span>External Pharmacy Rx</span>
                                      </>
                                    ) : isItemDispensed ? (
                                      <>
                                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                        <span>Dispensed</span>
                                      </>
                                    ) : (
                                      <>
                                        <Clock className="w-3 h-3 text-amber-600" />
                                        <span>Pending</span>
                                      </>
                                    )}
                                  </span>
                                  {!isItemDispensed && !isItemExternal && isShortage && (
                                    <button
                                      type="button"
                                      onClick={() => handleReferExternalAndPrint(selectedTrackingRx, item.id ? [Number(item.id)] : undefined)}
                                      disabled={trackingProcessing}
                                      className="px-2.5 py-1 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-[11px] shadow-xs cursor-pointer flex items-center gap-1 transition-all"
                                      title="Waive hospital charge for this out-of-stock medicine and print Doctor's Prescription for external purchase"
                                    >
                                      <Printer className="w-3 h-3" />
                                      <span>Buy Outside &amp; Print Rx</span>
                                    </button>
                                  )}
                                  {!isItemDispensed && !isItemExternal && isPaid && !isShortage && (
                                    <button
                                      type="button"
                                      onClick={() => handleDispenseItem(selectedTrackingRx, item)}
                                      disabled={trackingProcessing}
                                      className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-xs cursor-pointer flex items-center gap-1 transition-all"
                                    >
                                      <Pill className="w-3.5 h-3.5" />
                                      <span>Dispense</span>
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-2.5 border-t border-slate-100">
                            <div>
                              <span className="text-slate-400 block font-bold text-[10px] uppercase">DOSE</span>
                              <span className="font-bold text-slate-800">{item.dose || item.dosage || '1 unit'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block font-bold text-[10px] uppercase">FREQUENCY</span>
                              <span className="font-bold text-slate-800">{item.frequency || 'Regular'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block font-bold text-[10px] uppercase">DURATION</span>
                              <span className="font-bold text-slate-800">{item.duration || '7 Days'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block font-bold text-[10px] uppercase">INSTRUCTIONS</span>
                              <span className="font-bold text-slate-800 truncate block" title={item.instructions || 'Take as directed'}>
                                {item.instructions || 'Take as directed'}
                              </span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {/* Payment Summary View */}
                  {isPaymentView && (
                    <div className="bg-slate-50/90 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-600 uppercase tracking-wider text-[11px]">Total Prescribed Amount</span>
                        <span className="font-mono font-black text-slate-900 text-lg">${Number(computedTotalAmount).toFixed(2)}</span>
                      </div>
                      {trackingPaidAmount > 0 && (
                        <div className="flex items-center justify-between text-xs text-slate-600 border-t border-slate-200/60 pt-2 font-mono">
                          <span>Paid Amount: <strong className="text-emerald-700">${trackingPaidAmount.toFixed(2)}</strong></span>
                          <span>Remaining Balance: <strong className={trackingRemaining > 0 ? "text-rose-600" : "text-emerald-700"}>${trackingRemaining.toFixed(2)}</strong></span>
                        </div>
                      )}
                      {isFullyPaid ? (
                        <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                          <span className="text-emerald-700 font-extrabold flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>Payment Settled &amp; Approved</span>
                          </span>
                          <span className="text-slate-500 text-[11px]">Status: Ready for Dispensing</span>
                        </div>
                      ) : isPartiallyPaid ? (
                        <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                          <span className="text-amber-800 font-bold flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-amber-600" />
                            <span>Partially Paid (${trackingRemaining.toFixed(2)} remaining)</span>
                          </span>
                          <span className="text-slate-500 text-[11px]">Status: Partial Dispense Permitted</span>
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                          <span className="text-xs text-amber-800 flex items-center gap-1.5 font-medium">
                            <Clock className="w-4 h-4 text-amber-600" />
                            <span>Payment Pending — Required before dispensing</span>
                          </span>
                          <span className="text-slate-500 text-[11px]">Status: Awaiting Payment</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 3. Clinical Workflow Lifecycle & Progression (Hidden in Payment View) */}
                {!isPaymentView && (() => {
                  const progressPct = totalDoses > 0 ? Math.min(100, Math.round((dosesTaken / totalDoses) * 100)) : 0
                  const prescriptionDate = selectedTrackingRx.created_at ? new Date(selectedTrackingRx.created_at).toLocaleDateString() : 'Today'
                  const startDate = selectedTrackingRx.start_date || (dosesTaken > 0 ? new Date(selectedTrackingRx.created_at || Date.now()).toLocaleDateString() : 'Not Started Yet')
                  const endDate = selectedTrackingRx.end_date || selectedTrackingRx.expected_completion_date || (selectedTrackingRx.start_date ? 'Calculated' : 'Calculated on Start')
                  
                  const remainingDays = calculateRealisticRemainingDays({
                    remainingUnits: remainingDoses,
                    totalUnits: totalDoses,
                    prescribedDuration: selectedTrackingRx.duration || rxItems[0]?.duration,
                    frequency: selectedTrackingRx.frequency || rxItems[0]?.frequency,
                    dose: selectedTrackingRx.dosage || rxItems[0]?.dose
                  })
                  
                  const history = historyList
                  const lastDoseRecorded = history.length > 0 ? new Date(history[history.length - 1].date).toLocaleString() : 'No doses recorded yet'
                  const nextScheduledDose = remainingDoses > 0 ? (dosesTaken > 0 ? 'Next Scheduled Interval (Today/Tomorrow)' : 'Upon Treatment Start') : 'Regimen Concluded'

                  return (
                    <div className="space-y-5">
                      {/* Unified Treatment Regimen & Progression Panel */}
                      <div className="bg-slate-50/80 rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
                          <div className="flex items-center gap-2">
                            <Activity className="w-4 h-4 text-[#0091EA]" />
                            <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                              Treatment Regimen &amp; Progression
                            </span>
                          </div>
                          <span className="text-xs font-extrabold text-[#0091EA] bg-sky-50 px-2.5 py-1 rounded-full border border-sky-200">
                            {progressPct}% Complete
                          </span>
                        </div>

                        {/* Timeline 4-column row */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">PRESCRIPTION DATE</span>
                            <span className="font-bold text-slate-800 block mt-0.5">{prescriptionDate}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">START DATE</span>
                            <span className="font-bold text-slate-800 block mt-0.5">{startDate}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">EXPECTED COMPLETION</span>
                            <span className="font-bold text-slate-800 block mt-0.5">{endDate}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">NEXT SCHEDULED DOSE</span>
                            <span className="font-bold text-indigo-600 block mt-0.5">{nextScheduledDose}</span>
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="space-y-1">
                          <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden shadow-inner">
                            <div
                              className="bg-gradient-to-r from-[#0091EA] to-emerald-500 h-full rounded-full transition-all duration-500"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>

                        {/* 4 Quantitative Metric Badges */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs text-center">
                          <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-2xs">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">TAKEN</span>
                            <span className="font-black text-[#0091EA] text-sm mt-0.5 block">
                              {dosesTaken} / {totalDoses} <span className="text-[10px] font-normal text-slate-500">Units</span>
                            </span>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-2xs">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">REMAINING</span>
                            <span className="font-black text-rose-600 text-sm mt-0.5 block">
                              {remainingDoses} <span className="text-[10px] font-normal text-slate-500">Units</span>
                            </span>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-2xs">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">REMAINING DAYS</span>
                            <span className="font-black text-emerald-700 text-sm mt-0.5 block">
                              {remainingDays} <span className="text-[10px] font-normal text-slate-500">Days</span>
                            </span>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-2xs">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">DOSES LOGGED</span>
                            <span className="font-black text-purple-700 text-sm mt-0.5 block">
                              {history.length} <span className="text-[10px] font-normal text-slate-500">Visits</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Workflow Action Notice or Record Dose Form */}
                      {!isPaid ? (
                        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-1.5">
                          <div className="font-black text-sm flex items-center gap-1.5">
                            <Lock className="w-4 h-4 text-amber-700" />
                            <span>MEDICATION CANNOT START — PAYMENT PENDING</span>
                          </div>
                          <p className="font-medium leading-relaxed text-amber-800">
                            Under hospital policy, medication treatment cannot start until Payment Status is settled as Paid. Please collect the medication fee directly in Pharmacy Billing.
                          </p>
                        </div>
                      ) : isCompleted ? (
                        <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-200 flex items-center justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                            <div>
                              <span className="text-xs font-black text-emerald-800 block">Medication Regimen Completed (Read Only)</span>
                              <span className="text-[11px] text-emerald-700">All prescribed doses have been taken. Record is permanently archived in Patient Medical Record.</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handlePrintPatientPrescription(selectedTrackingRx)}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-xs cursor-pointer flex items-center gap-1.5 shrink-0"
                          >
                            <Printer className="w-4 h-4" />
                            <span>Print Prescription</span>
                          </button>
                        </div>
                      ) : dosesTaken === 0 && !selectedTrackingRx.start_date ? (
                        <div className="bg-sky-50 p-4 rounded-2xl border border-sky-200">
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="flex items-center gap-2">
                              <Clock className="w-5 h-5 text-[#0091EA] shrink-0" />
                              <div>
                                <span className="text-xs font-black text-[#0091EA] block">Status: Waiting to Start</span>
                                <span className="text-[11px] text-slate-600">Activate medication tracking to record start date and calculate expected completion date.</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={trackingProcessing}
                              onClick={() => handleStartMedication(selectedTrackingRx)}
                              className="px-4 py-2 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-black text-xs shadow-sm cursor-pointer transition-all flex items-center gap-1.5 shrink-0"
                            >
                              <Check className="w-4 h-4" />
                              <span>{trackingProcessing ? 'Starting...' : 'Start Medication'}</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <form onSubmit={handleRecordDose} className="bg-slate-50/80 p-4 sm:p-5 rounded-2xl border border-slate-200/80 space-y-3.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <Pill className="w-4 h-4 text-[#0091EA]" />
                              <span className="text-xs font-black text-slate-900 uppercase tracking-wider">RECORD DOSE (ON MEDICATION)</span>
                            </div>
                            <span className="text-[11px] font-bold text-[#0091EA] bg-sky-50 px-2.5 py-0.5 rounded-md border border-sky-200">
                              Visit #{history.length + 1}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div>
                              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">SELECT BATCH (FEFO)</label>
                              <select
                                value={trackingBatchId}
                                onChange={(e) => setTrackingBatchId(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-bold text-slate-800 text-xs focus:ring-2 focus:ring-[#0091EA] focus:outline-none"
                              >
                                <option value="">-- Auto Select (FEFO Expiry Order) --</option>
                                {(() => {
                                  const cleanMed = (selectedTrackingRx.medication || '')
                                    .replace(/\([^)]*\)/g, '')
                                    .replace(/\[[^\]]*\]/g, '')
                                    .replace(/\d+\s*(mg|g|ml|mcg|iu|%)\b/gi, '')
                                    .trim()
                                    .toLowerCase()
                                  const firstWord = cleanMed.split(/\s+/)[0] || (selectedTrackingRx.medication || '').toLowerCase()

                                  const matchingBatches = batches.filter(b => {
                                    const bName = (b.medicine_name || '').toLowerCase()
                                    return bName.includes(cleanMed) || 
                                           bName.includes(firstWord) ||
                                           (selectedTrackingRx.medication || '').toLowerCase().includes(bName)
                                  }).sort((a, b) => {
                                    if ((a.quantity > 0) !== (b.quantity > 0)) {
                                      return a.quantity > 0 ? -1 : 1
                                    }
                                    return (a.expiry_date || '').localeCompare(b.expiry_date || '')
                                  })

                                  return matchingBatches.map(b => (
                                    <option 
                                      key={b.id} 
                                      value={b.batch_id || String(b.id)}
                                      disabled={b.quantity <= 0}
                                      className={b.quantity <= 0 ? 'text-slate-400 bg-slate-100' : 'text-slate-800 font-bold'}
                                    >
                                      {b.batch_number} (Exp: {b.expiry_date} • Stock: {b.quantity} {b.quantity <= 0 ? '- OUT OF STOCK' : 'units'})
                                    </option>
                                  ))
                                })()}
                              </select>
                            </div>

                            <div>
                              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">QUANTITY DISPENSED / TAKEN</label>
                              <input
                                type="number"
                                inputMode="numeric"
                                min="1"
                                max={remainingDoses}
                                value={trackingDoseQty}
                                onKeyDown={blockNonIntegerKeyDown}
                                onChange={(e) => setTrackingDoseQty(Math.min(remainingDoses, Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, remainingDoses), 10) || 1)))}
                                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-black text-slate-800 text-xs focus:ring-2 focus:ring-[#0091EA] focus:outline-none"
                                placeholder="Enter dose quantity"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">STAFF MEMBER &amp; VISIT NOTES</label>
                            <input
                              type="text"
                              value={trackingNotes}
                              onChange={(e) => setTrackingNotes(e.target.value)}
                              placeholder="e.g. Patient took morning dose; reported good tolerance"
                              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 font-medium focus:ring-2 focus:ring-[#0091EA] focus:outline-none"
                            />
                          </div>

                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="submit"
                              disabled={trackingProcessing}
                              className="flex-1 py-2 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-black text-xs shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
                            >
                              <Pill className="w-4 h-4" />
                              <span>{trackingProcessing ? 'Recording...' : `Record Dose (${trackingDoseQty} units)`}</span>
                            </button>

                            {remainingDoses <= trackingDoseQty && (
                              <button
                                type="button"
                                disabled={trackingProcessing}
                                onClick={() => handleCompleteMedication(selectedTrackingRx)}
                                className="py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-xs cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Complete Medication</span>
                              </button>
                            )}
                          </div>
                        </form>
                      )}

                      {/* Dose Administration & Visit History Log Table */}
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center gap-1.5 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                          <History className="w-3.5 h-3.5 text-slate-500" />
                          <span>Dose Administration &amp; Visit History Log</span>
                        </div>
                        <div className="bg-slate-50 rounded-2xl border border-slate-200/80 overflow-hidden max-h-48 overflow-y-auto">
                          <table className="w-full text-left text-xs text-slate-700 border-collapse">
                            <thead className="bg-slate-100 text-[10px] uppercase tracking-wider font-extrabold text-slate-500 border-b border-slate-200 sticky top-0">
                              <tr>
                                <th className="py-2 px-3">Visit #</th>
                                <th className="py-2 px-3">Date &amp; Time</th>
                                <th className="py-2 px-3 hidden md:table-cell">Pharmacist</th>
                                <th className="py-2 px-3 hidden md:table-cell">Qty Dispensed</th>
                                <th className="py-2 px-3 hidden md:table-cell">Paid Today</th>
                                <th className="py-2 px-3 hidden md:table-cell">Remaining Qty</th>
                                <th className="py-2 px-3 hidden md:table-cell">Remaining Bal</th>
                                <th className="py-2 px-3 text-right">Notes</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/60 font-medium">
                              {Array.isArray(selectedTrackingRx.dispensing_history) && selectedTrackingRx.dispensing_history.length > 0 ? (
                                selectedTrackingRx.dispensing_history.map((v: any, idx: number) => {
                                  const historyUpToRow = selectedTrackingRx.dispensing_history.slice(0, idx + 1)
                                  const cumDispensed = historyUpToRow.reduce((sum: number, it: any) => sum + (Number(it.quantity) || 0), 0)
                                  const rowRemainingQty = v.remaining_quantity !== undefined ? v.remaining_quantity : Math.max(0, totalDoses - cumDispensed)
                                  const rowRemainingBal = v.remaining_balance !== undefined ? Number(v.remaining_balance) : (isFullyPaid ? 0 : Math.max(0, trackingRemaining))
                                  const rowPaidToday = Number(v.payment_amount || v.paid_today || 0)

                                  return (
                                    <tr key={idx} className="hover:bg-slate-100/60 transition-colors">
                                      <td className="py-2 px-3 font-bold text-[#0091EA]">Visit #{v.visit || idx + 1}</td>
                                      <td className="py-2 px-3 text-slate-600">{new Date(v.date).toLocaleString()}</td>
                                      <td className="py-2 px-3 text-slate-700 font-semibold hidden md:table-cell">{v.pharmacist}</td>
                                      <td className="py-2 px-3 font-black text-emerald-700 hidden md:table-cell">+{v.quantity} units</td>
                                      <td className="py-2 px-3 font-mono font-bold text-slate-900 hidden md:table-cell">${rowPaidToday.toFixed(2)}</td>
                                      <td className="py-2 px-3 font-mono text-rose-600 font-bold hidden md:table-cell">{rowRemainingQty} units</td>
                                      <td className="py-2 px-3 font-mono text-rose-600 font-bold hidden md:table-cell">${rowRemainingBal.toFixed(2)}</td>
                                      <td className="py-2 px-3 text-slate-500 truncate max-w-xs text-right">{v.notes || '-'}</td>
                                    </tr>
                                  )
                                })
                              ) : (
                                <tr>
                                  <td colSpan={8} className="py-3 px-3 text-center text-slate-400">
                                    No dose records logged yet. Ready to start tracking.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )
                })()}
              </div>

              {/* Fixed Unified Footer */}
              <div className="shrink-0 px-5 sm:px-7 py-3.5 border-t border-slate-100 bg-white flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedTrackingRx(null)}
                  className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
                >
                  Close View
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintPatientPrescription(selectedTrackingRx)}
                  className="px-5 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-black text-xs shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Prescription</span>
                </button>
              </div>
            </div>
          </div>
        )
      })()}


      {/* ================= MODAL: DISPENSE PRESCRIPTION (6-POINT CLINICAL VERIFICATION) ================= */}
      {selectedPrescription && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl border border-slate-100 space-y-5 my-8">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#0091EA] bg-sky-50 px-2.5 py-0.5 rounded font-mono">
                  {selectedPrescription.prescription_id || `RX-${selectedPrescription.id}`}
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1">Dispensing & Clinical Check</h3>
              </div>
              <button
                onClick={() => setSelectedPrescription(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Patient & Doctor Card */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">PATIENT DETAILS</span>
                <span className="font-extrabold text-slate-900 mt-0.5 block">{selectedPrescription.patient_name}</span>
                <span className="text-[10px] font-mono text-slate-500">{selectedPrescription.patient_id}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">PRESCRIBING DOCTOR</span>
                <span className="font-extrabold text-slate-900 mt-0.5 block">{selectedPrescription.doctor_name}</span>
                <span className="text-[10px] text-slate-500">{selectedPrescription.created_at ? new Date(selectedPrescription.created_at).toLocaleDateString() : 'Today'}</span>
              </div>
            </div>

            {/* Prescribed Regimen */}
            <div className="bg-sky-50/50 p-4 rounded-2xl border border-sky-100 text-xs space-y-2">
              <span className="text-[10px] font-bold text-[#0091EA] uppercase tracking-wider block">PRESCRIBED REGIMEN</span>
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-slate-900">
                  {selectedPrescription.medication}
                </span>
                <span className="text-xs font-black text-[#0080FF] bg-white px-2.5 py-1 rounded-lg border border-sky-200">
                  Qty: {selectedPrescription.quantity || 1}
                </span>
              </div>
              <p className="text-slate-700">
                <span className="font-bold">Dosage:</span> {selectedPrescription.dosage} • {selectedPrescription.frequency || 'Regular'} • Duration: {selectedPrescription.duration}
              </p>
              {selectedPrescription.instructions && (
                <p className="text-[11px] text-slate-600 bg-white p-2.5 rounded-xl border border-slate-100">
                  <span className="font-bold">Instructions:</span> {selectedPrescription.instructions}
                </p>
              )}
            </div>

            {/* Payment & Verification Card */}
            <div className={`p-4 rounded-2xl border text-xs space-y-2 ${
              ((selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped || selectedPrescription.reception_verified)
                ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                : 'bg-amber-50/70 border-amber-200 text-amber-950'
            }`}>
              <div className="flex items-center justify-between font-bold text-[11px]">
                <span className="uppercase tracking-wider">PAYMENT STATUS &amp; DISPENSING CLEARANCE</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                  ((selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped || selectedPrescription.reception_verified) ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
                }`}>
                  {((selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped || selectedPrescription.reception_verified) ? 'PAID' : 'PENDING PAYMENT'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                <div>Payment Status: <span className="font-bold">{((selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped || selectedPrescription.reception_verified) ? 'PAID' : 'PENDING PAYMENT'}</span></div>
                <div>Authorized Staff: <span className="font-bold">{selectedPrescription.reception_staff || 'Pharmacy Cashier'}</span></div>
                <div>Formulary Check: <span className="font-bold">PASSED</span></div>
                <div>Dispensary Clearance: <span className="font-bold">{((selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped || selectedPrescription.reception_verified) ? 'APPROVED' : 'AWAITING PAYMENT'}</span></div>
              </div>
            </div>

            {/* 6-Point Verification Checklist */}
            <div className="space-y-2 border-t border-slate-100 pt-3 text-xs">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                6-POINT CLINICAL VERIFICATION CHECKLIST
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-2 text-emerald-700 font-bold">
                  <span>✓</span> <span>Patient Verified</span>
                </div>
                <div className="flex items-center gap-2 text-emerald-700 font-bold">
                  <span>✓</span> <span>Doctor Prescription Verified</span>
                </div>
                <div className={`flex items-center gap-2 font-bold ${
                  ((selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped || selectedPrescription.reception_verified) ? 'text-emerald-700' : 'text-amber-600'
                }`}>
                  <span>{((selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped || selectedPrescription.reception_verified) ? '✓' : ''}</span>
                  <span>Payment Verified</span>
                </div>
                <div className={`flex items-center gap-2 font-bold ${
                  ((selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped || selectedPrescription.reception_verified) ? 'text-emerald-700' : 'text-amber-600'
                }`}>
                  <span>{((selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped || selectedPrescription.reception_verified) ? '✓' : ''}</span>
                  <span>Dispensary Clearance</span>
                </div>
                <div className={`flex items-center gap-2 font-bold ${
                  availableFEFOBatches.length > 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}>
                  <span>{availableFEFOBatches.length > 0 ? '✓' : '✕'}</span>
                  <span>Medicine Available</span>
                </div>
                <div className={`flex items-center gap-2 font-bold ${
                  availableFEFOBatches.some(b => b.expiry_date > todayStr) ? 'text-emerald-700' : 'text-rose-600'
                }`}>
                  <span>{availableFEFOBatches.some(b => b.expiry_date > todayStr) ? '✓' : '✕'}</span>
                  <span>Medicine Not Expired</span>
                </div>
              </div>
            </div>

            {/* INVALID / BLOCKED BANNER */}
            {!((selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped) && (
              <div className="p-4 rounded-2xl bg-amber-100 border border-amber-300 text-amber-900 text-xs space-y-1">
                <div className="font-black text-sm flex items-center gap-1.5">
                  <Ban className="w-4 h-4" /> <span>DISPENSING BLOCKED — PAYMENT PENDING / UNPAID</span>
                </div>
                <p className="font-semibold leading-relaxed">
                  This medication order has not been paid yet. Please collect the medication payment directly in Pharmacy Billing (Collect Payment) before dispensing.
                </p>
              </div>
            )}

            {selectedPrescription.status === 'DISPENSED' && (
              <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs space-y-1">
                <div className="font-black text-sm flex items-center gap-1.5">
                  <span>✓</span> <span>ALREADY DISPENSED</span>
                </div>
                <p className="font-semibold">
                  Dispensed by: <span className="font-bold">{selectedPrescription.dispensed_by || 'Staff Pharmacist'}</span> on {selectedPrescription.dispensed_at ? new Date(selectedPrescription.dispensed_at).toLocaleString() : 'Recent'} (Batch: {selectedPrescription.batch_number || 'Standard'}).
                </p>
              </div>
            )}

            {/* DISPENSE FORM (Only if Payment Approved / Stamped and not already dispensed) */}
            {((selectedPrescription.payment_status || '').toUpperCase() === 'PAID' || selectedPrescription.reception_stamped) && selectedPrescription.status !== 'DISPENSED' && (
              <form onSubmit={handleDispenseSubmit} className="space-y-4 text-xs pt-2 border-t border-slate-100">
                
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                      SELECT BATCH (FEFO AUTO-SORTED) *
                    </label>
                    <select
                      value={dispenseSelectedBatch}
                      onChange={(e) => setDispenseSelectedBatch(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                    >
                      {availableFEFOBatches.map(b => (
                        <option key={b.batch_id} value={b.batch_id}>
                          {b.batch_number} (Exp: {b.expiry_date}, Stock: {b.quantity})
                        </option>
                      ))}
                      {availableFEFOBatches.length === 0 && (
                        <option value="">No active batches found</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                      QUANTITY TO DISPENSE *
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      required
                      value={dispenseQty}
                      onKeyDown={blockNonIntegerKeyDown}
                      onChange={(e) => setDispenseQty(Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, 10000), 10) || 1))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    PHARMACIST SIGNATURE / DISPENSING NOTES
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Verified contraindications, patient briefed on dosage"
                    value={dispenseNotes}
                    onChange={(e) => setDispenseNotes(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedPrescription(null)}
                    className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={dispensingInProgress}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-md shadow-emerald-600/25 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    <span>✓</span>
                    <span>{dispensingInProgress ? 'Recording Dispensation...' : 'Apply Official Stamp & Dispense'}</span>
                  </button>
                </div>

              </form>
            )}


          </div>
        </div>
      )}

      {/* ================= MODAL: REGISTER NEW PHARMACY CUSTOMER ================= */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-100 space-y-4 my-8 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <UserRound className="w-4 h-4" />
                <span>Register New Customer</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCustomerModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateCustomerSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  FULL NAME *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ahmed Ali Warsame"
                  value={customerForm.full_name}
                  onKeyDown={blockNumberKeyDown}
                  onChange={(e) => setCustomerForm({ ...customerForm, full_name: sanitizeNameInput(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    PHONE NUMBER
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="e.g. +252 61 555 1234"
                    value={customerForm.phone}
                    onKeyDown={blockLetterKeyDown}
                    onChange={(e) => setCustomerForm({ ...customerForm, phone: sanitizePhoneInput(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    GENDER
                  </label>
                  <select
                    value={customerForm.gender}
                    onChange={(e) => setCustomerForm({ ...customerForm, gender: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  ADDRESS / LOCATION
                </label>
                <input
                  type="text"
                  placeholder="e.g. Hodan, Mogadishu"
                  value={customerForm.address}
                  onChange={(e) => setCustomerForm({ ...customerForm, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  OPTIONAL NOTES
                </label>
                <input
                  type="text"
                  placeholder="e.g. Regular monthly diabetic prescription customer"
                  value={customerForm.notes}
                  onChange={(e) => setCustomerForm({ ...customerForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCustomerModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-black shadow-md shadow-[#0091EA]/25 cursor-pointer"
                >
                  Save & Register Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: VIEW ADMIN PURCHASE ORDER MEDICINES & QUANTITIES ================= */}
      {viewingAdminPOManifest && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-5 bg-gradient-to-r from-sky-900 to-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-sky-300">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                    <span>Medicines & Quantities Manifest</span>
                  </h3>
                  <p className="text-xs text-sky-200">
                    PO: <strong className="text-white font-mono">{viewingAdminPOManifest.po_number}</strong> • Supplier: <strong className="text-white">{viewingAdminPOManifest.supplier_name}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingAdminPOManifest(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-sm font-bold cursor-pointer transition-all"
              >✕</button>
            </div>

            {/* Quick Details Banner */}
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-4 text-slate-600">
                <div><span className="font-bold text-slate-400 uppercase text-[10px] block">Order Date</span> <span className="font-bold text-slate-800">{fmtD(viewingAdminPOManifest.order_date)}</span></div>
                <div><span className="font-bold text-slate-400 uppercase text-[10px] block">Expected Delivery</span> <span className="font-bold text-slate-800">{fmtD(viewingAdminPOManifest.expected_delivery)}</span></div>
                <div><span className="font-bold text-slate-400 uppercase text-[10px] block">Payment Terms</span> <span className="font-bold text-slate-800">{viewingAdminPOManifest.payment_method || 'Credit'}</span></div>
              </div>
              <div className="flex items-center gap-2">
                {(() => {
                  const pay = getPOPaymentCondition(viewingAdminPOManifest)
                  return (
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                      pay === 'Paid'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : pay === 'Partial Paid'
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : 'bg-rose-100 text-rose-800 border border-rose-200'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${pay === 'Paid' ? 'bg-emerald-500' : pay === 'Partial Paid' ? 'bg-amber-500' : 'bg-rose-500'}`}></span>
                      {pay}
                    </span>
                  )
                })()}
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                  viewingAdminPOManifest.status === 'Received' || viewingAdminPOManifest.status === 'Completed'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                }`}>
                  {viewingAdminPOManifest.status === 'Received' || viewingAdminPOManifest.status === 'Completed' ? 'Received' : 'Pending'}
                </span>
              </div>
            </div>

            {/* Body: Items Table */}
            <div className="p-6 overflow-y-auto flex-1 space-y-3">
              <div className="rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-10">#</th>
                      <th className="py-2.5 px-3">Medicine / Supply Name</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3 text-center">Qty Ordered</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(viewingAdminPOManifest.items || []).map((item: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">{item.item_name || item.name}</td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                            {item.category || 'Medicines'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 font-black text-xs border border-sky-200">
                            {item.quantity_ordered ?? item.quantity ?? 1}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {(!viewingAdminPOManifest.items || viewingAdminPOManifest.items.length === 0) && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400 text-xs font-medium">
                          No line items found for this purchase order.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {viewingAdminPOManifest.items && viewingAdminPOManifest.items.length > 0 && (
                    <tfoot className="bg-slate-50 font-extrabold border-t-2 border-slate-200 text-slate-800">
                      <tr>
                        <td colSpan={3} className="py-2.5 px-4 text-right text-xs">Total Units Ordered:</td>
                        <td className="py-2.5 px-3 text-center font-black text-sky-700 text-sm">
                          {(viewingAdminPOManifest.items || []).reduce((s: number, i: any) => s + (Number(i.quantity_ordered ?? i.quantity) || 1), 0)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* Footer with 3 Action Buttons: Print, Export Excel, Export PDF + Close */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="text-[11px] text-slate-500 font-medium">
                {(viewingAdminPOManifest.items || []).length} unique medicine(s) in this order
              </div>
              <div className="flex items-center gap-2">
                {/* 1. Print Button */}
                <button
                  type="button"
                  onClick={() => handlePrintPharmacyPOItems(viewingAdminPOManifest)}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Print manifest directly"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>Print</span>
                </button>

                {/* 2. Export as Excel */}
                <button
                  type="button"
                  onClick={() => handleExportPharmacyPOItemsExcel(viewingAdminPOManifest)}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Export manifest as Excel spreadsheet"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export Excel</span>
                </button>

                {/* 3. Export as PDF */}
                <button
                  type="button"
                  onClick={() => handlePrintPharmacyPOItems(viewingAdminPOManifest)}
                  className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Export manifest as PDF"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewingAdminPOManifest(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: VIEW MEDICINES & RECEIVE MANIFEST ================= */}
      {viewingPharmacyPOItems && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[88vh] animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-sky-600 to-sky-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center text-lg shadow-inner">
                  
                </div>
                <div>
                  <h3 className="text-base font-black text-white">Purchase Order Items</h3>
                  <p className="text-xs text-sky-200">
                    PO: <strong className="text-white font-mono">{viewingPharmacyPOItems.po_number || viewingPharmacyPOItems.invoice_no}</strong> • Supplier: <strong className="text-white">{viewingPharmacyPOItems.supplier_name || viewingPharmacyPOItems.supplier}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingPharmacyPOItems(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-sm font-bold cursor-pointer transition-all"
              >✕</button>
            </div>

            {/* Quick Details Banner */}
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-4 text-slate-600">
                <div><span className="font-bold text-slate-400 uppercase text-[10px] block">Order Date</span> <span className="font-bold text-slate-800">{fmtD(viewingPharmacyPOItems.order_date || viewingPharmacyPOItems.date)}</span></div>
                {viewingPharmacyPOItems.expected_delivery && (
                  <div><span className="font-bold text-slate-400 uppercase text-[10px] block">Expected Delivery</span> <span className="font-bold text-slate-800">{fmtD(viewingPharmacyPOItems.expected_delivery)}</span></div>
                )}
                <div><span className="font-bold text-slate-400 uppercase text-[10px] block">Items Count</span> <span className="font-bold text-slate-800">{(viewingPharmacyPOItems.items || []).length} medicines</span></div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                  viewingPharmacyPOItems.status === 'Received' || viewingPharmacyPOItems.status === 'Completed'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : viewingPharmacyPOItems.status === 'Partially Received'
                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                    : 'bg-orange-100 text-orange-800 border border-orange-200'
                }`}>
                  {viewingPharmacyPOItems.status === 'Received' || viewingPharmacyPOItems.status === 'Completed' ? 'Received' : viewingPharmacyPOItems.status === 'Partially Received' ? 'Partially Received' : 'Pending Confirmation'}
                </span>
              </div>
            </div>

            {/* Body: Medicines List */}
            {/* Body: Medicines List Table with Checkbox at the Last Column */}
            <div className="p-6 overflow-y-auto flex-1">
              {(!viewingPharmacyPOItems.items || viewingPharmacyPOItems.items.length === 0) ? (
                <div className="py-12 text-center text-slate-400 text-xs font-medium">
                  No line items found for this purchase order.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-700 border-collapse">
                      <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10.5px] border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 w-12 text-center">#</th>
                          <th className="py-3 px-4">Medicine Name</th>
                          <th className="py-3 px-4 text-center">Quantity</th>
                          <th className="py-3 px-4 text-right">Purchase Cost</th>
                          <th className="py-3 px-4 text-right">Selling Price</th>
                          <th className="py-3 px-4 text-center w-24">Mark</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {(viewingPharmacyPOItems.items || []).map((item: any, idx: number) => {
                          const poKey = viewingPharmacyPOItems.id || viewingPharmacyPOItems.po_number || 'po'
                          const itemKey = `${poKey}_${item.id ?? idx}`
                          const isChecked = Boolean(selectedPOItemIds[itemKey])
                          const reqQty = item.quantity_ordered ?? item.quantity ?? 1
                          const unitCost = Number(item.unit_price) || 0
                          const sellPrice = Number(item.selling_price) || (unitCost > 0 ? Number((unitCost * 1.3).toFixed(2)) : 0)
                          const displayUnit = (item.unit || '').replace(/boxes/gi, '').trim()

                          return (
                            <tr
                              key={itemKey}
                              className={`transition-colors ${
                                isChecked
                                  ? 'bg-emerald-50/70 font-semibold'
                                  : 'hover:bg-slate-50/80'
                              }`}
                            >
                              <td className="py-3.5 px-4 text-center text-slate-400 font-mono text-[11px]">
                                {idx + 1}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className={`font-extrabold text-sm ${isChecked ? 'text-emerald-900' : 'text-slate-900'}`}>
                                  {item.item_name}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  {displayUnit && (
                                    <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                      {displayUnit}
                                    </span>
                                  )}
                                  {isChecked && (
                                    <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                      ✓ Checked
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-center">
                                <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-extrabold text-xs">
                                  {reqQty}{displayUnit ? ` ${displayUnit}` : ''}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-800">
                                ${unitCost.toFixed(2)}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700">
                                ${sellPrice.toFixed(2)}
                              </td>
                              {/* Checkbox at LAST column */}
                              <td className="py-3.5 px-4 text-center">
                                <label className="inline-flex items-center justify-center cursor-pointer p-1" htmlFor={`po-item-chk-${itemKey}`}>
                                  <input
                                    type="checkbox"
                                    id={`po-item-chk-${itemKey}`}
                                    checked={isChecked}
                                    onChange={() => togglePOItemCheck(itemKey)}
                                    className="w-5 h-5 rounded-md text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer transition-all"
                                    title="Mark item as checked"
                                  />
                                </label>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Footer: Toggle Mark All, Item Counts, Print, Excel & Close */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => toggleMarkAllInPO(viewingPharmacyPOItems)}
                  className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                >
                  {(() => {
                    const poKey = viewingPharmacyPOItems.id || viewingPharmacyPOItems.po_number || 'po'
                    const items = viewingPharmacyPOItems.items || []
                    const anyUnchecked = items.some((it: any, idx: number) => !selectedPOItemIds[`${poKey}_${it.id ?? idx}`])
                    return anyUnchecked ? 'Mark All' : 'Unmark All'
                  })()}
                </button>
                <span className="text-[11px] text-slate-500 font-medium">
                  {(() => {
                    const poKey = viewingPharmacyPOItems.id || viewingPharmacyPOItems.po_number || 'po'
                    const items = viewingPharmacyPOItems.items || []
                    const markedCount = items.filter((it: any, idx: number) => Boolean(selectedPOItemIds[`${poKey}_${it.id ?? idx}`])).length
                    return (
                      <>
                        {items.length} medicine(s) in this order
                        {markedCount > 0 && (
                          <span className="ml-1.5 text-emerald-700 font-bold">
                            ({markedCount} marked)
                          </span>
                        )}
                      </>
                    )
                  })()}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintPharmacyPOItems(viewingPharmacyPOItems)}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Print manifest directly"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>Print</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportPharmacyPOItemsExcel(viewingPharmacyPOItems)}
                  className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Export manifest as Excel spreadsheet"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Excel</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewingPharmacyPOItems(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: RECEIVE ADMIN PURCHASE ORDER ================= */}
      {showReceivePOModal && activeReceivePO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 max-w-2xl w-full shadow-2xl border border-slate-100 space-y-5 my-8">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center"><CheckCircle2 className="w-4 h-4" /></span>
                  Confirm Goods Received
                </h3>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  PO: <span className="font-mono font-bold text-blue-700">{activeReceivePO.po_number}</span> · Supplier: <span className="font-bold text-slate-700">{activeReceivePO.supplier_name}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setShowReceivePOModal(false); setActiveReceivePO(null) }}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-xs font-bold cursor-pointer"
              >✕</button>
            </div>

            {/* Items Table */}
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Item</th>
                    <th className="py-2.5 px-3 text-center">Ordered</th>
                    <th className="py-2.5 px-3 text-center">Received ✓</th>
                    <th className="py-2.5 px-3 text-center">Damaged ✗</th>
                    <th className="py-2.5 px-3 text-center hidden sm:table-cell">Batch #</th>
                    <th className="py-2.5 px-3 text-center hidden sm:table-cell">Expiry</th>
                    <th className="py-2.5 px-3 text-right">🔒 Admin Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receiveItems.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3 font-bold text-slate-800">{item.item_name}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-600">{item.quantity_ordered}</td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={item.quantity_ordered}
                          value={item.quantity_received}
                          onKeyDown={blockNonIntegerKeyDown}
                          onChange={e => {
                            const updated = [...receiveItems]
                            updated[idx].quantity_received = Math.max(0, parseInt(sanitizeIntegerInput(e.target.value, item.quantity_ordered, true), 10) || 0)
                            setReceiveItems(updated)
                          }}
                          className="w-16 px-2 py-1 border border-emerald-300 rounded-lg text-center font-mono font-bold text-emerald-700 bg-emerald-50 focus:ring-2 focus:ring-emerald-400 focus:outline-none text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={item.quantity_damaged}
                          onKeyDown={blockNonIntegerKeyDown}
                          onChange={e => {
                            const updated = [...receiveItems]
                            updated[idx].quantity_damaged = Math.max(0, parseInt(sanitizeIntegerInput(e.target.value, undefined, true), 10) || 0)
                            setReceiveItems(updated)
                          }}
                          className="w-16 px-2 py-1 border border-rose-300 rounded-lg text-center font-mono font-bold text-rose-700 bg-rose-50 focus:ring-2 focus:ring-rose-400 focus:outline-none text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center hidden sm:table-cell">
                        <input
                          type="text"
                          placeholder="BAT-001"
                          value={item.batch_number}
                          onChange={e => {
                            const updated = [...receiveItems]
                            updated[idx].batch_number = e.target.value
                            setReceiveItems(updated)
                          }}
                          className="w-24 px-2 py-1 border border-slate-200 rounded-lg text-center font-mono text-slate-700 bg-white focus:ring-2 focus:ring-blue-400 focus:outline-none text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center hidden sm:table-cell">
                        <input
                          type="date"
                          min={tomorrowStr}
                          value={item.expiry_date}
                          onChange={e => {
                            const updated = [...receiveItems]
                            updated[idx].expiry_date = e.target.value
                            setReceiveItems(updated)
                          }}
                          className="w-28 px-2 py-1 border border-slate-200 rounded-lg text-center text-slate-700 bg-white focus:ring-2 focus:ring-blue-400 focus:outline-none text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono font-black text-emerald-700 text-[11px]" title="Locked by Hospital Administration">
                          🔒 ${Number(item.selling_price || 0).toFixed(2)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Info note */}
            <div className="flex items-start gap-2 p-3 rounded-xl bg-blue-50 border border-blue-100">
              <Info className="w-4 h-4 text-blue-500 mt-0.5" />
              <p className="text-[11px] text-blue-700 font-medium leading-relaxed">
                Confirming receipt adds the verified physical quantity &amp; batch directly into Pharmacy Inventory using the <strong>Admin-Locked Selling Price</strong>. Pharmacists cannot modify hospital retail prices.
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => { setShowReceivePOModal(false); setActiveReceivePO(null) }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReceivePO}
                disabled={receivingSubmitting}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-xs shadow-md cursor-pointer flex items-center gap-2 transition-all"
              >
                {receivingSubmitting ? (
                  <><span className="animate-spin">⟳</span> Processing...</>
                ) : (
                  <><CheckCircle2 className="w-4 h-4" /> Confirm Receipt</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: RECORD SUPPLIER PURCHASE ================= */}
      {showAddPurchaseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-100 space-y-4 my-8 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Package className="w-4 h-4" />
                <span>Record Medicine Purchase from Supplier</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddPurchaseModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreatePurchaseSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    SUPPLIER *
                  </label>
                  <select
                    value={purchaseForm.supplier}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, supplier: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  >
                    <option value="">-- Choose Supplier --</option>
                    {suppliers.map(s => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))}
                    <option value="Direct Import Corp">Direct Import Corp</option>
                    <option value="Apex Pharmaceuticals">Apex Pharmaceuticals</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    INVOICE NUMBER
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. INV-SUP-9001"
                    value={purchaseForm.invoice_no}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, invoice_no: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  MEDICINE *
                </label>
                <select
                  value={purchaseForm.medicine_name}
                  onChange={(e) => {
                    const name = e.target.value
                    const match = medicines.find(m => m.name === name)
                    setPurchaseForm({
                      ...purchaseForm,
                      medicine_name: name,
                      medicine_id: match ? String(match.id) : '',
                      cost_price: match?.purchase_price || 0.10,
                      selling_price: match?.selling_price || 0.20
                    })
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                >
                  <option value="">-- Select Existing Medicine or Enter Name --</option>
                  {medicines.map(m => (
                    <option key={m.id} value={m.name}>{m.name} ({m.strength})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    QUANTITY *
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    required
                    value={purchaseForm.quantity}
                    onKeyDown={blockNonIntegerKeyDown}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, quantity: Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, 1000000), 10) || 1) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-amber-800 uppercase tracking-wider mb-1">
                    COST PRICE ($) {!canEditMedicinePrices && '🔒'}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    readOnly={!canEditMedicinePrices}
                    disabled={!canEditMedicinePrices}
                    value={purchaseForm.cost_price}
                    onKeyDown={blockNonDecimalKeyDown}
                    onChange={(e) => canEditMedicinePrices && setPurchaseForm({ ...purchaseForm, cost_price: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                    className={`w-full px-3 py-2 rounded-xl border border-amber-200 font-bold text-slate-900 focus:outline-none ${!canEditMedicinePrices ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-slate-50 focus:ring-2 focus:ring-amber-500'}`}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-emerald-800 uppercase tracking-wider mb-1">
                    SELLING PRICE ($) {!canEditMedicinePrices && '🔒 Admin-Only'}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    readOnly={!canEditMedicinePrices}
                    disabled={!canEditMedicinePrices}
                    value={purchaseForm.selling_price}
                    onKeyDown={blockNonDecimalKeyDown}
                    onChange={(e) => canEditMedicinePrices && setPurchaseForm({ ...purchaseForm, selling_price: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                    className={`w-full px-3 py-2 rounded-xl border border-emerald-200 font-black text-slate-900 focus:outline-none ${!canEditMedicinePrices ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-slate-50 focus:ring-2 focus:ring-emerald-500'}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    BATCH NUMBER
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. LOT-2028-X"
                    value={purchaseForm.batch_number}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, batch_number: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    EXPIRY DATE
                  </label>
                  <input
                    type="date"
                    required
                    min={tomorrowStr}
                    value={purchaseForm.expiry_date}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, expiry_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddPurchaseModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black shadow-md shadow-amber-600/25 cursor-pointer"
                >
                  Record Purchase & Increase Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: ISSUE CREDIT / DEBT (REGISTERED ONLY) ================= */}
      {showAddDebtModal && (() => {
        // Computed values for the debt form
        const debtTotalAmount = debtMedicineLines.reduce((sum, l) => sum + l.line_total, 0)
        const debtRemaining = Math.max(0, debtTotalAmount - (Number(newDebtForm.initial_deposit) || 0))

        // Filter medicines from inventory
        const filteredMedicines = medicines.filter(med => {
          const stock = Number(med.valid_stock ?? med.quantity ?? 0)
          if (stock <= 0) return false
          const matchesForm = debtMedDosageFilter === 'All' || (med.dosage_form || '').toLowerCase() === debtMedDosageFilter.toLowerCase()
          if (!matchesForm) return false
          if (!debtMedSearch.trim()) return true
          const q = debtMedSearch.toLowerCase()
          return (
            (med.name || '').toLowerCase().includes(q) ||
            (med.generic_name || '').toLowerCase().includes(q) ||
            (med.barcode || '').toLowerCase().includes(q) ||
            (med.medicine_id || '').toLowerCase().includes(q)
          )
        })

        const alreadyAddedIds = new Set(debtMedicineLines.map(l => l.medicine_id))

        // Filter customers for customer selector
        const filteredCustomers = customersList.filter(c => {
          if (!debtCustomerSearch.trim()) return true
          const q = debtCustomerSearch.toLowerCase()
          return (
            (c.full_name || '').toLowerCase().includes(q) ||
            (c.patient_id || '').toLowerCase().includes(q) ||
            (c.phone || '').toLowerCase().includes(q)
          )
        })

        const selectedCustomer = customersList.find(c => c.patient_id === newDebtForm.patient_id)

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-900/70 backdrop-blur-md overflow-hidden animate-fade-in">
            <div className="bg-white rounded-3xl w-[98vw] max-w-4xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1300px] max-h-[92vh] shadow-2xl border border-slate-200/80 flex flex-col overflow-hidden my-auto">
              
              {/* MODAL HEADER (Dark Hero Gradient) */}
              <div className="px-5 py-4 sm:px-8 sm:py-5 border-b border-slate-800 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex items-center justify-between gap-4 shadow-lg shrink-0">
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-rose-500/20 to-amber-500/20 border border-white/15 text-rose-400 flex items-center justify-center text-xl font-bold shadow-inner shrink-0">
                    <CreditCard className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base sm:text-xl font-black text-white tracking-tight">
                        Issue Medicine on Credit / Debt (Deyn)
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-extrabold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        Registered Customers Only
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300 font-medium truncate mt-0.5">
                      Dispense inventory medicines on credit &amp; record automated installment terms
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddDebtModal(false)
                    setDebtCustomerDropdownOpen(false)
                    setDebtCustomerSearch('')
                    setDebtMedDropdownOpen(false)
                  }}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-300 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* MODAL FORM & BODY (Scrollable Body) */}
              <form onSubmit={handleCreateDebtSubmit} className="flex flex-col flex-1 min-h-0">
                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-8 sm:py-6 space-y-5 bg-slate-50/50">
                  
                  {/* TOP ROW: POLICY ALERT & REGISTER NEW CUSTOMER CTA */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch">
                    <div className="lg:col-span-8 p-3.5 sm:p-4 bg-gradient-to-r from-amber-50 via-rose-50/30 to-amber-50/60 border border-amber-200/80 rounded-2xl text-xs font-medium text-amber-950 flex items-start gap-3 shadow-xs">
                      <div className="p-1.5 rounded-xl bg-amber-100 text-amber-700 shrink-0 mt-0.5">
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                      <div className="leading-relaxed">
                        <strong className="font-black text-amber-900">Hospital Pharmacy Policy:</strong> Credit/Debt is strictly granted to registered customers only with verifiable record. Walk-in customers must register first.
                      </div>
                    </div>

                    <div className="lg:col-span-4 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddDebtModal(false)
                          setShowAddCustomerModal(true)
                        }}
                        className="w-full h-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white font-black text-xs sm:text-sm shadow-sm hover:shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" /> Register New Customer
                      </button>
                    </div>
                  </div>

                  {/* CUSTOMER SELECTOR CARD */}
                  <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200/80 shadow-xs space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-2">
                        <User className="w-4 h-4 text-rose-500" />
                        SELECT REGISTERED CUSTOMER <span className="text-rose-500">*</span>
                      </label>
                      {selectedCustomer && (
                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Customer Verified
                        </span>
                      )}
                    </div>

                    {/* Searchable Customer Selector Dropdown */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setDebtCustomerDropdownOpen(prev => !prev)
                          setDebtMedDropdownOpen(false)
                        }}
                        className={`w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border transition-all text-left flex items-center justify-between gap-3 cursor-pointer focus:outline-none focus:ring-4 focus:ring-rose-500/10 ${
                          debtCustomerDropdownOpen
                            ? 'border-rose-400 ring-4 ring-rose-500/10 bg-white shadow-sm'
                            : 'border-slate-300/80 hover:border-slate-400'
                        }`}
                      >
                        {selectedCustomer || newDebtForm.patient_id ? (
                          <div className="min-w-0 flex-1 truncate flex items-center gap-2 flex-wrap">
                            <span className="font-black text-slate-900 text-sm sm:text-base">
                              {newDebtForm.patient_name || selectedCustomer?.full_name}
                            </span>
                            <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-lg font-mono">
                              ID: {newDebtForm.patient_id}
                            </span>
                            {newDebtForm.phone && (
                              <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                                <Phone className="w-3 h-3 text-slate-400" /> {newDebtForm.phone}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 font-semibold text-xs sm:text-sm truncate">
                            -- Choose Registered Customer from Directory --
                          </span>
                        )}
                        <span className="text-slate-400 text-xs shrink-0 font-bold">▼</span>
                      </button>

                      {/* Hidden input for HTML5 required constraint validation */}
                      <input
                        type="text"
                        tabIndex={-1}
                        aria-hidden="true"
                        className="sr-only"
                        required
                        value={newDebtForm.patient_id}
                        onChange={() => {}}
                      />

                      {/* Customer Dropdown Menu */}
                      {debtCustomerDropdownOpen && (
                        <div className="absolute top-full left-0 right-0 z-40 mt-2 bg-white border border-slate-200/90 rounded-2xl shadow-2xl overflow-hidden animate-fade-in">
                          <div className="p-3 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50">
                            <div className="relative">
                              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                placeholder="Search by customer name, patient ID, phone number..."
                                value={debtCustomerSearch}
                                onChange={(e) => setDebtCustomerSearch(e.target.value)}
                                autoFocus
                                className="w-full h-11 pl-10 pr-4 text-xs sm:text-sm rounded-xl bg-white border border-slate-300 font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-400 focus:border-rose-400"
                              />
                            </div>
                          </div>
                          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                            {filteredCustomers.length > 0 ? (
                              filteredCustomers.map(c => {
                                const isSelected = newDebtForm.patient_id === c.patient_id
                                return (
                                  <button
                                    key={c.id || c.patient_id}
                                    type="button"
                                    onClick={() => {
                                      setNewDebtForm({
                                        ...newDebtForm,
                                        patient_id: c.patient_id,
                                        patient_name: c.full_name,
                                        phone: c.phone || ''
                                      })
                                      setDebtCustomerDropdownOpen(false)
                                      setDebtCustomerSearch('')
                                    }}
                                    className={`w-full text-left px-4 py-3 hover:bg-rose-50/60 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                                      isSelected ? 'bg-rose-50/80 font-black' : ''
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="font-black text-slate-900 text-sm truncate">{c.full_name}</div>
                                      <div className="text-xs text-slate-500 font-medium flex items-center gap-2.5 flex-wrap mt-0.5">
                                        <span className="font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.2 rounded text-[11px]">
                                          ID: {c.patient_id}
                                        </span>
                                        {c.phone && (
                                          <span className="flex items-center gap-1 text-slate-600">
                                            <Phone className="w-3 h-3 text-slate-400" /> {c.phone}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    {isSelected && (
                                      <span className="text-rose-600 font-extrabold text-xs shrink-0 flex items-center gap-1">
                                        <Check className="w-4 h-4" /> Selected
                                      </span>
                                    )}
                                  </button>
                                )
                              })
                            ) : (
                              <div className="p-5 text-center text-xs sm:text-sm text-slate-400 font-semibold">
                                No registered customer found matching "{debtCustomerSearch}"
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* MEDICINE SELECTION & DISPENSING SECTION */}
                  <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                    <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 px-4 py-3.5 sm:px-6 sm:py-4 flex items-center justify-between gap-3 text-white">
                      <div className="flex items-center gap-2 font-black text-xs sm:text-sm uppercase tracking-wider">
                        <Pill className="w-4 h-4 text-rose-400" />
                        <span>Add Medicines from Inventory</span>
                      </div>
                      <span className="text-xs font-black px-3 py-1 rounded-full bg-white/10 text-white border border-white/15">
                        {debtMedicineLines.length} item{debtMedicineLines.length !== 1 ? 's' : ''} in cart
                      </span>
                    </div>

                    <div className="p-4 sm:p-6 space-y-4">
                      {/* Dosage Form Filter Tabs */}
                      <div className="flex flex-wrap gap-1.5 sm:gap-2">
                        {['All', 'Tablet', 'Capsule', 'Syrup', 'Injection', 'Drops', 'Cream', 'Ointment', 'Other'].map(form => {
                          const isActive = debtMedDosageFilter === form
                          return (
                            <button
                              key={form}
                              type="button"
                              onClick={() => { setDebtMedDosageFilter(form); setDebtMedDropdownOpen(true) }}
                              className={`px-3 py-1.5 sm:px-3.5 sm:py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                                isActive
                                  ? 'bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-md shadow-rose-600/20 scale-[1.02]'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {form}
                            </button>
                          )
                        })}
                      </div>

                      {/* Search Box with Rosy Gradient Styling */}
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Search medicine by name, generic, barcode, SKU or ID..."
                          value={debtMedSearch}
                          onChange={(e) => { setDebtMedSearch(e.target.value); setDebtMedDropdownOpen(true) }}
                          onFocus={() => {
                            setDebtMedDropdownOpen(true)
                            setDebtCustomerDropdownOpen(false)
                          }}
                          className="w-full h-12 pl-11 pr-4 rounded-2xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 text-xs sm:text-sm shadow-xs"
                        />

                        {/* Search Dropdown Results */}
                        {debtMedDropdownOpen && (debtMedSearch.trim() || debtMedDosageFilter !== 'All') && filteredMedicines.length > 0 && (
                          <div className="absolute top-full left-0 right-0 z-30 mt-2 bg-white border border-slate-200/90 rounded-2xl shadow-2xl max-h-64 overflow-y-auto divide-y divide-slate-100 animate-fade-in">
                            {filteredMedicines.slice(0, 30).map(med => {
                              const stock = Number(med.valid_stock ?? med.quantity ?? 0)
                              const isAdded = alreadyAddedIds.has(String(med.id))
                              return (
                                <button
                                  key={med.id}
                                  type="button"
                                  disabled={isAdded}
                                  onClick={() => {
                                    if (isAdded) return
                                    setDebtMedicineLines(prev => [...prev, {
                                      medicine_id: String(med.id),
                                      medicine_name: med.name,
                                      strength: med.strength || '',
                                      dosage_form: med.dosage_form,
                                      available_stock: stock,
                                      unit_price: med.selling_price || 0,
                                      quantity: 1,
                                      line_total: med.selling_price || 0
                                    }])
                                    setDebtMedSearch('')
                                    setDebtMedDropdownOpen(false)
                                  }}
                                  className={`w-full flex items-center justify-between p-3.5 text-xs sm:text-sm transition-colors ${
                                    isAdded ? 'opacity-40 cursor-not-allowed bg-slate-50' : 'hover:bg-rose-50/50 cursor-pointer'
                                  }`}
                                >
                                  <div className="text-left min-w-0 flex-1 pr-3">
                                    <div className="font-black text-slate-900 truncate">
                                      {med.name}{med.strength ? ` ${med.strength}` : ''}
                                    </div>
                                    <div className="text-xs text-slate-500 font-medium truncate mt-0.5">
                                      {med.dosage_form}{med.generic_name ? ` · ${med.generic_name}` : ''}
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className={`text-xs font-extrabold ${stock <= 0 ? 'text-red-500' : stock <= 10 ? 'text-amber-500' : 'text-emerald-600'}`}>
                                      Stock: {stock} units
                                    </div>
                                    <div className="font-mono font-black text-slate-900 text-sm mt-0.5">
                                      ${(med.selling_price || 0).toFixed(2)}
                                    </div>
                                    {isAdded && <div className="text-[10px] text-rose-600 font-black mt-0.5">✓ Added</div>}
                                  </div>
                                </button>
                              )
                            })}
                          </div>
                        )}
                        {debtMedDropdownOpen && debtMedSearch.trim() && filteredMedicines.length === 0 && (
                          <div className="absolute top-full left-0 right-0 z-30 mt-2 bg-white border border-slate-200/90 rounded-2xl shadow-2xl px-5 py-4 text-center text-xs sm:text-sm text-slate-400 font-semibold animate-fade-in">
                            No medicines found matching "{debtMedSearch}"
                          </div>
                        )}
                      </div>

                      {/* Selected Medicine Lines List */}
                      {debtMedicineLines.length > 0 && (
                        <div className="space-y-3 pt-2">
                          <div className="text-xs font-black text-slate-700 uppercase tracking-wider">
                            Selected Prescribed Items ({debtMedicineLines.length})
                          </div>
                          
                          {/* DESKTOP TABLE VIEW (Visible on >= sm) */}
                          <div className="hidden sm:block overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="bg-slate-100/80 text-[11px] font-black text-slate-600 uppercase tracking-wider border-b border-slate-200">
                                  <th className="py-3 px-4">Medicine Item</th>
                                  <th className="py-3 px-3 text-center">Available Stock</th>
                                  <th className="py-3 px-3 text-center">Unit Price</th>
                                  <th className="py-3 px-4 text-center w-44">Quantity</th>
                                  <th className="py-3 px-4 text-right">Line Total</th>
                                  <th className="py-3 px-3 text-center w-12"></th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                                {debtMedicineLines.map((line, idx) => {
                                  const isOverStock = line.quantity > line.available_stock
                                  return (
                                    <tr
                                      key={line.medicine_id}
                                      className={`transition-colors ${
                                        isOverStock ? 'bg-red-50/70' : 'hover:bg-slate-50/80'
                                      }`}
                                    >
                                      <td className="py-3.5 px-4 min-w-0">
                                        <div className="font-black text-slate-900 leading-snug break-words">
                                          {line.medicine_name}
                                        </div>
                                        {line.strength && (
                                          <div className="text-xs text-slate-500 font-medium truncate mt-0.5">
                                            {line.strength} · {line.dosage_form}
                                          </div>
                                        )}
                                        {isOverStock && (
                                          <div className="text-[11px] text-red-600 font-black mt-1">
                                            ⚠️ Exceeds current stock ({line.available_stock})
                                          </div>
                                        )}
                                      </td>
                                      <td className="py-3.5 px-3 text-center">
                                        <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-black ${
                                          line.available_stock <= 10
                                            ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
                                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                                        }`}>
                                          {line.available_stock}
                                        </span>
                                      </td>
                                      <td className="py-3.5 px-3 text-center font-mono font-bold text-slate-700">
                                        ${line.unit_price.toFixed(2)}
                                      </td>
                                      <td className="py-3.5 px-4 text-center">
                                        <div className="inline-flex items-center bg-white border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const q = Math.max(1, line.quantity - 1)
                                              setDebtMedicineLines(prev => prev.map((l, i) =>
                                                i === idx ? { ...l, quantity: q, line_total: +(l.unit_price * q).toFixed(2) } : l
                                              ))
                                            }}
                                            className="w-8 h-8 flex items-center justify-center font-black text-slate-600 hover:bg-slate-100 active:bg-slate-200 cursor-pointer"
                                          >
                                            −
                                          </button>
                                          <input
                                            type="number"
                                            inputMode="numeric"
                                            min={1}
                                            max={line.available_stock}
                                            value={line.quantity}
                                            onKeyDown={blockNonIntegerKeyDown}
                                            onChange={(e) => {
                                              const q = Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, line.available_stock), 10) || 1)
                                              setDebtMedicineLines(prev => prev.map((l, i) =>
                                                i === idx ? { ...l, quantity: q, line_total: +(l.unit_price * q).toFixed(2) } : l
                                              ))
                                            }}
                                            className="w-14 text-center font-mono font-black text-slate-900 border-x border-slate-300 py-1 focus:outline-none"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const q = Math.min(line.available_stock, line.quantity + 1)
                                              setDebtMedicineLines(prev => prev.map((l, i) =>
                                                i === idx ? { ...l, quantity: q, line_total: +(l.unit_price * q).toFixed(2) } : l
                                              ))
                                            }}
                                            className="w-8 h-8 flex items-center justify-center font-black text-slate-600 hover:bg-slate-100 active:bg-slate-200 cursor-pointer"
                                          >
                                            +
                                          </button>
                                        </div>
                                      </td>
                                      <td className="py-3.5 px-4 text-right font-mono font-black text-slate-900 text-sm sm:text-base">
                                        ${line.line_total.toFixed(2)}
                                      </td>
                                      <td className="py-3.5 px-3 text-center">
                                        <button
                                          type="button"
                                          onClick={() => setDebtMedicineLines(prev => prev.filter((_, i) => i !== idx))}
                                          className="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center text-xs font-bold cursor-pointer transition-colors shadow-2xs"
                                          title="Remove medicine"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>

                          {/* MOBILE CARDS VIEW (Visible on < sm) */}
                          <div className="block sm:hidden space-y-3">
                            {debtMedicineLines.map((line, idx) => {
                              const isOverStock = line.quantity > line.available_stock
                              return (
                                <div
                                  key={line.medicine_id}
                                  className={`p-4 rounded-2xl border transition-all space-y-3 ${
                                    isOverStock ? 'border-red-300 bg-red-50/60' : 'border-slate-200/90 bg-slate-50/80 shadow-xs'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                      <h4 className="font-black text-slate-900 text-sm leading-snug break-words">
                                        {line.medicine_name}
                                      </h4>
                                      <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 flex-wrap">
                                        {line.strength && <span className="font-semibold">{line.strength}</span>}
                                        {line.dosage_form && <span>• {line.dosage_form}</span>}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setDebtMedicineLines(prev => prev.filter((_, i) => i !== idx))}
                                      className="w-8 h-8 shrink-0 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-600 flex items-center justify-center font-bold cursor-pointer transition-colors"
                                      aria-label="Remove item"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                                      <span className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">Available Stock</span>
                                      <span className={`font-black text-xs ${line.available_stock <= 10 ? 'text-amber-600' : 'text-emerald-600'}`}>
                                        {line.available_stock} units
                                      </span>
                                    </div>
                                    <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                                      <span className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">Unit Price</span>
                                      <span className="font-mono font-black text-slate-800 text-xs">
                                        ${line.unit_price.toFixed(2)}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[11px] font-black text-slate-600 uppercase">Qty:</span>
                                      <div className="flex items-center bg-white border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const q = Math.max(1, line.quantity - 1)
                                            setDebtMedicineLines(prev => prev.map((l, i) =>
                                              i === idx ? { ...l, quantity: q, line_total: +(l.unit_price * q).toFixed(2) } : l
                                            ))
                                          }}
                                          className="w-8 h-8 flex items-center justify-center font-black text-slate-700 hover:bg-slate-100 active:bg-slate-200 cursor-pointer text-sm"
                                        >
                                          −
                                        </button>
                                        <input
                                          type="number"
                                          inputMode="numeric"
                                          min={1}
                                          max={line.available_stock}
                                          value={line.quantity}
                                          onKeyDown={blockNonIntegerKeyDown}
                                          onChange={(e) => {
                                            const q = Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, line.available_stock), 10) || 1)
                                            setDebtMedicineLines(prev => prev.map((l, i) =>
                                              i === idx ? { ...l, quantity: q, line_total: +(l.unit_price * q).toFixed(2) } : l
                                            ))
                                          }}
                                          className="w-12 text-center font-mono font-black text-xs text-slate-900 border-x border-slate-300 py-1 focus:outline-none"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const q = Math.min(line.available_stock, line.quantity + 1)
                                            setDebtMedicineLines(prev => prev.map((l, i) =>
                                              i === idx ? { ...l, quantity: q, line_total: +(l.unit_price * q).toFixed(2) } : l
                                            ))
                                          }}
                                          className="w-8 h-8 flex items-center justify-center font-black text-slate-700 hover:bg-slate-100 active:bg-slate-200 cursor-pointer text-sm"
                                        >
                                          +
                                        </button>
                                      </div>
                                    </div>

                                    <div className="text-right">
                                      <span className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">Total</span>
                                      <span className="text-base font-black font-mono text-slate-900">
                                        ${line.line_total.toFixed(2)}
                                      </span>
                                    </div>
                                  </div>

                                  {isOverStock && (
                                    <div className="text-xs text-red-600 font-bold bg-red-100/80 p-2.5 rounded-xl">
                                      ⚠️ Selected quantity ({line.quantity}) exceeds available stock ({line.available_stock})
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {debtMedicineLines.length === 0 && (
                        <div className="text-center text-slate-400 text-xs sm:text-sm py-8 font-semibold bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
                          Search and select medicines from inventory above to add to this credit debt invoice
                        </div>
                      )}
                    </div>
                  </div>

                  {/* FINANCIAL SUMMARY & DUE DATE CARDS GRID */}
                  <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 pt-1">
                    
                    {/* TOTAL DEBT BOX */}
                    <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-rose-50 via-pink-50/40 to-rose-100/50 border border-rose-200/80 shadow-xs space-y-1">
                      <label className="block text-[11px] font-black text-rose-800 uppercase tracking-wider">
                        Total Debt Amount
                      </label>
                      <div className="text-2xl sm:text-3xl font-black font-mono text-rose-600">
                        ${debtTotalAmount.toFixed(2)}
                      </div>
                      <p className="text-[11px] text-rose-500 font-semibold">Sum of all added medicines</p>
                    </div>

                    {/* INITIAL DOWN PAYMENT BOX */}
                    <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-emerald-50 via-teal-50/40 to-emerald-100/50 border border-emerald-200/80 shadow-xs space-y-2">
                      <label className="block text-[11px] font-black text-emerald-800 uppercase tracking-wider">
                        Initial Down Payment ($)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.1"
                        value={newDebtForm.initial_deposit}
                        onKeyDown={blockNonDecimalKeyDown}
                        onChange={(e) => setNewDebtForm({ ...newDebtForm, initial_deposit: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                        placeholder="0.00"
                        className="w-full h-11 px-3.5 py-2 rounded-xl bg-white border border-emerald-300 font-mono font-black text-emerald-800 text-lg sm:text-xl focus:outline-none focus:ring-4 focus:ring-emerald-500/10 shadow-2xs"
                      />
                      <p className="text-[11px] text-emerald-600 font-semibold">Optional immediate deposit</p>
                    </div>

                    {/* REMAINING BALANCE BOX */}
                    <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-amber-50 via-orange-50/40 to-amber-100/50 border border-amber-200/80 shadow-xs space-y-1">
                      <label className="block text-[11px] font-black text-amber-800 uppercase tracking-wider">
                        Remaining Debt Balance
                      </label>
                      <div className="text-2xl sm:text-3xl font-black font-mono text-amber-700">
                        ${debtRemaining.toFixed(2)}
                      </div>
                      <p className="text-[11px] text-amber-600 font-semibold">Unpaid balance owed</p>
                    </div>

                    {/* DUE DATE CARD */}
                    <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-white border border-slate-200/80 shadow-xs space-y-2">
                      <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <CalendarDays className="w-4 h-4 text-indigo-600" />
                        Due Date <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={newDebtForm.due_date}
                        onChange={(e) => setNewDebtForm({ ...newDebtForm, due_date: e.target.value })}
                        className="w-full h-11 px-3.5 py-2 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 font-bold text-slate-900 text-xs sm:text-sm focus:outline-none focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 shadow-2xs"
                      />
                      <p className="text-[10px] text-slate-400 font-medium">Automatic 3-day reminder will trigger</p>
                    </div>

                  </div>

                </div>

                {/* MODAL FOOTER (Fixed Bottom Action Bar) */}
                <div className="px-5 py-4 sm:px-8 sm:py-5 border-t border-slate-200/80 bg-white shrink-0 flex flex-col-reverse sm:flex-row items-center justify-between gap-3 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddDebtModal(false)
                      setDebtCustomerDropdownOpen(false)
                      setDebtCustomerSearch('')
                      setDebtMedDropdownOpen(false)
                    }}
                    className="w-full sm:w-auto px-6 h-12 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm cursor-pointer transition-colors shadow-2xs flex items-center justify-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={debtMedicineLines.length === 0 || debtTotalAmount <= 0}
                    className="w-full sm:w-auto px-8 h-12 rounded-xl bg-gradient-to-r from-rose-600 via-rose-500 to-pink-600 hover:from-rose-700 hover:to-pink-700 text-white font-black text-xs sm:text-sm shadow-lg shadow-rose-600/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                  >
                    <Check className="w-5 h-5" /> Confirm &amp; Issue Debt (${debtRemaining.toFixed(2)})
                  </button>
                </div>
              </form>

            </div>
          </div>
        )
      })()}

      {/* ================= MODAL: CUSTOMER DEBT & INVOICES STATEMENT ================= */}
      {currentActiveCustomerDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-5xl w-full shadow-2xl border border-slate-100 space-y-6 my-8 animate-fade-in max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-50 text-[#0091EA] flex items-center justify-center text-xl font-bold">
                  
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <span>Customer Debt Statement & Ledger</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                      currentActiveCustomerDetails.status === 'Cleared'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : currentActiveCustomerDetails.status === 'Partially Paid'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}>
                      {currentActiveCustomerDetails.status === 'Cleared' && 'Cleared'}
                      {currentActiveCustomerDetails.status === 'Partially Paid' && 'Partially Paid'}
                      {currentActiveCustomerDetails.status === 'Unpaid' && 'Unpaid'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">Complete chronological transaction ledger and credit history for this customer</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomerForDebtDetails(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-xs font-bold cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Customer Information Section with Single Pay Button */}
            <div className="bg-slate-50/80 rounded-2xl p-4 sm:p-5 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-2 flex-1">
                <h4 className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Customer Information</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="text-slate-400 font-medium block">Customer Name</span>
                    <span className="font-bold text-slate-900 text-sm">{currentActiveCustomerDetails.customer_name}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-medium block">Customer ID</span>
                    <span className="font-mono font-bold text-[#0091EA] text-sm">{currentActiveCustomerDetails.customer_id}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-medium block">Phone Number</span>
                    <span className="font-semibold text-slate-800 text-sm">{currentActiveCustomerDetails.phone || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-medium block">Registration Date</span>
                    <span className="font-semibold text-slate-800 text-sm">
                      {new Date(currentActiveCustomerDetails.registration_date).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Single Customer Level Pay Button */}
              <div className="shrink-0 flex items-center sm:self-center">
                {currentActiveCustomerDetails.remaining_balance > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerPayAmount(currentActiveCustomerDetails.remaining_balance)
                      setCustomerPayMethod('Cash')
                      setCustomerPayDate(new Date().toISOString().split('T')[0])
                      setCustomerPayReference('')
                      setCustomerPayNotes('')
                      setShowCustomerPayModal(true)
                    }}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md shadow-emerald-600/25 flex items-center gap-2 cursor-pointer transition-all hover:scale-102"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Pay</span>
                  </button>
                ) : (
                  <span className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-black text-xs flex items-center gap-1.5 shadow-2xs">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>All Debts Cleared</span>
                  </span>
                )}
              </div>
            </div>

            {/* Debt Summary Metrics Section */}
            <div>
              <h4 className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-2">Debt Summary</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Total Debt</span>
                  <span className="font-mono font-black text-slate-900 text-base">${currentActiveCustomerDetails.total_debt.toFixed(2)}</span>
                </div>
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-center">
                  <span className="text-[10px] text-emerald-600 uppercase font-bold block">Total Paid</span>
                  <span className="font-mono font-black text-emerald-700 text-base">${currentActiveCustomerDetails.total_paid.toFixed(2)}</span>
                </div>
                <div className="p-3 bg-rose-50 rounded-xl border border-rose-200 text-center">
                  <span className="text-[10px] text-rose-600 uppercase font-bold block">Remaining Balance</span>
                  <span className="font-mono font-black text-rose-600 text-base">${currentActiveCustomerDetails.remaining_balance.toFixed(2)}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Total Invoices</span>
                  <span className="font-mono font-black text-slate-800 text-base">{currentActiveCustomerDetails.invoices.length}</span>
                </div>
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-center">
                  <span className="text-[10px] text-amber-600 uppercase font-bold block">Active Debts</span>
                  <span className="font-mono font-black text-amber-700 text-base">{currentActiveCustomerDetails.active_invoices_count}</span>
                </div>
                <div className="p-3 bg-sky-50 rounded-xl border border-sky-200 text-center">
                  <span className="text-[10px] text-sky-600 uppercase font-bold block">Cleared Debts</span>
                  <span className="font-mono font-black text-[#0091EA] text-base">{currentActiveCustomerDetails.cleared_invoices_count}</span>
                </div>
              </div>
            </div>

            {/* Invoices & Chronological Ledger Table Section */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <h4 className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Customer Transaction Ledger & History</h4>
                  {/* Filter Tabs directly below the title */}
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setCustomerLedgerTab('debts')}
                      className={`px-3.5 py-1.5 rounded-xl font-black text-xs cursor-pointer transition-all flex items-center gap-1.5 ${
                        customerLedgerTab === 'debts'
                          ? 'bg-[#0091EA] text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <Receipt className="w-4 h-4" />
                      <span>Debt Ledger ({
                        (currentActiveCustomerDetails.transactions && currentActiveCustomerDetails.transactions.length > 0 ? currentActiveCustomerDetails.transactions : currentActiveCustomerDetails.invoices)
                          .filter((tx: any) => tx.tx_type === 'DEBT' || (!tx.tx_type && tx.invoice_no && !tx.service_type?.includes('REPAYMENT') && !tx.services_summary?.toLowerCase().includes('repayment'))).length
                      })</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomerLedgerTab('payments')}
                      className={`px-3.5 py-1.5 rounded-xl font-black text-xs cursor-pointer transition-all flex items-center gap-1.5 ${
                        customerLedgerTab === 'payments'
                          ? 'bg-[#0091EA] text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Payment History ({
                        (currentActiveCustomerDetails.transactions && currentActiveCustomerDetails.transactions.length > 0 ? currentActiveCustomerDetails.transactions : currentActiveCustomerDetails.invoices)
                          .filter((tx: any) => tx.tx_type === 'PAYMENT' || tx.service_type === 'DEBT_REPAYMENT' || (tx.invoice_no || '').startsWith('TX-') || tx.services_summary?.toLowerCase().includes('repayment')).length
                      })</span>
                    </button>
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 font-medium self-start sm:self-center">Read-only chronological audit log</span>
              </div>

              {/* FILTER 1: DEBT LEDGER TABLE */}
              {customerLedgerTab === 'debts' && (
                <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-700 border-collapse">
                      <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-3.5">Type</th>
                          <th className="py-3 px-3.5">Invoice Number</th>
                          <th className="py-3 px-3.5 hidden md:table-cell">Date</th>
                          <th className="py-3 px-3.5 hidden md:table-cell">Medicine</th>
                          <th className="py-3 px-3.5 hidden md:table-cell">Total Amount</th>
                          <th className="py-3.5 px-3.5 hidden md:table-cell">Amount Paid</th>
                          <th className="py-3.5 px-3.5 hidden md:table-cell">Remaining Balance</th>
                          <th className="py-3.5 px-3.5 hidden md:table-cell">Due Date</th>
                          <th className="py-3 px-3.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {(() => {
                          const allTx = currentActiveCustomerDetails.transactions && currentActiveCustomerDetails.transactions.length > 0
                            ? currentActiveCustomerDetails.transactions
                            : currentActiveCustomerDetails.invoices
                          const debtList = allTx.filter((tx: any) => tx.tx_type === 'DEBT' || (!tx.tx_type && tx.invoice_no && !tx.service_type?.includes('REPAYMENT') && !tx.services_summary?.toLowerCase().includes('repayment')))

                          if (debtList.length === 0) {
                            return (
                              <tr>
                                <td colSpan={9} className="py-8 text-center text-slate-400 font-bold">
                                  No debt/invoice transactions found for this customer.
                                </td>
                              </tr>
                            )
                          }

                          return debtList.map((tx: any) => {
                            const total = Number(tx.amount || tx.total_debt || 0)
                            const paid = Number(tx.paid_amount || 0)
                            const remaining = Number(tx.remaining_balance !== undefined ? tx.remaining_balance : Math.max(0, total - paid))
                            const isCleared = remaining <= 0 || tx.status === 'Cleared' || tx.status === 'Paid'
                            const firstMedName = extractFirstMedicineName(tx.services_summary, tx.items)

                            return (
                              <tr key={tx.id || tx.ref_no || tx.invoice_no} className="hover:bg-slate-50 transition-colors">
                                <td className="py-2.5 px-3.5">
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1">
                                    Debt
                                  </span>
                                </td>
                                <td className="py-2.5 px-3.5 font-mono font-bold text-[#0091EA]">
                                  {tx.ref_no || tx.invoice_no || tx.transaction_id}
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-600 hidden md:table-cell">
                                  {new Date(tx.date || tx.borrow_date || tx.created_at).toLocaleDateString()}
                                </td>
                                <td className="py-2.5 px-3.5 hidden md:table-cell">
                                  {firstMedName ? (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedTxForMedicineList(tx)}
                                      className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-[#0091EA] text-[#0091EA] hover:text-white font-bold text-xs border border-sky-200 hover:border-[#0091EA] shadow-2xs transition-all cursor-pointer inline-flex items-center gap-1.5"
                                      title="View list of medicines"
                                    >
                                      <Eye className="w-4 h-4" />
                                      <span>View Medicines</span>
                                    </button>
                                  ) : (
                                    <span className="text-slate-400 font-medium">—</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3.5 font-mono font-bold text-slate-900 hidden md:table-cell">
                                  ${total.toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3.5 font-mono font-bold text-emerald-700 hidden md:table-cell">
                                  ${paid.toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3.5 font-mono font-black text-rose-600 hidden md:table-cell">
                                  ${remaining.toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-700 font-semibold hidden md:table-cell">
                                  {isCleared ? (
                                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                                      Paid
                                    </span>
                                  ) : tx.due_date ? (
                                    <span className="inline-flex items-center gap-1 font-mono">
                                      {tx.due_date}
                                    </span>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="py-2.5 px-3.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const rawDate = tx.borrow_date || tx.date || tx.created_at
                                      setEditDebtForm({
                                        id: tx.original_record?.id || tx.id,
                                        invoice_no: tx.ref_no || tx.invoice_no || tx.transaction_id,
                                        borrow_date: rawDate ? new Date(rawDate).toISOString().split('T')[0] : '',
                                        due_date: tx.due_date && tx.due_date !== 'Paid' ? tx.due_date : '',
                                        amount: Number(tx.amount || tx.total_debt || 0),
                                        paid_amount: Number(tx.paid_amount || 0),
                                        notes: tx.notes || tx.original_record?.notes || '',
                                        items_summary: tx.services_summary || ''
                                      })
                                      // Pre-populate medicine lines from stored items
                                      const storedItems: any[] = tx.items || tx.original_record?.meta?.items || []
                                      if (storedItems.length > 0) {
                                        setEditDebtMedicineLines(storedItems.map((item: any) => {
                                          const matchedMed = medicines.find(
                                            m => String(m.id) === String(item.medicine_id) || m.name.toLowerCase() === (item.medicine_name || item.name || '').toLowerCase()
                                          )
                                          const stock = matchedMed ? Number(matchedMed.valid_stock ?? matchedMed.quantity ?? 0) : 0
                                          const qty = Number(item.quantity || 1)
                                          const price = Number(item.unit_price || 0)
                                          return {
                                            medicine_id: String(item.medicine_id || matchedMed?.id || ''),
                                            medicine_name: item.medicine_name || item.name || '',
                                            strength: item.strength || matchedMed?.strength || '',
                                            dosage_form: item.dosage_form || matchedMed?.dosage_form || '',
                                            available_stock: stock + qty, // add back original qty to show real available
                                            unit_price: price,
                                            quantity: qty,
                                            line_total: +(price * qty).toFixed(2)
                                          }
                                        }))
                                      } else {
                                        setEditDebtMedicineLines([])
                                      }
                                      setEditDebtMedSearch('')
                                      setEditDebtMedDosageFilter('All')
                                      setEditDebtMedDropdownOpen(false)
                                      setEditingDebtTx(tx)
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-[#0091EA] text-[#0091EA] hover:text-white font-bold text-xs border border-sky-200 hover:border-[#0091EA] shadow-2xs transition-all cursor-pointer inline-flex items-center gap-1"
                                    title="Edit Debt Invoice"
                                  >
                                    <Pencil className="w-4 h-4" />
                                    <span>Edit</span>
                                  </button>
                                </td>
                              </tr>
                            )
                          })
                        })()}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* FILTER 2: PAYMENT HISTORY TABLE */}
              {customerLedgerTab === 'payments' && (
                <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-700 border-collapse">
                      <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-3.5">Payment ID</th>
                          <th className="py-3 px-3.5">Payment Date</th>
                          <th className="py-3 px-3.5 hidden md:table-cell">Payment Amount</th>
                          <th className="py-3 px-3.5 hidden md:table-cell">Payment Method</th>
                          <th className="py-3 px-3.5 hidden md:table-cell">Cashier</th>
                          <th className="py-3 px-3.5 hidden md:table-cell">Reference Number</th>
                          <th className="py-3 px-3.5 hidden md:table-cell">Notes</th>
                          <th className="py-3 px-3.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {(() => {
                          const allTx = currentActiveCustomerDetails.transactions && currentActiveCustomerDetails.transactions.length > 0
                            ? currentActiveCustomerDetails.transactions
                            : currentActiveCustomerDetails.invoices
                          const rawPayList = allTx.filter((tx: any) => tx.tx_type === 'PAYMENT' || tx.service_type === 'DEBT_REPAYMENT' || (tx.invoice_no || '').startsWith('TX-') || tx.services_summary?.toLowerCase().includes('repayment'))

                          const payMap = new Map<string, any>()
                          for (const tx of rawPayList) {
                            const rawRef = (tx.ref_no || tx.invoice_no || tx.transaction_id || tx.id || '').toString().trim()
                            const match = rawRef.match(/(?:TX|REF)-?(\d+)/i) || (tx.reference_no || '').toString().match(/(?:TX|REF)-?(\d+)/i)
                            const key = match ? `PAY-${match[1]}` : (rawRef && rawRef !== '—' ? `PAY-${rawRef}` : `PAY-${tx.amount}-${tx.date}`)
                            if (!payMap.has(key)) {
                              payMap.set(key, tx)
                            } else {
                              const existing = payMap.get(key)
                              const cashier = (existing.cashier && existing.cashier !== 'Staff Pharmacist') ? existing.cashier : (tx.cashier || existing.cashier)
                              const refNo = (existing.reference_no && existing.reference_no !== '—') ? existing.reference_no : (tx.reference_no && tx.reference_no !== '—' ? tx.reference_no : existing.reference_no)
                              const notes = (existing.notes && existing.notes.trim() && !existing.notes.startsWith('Repayment for invoice')) ? existing.notes : (tx.notes && tx.notes.trim() ? tx.notes : existing.notes)
                              payMap.set(key, { ...existing, ...tx, cashier, reference_no: refNo, notes })
                            }
                          }
                          const payList = Array.from(payMap.values())

                          if (payList.length === 0) {
                            return (
                              <tr>
                                <td colSpan={8} className="py-8 text-center text-slate-400 font-bold">
                                  No payment transactions recorded for this customer yet.
                                </td>
                              </tr>
                            )
                          }

                          return payList.map((tx: any) => {
                            const amount = Number(tx.amount || tx.paid_amount || tx.payment_amount || 0)
                            const payMethod = tx.payment_method || tx.original_record?.payment_method || 'Cash'
                            const cashier = tx.cashier || tx.recorded_by || tx.original_record?.cashier || 'Staff Pharmacist'
                            const refNo = tx.reference_no && tx.reference_no !== '—' ? tx.reference_no : (tx.original_record?.reference_no || '—')
                            const notes = tx.notes && !tx.notes.startsWith('Repayment for invoice') ? tx.notes : (tx.notes || tx.services_summary || '—')

                            return (
                              <tr key={tx.id || tx.ref_no || tx.invoice_no} className="hover:bg-slate-50 transition-colors">
                                <td className="py-2.5 px-3.5 font-mono font-bold text-[#0091EA]">
                                  {tx.ref_no || tx.invoice_no || tx.transaction_id || `TX-${tx.id}`}
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-600">
                                  {new Date(tx.date || tx.payment_date || tx.created_at).toLocaleDateString()}
                                </td>
                                <td className="py-2.5 px-3.5 font-mono font-bold text-emerald-700 hidden md:table-cell">
                                  +${amount.toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3.5 hidden md:table-cell">
                                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                    {payMethod}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-700 font-semibold hidden md:table-cell">
                                  {cashier}
                                </td>
                                <td className="py-2.5 px-3.5 font-mono text-slate-600 hidden md:table-cell">
                                  {refNo}
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-500 max-w-[200px] truncate hidden md:table-cell" title={notes}>
                                  {notes || '—'}
                                </td>
                                <td className="py-2.5 px-3.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const rawDate = tx.date || tx.payment_date || tx.created_at
                                      setEditPaymentForm({
                                        id: tx.id || tx.original_record?.id,
                                        ref_no: tx.ref_no || tx.invoice_no || tx.transaction_id || `TX-${tx.id}`,
                                        invoice_no: tx.ref_no || tx.invoice_no || tx.transaction_id || `TX-${tx.id}`,
                                        date: rawDate ? new Date(rawDate).toISOString().split('T')[0] : '',
                                        amount: Number(tx.amount || tx.paid_amount || tx.payment_amount || 0),
                                        payment_method: tx.payment_method || tx.original_record?.payment_method || 'Cash',
                                        cashier: tx.cashier || tx.recorded_by || tx.original_record?.cashier || 'Staff Pharmacist',
                                        reference_no: tx.reference_no && tx.reference_no !== '—' ? tx.reference_no : '',
                                        notes: tx.notes && !tx.notes.startsWith('Repayment for invoice') ? tx.notes : ''
                                      })
                                      setEditingPaymentTx(tx)
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-[#0091EA] text-[#0091EA] hover:text-white font-bold text-xs border border-sky-200 hover:border-[#0091EA] shadow-2xs transition-all cursor-pointer inline-flex items-center gap-1"
                                    title="Edit Payment Transaction"
                                  >
                                    <Pencil className="w-4 h-4" />
                                    <span>Edit</span>
                                  </button>
                                </td>
                              </tr>
                            )
                          })
                        })()}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedCustomerForDebtDetails(null)}
                className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
              >
                Close Statement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: MEDICINES TAKEN LIST ================= */}
      {selectedTxForMedicineList && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl ring-1 ring-slate-900/10 space-y-4 my-8 animate-fade-in relative">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <Pill className="w-5 h-5" />
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Medicines Taken
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Invoice #{selectedTxForMedicineList.ref_no || selectedTxForMedicineList.invoice_no || selectedTxForMedicineList.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTxForMedicineList(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-xs font-bold cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3.5">#</th>
                      <th className="py-2.5 px-3.5">Medicine Name</th>
                      <th className="py-2.5 px-3.5 text-center">Quantity</th>
                      <th className="py-2.5 px-3.5 text-right hidden md:table-cell">Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {extractMedList(selectedTxForMedicineList).map((med: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-3.5 text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                        <td className="py-2.5 px-3.5 font-bold text-slate-900">{med.name}</td>
                        <td className="py-2.5 px-3.5 text-center font-mono font-bold text-slate-700">{med.quantity}</td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-bold text-slate-900 hidden md:table-cell">
                          ${Number(med.price || 0).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedTxForMedicineList(null)}
                className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}



      {/* ================= MODAL: EDIT DEBT INVOICE ================= */}
      {editingDebtTx && (() => {
        const editTotalAmount = editDebtMedicineLines.length > 0
          ? editDebtMedicineLines.reduce((sum, l) => sum + l.line_total, 0)
          : editDebtForm.amount
        const editRemainingBalance = Math.max(0, editTotalAmount - Number(editDebtForm.paid_amount))

        const editFilteredMeds = medicines.filter(med => {
          const stock = Number(med.valid_stock ?? med.quantity ?? 0)
          if (stock <= 0) return false
          const matchesForm = editDebtMedDosageFilter === 'All' || (med.dosage_form || '').toLowerCase() === editDebtMedDosageFilter.toLowerCase()
          if (!matchesForm) return false
          if (!editDebtMedSearch.trim()) return true
          const q = editDebtMedSearch.toLowerCase()
          return (
            (med.name || '').toLowerCase().includes(q) ||
            (med.generic_name || '').toLowerCase().includes(q) ||
            (med.barcode || '').toLowerCase().includes(q) ||
            (med.medicine_id || '').toLowerCase().includes(q)
          )
        })
        const editAlreadyAdded = new Set(editDebtMedicineLines.map(l => l.medicine_id))

        return (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
            <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl border border-slate-100 space-y-4 my-8 animate-fade-in">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Pencil className="w-4 h-4" />
                  <span>Edit Debt Invoice</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingDebtTx(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-xs font-bold cursor-pointer transition-colors"
                >
                  ✕
                </button>
              </div>

              <div className="px-3.5 py-2.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs font-mono font-bold text-[#0091EA]">
                Invoice: {editDebtForm.invoice_no}
              </div>

              <form onSubmit={handleSaveEditDebt} className="space-y-4 text-xs">
                {/* Dates row */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Borrow Date</label>
                    <input
                      type="date"
                      value={editDebtForm.borrow_date}
                      onChange={(e) => setEditDebtForm(prev => ({ ...prev, borrow_date: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Due Date</label>
                    <input
                      type="date"
                      value={editDebtForm.due_date}
                      onChange={(e) => setEditDebtForm(prev => ({ ...prev, due_date: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                    />
                  </div>
                </div>

                {/* MEDICINE SELECTION */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="bg-slate-50 border-b border-slate-200 px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-[10px] font-black text-slate-600 uppercase tracking-wider">Medicine Lines</span>
                    <span className="text-[10px] font-bold text-slate-400">{editDebtMedicineLines.length} item{editDebtMedicineLines.length !== 1 ? 's' : ''}</span>
                  </div>
                  <div className="p-3 space-y-2">
                    {/* Dosage filter tabs */}
                    <div className="flex gap-1 flex-wrap">
                      {['All', 'Tablet', 'Capsule', 'Syrup', 'Injection', 'Drops', 'Cream', 'Ointment', 'Other'].map(form => (
                        <button
                          key={form}
                          type="button"
                          onClick={() => { setEditDebtMedDosageFilter(form); setEditDebtMedDropdownOpen(true) }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                            editDebtMedDosageFilter === form
                              ? 'bg-[#0091EA] text-white shadow-sm'
                              : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          {form}
                        </button>
                      ))}
                    </div>

                    {/* Search */}
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="Add medicine by name, generic, barcode or SKU..."
                        value={editDebtMedSearch}
                        onChange={(e) => { setEditDebtMedSearch(e.target.value); setEditDebtMedDropdownOpen(true) }}
                        onFocus={() => setEditDebtMedDropdownOpen(true)}
                        className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0091EA] text-xs"
                      />
                      {editDebtMedDropdownOpen && (editDebtMedSearch.trim() || editDebtMedDosageFilter !== 'All') && editFilteredMeds.length > 0 && (
                        <div className="absolute top-full left-0 right-0 z-20 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl max-h-48 overflow-y-auto">
                          {editFilteredMeds.slice(0, 20).map(med => {
                            const stock = Number(med.valid_stock ?? med.quantity ?? 0)
                            const isAdded = editAlreadyAdded.has(String(med.id))
                            return (
                              <button
                                key={med.id}
                                type="button"
                                disabled={isAdded}
                                onClick={() => {
                                  if (isAdded) return
                                  setEditDebtMedicineLines(prev => [...prev, {
                                    medicine_id: String(med.id),
                                    medicine_name: med.name,
                                    strength: med.strength || '',
                                    dosage_form: med.dosage_form,
                                    available_stock: stock,
                                    unit_price: med.selling_price || 0,
                                    quantity: 1,
                                    line_total: med.selling_price || 0
                                  }])
                                  setEditDebtMedSearch('')
                                  setEditDebtMedDropdownOpen(false)
                                }}
                                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs border-b border-slate-50 last:border-0 transition-colors ${
                                  isAdded ? 'opacity-40 cursor-not-allowed bg-slate-50' : 'hover:bg-[#E3F4FD] cursor-pointer'
                                }`}
                              >
                                <div className="text-left">
                                  <div className="font-bold text-slate-900">{med.name}{med.strength ? ` ${med.strength}` : ''}</div>
                                  <div className="text-[10px] text-slate-400">{med.dosage_form}{med.generic_name ? ` · ${med.generic_name}` : ''}</div>
                                </div>
                                <div className="text-right ml-2 flex-shrink-0">
                                  <div className={`text-[10px] font-bold ${stock <= 10 ? 'text-amber-500' : 'text-emerald-600'}`}>Stock: {stock}</div>
                                  <div className="font-mono font-black text-[#0091EA]">${(med.selling_price || 0).toFixed(2)}</div>
                                  {isAdded && <div className="text-[10px] text-slate-400">✓ Added</div>}
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      )}
                      {editDebtMedDropdownOpen && editDebtMedSearch.trim() && editFilteredMeds.length === 0 && (
                        <div className="absolute top-full left-0 right-0 z-20 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl px-4 py-3 text-center text-[11px] text-slate-400 font-semibold">
                          No medicines found matching "{editDebtMedSearch}"
                        </div>
                      )}
                    </div>

                    {/* Medicine Lines */}
                    {editDebtMedicineLines.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="grid grid-cols-[1fr_60px_60px_70px_24px] gap-1.5 px-2 text-[9px] font-black text-slate-400 uppercase tracking-wider">
                          <span>Medicine</span>
                          <span className="text-center">Stock</span>
                          <span className="text-center">Price</span>
                          <span className="text-center">Qty → Total</span>
                          <span></span>
                        </div>
                        {editDebtMedicineLines.map((line, idx) => {
                          const isOverStock = line.quantity > line.available_stock
                          return (
                            <div
                              key={`${line.medicine_id}-${idx}`}
                              className={`grid grid-cols-[1fr_60px_60px_70px_24px] gap-1.5 items-center p-2 rounded-xl border ${
                                isOverStock ? 'border-red-300 bg-red-50' : 'border-slate-100 bg-slate-50'
                              }`}
                            >
                              <div>
                                <div className="font-bold text-slate-900 text-[11px] leading-tight">{line.medicine_name}</div>
                                {line.strength && <div className="text-[9px] text-slate-400">{line.strength} · {line.dosage_form}</div>}
                                {isOverStock && <div className="text-[9px] text-red-600 font-bold">Exceeds stock</div>}
                              </div>
                              <div className={`text-center text-[10px] font-bold ${line.available_stock <= 10 ? 'text-amber-600' : 'text-emerald-600'}`}>
                                {line.available_stock}
                              </div>
                              <div className="text-center font-mono text-[10px] font-bold text-slate-600">
                                ${line.unit_price.toFixed(2)}
                              </div>
                              <div className="flex flex-col items-center gap-0.5">
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={1}
                                  value={line.quantity}
                                  onKeyDown={blockNonIntegerKeyDown}
                                  onChange={(e) => {
                                    const q = Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, 100000), 10) || 1)
                                    setEditDebtMedicineLines(prev => prev.map((l, i) =>
                                      i === idx ? { ...l, quantity: q, line_total: +(l.unit_price * q).toFixed(2) } : l
                                    ))
                                  }}
                                  className={`w-full text-center px-1 py-1 rounded-lg border text-[11px] font-mono font-bold focus:outline-none focus:ring-1 ${
                                    isOverStock ? 'border-red-400 text-red-700 bg-red-50' : 'border-slate-200 text-slate-900 bg-white focus:ring-[#0091EA]'
                                  }`}
                                />
                                <span className="text-[9px] font-black text-[#0091EA] font-mono">${line.line_total.toFixed(2)}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditDebtMedicineLines(prev => prev.filter((_, i) => i !== idx))}
                                className="w-6 h-6 rounded-full bg-red-100 hover:bg-red-200 text-red-600 flex items-center justify-center text-xs font-bold cursor-pointer transition-colors"
                              >
                                ×
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                    {editDebtMedicineLines.length === 0 && (
                      <div className="text-center text-slate-400 text-[11px] py-2 font-semibold">
                        No medicines — search above to add items
                      </div>
                    )}
                  </div>
                </div>

                {/* Totals row */}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Total Debt ($)</label>
                    <input
                      readOnly
                      tabIndex={-1}
                      value={editTotalAmount.toFixed(2)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 font-mono font-black text-rose-600 cursor-not-allowed select-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Amount Paid ($)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={editDebtForm.paid_amount}
                      onKeyDown={blockNonDecimalKeyDown}
                      onChange={(e) => setEditDebtForm(prev => ({ ...prev, paid_amount: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) }))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Remaining ($)</label>
                    <input
                      readOnly
                      tabIndex={-1}
                      value={editRemainingBalance.toFixed(2)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 font-mono font-black text-amber-700 cursor-not-allowed select-none"
                    />
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Notes</label>
                  <input
                    type="text"
                    placeholder="Optional notes..."
                    value={editDebtForm.notes}
                    onChange={(e) => setEditDebtForm(prev => ({ ...prev, notes: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={isEditDebtSaving}
                    className="flex-1 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0077C0] text-white font-black text-xs shadow-md transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isEditDebtSaving ? 'Saving...' : '✓ Save Changes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingDebtTx(null)}
                    className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )
      })()}

      {/* ================= MODAL: EDIT PAYMENT TRANSACTION ================= */}
      {editingPaymentTx && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-100 space-y-4 my-8 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Pencil className="w-4 h-4" />
                <span>Edit Payment Transaction</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingPaymentTx(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-xs font-bold cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="px-3.5 py-2.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs font-mono font-bold text-[#0091EA]">
              Transaction: {editPaymentForm.ref_no}
            </div>

            <form onSubmit={handleSaveEditPayment} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={editPaymentForm.date}
                    onChange={(e) => setEditPaymentForm(prev => ({ ...prev, date: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Amount ($)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    value={editPaymentForm.amount}
                    onKeyDown={blockNonDecimalKeyDown}
                    onChange={(e) => setEditPaymentForm(prev => ({ ...prev, amount: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Payment Method</label>
                <select
                  value={editPaymentForm.payment_method}
                  onChange={(e) => setEditPaymentForm(prev => ({ ...prev, payment_method: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                >
                  <option value="Cash">Cash</option>
                  <option value="EVC Plus">EVC Plus / Mobile Money</option>
                  <option value="Credit Card">Credit Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Cashier / Received By</label>
                <input
                  type="text"
                  placeholder="e.g. Dr. Ahmed"
                  value={editPaymentForm.cashier}
                  onKeyDown={blockNumberKeyDown}
                  onChange={(e) => setEditPaymentForm(prev => ({ ...prev, cashier: sanitizeNameInput(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Reference Number</label>
                <input
                  type="text"
                  placeholder="e.g. REF-123456"
                  value={editPaymentForm.reference_no}
                  onChange={(e) => setEditPaymentForm(prev => ({ ...prev, reference_no: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Notes</label>
                <input
                  type="text"
                  placeholder="Optional notes..."
                  value={editPaymentForm.notes}
                  onChange={(e) => setEditPaymentForm(prev => ({ ...prev, notes: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isEditPaymentSaving}
                  className="flex-1 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0077C0] text-white font-black text-xs shadow-md transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isEditPaymentSaving ? 'Saving...' : '✓ Save Changes'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingPaymentTx(null)}
                  className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: CUSTOMER LEVEL PAYMENT ================= */}
      {showCustomerPayModal && currentActiveCustomerDetails && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-100 space-y-4 my-8 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4" />
                <span>Customer Debt Payment</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomerPayModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-xs font-bold cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="font-black text-slate-900">{currentActiveCustomerDetails.customer_name} ({currentActiveCustomerDetails.customer_id})</span>
              </div>
              <div className="flex items-center justify-between text-rose-600 font-bold">
                <span>Outstanding Balance:</span>
                <span className="font-mono text-sm font-black">${currentActiveCustomerDetails.remaining_balance.toFixed(2)}</span>
              </div>
            </div>

            <form onSubmit={handleCustomerLevelPaymentSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  PAYMENT AMOUNT ($) * (Max: ${currentActiveCustomerDetails.remaining_balance.toFixed(2)})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max={currentActiveCustomerDetails.remaining_balance}
                  step="0.01"
                  required
                  value={customerPayAmount}
                  onKeyDown={blockNonDecimalKeyDown}
                  onChange={(e) => setCustomerPayAmount(Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value, currentActiveCustomerDetails.remaining_balance)) || 0))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono font-black text-emerald-700 text-sm focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  PAYMENT METHOD
                </label>
                <select
                  value={customerPayMethod}
                  onChange={(e) => setCustomerPayMethod(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900"
                >
                  <option value="Cash">Cash</option>
                  <option value="EVC Plus">EVC Plus / Mobile Money</option>
                  <option value="Credit Card">Credit Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  PAYMENT DATE
                </label>
                <input
                  type="date"
                  required
                  value={customerPayDate}
                  onChange={(e) => setCustomerPayDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  REFERENCE NUMBER (OPTIONAL)
                </label>
                <input
                  type="text"
                  placeholder="e.g. TX-98421 or EVC-REF"
                  value={customerPayReference}
                  onChange={(e) => setCustomerPayReference(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  NOTES (OPTIONAL)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Cleared remaining balance via EVC Plus"
                  value={customerPayNotes}
                  onChange={(e) => setCustomerPayNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCustomerPayModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={customerPayProcessing || customerPayAmount <= 0 || customerPayAmount > currentActiveCustomerDetails.remaining_balance}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-md shadow-emerald-600/25 cursor-pointer disabled:opacity-50 transition-all"
                >
                  {customerPayProcessing ? 'Processing...' : 'Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: RECORD DEBT REPAYMENT ================= */}
      {selectedDebtForRepayment && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-100 space-y-4 my-8 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Banknote className="w-4 h-4" />
                <span>Record Debt Repayment</span>
              </h3>
              <button
                type="button"
                onClick={() => setSelectedDebtForRepayment(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="font-black text-slate-900">{selectedDebtForRepayment.patient_name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Invoice:</span>
                <span className="font-mono font-bold text-[#0091EA]">{selectedDebtForRepayment.invoice_no}</span>
              </div>
              <div className="flex items-center justify-between text-rose-600 font-bold">
                <span>Remaining Balance:</span>
                <span className="font-mono text-sm font-black">${selectedDebtForRepayment.remaining_balance.toFixed(2)}</span>
              </div>
            </div>

            <form onSubmit={handleRecordDebtRepaymentSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  REPAYMENT AMOUNT ($) *
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.1"
                  max={selectedDebtForRepayment.remaining_balance}
                  step="0.1"
                  required
                  value={repaymentAmount}
                  onKeyDown={blockNonDecimalKeyDown}
                  onChange={(e) => setRepaymentAmount(Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value, selectedDebtForRepayment.remaining_balance)) || 0))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono font-black text-emerald-700 text-sm focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  PAYMENT METHOD
                </label>
                <select
                  value={repaymentMethod}
                  onChange={(e) => setRepaymentMethod(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900"
                >
                  <option value="Cash">Cash</option>
                  <option value="EVC Plus">EVC Plus / Mobile Money</option>
                  <option value="Credit Card">Credit Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  RECEIPT REMARKS / NOTES
                </label>
                <input
                  type="text"
                  placeholder="e.g. Paid in full via EVC Plus"
                  value={repaymentNotes}
                  onChange={(e) => setRepaymentNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedDebtForRepayment(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={repaymentProcessing}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-md shadow-emerald-600/25 cursor-pointer disabled:opacity-50"
                >
                  {repaymentProcessing ? 'Recording...' : 'Collect & Update Balance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: PRESCRIPTION BILLING & PAYMENT LEDGER ================= */}
      {selectedPrescriptionForBilling && (
        <PrescriptionBillingModal
          prescription={selectedPrescriptionForBilling}
          medicines={medicines}
          pharmacyPaymentsList={pharmacyPaymentsList}
          onClose={() => setSelectedPrescriptionForBilling(null)}
          onRecordPayment={(rx) => {
            setSelectedPrescriptionForBilling(null)
            openPrescriptionPaymentModal(rx)
          }}
          onPrintReceipt={(receiptData) => {
            setSelectedPharmacyReceipt(receiptData)
          }}
        />
      )}

      {/* ================= MODAL: PRESCRIPTION BILLING & PARTIAL DISPENSING APPROVAL ================= */}
      {selectedPrescriptionForPayment && (() => {
        const hasShortage = rxPricingRows.some(r => r.is_shortage)
        const totalDispenseQty = rxPricingRows.reduce((sum, r) => sum + r.quantity_to_dispense, 0)
        const totalPrescribedQty = rxPricingRows.reduce((sum, r) => sum + r.prescribed_quantity, 0)
        const totalAlreadyDispensed = rxPricingRows.reduce((sum, r) => sum + r.already_dispensed, 0)
        const totalRemainingQty = rxPricingRows.reduce((sum, r) => sum + r.remaining_quantity, 0)
        const totalDispensedAmount = rxPricingRows.reduce((sum, r) => sum + (r.already_dispensed * r.unit_price), 0)
        const totalRemainingAmount = rxPricingRows.reduce((sum, r) => sum + (r.remaining_quantity * r.unit_price), 0)
        const currentDispensingPct = totalPrescribedQty > 0 ? Math.min(100, Math.round((totalAlreadyDispensed / totalPrescribedQty) * 100)) : 0
        const enteredPayAmt = Number(rxPaymentInputAmount) || 0

        const isAlreadyPaid = rxPaymentRemainingBalance <= 0.005

        // Remaining balance after today's payment
        const newBalanceAfter = isAlreadyPaid ? 0 : Math.max(0, Number((rxPaymentRemainingBalance - enteredPayAmt).toFixed(2)))
        const totalRemainingQtyAfter = Math.max(0, totalRemainingQty - totalDispenseQty)
        const primaryDosageForm = rxPricingRows[0]?.dosage_form || 'Tablet'

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-900/75 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white rounded-3xl w-[98vw] max-w-4xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1300px] shadow-2xl border border-slate-200/90 overflow-hidden my-auto flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200">
              {/* Header - Pinned at Top */}
              <div className="px-5 sm:px-7 py-4 sm:py-5 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white shrink-0">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 border border-emerald-400/30 shrink-0">
                    <Pill className="w-6 h-6 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-emerald-400" />
                        Pharmacy Billing &amp; Dispensing Hub
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg md:text-xl font-black text-white tracking-tight truncate">
                      Prescription Payment &amp; Partial Dispensing
                    </h3>
                    <p className="text-xs text-slate-300 font-medium truncate hidden sm:block">
                      Dispensing progress and payment status are tracked independently per clinical protocol.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPrescriptionForPayment(null)}
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-sm font-bold cursor-pointer transition-all border border-white/10 shrink-0 hover:rotate-90"
                  title="Close Modal"
                >
                  ✕
                </button>
              </div>

              {/* Form Container */}
              <form onSubmit={handleApproveAndPayPrescription} className="flex flex-col flex-1 overflow-hidden">
                {/* Scrollable Modal Body */}
                <div className="p-4 sm:p-6 md:p-7 overflow-y-auto space-y-5 text-xs custom-scrollbar">
                  {/* Prescription & Patient Context Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 bg-gradient-to-r from-sky-50/70 via-indigo-50/40 to-slate-50 rounded-2xl border border-sky-200/90 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-sky-100 text-[#0091EA] flex items-center justify-center shrink-0 border border-sky-200">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Prescription Ref</span>
                        <p className="font-mono font-black text-sm text-[#0091EA] truncate">
                          {selectedPrescriptionForPayment.prescription_id || `RX-${selectedPrescriptionForPayment.id}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 md:border-l md:border-sky-200/60 md:pl-4">
                      <div className="w-10 h-10 rounded-xl bg-[#7B1FA2] text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                        {(selectedPrescriptionForPayment.patient_name || 'PT').trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Patient Details</span>
                        <p className="font-black text-slate-900 text-sm truncate">
                          {selectedPrescriptionForPayment.patient_name}
                        </p>
                        <p className="font-mono text-[10.5px] text-[#7B1FA2] font-bold truncate">
                          ID: {selectedPrescriptionForPayment.patient_id}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 md:border-l md:border-sky-200/60 md:pl-4">
                      <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
                        <Stethoscope className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Prescribing Doctor</span>
                        <p className="font-extrabold text-slate-800 text-sm truncate">
                          {selectedPrescriptionForPayment.doctor_name || 'Attending Doctor'}
                        </p>
                        <p className="text-[10.5px] text-emerald-700 font-medium truncate">
                          Clinical Consultation
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Top Summary Cards: Prescribed Total, Dispensed Total, Remaining Total */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-center">
                    <div className="p-4 bg-gradient-to-br from-slate-50 to-indigo-50/30 rounded-2xl border border-slate-200 shadow-2xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Prescribed Total</span>
                        <Receipt className="w-4 h-4 text-slate-400" />
                      </div>
                      <div className="font-mono font-black text-slate-900 text-xl sm:text-2xl">${rxPaymentPrescriptionTotal.toFixed(2)}</div>
                      <span className="text-[10.5px] text-slate-500 block font-semibold mt-1">{totalPrescribedQty} {primaryDosageForm} Total</span>
                    </div>

                    <div className="p-4 bg-gradient-to-br from-emerald-50/80 to-teal-50/50 rounded-2xl border border-emerald-200 shadow-2xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider">Dispensed Total</span>
                        <CircleCheck className="w-4 h-4 text-emerald-600" />
                      </div>
                      <div className="font-mono font-black text-emerald-700 text-xl sm:text-2xl">${totalDispensedAmount.toFixed(2)}</div>
                      <span className="text-[10.5px] text-emerald-600 block font-semibold mt-1">{totalAlreadyDispensed} {primaryDosageForm} ({currentDispensingPct}%)</span>
                    </div>

                    <div className="p-4 bg-gradient-to-br from-rose-50/80 to-amber-50/40 rounded-2xl border border-rose-200 shadow-2xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-black text-rose-700 uppercase tracking-wider">Remaining to Dispense</span>
                        <Clock className="w-4 h-4 text-rose-500" />
                      </div>
                      <div className="font-mono font-black text-rose-700 text-xl sm:text-2xl">${totalRemainingAmount.toFixed(2)}</div>
                      <span className="text-[10.5px] text-rose-600 block font-semibold mt-1">{totalRemainingQty} {primaryDosageForm} Remaining</span>
                    </div>
                  </div>

                  {/* Insufficient Stock Warning Banner */}
                  {hasShortage && (
                    <div className="p-4 bg-gradient-to-r from-amber-50 via-amber-50/80 to-rose-50/50 border border-amber-300/90 rounded-2xl flex items-start gap-3 text-xs text-amber-900 shadow-sm">
                      <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 border border-amber-300">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-black text-amber-900 text-sm">Low Stock Inventory Notice</p>
                        <p className="text-amber-800 text-xs leading-relaxed">
                          One or more prescribed medicines exceed available pharmacy inventory. Partial dispensing will be limited to stock available.
                        </p>
                      </div>
                    </div>
                  )}
                  {/* Prescribed Medicines Itemized List */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <label className="text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Pill className="w-4 h-4 text-[#0091EA]" />
                        <span>Prescribed Medicines &amp; Automatic Pricing</span>
                      </label>
                      <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200 flex items-center gap-1 shadow-2xs">
                        <Lock className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Inventory Unit Prices Locked</span>
                      </span>
                    </div>

                    <div className="border border-slate-200/90 rounded-2xl overflow-hidden bg-white shadow-2xs divide-y divide-slate-100">
                      {rxPricingRows.map((row, idx) => {
                        const alreadyPct = row.prescribed_quantity > 0
                          ? Math.min(100, Math.round((row.already_dispensed / row.prescribed_quantity) * 100))
                          : 0
                        const dispensingNowPct = row.prescribed_quantity > 0
                          ? Math.min(100 - alreadyPct, Math.round((row.quantity_to_dispense / row.prescribed_quantity) * 100))
                          : 0
                        const totalAfterPct = Math.min(100, Math.round(((row.already_dispensed + row.quantity_to_dispense) / row.prescribed_quantity) * 100))

                        return (
                          <div key={idx} className="p-4 sm:p-5 space-y-3.5 bg-white hover:bg-slate-50/60 transition-colors">
                            <div className="flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap">
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-black text-slate-900 text-sm sm:text-base">{row.medication}</span>
                                  {row.strength && (
                                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-mono text-[10.5px] font-bold border border-slate-200">
                                      {row.strength}
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 rounded-lg bg-sky-50 text-[#0091EA] font-extrabold text-[10.5px] border border-sky-200">
                                    {row.dosage_form || 'Capsules'}
                                  </span>
                                </div>
                                
                                {/* Stock Status */}
                                <div>
                                  {row.is_shortage ? (
                                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black text-rose-700 bg-rose-50 px-2.5 py-1 rounded-xl border border-rose-200">
                                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                                      <span>Available: {row.available_stock} | Shortage: {row.shortage}</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200">
                                      <CircleCheck className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Stock Available: {row.available_stock} Units</span>
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Unit Price (Locked) */}
                              <div className="text-right shrink-0 bg-slate-50 sm:bg-transparent p-2 sm:p-0 rounded-xl border sm:border-0 border-slate-200">
                                <span className="text-[10px] font-black text-slate-400 block uppercase tracking-wider">Unit Price</span>
                                <span className="font-mono font-black text-[#0091EA] text-base sm:text-lg">
                                  ${row.unit_price.toFixed(2)}
                                </span>
                              </div>
                            </div>

                            {/* Quantities & Amounts Grid: Prescribed | Already Dispensed | Remaining */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-2xl bg-gradient-to-r from-slate-50 via-slate-50/80 to-slate-50 border border-slate-200/90 text-center">
                              <div className="p-2 bg-white rounded-xl border border-slate-100 shadow-2xs">
                                <span className="text-[9.5px] font-black text-slate-400 uppercase block tracking-wider">Prescribed Quantity</span>
                                <span className="font-mono font-black text-slate-800 text-xs sm:text-sm mt-0.5 block">{row.prescribed_quantity} {row.dosage_form}</span>
                                <span className="text-[10.5px] font-mono text-slate-500 block font-bold mt-0.5">${(row.prescribed_quantity * row.unit_price).toFixed(2)}</span>
                              </div>
                              <div className="p-2 bg-white rounded-xl border border-emerald-100 shadow-2xs">
                                <span className="text-[9.5px] font-black text-emerald-700 uppercase block tracking-wider">Already Dispensed</span>
                                <span className="font-mono font-black text-emerald-700 text-xs sm:text-sm mt-0.5 block">{row.already_dispensed} {row.dosage_form}</span>
                                <span className="text-[10.5px] font-mono text-emerald-600 block font-bold mt-0.5">${(row.already_dispensed * row.unit_price).toFixed(2)} ({alreadyPct}%)</span>
                              </div>
                              <div className="p-2 bg-white rounded-xl border border-rose-100 shadow-2xs">
                                <span className="text-[9.5px] font-black text-rose-600 uppercase block tracking-wider">Remaining Quantity</span>
                                <span className="font-mono font-black text-rose-700 text-xs sm:text-sm mt-0.5 block">{row.remaining_quantity} {row.dosage_form}</span>
                                <span className="text-[10.5px] font-mono text-rose-600 block font-bold mt-0.5">${(row.remaining_quantity * row.unit_price).toFixed(2)}</span>
                              </div>
                            </div>

                            {/* Progress bar */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[10.5px] text-slate-600 font-bold">
                                <span className="flex items-center gap-1">
                                  <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Dispensing Progress</span>
                                </span>
                                <span>
                                  {alreadyPct}% Completed
                                  {row.quantity_to_dispense > 0 && (
                                    <span className="text-emerald-700 font-black ml-1.5 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                      (+{dispensingNowPct}% now → {totalAfterPct}%)
                                    </span>
                                  )}
                                </span>
                              </div>
                              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden flex border border-slate-200/80 p-0.5">
                                <div
                                  className="bg-gradient-to-r from-emerald-600 to-teal-600 h-full rounded-full transition-all duration-300 shadow-2xs"
                                  style={{ width: `${alreadyPct}%` }}
                                  title={`Already Dispensed: ${alreadyPct}%`}
                                />
                                <div
                                  className="bg-gradient-to-r from-emerald-400 to-teal-400 h-full rounded-full transition-all duration-300 animate-pulse ml-0.5"
                                  style={{ width: `${dispensingNowPct}%` }}
                                  title={`Dispensing Today: ${dispensingNowPct}%`}
                                />
                              </div>
                            </div>

                            {/* Dispense This Visit Controls */}
                            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-2">
                                <label className="text-[10.5px] font-black text-slate-700 uppercase tracking-wider">Dispense Now:</label>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    min="0"
                                    max={row.remaining_quantity}
                                    value={row.quantity_to_dispense}
                                    onKeyDown={blockNonIntegerKeyDown}
                                    onChange={(e) => handleRxQuantityToDispenseChange(idx, parseInt(sanitizeIntegerInput(e.target.value, row.remaining_quantity, true), 10) || 0)}
                                    className="w-24 px-3 py-1.5 rounded-xl border border-slate-300 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 font-mono font-black text-sm text-slate-900 text-center shadow-2xs transition-all"
                                  />
                                  <span className="text-[11px] font-bold text-slate-600">{row.dosage_form}</span>
                                </div>
                              </div>

                              {/* Percentage pills for this row */}
                              <div className="flex items-center gap-1.5">
                                {[0.25, 0.5, 0.75, 1.0].map((fraction) => {
                                  const label = fraction === 1.0 ? '100%' : `${fraction * 100}%`
                                  const targetQty = fraction === 1.0 ? row.remaining_quantity : Math.max(1, Math.round(row.remaining_quantity * fraction))
                                  const isSelected = row.quantity_to_dispense === targetQty && targetQty > 0
                                  return (
                                    <button
                                      key={fraction}
                                      type="button"
                                      onClick={() => handleRxQuantityToDispenseChange(idx, targetQty)}
                                      className={`px-3 py-1 rounded-xl text-[10.5px] font-black cursor-pointer transition-all border ${
                                        isSelected
                                          ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-600 shadow-sm'
                                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200/80 hover:scale-105'
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  )
                                })}
                              </div>

                              <div className="text-right text-xs text-slate-600 font-medium">
                                Cost: <span className="font-mono font-black text-slate-900 text-sm">${row.line_total.toFixed(2)}</span>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Payment Amount Input & Automatic Bidirectional Calculation */}
                  <div className="p-4 sm:p-5 bg-gradient-to-r from-sky-50/80 via-indigo-50/50 to-slate-50 rounded-2xl border border-sky-200/90 space-y-3.5 shadow-2xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <label className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                            <CreditCard className="w-4 h-4 text-[#0091EA]" />
                            <span>Payment Amount Received ($)</span>
                          </label>
                          {isAlreadyPaid && (
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black border border-emerald-300 inline-flex items-center gap-1 shadow-2xs">
                              <Check className="w-3 h-3 text-emerald-600" />
                              Paid in Full
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 font-medium mt-0.5">
                          {isAlreadyPaid
                            ? 'This prescription is already paid in full. Select units/percentage to dispense today.'
                            : 'Enter amount patient can afford today. Quantity is auto-calculated: Amount ÷ Unit Price'}
                        </p>
                      </div>

                      {/* Quick percentage presets for the whole prescription */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider mr-1">Quick Select:</span>
                        {[0.25, 0.5, 0.75, 1.0].map((frac) => {
                          const label = frac === 1.0 
                            ? (isAlreadyPaid ? `Full (${totalRemainingQty} ${primaryDosageForm})` : `Full ($${rxPaymentRemainingBalance.toFixed(2)})`)
                            : `${frac * 100}%`
                          return (
                            <button
                              key={frac}
                              type="button"
                              onClick={() => handleRxPercentagePreset(frac)}
                              className={`px-3 py-1.5 rounded-xl border font-black text-xs cursor-pointer transition-all shadow-2xs ${
                                frac === 1.0 
                                  ? 'bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white border-sky-400 shadow-md shadow-sky-500/20 active:scale-95' 
                                  : 'bg-white hover:bg-slate-100 border-slate-300/80 text-slate-700 active:scale-95'
                              }`}
                            >
                              {label}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-mono font-black text-xl">$</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        max={rxPaymentRemainingBalance > 0 ? rxPaymentRemainingBalance : 0}
                        value={rxPaymentInputAmount}
                        onKeyDown={blockNonDecimalKeyDown}
                        onChange={(e) => handleRxPaymentAmountChange(sanitizeDecimalInput(e.target.value, rxPaymentRemainingBalance > 0 ? rxPaymentRemainingBalance : 0))}
                        placeholder="0.00"
                        disabled={isAlreadyPaid}
                        className={`w-full pl-10 pr-4 py-3 rounded-2xl border font-mono font-black text-xl text-slate-900 focus:outline-none focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 shadow-sm transition-all ${
                          isAlreadyPaid 
                            ? 'bg-slate-100/70 border-slate-200 text-slate-500 cursor-not-allowed' 
                            : 'bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border-slate-300/90 focus:from-white focus:to-white'
                        }`}
                      />
                    </div>

                    {/* LIVE PREVIEW BANNER */}
                    {(() => {
                      const cumDispensedAfter = totalAlreadyDispensed + totalDispenseQty
                      const statusAfterPreview = totalRemainingQtyAfter === 0 && cumDispensedAfter > 0
                        ? 'Status: Completed (Fully Dispensed)'
                        : cumDispensedAfter > 0
                          ? `Status: Partially Dispensed (${Math.round((cumDispensedAfter / totalPrescribedQty) * 100)}%)`
                          : 'Status: Pending Dispensing (0%)'

                      return (
                        <div className="p-4 bg-gradient-to-r from-emerald-50 via-teal-50/40 to-slate-50 border border-emerald-300 rounded-2xl space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-emerald-950">
                              <Lightbulb className="w-4 h-4 text-emerald-600" />
                              <span>Preview:</span>
                              <span className="text-emerald-700 underline font-extrabold">
                                &quot;You can dispense {totalDispenseQty} {primaryDosageForm}.&quot;
                              </span>
                            </div>
                            <span className={`text-[10px] font-mono font-black px-2.5 py-1 rounded-xl border ${
                              totalRemainingQtyAfter === 0 
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300 shadow-2xs' 
                                : cumDispensedAfter > 0 
                                  ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-2xs' 
                                  : 'bg-slate-100 text-slate-700 border-slate-300'
                            }`}>
                              {statusAfterPreview}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 text-xs text-emerald-900 border-t border-emerald-200/70 font-medium">
                            <div>
                              Dispensed Today: <strong className="font-mono text-slate-900 font-black">{totalDispenseQty} {primaryDosageForm}</strong>
                            </div>
                            <div>
                              Remaining Later: <strong className="font-mono text-slate-900 font-black">{totalRemainingQtyAfter} {primaryDosageForm}</strong>
                            </div>
                            <div>
                              Outstanding Balance: <strong className="font-mono text-rose-700 font-black">${newBalanceAfter.toFixed(2)}</strong>
                            </div>
                          </div>
                        </div>
                      )
                    })()}
                  </div>

                  {/* Payment Method Selection */}
                  <div className="space-y-1.5">
                    <label className="block text-[10.5px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Banknote className="w-4 h-4 text-emerald-600" />
                      <span>Payment Method</span>
                    </label>
                    <select
                      value={rxPaymentMethod}
                      onChange={(e) => setRxPaymentMethod(e.target.value)}
                      className="w-full px-4 py-3 rounded-2xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 font-bold text-slate-900 cursor-pointer shadow-2xs transition-all"
                    >
                      <option value="Cash">Cash Payment</option>
                      <option value="EVC Plus">EVC Plus / Mobile Money (Sahal, Zaad, Premier)</option>
                      <option value="Credit Card">Credit Card / Debit Card</option>
                      <option value="Bank Transfer">Bank Transfer / Hospital Account</option>
                    </select>
                  </div>
                </div>

                {/* Modal Action Footer - Pinned at Bottom */}
                <div className="px-5 sm:px-7 py-4 bg-gradient-to-r from-slate-50 via-slate-100/60 to-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedPrescriptionForPayment(null)}
                    className="px-6 py-3 rounded-2xl bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-300 shadow-sm transition-all cursor-pointer text-xs sm:text-sm active:scale-95"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={rxPaymentProcessing || (totalDispenseQty <= 0 && (isAlreadyPaid || enteredPayAmt <= 0))}
                    className="flex-1 max-w-md py-3 px-6 rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black shadow-lg shadow-emerald-600/30 hover:shadow-emerald-600/40 cursor-pointer disabled:opacity-50 transition-all flex items-center justify-center gap-2 active:scale-98 text-xs sm:text-sm"
                  >
                    <Check className="w-4 h-4 text-white" />
                    <span>
                      {rxPaymentProcessing 
                        ? 'Processing Dispensation...' 
                        : isAlreadyPaid
                          ? `Approve & Dispense ${totalDispenseQty} ${primaryDosageForm} (Paid in Full)`
                          : totalDispenseQty > 0
                            ? `Approve Payment & Dispense ${totalDispenseQty} ${primaryDosageForm} ($${enteredPayAmt.toFixed(2)})`
                            : `Collect Remaining Balance ($${enteredPayAmt.toFixed(2)})`}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )
      })()}

      {/* ================= MODAL: MEDICINES SOLD LIGHTWEIGHT VIEW ================= */}
      {viewingSaleMedicines && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-slate-100 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xs font-black text-slate-400 uppercase tracking-wider">
                  MEDICINES SOLD
                </h3>
                {viewingSaleMedicines.invoice_no && (
                  <p className="text-xs font-mono font-bold text-[#0091EA]">
                    Invoice #{viewingSaleMedicines.invoice_no}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setViewingSaleMedicines(null)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center text-xs font-bold cursor-pointer transition-colors"
                title="Close"
              >
                ✕
              </button>
            </div>

            <div className="py-2 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
              <ol className="space-y-2">
                {viewingSaleMedicines.medicines.map((medName, idx) => (
                  <li
                    key={idx}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100/90 text-xs font-bold text-slate-800"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#0091EA]/15 text-[#0091EA] flex items-center justify-center text-xs font-black shrink-0">
                      {idx + 1}
                    </span>
                    <span className="truncate">{medName}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingSaleMedicines(null)}
                className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: POS SALE OFFICIAL RECEIPT ================= */}
      {selectedSaleReceipt && (() => {
        const saleData = resolveSaleReceiptData(selectedSaleReceipt)
        const dateObj = new Date(saleData.created_at || Date.now())
        const formattedDate = isNaN(dateObj.getTime()) ? new Date().toLocaleDateString('en-US', {
          weekday: 'short',
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        }) : dateObj.toLocaleDateString('en-US', {
          weekday: 'short',
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        })
        const formattedTime = isNaN(dateObj.getTime()) ? new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        }) : dateObj.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        })

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200/80 overflow-hidden my-auto animate-fade-in flex flex-col max-h-[92vh]">
              
              {/* Modal Header Banner */}
              <div className="p-4 sm:p-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-emerald-50/40 to-slate-50 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-white p-1 border border-slate-200/80 shadow-xs flex items-center justify-center shrink-0">
                    <img
                      src="/naafic-logo.png"
                      alt="NAAFIC Hospital Logo"
                      className="w-full h-full object-contain"
                      onError={(e) => {
                        (e.currentTarget as HTMLElement).style.display = 'none';
                        const fb = e.currentTarget.parentElement?.querySelector('.sale-logo-fb') as HTMLElement;
                        if (fb) fb.style.display = 'flex';
                      }}
                    />
                    <div className="sale-logo-fb hidden w-full h-full rounded-xl bg-rose-700 text-white items-center justify-center text-lg font-black">
                      ✓
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm sm:text-base font-black text-slate-900 tracking-tight">
                        NAAFIC SPECIALIST HOSPITAL
                      </h3>
                      <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Official Pharmacy Receipt
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium">
                      POS Over-the-Counter Sales • Dispensary Department
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSaleReceipt(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center text-xs font-bold transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Scrollable Receipt Body */}
              <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs">
                
                {/* Invoice Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Receipt / Invoice No</span>
                    <span className="font-mono text-sm font-black text-emerald-700">#{saleData.invoice_no}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Date & Time</span>
                    <span className="font-semibold text-slate-800">{formattedDate} • {formattedTime}</span>
                  </div>
                </div>

                {/* Customer Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Customer</span>
                    <span className="font-black text-slate-900 text-xs sm:text-sm">{saleData.patient_name}</span>
                    <span className="font-mono text-slate-500 text-[11px] block">ID: {saleData.patient_id}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Cashier / Pharmacist</span>
                    <span className="font-bold text-slate-800">{saleData.pharmacist_name || 'Staff Pharmacist'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Payment Method</span>
                    <span className="inline-flex items-center gap-1 font-bold text-slate-900 bg-white px-2.5 py-0.5 rounded-lg border border-slate-200 mt-0.5">
                      <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{saleData.payment_method || 'Cash'}</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Payment Status</span>
                    <span className="inline-flex items-center gap-1 font-black text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200 mt-0.5">
                      ✓ Paid in Full
                    </span>
                  </div>
                </div>

                {/* Reason / Purpose */}
                <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200/60 space-y-1">
                  <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wider block">
                    Payment Reason / Purpose:
                  </span>
                  <p className="font-bold text-slate-800 text-xs leading-relaxed">
                    {saleData.reason}
                  </p>
                </div>

                {/* Itemized Table */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block px-1">
                    Purchased Items:
                  </span>
                  <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-100/80 text-slate-600 font-extrabold text-[10px] uppercase border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3 text-center w-8">#</th>
                          <th className="py-2 px-3">Medicine Item</th>
                          <th className="py-2 px-3 text-center">Qty</th>
                          <th className="py-2 px-3 text-right">Unit Price</th>
                          <th className="py-2 px-3 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(saleData.items || []).map((it: any, idx: number) => {
                          const medName = it.medication || it.medicine_name || it.name || 'Medicine Item'
                          const qty = Number(it.quantity_dispensed ?? it.quantity ?? 1)
                          const uPrice = Number(it.unit_price ?? it.price ?? 0)
                          const lineTot = Number(it.subtotal ?? (uPrice * qty))
                          return (
                            <tr key={idx} className="hover:bg-slate-50/50">
                              <td className="py-2 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                              <td className="py-2 px-3 font-bold text-slate-900">{medName}</td>
                              <td className="py-2 px-3 text-center font-mono font-bold text-slate-800">{qty}</td>
                              <td className="py-2 px-3 text-right font-mono text-slate-600">${uPrice.toFixed(2)}</td>
                              <td className="py-2 px-3 text-right font-mono font-black text-slate-900">${lineTot.toFixed(2)}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Financial Summary */}
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex justify-between text-slate-600 font-semibold">
                    <span>Subtotal:</span>
                    <span className="font-mono font-bold text-slate-900">${Number(saleData.total_amount || saleData.amount || 0).toFixed(2)}</span>
                  </div>
                  {Number(saleData.discount || 0) > 0 && (
                    <div className="flex justify-between text-red-600 font-semibold">
                      <span>Discount:</span>
                      <span className="font-mono font-bold">-${Number(saleData.discount).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="border-t border-slate-200 pt-2 flex justify-between items-center text-sm font-black bg-emerald-50/80 p-2.5 rounded-xl border border-emerald-200">
                    <div className="flex items-center gap-1.5 text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>TOTAL PAID:</span>
                    </div>
                    <span className="font-mono text-emerald-700 text-lg font-black">${Number(saleData.amount || 0).toFixed(2)}</span>
                  </div>
                </div>

                {/* Notice & Verification */}
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[10px] text-slate-500 text-center space-y-0.5">
                  <p className="font-semibold text-slate-700">
                    Dispensed medications cannot be returned without medical authorization.
                  </p>
                  <p>Thank you for choosing NAAFIC SPECIALIST HOSPITAL.</p>
                </div>
              </div>

              {/* Modal Action Buttons */}
              <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedSaleReceipt(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs cursor-pointer transition-colors"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    printPharmacyReceiptPure(saleData)
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md shadow-emerald-600/25 cursor-pointer flex items-center justify-center gap-2 transition-transform active:scale-95"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Receipt</span>
                </button>
              </div>

            </div>
          </div>
        )
      })()}

      {/* ================= MODAL: PRESCRIPTION OFFICIAL RECEIPT ================= */}
      {selectedPharmacyReceipt && (() => {
        const receiptData = resolvePharmacyReceiptData(selectedPharmacyReceipt)
        const dateObj = new Date(receiptData.created_at || Date.now())
        const formattedDate = isNaN(dateObj.getTime()) ? new Date().toLocaleDateString('en-US', {
          weekday: 'short',
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        }) : dateObj.toLocaleDateString('en-US', {
          weekday: 'short',
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        })
        const formattedTime = isNaN(dateObj.getTime()) ? new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        }) : dateObj.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        })
        const isPaidFull = (receiptData.remaining_balance || 0) <= 0 || (receiptData.status || '').toLowerCase().includes('paid')

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200/80 overflow-hidden my-auto animate-fade-in flex flex-col max-h-[92vh]">
              
              {/* Modal Header Banner */}
              <div className="p-4 sm:p-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-sky-50/40 to-slate-50 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-white p-1 border border-slate-200/80 shadow-xs flex items-center justify-center shrink-0">
                    <img
                      src="/naafic-logo.png"
                      alt="NAAFIC Hospital Logo"
                      className="w-full h-full object-contain"
                      onError={(e) => {
                        (e.currentTarget as HTMLElement).style.display = 'none';
                        const fb = e.currentTarget.parentElement?.querySelector('.rx-logo-fb') as HTMLElement;
                        if (fb) fb.style.display = 'flex';
                      }}
                    />
                    <div className="rx-logo-fb hidden w-full h-full rounded-xl bg-[#961049] text-white items-center justify-center text-lg font-black">
                      ✚
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm sm:text-base font-black text-slate-900 tracking-tight">
                        NAAFIC SPECIALIST HOSPITAL
                      </h3>
                      <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                        {isPaidFull ? '✓ Paid in Full' : 'Partial Payment'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Dispensary & Pharmacy Services • Official Payment Receipt
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPharmacyReceipt(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center text-xs font-bold transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Scrollable Receipt Body */}
              <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs">
                
                {/* Invoice Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Receipt / Invoice No</span>
                    <span className="font-mono text-sm font-black text-[#0091EA]">#{receiptData.invoice_no}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Date & Time</span>
                    <span className="font-semibold text-slate-800">{formattedDate} • {formattedTime}</span>
                  </div>
                </div>

                {/* Patient & Doctor Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Patient</span>
                    <span className="font-black text-slate-900 text-xs sm:text-sm">{receiptData.patient_name}</span>
                    <span className="font-mono text-slate-500 text-[11px] block">ID: {receiptData.patient_id}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Prescribing Doctor</span>
                    <span className="font-bold text-slate-800">{receiptData.doctor_name || 'Hospital Physician'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Served By / Pharmacist</span>
                    <span className="font-bold text-slate-800">{receiptData.pharmacist_name || 'Hassan Omar (Pharmacist)'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Payment Method</span>
                    <span className="inline-flex items-center gap-1 font-bold text-slate-900 bg-white px-2.5 py-0.5 rounded-lg border border-slate-200 mt-0.5">
                      <CreditCard className="w-3.5 h-3.5 text-[#0091EA]" />
                      <span>{receiptData.payment_method || 'Cash'}</span>
                    </span>
                  </div>
                  {receiptData.prescription_id && (
                    <div className="sm:col-span-2 pt-1 border-t border-slate-200/60 flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Prescription Reference:</span>
                      <span className="font-mono font-bold text-[#0091EA]">{receiptData.prescription_id}</span>
                    </div>
                  )}
                </div>

                {/* Reason / Purpose */}
                <div className="p-3 rounded-2xl bg-sky-50 border border-sky-100/80 space-y-1">
                  <span className="text-[10px] font-black text-[#0091EA] uppercase tracking-wider block">
                    Payment Reason / Purpose:
                  </span>
                  <p className="font-bold text-slate-800 text-xs leading-relaxed">
                    {receiptData.reason}
                  </p>
                </div>

                {/* Itemized Table */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block px-1">
                    Dispensed Medications & Bill Items:
                  </span>
                  <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-100/80 text-slate-600 font-extrabold text-[10px] uppercase border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3 text-center w-8">#</th>
                          <th className="py-2 px-3">Medication</th>
                          <th className="py-2 px-3 text-center">Quantity</th>
                          <th className="py-2 px-3 text-right">Unit Price</th>
                          <th className="py-2 px-3 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(receiptData.items || []).map((it: any, idx: number) => {
                          const medName = it.medication || it.medicine_name || it.name || 'Prescription Item'
                          const strength = it.strength ? ` (${it.strength})` : ''
                          const form = it.dosage_form ? ` • ${it.dosage_form}` : ''
                          const qty = Number(it.quantity_dispensed ?? it.quantity ?? 1)
                          const uPrice = Number(it.unit_price ?? it.price ?? 0)
                          const lineTot = Number(it.subtotal ?? (uPrice * qty))
                          return (
                            <tr key={idx} className="hover:bg-slate-50/50">
                              <td className="py-2 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                              <td className="py-2 px-3">
                                <span className="font-bold text-slate-900 block">{medName}</span>
                                {(strength || form) && (
                                  <span className="text-[10px] text-slate-400 block">{strength}{form}</span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-center font-mono font-bold text-slate-800">{qty}</td>
                              <td className="py-2 px-3 text-right font-mono text-slate-600">${uPrice.toFixed(2)}</td>
                              <td className="py-2 px-3 text-right font-mono font-black text-slate-900">${lineTot.toFixed(2)}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Financial Summary */}
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex justify-between text-slate-600 font-semibold">
                    <span>Subtotal:</span>
                    <span className="font-mono font-bold text-slate-900">${Number(receiptData.total_amount || receiptData.amount || 0).toFixed(2)}</span>
                  </div>
                  {Number(receiptData.discount || 0) > 0 && (
                    <div className="flex justify-between text-red-600 font-semibold">
                      <span>Discount:</span>
                      <span className="font-mono font-bold">-${Number(receiptData.discount).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="border-t border-slate-200 pt-2 flex justify-between items-center text-sm font-black bg-emerald-50/80 p-2.5 rounded-xl border border-emerald-200">
                    <div className="flex items-center gap-1.5 text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>TOTAL PAID:</span>
                    </div>
                    <span className="font-mono text-emerald-700 text-lg font-black">${Number(receiptData.amount || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-xs font-bold pt-0.5">
                    <span className="text-slate-500">Remaining Balance:</span>
                    <span className={`font-mono ${Number(receiptData.remaining_balance || 0) > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                      ${Number(receiptData.remaining_balance || 0).toFixed(2)} {Number(receiptData.remaining_balance || 0) <= 0 ? '✓ (Fully Paid)' : ''}
                    </span>
                  </div>
                </div>

                {/* Notice & Verification */}
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[10px] text-slate-500 text-center space-y-0.5">
                  <p className="font-semibold text-slate-700">
                    Dispensed medications cannot be returned without medical authorization.
                  </p>
                  <p>Thank you for choosing NAAFIC SPECIALIST HOSPITAL.</p>
                </div>
              </div>

              {/* Modal Action Buttons */}
              <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedPharmacyReceipt(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs cursor-pointer transition-colors"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    printPharmacyReceiptPure(receiptData)
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-black text-xs shadow-md shadow-[#0091EA]/25 cursor-pointer flex items-center justify-center gap-2 transition-transform active:scale-95"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Receipt</span>
                </button>
              </div>

            </div>
          </div>
        )
      })()}

      {/* ================= MODAL: REQUEST REORDER / RESTOCK TO ADMIN ================= */}
      {showReorderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden my-auto animate-fade-in">
            <div className="p-5 bg-gradient-to-r from-[#0F2D59] via-[#0047AB] to-[#7A1638] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <RefreshCw className="w-4 h-4" />
                  <span>Request Medicine Reorder (To Admin)</span>
                </h3>
                <p className="text-[11px] text-sky-100 mt-0.5">
                  Send low-stock / out-of-stock reorder request directly to Hospital Administration for procurement.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReorderModal(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center text-xs font-bold cursor-pointer"
              >✕</button>
            </div>

            <form onSubmit={handleSubmitReorderRequest} className="p-5 space-y-4">
              <div>
                <label className="block text-[10.5px] font-extrabold uppercase text-slate-600 mb-1">
                  Select Medicine (or Type Name) *
                </label>
                <select
                  value={medicines.some(m => m.name === reorderForm.item_name) ? reorderForm.item_name : '__CUSTOM__'}
                  onChange={e => {
                    if (e.target.value === '__CUSTOM__') {
                      setReorderForm(prev => ({ ...prev, item_id: undefined, item_name: '' }))
                    } else {
                      const found = medicines.find(m => m.name === e.target.value)
                      if (found) openReorderModalForMedicine(found)
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 mb-2"
                >
                  <option value="__CUSTOM__">-- Choose from Hospital Formulary or type below --</option>
                  {medicines.map(m => (
                    <option key={m.id} value={m.name}>
                      {m.name} {m.strength || ''} — Stock: {m.quantity} ({m.status})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Medicine name (e.g., Amoxicillin 500mg)"
                  value={reorderForm.item_name}
                  onChange={e => setReorderForm(prev => ({ ...prev, item_name: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-extrabold uppercase text-slate-600 mb-1">
                    Quantity Needed *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={reorderForm.quantity_requested}
                    onKeyDown={blockNonIntegerKeyDown}
                    onChange={e => setReorderForm(prev => ({ ...prev, quantity_requested: Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, 100000), 10) || 1) }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-extrabold uppercase text-slate-600 mb-1">
                    Urgency Level
                  </label>
                  <select
                    value={reorderForm.urgency}
                    onChange={e => setReorderForm(prev => ({ ...prev, urgency: e.target.value as any }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High (Low Stock)</option>
                    <option value="Urgent">Urgent (Out of Stock)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-extrabold uppercase text-slate-600 mb-1">
                  Reason / Clinical Note for Admin
                </label>
                <textarea
                  rows={2}
                  value={reorderForm.reason}
                  onChange={e => setReorderForm(prev => ({ ...prev, reason: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800"
                />
              </div>

              <div className="p-3 rounded-xl bg-sky-50 border border-sky-100 text-[11px] text-sky-800 font-medium">
                Once Hospital Administration approves and creates a Purchase Order with approved pricing, it will appear in your <strong>Supplier Purchase Center</strong> for receiving directly into POS.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowReorderModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reorderSubmitting}
                  className="px-5 py-2 rounded-xl bg-[#0F2D59] hover:bg-[#0A1F3D] text-white font-extrabold text-xs shadow-md cursor-pointer disabled:opacity-50"
                >
                  {reorderSubmitting ? 'Sending...' : '📤 Send Reorder Request to Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: CENTRALIZED INVENTORY (DISABLED IN PHARMACY — ADMIN PROCUREMENT ONLY) ================= */}
      {false && showUnifiedAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 md:p-6 bg-slate-900/60 backdrop-blur-xs overflow-hidden">
          <div className="bg-white rounded-none sm:rounded-3xl max-w-5xl w-full h-[100dvh] sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl border-0 sm:border sm:border-slate-100/80 overflow-hidden animate-fade-in">
            
            {/* Modal Header */}
            {/* DESKTOP & TABLET HEADER (Hidden on mobile < sm) */}
            <div className="hidden sm:flex shrink-0 px-6 py-4 bg-white border-b border-slate-100 items-center justify-between gap-3 z-10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#0091EA] text-white flex items-center justify-center text-xl font-bold shadow-md shadow-[#0091EA]/25 shrink-0">
                  {modalViewMode === 'IMPORT_EXCEL' ? <FileText className="w-5 h-5" /> : modalViewMode === 'ADD_NEW' ? <Plus className="w-5 h-5" /> : <Package className="w-5 h-5" />}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#0091EA] bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-100">
                      Central Inventory Hub
                    </span>
                    {modalViewMode !== 'RECEIVE_STOCK' && (
                      <span className="text-[10px] font-bold text-slate-400 truncate">
                        • Mode: {modalViewMode === 'ADD_NEW' ? 'Registration' : 'Spreadsheet Import'}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-black text-slate-900 mt-0.5 truncate">
                    {modalViewMode === 'ADD_NEW'
                      ? 'Register New Medicine Master'
                      : modalViewMode === 'IMPORT_EXCEL'
                      ? 'Import Medicines via Excel / CSV'
                      : 'Receive Stock for Medicine'}
                  </h3>
                </div>
              </div>

              {/* Top-Right Action Controls */}
              <div className="flex items-center gap-2 flex-wrap justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setShowScannerModal(true)}
                  className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-sky-50 text-slate-700 hover:text-[#0091EA] border border-slate-200/80 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 active:scale-95 shadow-2xs shrink-0"
                  title=" Open Barcode Scanner (auto-selects existing or prefills new registration)"
                >
                  <ScanBarcode className="w-4 h-4" />
                  <span>Scan Barcode</span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalViewMode('IMPORT_EXCEL')}
                  className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 active:scale-95 shadow-2xs shrink-0 ${
                    modalViewMode === 'IMPORT_EXCEL'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-emerald-600/20'
                      : 'bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border-slate-200/80'
                  }`}
                  title="Bulk import from Excel (.xlsx, .xls) or CSV"
                >
                  <FileText className="w-4 h-4" />
                  <span>Import CSV</span>
                </button>

                {modalViewMode !== 'ADD_NEW' && (
                  <button
                    type="button"
                    onClick={() => {
                      setModalViewMode('ADD_NEW')
                      setSelectedExistingMedId('')
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#0091EA] text-white border border-[#0091EA] font-black text-xs flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 active:scale-95 shadow-md shadow-[#0091EA]/25 shrink-0"
                    title="Register a brand new medicine into formulary"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add New Medicine</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowUnifiedAddModal(false)
                    setModalViewMode('RECEIVE_STOCK')
                  }}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center text-sm font-black cursor-pointer transition-all ml-1 shrink-0"
                  title="Close Modal"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* MOBILE HEADER (Visible only on < sm, max-height ~58px) */}
            <div className="flex sm:hidden shrink-0 px-4 py-2.5 bg-white border-b border-slate-100 items-center justify-between gap-2 z-10">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#0091EA] text-white flex items-center justify-center text-base font-bold shadow-xs shrink-0">
                  {modalViewMode === 'IMPORT_EXCEL' ? <FileText className="w-5 h-5" /> : <Package className="w-5 h-5" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-slate-900 leading-tight truncate">
                    {modalViewMode === 'ADD_NEW'
                      ? 'Register New Medicine'
                      : modalViewMode === 'IMPORT_EXCEL'
                      ? 'Import CSV / Excel'
                      : 'Receive Stock'}
                  </h3>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0091EA] block leading-tight">
                    Central Inventory Hub
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowScannerModal(true)}
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-sky-50 text-slate-700 text-xs font-bold border border-slate-200"
                  title="Scan Barcode"
                >
                  
                </button>
                {modalViewMode !== 'IMPORT_EXCEL' && (
                  <button
                    type="button"
                    onClick={() => setModalViewMode('IMPORT_EXCEL')}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 text-xs font-bold border border-slate-200"
                    title="Import CSV"
                  >
                   
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowUnifiedAddModal(false)
                    setModalViewMode('RECEIVE_STOCK')
                  }}
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center text-xs font-black ml-0.5"
                  title="Close Modal"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Sub-Header Navigation / Return to Receive Stock if in Sub-Tool */}
            {modalViewMode !== 'RECEIVE_STOCK' && (
              <div className="shrink-0">
                {/* Desktop sub-header */}
                <div className="hidden sm:flex px-6 py-2.5 bg-sky-50/70 border-b border-sky-100 items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Switch back to stock receiving for existing catalog medicines anytime:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setModalViewMode('RECEIVE_STOCK')
                      setDetectedDuplicate(null)
                    }}
                    className="px-3 py-1 rounded-xl bg-white hover:bg-sky-100 text-[#0091EA] border border-sky-200 text-xs font-black cursor-pointer transition-all shadow-2xs shrink-0"
                  >
                    ← Back to Receive Stock
                  </button>
                </div>

                {/* Mobile sub-header (Single compact line) */}
                <div className="flex sm:hidden px-4 py-1.5 bg-sky-50/70 border-b border-sky-100 items-center justify-start">
                  <button
                    type="button"
                    onClick={() => {
                      setModalViewMode('RECEIVE_STOCK')
                      setDetectedDuplicate(null)
                    }}
                    className="text-[11px] font-bold text-[#0091EA] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    ← Back to Receive Stock
                  </button>
                </div>
              </div>
            )}

            {/* ================= VIEW 1: RECEIVE STOCK FOR EXISTING MEDICINE ================= */}
            {modalViewMode === 'RECEIVE_STOCK' && (
              <form onSubmit={(e) => handleReceiveStockSubmit(e, false)} className="flex flex-col flex-1 min-h-0">
                {/* Scrollable Content Area */}
                <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-5 overscroll-contain">
                  
                  {/* Step 1: Medicine Search & Selection Box */}
                  <div className="p-3.5 sm:p-4 bg-slate-50/90 rounded-2xl border border-slate-200 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <label className="text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <span>1. SELECT MEDICINE FROM FORMULARY</span>
                        <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[10px] font-bold text-slate-400">
                        {medicines.length} registered medicines in catalog
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div>
                        <input
                          type="text"
                          placeholder="Filter by name, brand, strength..."
                          value={existingMedSearch}
                          onChange={(e) => setExistingMedSearch(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                        />
                      </div>
                      <div>
                        <select
                          value={selectedExistingMedId}
                          onChange={(e) => {
                            const medId = e.target.value
                            setSelectedExistingMedId(medId)
                            if (medId) {
                              const med = medicines.find(m => String(m.id) === String(medId))
                              if (med) {
                                setReceiveStockForm(prev => ({
                                  ...prev,
                                  batch_number: prev.batch_number || `BAT-${Date.now().toString().slice(-4)}`,
                                  quantity: prev.quantity || 100,
                                  min_threshold: med.min_threshold || 20,
                                  expiry_date: prev.expiry_date || '2028-06-30',
                                  supplier: med.supplier || prev.supplier || '',
                                  purchase_date: prev.purchase_date || new Date().toISOString().split('T')[0],
                                  purchase_price: med.purchase_price !== undefined && med.purchase_price > 0 ? med.purchase_price : prev.purchase_price,
                                  selling_price: med.selling_price !== undefined && med.selling_price > 0 ? med.selling_price : prev.selling_price,
                                  invoice_number: prev.invoice_number || '',
                                  notes: prev.notes || ''
                                }))
                              }
                            }
                          }}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                        >
                          <option value="">-- Choose Medicine to Receive Stock --</option>
                          {medicines
                            .filter(m => {
                              if (!existingMedSearch.trim()) return true
                              const query = existingMedSearch.toLowerCase().trim()
                              return (
                                m.name.toLowerCase().includes(query) ||
                                (m.generic_name && m.generic_name.toLowerCase().includes(query)) ||
                                (m.brand && m.brand.toLowerCase().includes(query)) ||
                                (m.strength && m.strength.toLowerCase().includes(query))
                              )
                            })
                            .map(m => (
                              <option key={m.id} value={m.id}>
                                {m.name} {m.strength || ''} ({m.dosage_form}) • Current Stock: {m.quantity}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {!selectedExistingMedicine ? (
                    <div className="p-8 sm:p-12 bg-slate-50/50 rounded-2xl sm:rounded-3xl border-2 border-dashed border-slate-200 text-center space-y-3">
                      <Pill className="w-9 h-9 block mx-auto" />
                      <h4 className="text-sm font-black text-slate-800">No Medicine Selected Yet</h4>
                      <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
                        Select an existing medicine from the dropdown above to view its formulary profile and receive new stock batches.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-5 text-xs">
                      
                      {/* Step 2: Selected Medicine Display (8 Fields) */}
                      <div className="bg-gradient-to-br from-sky-50/90 to-slate-50 p-4 sm:p-5 rounded-2xl border border-sky-200/70 shadow-xs space-y-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-xl bg-[#0091EA] text-white flex items-center justify-center text-sm font-bold shadow-xs shrink-0">
                              
                            </span>
                            <div className="min-w-0">
                              <span className="text-[10px] font-black uppercase tracking-wider text-[#0091EA] bg-white px-2 py-0.5 rounded border border-sky-100">
                                Selected Medicine Overview
                              </span>
                              <h4 className="text-sm sm:text-base font-black text-slate-900 leading-snug mt-0.5 truncate">
                                {selectedExistingMedicine.name}
                              </h4>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedExistingMedId('')}
                            className="text-[11px] font-bold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 cursor-pointer transition-all shrink-0"
                          >
                            Change Medicine ✕
                          </button>
                        </div>

                        {/* 8 Required Overview Fields */}
                        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 pt-1">
                          <div className="bg-white p-2.5 rounded-xl border border-sky-100/80 shadow-2xs min-w-0">
                            <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                              Medicine Name
                            </span>
                            <span className="text-xs font-bold text-slate-900 truncate block mt-0.5" title={selectedExistingMedicine.name}>
                              {selectedExistingMedicine.name}
                            </span>
                          </div>

                          <div className="bg-white p-2.5 rounded-xl border border-sky-100/80 shadow-2xs min-w-0">
                            <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                              Generic Name
                            </span>
                            <span className="text-xs font-bold text-slate-700 truncate block mt-0.5" title={selectedExistingMedicine.generic_name || '—'}>
                              {selectedExistingMedicine.generic_name || '—'}
                            </span>
                          </div>

                          <div className="bg-white p-2.5 rounded-xl border border-sky-100/80 shadow-2xs min-w-0">
                            <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                              Form
                            </span>
                            <span className="text-xs font-bold text-slate-800 truncate block mt-0.5">
                              {selectedExistingMedicine.dosage_form}
                            </span>
                          </div>

                          <div className="bg-white p-2.5 rounded-xl border border-sky-100/80 shadow-2xs min-w-0">
                            <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                              Strength
                            </span>
                            <span className="text-xs font-bold text-slate-800 truncate block mt-0.5">
                              {selectedExistingMedicine.strength || '—'}
                            </span>
                          </div>

                          <div className="bg-white p-2.5 rounded-xl border border-sky-100/80 shadow-2xs min-w-0">
                            <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                              Current Stock
                            </span>
                            <span className="text-xs font-black text-[#0091EA] truncate block mt-0.5">
                              {selectedExistingMedicine.quantity.toLocaleString()} units
                            </span>
                          </div>

                          <div className="bg-white p-2.5 rounded-xl border border-sky-100/80 shadow-2xs min-w-0">
                            <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                              Reorder Level
                            </span>
                            <span className="text-xs font-black text-amber-700 truncate block mt-0.5">
                              {selectedExistingMedicine.min_threshold} units
                            </span>
                          </div>

                          <div className="bg-white p-2.5 rounded-xl border border-sky-100/80 shadow-2xs min-w-0">
                            <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                              Supplier
                            </span>
                            <span className="text-xs font-bold text-slate-700 truncate block mt-0.5" title={selectedExistingMedicine.supplier || '—'}>
                              {selectedExistingMedicine.supplier || '—'}
                            </span>
                          </div>

                          <div className="bg-white p-2.5 rounded-xl border border-sky-100/80 shadow-2xs min-w-0">
                            <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                              Last Purchase Price
                            </span>
                            <span className="text-xs font-mono font-black text-emerald-700 truncate block mt-0.5">
                              ${Number(selectedExistingMedicine.purchase_price || 0).toFixed(2)}
                            </span>
                          </div>
                        </div>

                        {/* Active batches quick summary (wrapped pills, no overflow) */}
                        {selectedMedExistingBatches.length > 0 && (
                          <div className="pt-2 border-t border-sky-200/60 flex items-start gap-2 flex-wrap text-[11px]">
                            <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px] shrink-0 pt-0.5">
                              Active Batches ({selectedMedExistingBatches.length}):
                            </span>
                            <div className="flex flex-wrap gap-1.5 flex-1 min-w-0">
                              {selectedMedExistingBatches.slice(0, 6).map(b => (
                                <span key={b.id} className="font-mono bg-white px-2 py-0.5 rounded-md border border-sky-100 text-slate-700 text-[10px] shadow-2xs">
                                  {b.batch_number} • {b.quantity} qty • Exp {b.expiry_date}
                                </span>
                              ))}
                              {selectedMedExistingBatches.length > 6 && (
                                <span className="text-[10px] text-slate-500 font-bold self-center">
                                  +{selectedMedExistingBatches.length - 6} more
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Live Automatic Calculations Banner */}
                      {(() => {
                        const qtyVal = Math.max(0, Number(receiveStockForm.quantity) || 0)
                        const costVal = Math.max(0, Number(receiveStockForm.purchase_price) || 0)
                        const stockAfterReceive = (selectedExistingMedicine.quantity || 0) + qtyVal
                        const totalPurchaseCost = qtyVal * costVal
                        return (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 bg-gradient-to-r from-sky-50 via-emerald-50/40 to-emerald-50 rounded-2xl border border-sky-200/80 shadow-2xs">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-[#0091EA] text-white flex items-center justify-center text-lg font-bold shrink-0 shadow-xs">
                                
                              </div>
                              <div className="min-w-0">
                                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                                  Live Calculation: Stock After Receive
                                </span>
                                <div className="flex items-baseline gap-1.5 mt-0.5 flex-wrap">
                                  <span className="text-xs font-semibold text-slate-500">
                                    {selectedExistingMedicine.quantity} + {qtyVal} =
                                  </span>
                                  <span className="text-sm font-black text-[#0091EA]">
                                    {stockAfterReceive.toLocaleString()} Units
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 md:border-l md:border-slate-200/80 md:pl-4 border-t md:border-t-0 border-slate-200/60 pt-2.5 md:pt-0">
                              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-lg font-bold shrink-0 shadow-xs">
                                
                              </div>
                              <div className="min-w-0">
                                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                                  Live Calculation: Total Purchase Cost
                                </span>
                                <div className="flex items-baseline gap-1.5 mt-0.5 flex-wrap">
                                  <span className="text-xs font-semibold text-slate-500">
                                    {qtyVal} × ${costVal.toFixed(2)} =
                                  </span>
                                  <span className="text-sm font-black font-mono text-emerald-700">
                                    ${totalPurchaseCost.toFixed(2)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        )
                      })()}

                      {/* Receive Stock Form Fields */}
                      <div className="space-y-3.5 p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
                        <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-700 pb-1.5 border-b border-slate-100 flex items-center gap-1.5">
                          <span>2. RECEIVE STOCK ENTRY DETAILS</span>
                          <span className="text-slate-400 font-normal normal-case">(Fill batch and pricing information)</span>
                        </h5>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              BATCH NUMBER *
                            </label>
                            <input
                              type="text"
                              required
                              placeholder="e.g. BAT-2026-09 or LOT-901"
                              value={receiveStockForm.batch_number}
                              onChange={(e) => setReceiveStockForm({ ...receiveStockForm, batch_number: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              EXPIRY DATE * <span className="text-slate-400 font-normal">(Must be in future)</span>
                            </label>
                            <input
                              type="date"
                              required
                              min={new Date(Date.now() + 86400000).toISOString().split('T')[0]}
                              value={receiveStockForm.expiry_date}
                              onChange={(e) => setReceiveStockForm({ ...receiveStockForm, expiry_date: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              QUANTITY RECEIVED *
                            </label>
                            <input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              required
                              value={receiveStockForm.quantity}
                              onKeyDown={blockNonIntegerKeyDown}
                              onChange={(e) => setReceiveStockForm({ ...receiveStockForm, quantity: Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, 1000000), 10) || 1) })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              REORDER LEVEL (UNITS) *
                            </label>
                            <input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              required
                              value={receiveStockForm.min_threshold}
                              onKeyDown={blockNonIntegerKeyDown}
                              onChange={(e) => setReceiveStockForm({ ...receiveStockForm, min_threshold: Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, 100000), 10) || 1) })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-amber-900 uppercase tracking-wider mb-1">
                              UNIT PURCHASE COST ($) {!canEditMedicinePrices ? '🔒' : '*'}
                            </label>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              required
                              readOnly={!canEditMedicinePrices}
                              disabled={!canEditMedicinePrices}
                              value={receiveStockForm.purchase_price}
                              onKeyDown={blockNonDecimalKeyDown}
                              onChange={(e) => canEditMedicinePrices && setReceiveStockForm({ ...receiveStockForm, purchase_price: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                              className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-900 focus:outline-none ${!canEditMedicinePrices ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-slate-50 focus:ring-2 focus:ring-[#0091EA]'}`}
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-emerald-900 uppercase tracking-wider mb-1">
                              SELLING PRICE ($) {!canEditMedicinePrices ? '🔒 Admin-Only' : '*'}
                            </label>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              required
                              readOnly={!canEditMedicinePrices}
                              disabled={!canEditMedicinePrices}
                              value={receiveStockForm.selling_price}
                              onKeyDown={blockNonDecimalKeyDown}
                              onChange={(e) => canEditMedicinePrices && setReceiveStockForm({ ...receiveStockForm, selling_price: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                              className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-black text-slate-900 focus:outline-none ${!canEditMedicinePrices ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-slate-50 focus:ring-2 focus:ring-[#0091EA]'}`}
                            />
                          </div>
                        </div>

                        {/* Selling Price Warning if lower than purchase cost */}
                        {Number(receiveStockForm.selling_price) < Number(receiveStockForm.purchase_price) && (
                          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 flex items-center gap-2 text-[11px] font-bold animate-fade-in">
                            <AlertTriangle className="w-4 h-4" />
                            <span>
                              Warning: Selling price (${Number(receiveStockForm.selling_price).toFixed(2)}) is lower than unit purchase cost (${Number(receiveStockForm.purchase_price).toFixed(2)}).
                            </span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              SUPPLIER / VENDOR
                            </label>
                            <select
                              value={receiveStockForm.supplier}
                              onChange={(e) => setReceiveStockForm({ ...receiveStockForm, supplier: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            >
                              <option value="">-- Choose Supplier --</option>
                              {suppliers.map(s => (
                                <option key={s.id} value={s.name}>{s.name}</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              INVOICE NUMBER
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. INV-2026-8801"
                              value={receiveStockForm.invoice_number}
                              onChange={(e) => setReceiveStockForm({ ...receiveStockForm, invoice_number: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                            NOTES / REMARKS
                          </label>
                          <textarea
                            rows={2}
                            placeholder="Optional notes regarding delivery condition, storage requirements, or supplier comments..."
                            value={receiveStockForm.notes}
                            onChange={(e) => setReceiveStockForm({ ...receiveStockForm, notes: e.target.value })}
                            className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                          />
                        </div>
                      </div>

                    </div>
                  )}
                </div>

                {/* Fixed / Sticky Footer Action Bar */}
                <div className="shrink-0 px-4 py-3 sm:px-6 sm:py-3.5 bg-slate-50/95 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5 z-10">
                  <button
                    type="button"
                    onClick={() => {
                      setShowUnifiedAddModal(false)
                      setSelectedExistingMedId('')
                    }}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer transition-all shadow-2xs"
                  >
                    Cancel
                  </button>

                  {selectedExistingMedicine && (
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={(e) => handleReceiveStockSubmit(e, true)}
                        className="flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0091EA] border border-sky-200 font-black text-xs cursor-pointer transition-all shadow-2xs"
                        title="Save this batch and keep the modal open to receive another stock entry"
                      >
                        Save & Receive Another
                      </button>

                      <button
                        type="submit"
                        className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-black text-xs cursor-pointer transition-all shadow-md shadow-[#0091EA]/25"
                      >
                        Save Stock
                      </button>
                    </div>
                  )}
                </div>
              </form>
            )}

            {/* ================= VIEW 2: ADD NEW MEDICINE MASTER ================= */}
            {modalViewMode === 'ADD_NEW' && (
              <form onSubmit={handleAddNewMedicineSubmit} className="flex flex-col flex-1 min-h-0">
                
                {/* ---------------- MOBILE MULTI-STEP WIZARD (Visible on < md) ---------------- */}
                <div className="flex md:hidden flex-col flex-1 min-h-0 justify-between overflow-hidden">
                  {/* Step Progress Tracker Header (Compact: ~38px) */}
                  <div className="shrink-0 px-4 py-2 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-slate-800">
                        Step {regMedWizardStep} of 3:
                      </span>
                      <span className="text-xs font-bold text-[#0091EA]">
                        {regMedWizardStep === 1 ? 'Basic Information' : regMedWizardStep === 2 ? 'Classification' : 'Stock & Pricing'}
                      </span>
                    </div>
                    
                    {/* Visual Progress Nodes */}
                    <div className="flex items-center gap-1">
                      <span className={`w-2.5 h-2.5 rounded-full transition-all ${regMedWizardStep >= 1 ? 'bg-[#0091EA] ring-2 ring-sky-200' : 'bg-slate-300'}`} />
                      <span className={`w-4 h-0.5 transition-all ${regMedWizardStep >= 2 ? 'bg-[#0091EA]' : 'bg-slate-200'}`} />
                      <span className={`w-2.5 h-2.5 rounded-full transition-all ${regMedWizardStep >= 2 ? 'bg-[#0091EA] ring-2 ring-sky-200' : 'bg-slate-300'}`} />
                      <span className={`w-4 h-0.5 transition-all ${regMedWizardStep === 3 ? 'bg-[#0091EA]' : 'bg-slate-200'}`} />
                      <span className={`w-2.5 h-2.5 rounded-full transition-all ${regMedWizardStep === 3 ? 'bg-[#0091EA] ring-2 ring-sky-200' : 'bg-slate-300'}`} />
                    </div>
                  </div>

                  {/* Mobile Step Content (Fits on mobile screen without scrolling) */}
                  <div className="flex-1 px-4 py-3 space-y-3 overflow-hidden text-xs flex flex-col justify-start">
                    
                    {/* Live Duplicate Warning */}
                    {detectedDuplicate && (
                      <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1 animate-fade-in shrink-0">
                        <div className="flex items-center justify-between font-black text-[10px]">
                          <span className="text-amber-700 flex items-center gap-1">
                            <AlertTriangle className="w-4 h-4" /> <span>Formulary Match Found</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setModalViewMode('RECEIVE_STOCK')
                              setSelectedExistingMedId(String(detectedDuplicate.id))
                              setDetectedDuplicate(null)
                            }}
                            className="text-[#0091EA] underline font-bold"
                          >
                            Use Existing →
                          </button>
                        </div>
                        <p className="font-bold text-slate-800 text-[11px] truncate">
                          {detectedDuplicate.name} ({detectedDuplicate.dosage_form}) • Stock: {detectedDuplicate.quantity}
                        </p>
                      </div>
                    )}

                    {/* Mobile Step 1: Basic Medicine Information */}
                    {regMedWizardStep === 1 && (
                      <div className="space-y-2.5 flex-1 flex flex-col justify-start animate-fade-in">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                            Medicine Name *
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Amoxicillin"
                            value={newMedForm.name}
                            onChange={(e) => {
                              setNewMedForm({ ...newMedForm, name: e.target.value })
                              if (regMedStepErrors.name) setRegMedStepErrors({ ...regMedStepErrors, name: '' })
                            }}
                            className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA] ${regMedStepErrors.name ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'}`}
                          />
                          {regMedStepErrors.name && (
                            <span className="text-[11px] font-bold text-rose-600 block mt-0.5">
                              {regMedStepErrors.name}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              Generic Name
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. Amoxicillin Trihydrate"
                              value={newMedForm.generic_name}
                              onChange={(e) => setNewMedForm({ ...newMedForm, generic_name: e.target.value })}
                              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              Brand / Trade Name
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. Augmentin"
                              value={newMedForm.brand}
                              onChange={(e) => setNewMedForm({ ...newMedForm, brand: e.target.value })}
                              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              Strength *
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. 500 mg"
                              value={newMedForm.strength}
                              onChange={(e) => {
                                setNewMedForm({ ...newMedForm, strength: e.target.value })
                                if (regMedStepErrors.strength) setRegMedStepErrors({ ...regMedStepErrors, strength: '' })
                              }}
                              className={`w-full px-3 py-2.5 rounded-xl bg-slate-50 border text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA] ${regMedStepErrors.strength ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'}`}
                            />
                            {regMedStepErrors.strength && (
                              <span className="text-[11px] font-bold text-rose-600 block mt-0.5">
                                {regMedStepErrors.strength}
                              </span>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              Dosage Form *
                            </label>
                            <select
                              value={newMedForm.dosage_form}
                              onChange={(e) => setNewMedForm({ ...newMedForm, dosage_form: e.target.value })}
                              className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            >
                              <option value="Tablet">Tablet</option>
                              <option value="Capsule">Capsule</option>
                              <option value="Syrup">Syrup</option>
                              <option value="Suspension">Suspension</option>
                              <option value="Injectable">Injectable (Vial/Amp)</option>
                              <option value="Inhaler">Inhaler</option>
                              <option value="Ointment">Ointment / Cream</option>
                              <option value="Drops">Eye / Ear Drops</option>
                              <option value="Suppository">Suppository</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Mobile Step 2: Classification & Barcode */}
                    {regMedWizardStep === 2 && (
                      <div className="space-y-3 flex-1 flex flex-col justify-start animate-fade-in">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                            Category / Therapeutic Class *
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Antibiotics, Analgesic, Antihypertensive"
                            value={newMedForm.category}
                            onKeyDown={blockNumberKeyDown}
                            onChange={(e) => {
                              setNewMedForm({ ...newMedForm, category: sanitizeNameInput(e.target.value) })
                              if (regMedStepErrors.category) setRegMedStepErrors({ ...regMedStepErrors, category: '' })
                            }}
                            className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA] ${regMedStepErrors.category ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'}`}
                          />
                          {regMedStepErrors.category && (
                            <span className="text-[11px] font-bold text-rose-600 block mt-0.5">
                              {regMedStepErrors.category}
                            </span>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                            Barcode (EAN / UPC / SKU)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              placeholder="e.g. 890123456789"
                              value={newMedForm.barcode}
                              onChange={(e) => setNewMedForm({ ...newMedForm, barcode: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono font-semibold text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowScannerModal(true)}
                              className="px-3.5 py-2.5 rounded-xl bg-sky-50 text-[#0091EA] border border-sky-200 font-bold shrink-0 hover:bg-sky-100 cursor-pointer shadow-2xs text-xs"
                              title="Scan package to fill barcode"
                            >
                              Scan
                            </button>
                          </div>
                        </div>

                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1 text-xs">
                          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                            Current Medicine Summary:
                          </span>
                          <div className="flex items-center justify-between font-bold text-slate-800">
                            <span>Name & Strength:</span>
                            <span className="text-[#0091EA] truncate max-w-[180px]">{newMedForm.name || '—'} {newMedForm.strength}</span>
                          </div>
                          <div className="flex items-center justify-between font-bold text-slate-800">
                            <span>Form:</span>
                            <span>{newMedForm.dosage_form}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Mobile Step 3: Initial Stock & Pricing */}
                    {regMedWizardStep === 3 && (
                      <div className="space-y-2.5 flex-1 flex flex-col justify-start animate-fade-in">
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              Initial Batch
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. BAT-001"
                              value={newMedForm.batch_number}
                              onChange={(e) => setNewMedForm({ ...newMedForm, batch_number: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              Initial Qty *
                            </label>
                            <input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              value={newMedForm.quantity}
                              onKeyDown={blockNonIntegerKeyDown}
                              onChange={(e) => {
                                setNewMedForm({ ...newMedForm, quantity: Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, 1000000), 10) || 1) })
                                if (regMedStepErrors.quantity) setRegMedStepErrors({ ...regMedStepErrors, quantity: '' })
                              }}
                              className={`w-full px-3 py-2 rounded-xl bg-slate-50 border font-black text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0091EA] ${regMedStepErrors.quantity ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'}`}
                            />
                            {regMedStepErrors.quantity && (
                              <span className="text-[10px] font-bold text-rose-600 block mt-0.5">
                                {regMedStepErrors.quantity}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              Expiry Date *
                            </label>
                            <input
                              type="date"
                              min={new Date(Date.now() + 86400000).toISOString().split('T')[0]}
                              value={newMedForm.expiry_date}
                              onChange={(e) => {
                                setNewMedForm({ ...newMedForm, expiry_date: e.target.value })
                                if (regMedStepErrors.expiry_date) setRegMedStepErrors({ ...regMedStepErrors, expiry_date: '' })
                              }}
                              className={`w-full px-2 py-2 rounded-xl bg-slate-50 border font-bold text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0091EA] ${regMedStepErrors.expiry_date ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'}`}
                            />
                            {regMedStepErrors.expiry_date && (
                              <span className="text-[10px] font-bold text-rose-600 block mt-0.5">
                                {regMedStepErrors.expiry_date}
                              </span>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                              Reorder Level *
                            </label>
                            <input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              value={newMedForm.min_threshold}
                              onKeyDown={blockNonIntegerKeyDown}
                              onChange={(e) => {
                                setNewMedForm({ ...newMedForm, min_threshold: Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, 100000), 10) || 1) })
                                if (regMedStepErrors.min_threshold) setRegMedStepErrors({ ...regMedStepErrors, min_threshold: '' })
                              }}
                              className={`w-full px-3 py-2 rounded-xl bg-slate-50 border font-black text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0091EA] ${regMedStepErrors.min_threshold ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'}`}
                            />
                            {regMedStepErrors.min_threshold && (
                              <span className="text-[10px] font-bold text-rose-600 block mt-0.5">
                                {regMedStepErrors.min_threshold}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-amber-900 uppercase tracking-wider mb-1">
                              Purchase Cost ($) {!canEditMedicinePrices ? '🔒 Admin-Only' : '*'}
                            </label>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              readOnly={!canEditMedicinePrices}
                              disabled={!canEditMedicinePrices}
                              value={newMedForm.purchase_price}
                              onKeyDown={blockNonDecimalKeyDown}
                              onChange={(e) => {
                                if (!canEditMedicinePrices) return
                                setNewMedForm({ ...newMedForm, purchase_price: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })
                                if (regMedStepErrors.purchase_price) setRegMedStepErrors({ ...regMedStepErrors, purchase_price: '' })
                              }}
                              className={`w-full px-3 py-2 rounded-xl border font-bold text-slate-900 text-xs focus:outline-none ${!canEditMedicinePrices ? 'bg-slate-100 text-slate-500 border-slate-200 cursor-not-allowed' : `bg-amber-50/40 focus:ring-2 focus:ring-amber-500 ${regMedStepErrors.purchase_price ? 'border-rose-400 bg-rose-50/30' : 'border-amber-200'}`}`}
                            />
                            {regMedStepErrors.purchase_price && (
                              <span className="text-[10px] font-bold text-rose-600 block mt-0.5">
                                {regMedStepErrors.purchase_price}
                              </span>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-emerald-900 uppercase tracking-wider mb-1">
                              Selling Price ($) {!canEditMedicinePrices ? '🔒 Admin-Only' : '*'}
                            </label>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              readOnly={!canEditMedicinePrices}
                              disabled={!canEditMedicinePrices}
                              value={newMedForm.selling_price}
                              onKeyDown={blockNonDecimalKeyDown}
                              onChange={(e) => {
                                if (!canEditMedicinePrices) return
                                setNewMedForm({ ...newMedForm, selling_price: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })
                                if (regMedStepErrors.selling_price) setRegMedStepErrors({ ...regMedStepErrors, selling_price: '' })
                              }}
                              className={`w-full px-3 py-2 rounded-xl border font-black text-slate-900 text-xs focus:outline-none ${!canEditMedicinePrices ? 'bg-slate-100 text-slate-500 border-slate-200 cursor-not-allowed' : `bg-emerald-50/40 focus:ring-2 focus:ring-emerald-500 ${regMedStepErrors.selling_price ? 'border-rose-400 bg-rose-50/30' : 'border-emerald-200'}`}`}
                            />
                            {regMedStepErrors.selling_price && (
                              <span className="text-[10px] font-bold text-rose-600 block mt-0.5">
                                {regMedStepErrors.selling_price}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Compact Margin & Summary Review Box */}
                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs space-y-1 text-slate-700">
                          <div className="flex justify-between font-bold">
                            <span className="text-slate-500 uppercase tracking-wider text-[10px]">Summary:</span>
                            <span className="text-slate-900 font-extrabold truncate max-w-[180px]">{newMedForm.name || '—'} {newMedForm.strength} ({newMedForm.dosage_form})</span>
                          </div>
                          <div className="flex justify-between font-bold">
                            <span className="text-slate-500 uppercase tracking-wider text-[10px]">Margin / Markup:</span>
                            <span className="text-emerald-700 font-black">+${(Number(newMedForm.selling_price) - Number(newMedForm.purchase_price)).toFixed(2)} ({newMedForm.purchase_price > 0 ? Math.round(((Number(newMedForm.selling_price) - Number(newMedForm.purchase_price)) / Number(newMedForm.purchase_price)) * 100) : 0}%)</span>
                          </div>
                        </div>
                      </div>
                    )}

                  </div>

                  {/* Fixed Mobile Wizard Footer */}
                  <div className="shrink-0 px-4 py-3 bg-slate-50/95 border-t border-slate-200 flex items-center justify-between gap-3 z-10">
                    {regMedWizardStep === 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setModalViewMode('RECEIVE_STOCK')
                          setDetectedDuplicate(null)
                        }}
                        className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer transition-all shadow-2xs h-11"
                      >
                        Cancel
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRegMedStepErrors({})
                          setRegMedWizardStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3) : 1))
                        }}
                        className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer transition-all shadow-2xs flex items-center gap-1 h-11"
                      >
                        ← Back
                      </button>
                    )}

                    {regMedWizardStep < 3 ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (validateRegMedStep(regMedWizardStep)) {
                            setRegMedWizardStep((prev) => (prev < 3 ? ((prev + 1) as 1 | 2 | 3) : 3))
                          }
                        }}
                        className="px-6 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-black text-xs cursor-pointer transition-all shadow-md shadow-[#0091EA]/25 flex items-center gap-1 h-11"
                      >
                        Next →
                      </button>
                    ) : (
                      <button
                        type="submit"
                        className="px-6 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-black text-xs cursor-pointer transition-all shadow-md shadow-[#0091EA]/25 flex items-center gap-1 h-11"
                      >
                        Register Medicine
                      </button>
                    )}
                  </div>
                </div>

                {/* ---------------- DESKTOP & TABLET VIEW (Visible on >= md) ---------------- */}
                <div className="hidden md:flex flex-col flex-1 min-h-0">
                  {/* Scrollable Content Area on Desktop */}
                  <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 overscroll-contain text-xs">
                    
                    {/* Live Duplicate Warning */}
                    {detectedDuplicate && (
                      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2 animate-fade-in">
                        <div className="flex items-center justify-between font-black">
                          <span className="text-amber-700 uppercase tracking-wider flex items-center gap-1.5 text-[11px]">
                            <AlertTriangle className="w-4 h-4" /> <span>Medicine Already Registered in Catalog</span>
                          </span>
                          <span className="bg-amber-600 text-white text-[10px] px-2 py-0.5 rounded-full font-bold">
                            Formulary Match Found
                          </span>
                        </div>

                        <p className="font-extrabold text-slate-900 text-xs">
                          {detectedDuplicate.name} {detectedDuplicate.strength || ''} ({detectedDuplicate.dosage_form}) is already registered with ID {detectedDuplicate.medicine_id || detectedDuplicate.id} (Current Stock: {detectedDuplicate.quantity}).
                        </p>

                        <div className="pt-1 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setModalViewMode('RECEIVE_STOCK')
                              setSelectedExistingMedId(String(detectedDuplicate.id))
                              setDetectedDuplicate(null)
                            }}
                            className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer shadow-xs"
                          >
                            Switch to Receive Stock for this Medicine →
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                          MEDICINE NAME *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Amoxicillin or Paracetamol"
                          value={newMedForm.name}
                          onChange={(e) => setNewMedForm({ ...newMedForm, name: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                          GENERIC NAME
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Amoxicillin Trihydrate"
                          value={newMedForm.generic_name}
                          onChange={(e) => setNewMedForm({ ...newMedForm, generic_name: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                          BRAND / TRADE NAME
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Augmentin or Panadol"
                          value={newMedForm.brand}
                          onChange={(e) => setNewMedForm({ ...newMedForm, brand: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                          STRENGTH *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. 500 mg or 250 mg/5ml"
                          value={newMedForm.strength}
                          onChange={(e) => setNewMedForm({ ...newMedForm, strength: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                          DOSAGE FORM *
                        </label>
                        <select
                          value={newMedForm.dosage_form}
                          onChange={(e) => setNewMedForm({ ...newMedForm, dosage_form: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                        >
                          <option value="Tablet">Tablet</option>
                          <option value="Capsule">Capsule</option>
                          <option value="Syrup">Syrup</option>
                          <option value="Suspension">Suspension</option>
                          <option value="Injectable">Injectable (Vial/Amp)</option>
                          <option value="Inhaler">Inhaler</option>
                          <option value="Ointment">Ointment / Cream</option>
                          <option value="Drops">Eye / Ear Drops</option>
                          <option value="Suppository">Suppository</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                          CATEGORY / THERAPEUTIC CLASS *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Antibiotics, Analgesic, Antihypertensive"
                          value={newMedForm.category}
                          onKeyDown={blockNumberKeyDown}
                          onChange={(e) => setNewMedForm({ ...newMedForm, category: sanitizeNameInput(e.target.value) })}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                          BARCODE (EAN / UPC / SKU)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder="e.g. 890123456789"
                            value={newMedForm.barcode}
                            onChange={(e) => setNewMedForm({ ...newMedForm, barcode: e.target.value })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowScannerModal(true)}
                            className="px-3 py-2.5 rounded-xl bg-sky-50 text-[#0091EA] border border-sky-200 font-bold shrink-0 hover:bg-sky-100 cursor-pointer shadow-2xs"
                            title="Scan package to fill barcode"
                          >
                            
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Initial Batch & Stock Details */}
                    <div className="p-4 bg-slate-50/90 rounded-2xl border border-slate-200 space-y-3.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 block">
                        Initial Stock & Pricing
                      </span>

                      <div className="grid grid-cols-3 gap-3.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                            INITIAL BATCH NUMBER
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. BAT-001"
                            value={newMedForm.batch_number}
                            onChange={(e) => setNewMedForm({ ...newMedForm, batch_number: e.target.value })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                            INITIAL QUANTITY *
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="1"
                            required
                            value={newMedForm.quantity}
                            onKeyDown={blockNonIntegerKeyDown}
                            onChange={(e) => setNewMedForm({ ...newMedForm, quantity: Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, 1000000), 10) || 1) })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                            EXPIRY DATE *
                          </label>
                          <input
                            type="date"
                            required
                            min={new Date(Date.now() + 86400000).toISOString().split('T')[0]}
                            value={newMedForm.expiry_date}
                            onChange={(e) => setNewMedForm({ ...newMedForm, expiry_date: e.target.value })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3.5">
                        <div>
                          <label className="block text-[10px] font-bold text-amber-900 uppercase tracking-wider mb-1">
                            PURCHASE COST ($) {!canEditMedicinePrices ? '🔒 Admin-Only' : '*'}
                          </label>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            required
                            readOnly={!canEditMedicinePrices}
                            disabled={!canEditMedicinePrices}
                            value={newMedForm.purchase_price}
                            onKeyDown={blockNonDecimalKeyDown}
                            onChange={(e) => canEditMedicinePrices && setNewMedForm({ ...newMedForm, purchase_price: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                            className={`w-full px-3.5 py-2.5 rounded-xl border border-amber-200 font-bold text-slate-900 focus:outline-none ${!canEditMedicinePrices ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-white focus:ring-2 focus:ring-amber-500'}`}
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-emerald-900 uppercase tracking-wider mb-1">
                            SELLING PRICE ($) {!canEditMedicinePrices ? '🔒 Admin-Only' : '*'}
                          </label>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            required
                            readOnly={!canEditMedicinePrices}
                            disabled={!canEditMedicinePrices}
                            value={newMedForm.selling_price}
                            onKeyDown={blockNonDecimalKeyDown}
                            onChange={(e) => canEditMedicinePrices && setNewMedForm({ ...newMedForm, selling_price: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                            className={`w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 font-black text-slate-900 focus:outline-none ${!canEditMedicinePrices ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-white focus:ring-2 focus:ring-emerald-500'}`}
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                            REORDER LEVEL (UNITS) *
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="1"
                            required
                            value={newMedForm.min_threshold}
                            onKeyDown={blockNonIntegerKeyDown}
                            onChange={(e) => setNewMedForm({ ...newMedForm, min_threshold: Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, 100000), 10) || 1) })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                          />
                        </div>
                      </div>

                      {newMedForm.purchase_price > 0 && newMedForm.selling_price > 0 && (
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 bg-white p-2.5 rounded-xl border border-slate-200/70">
                          <span>
                            Gross Profit Margin: <strong className="text-emerald-700 font-black">+${(newMedForm.selling_price - newMedForm.purchase_price).toFixed(2)}</strong> / unit
                          </span>
                          <span className="text-[#0091EA] font-black">
                            Markup: +{Math.round(((newMedForm.selling_price - newMedForm.purchase_price) / newMedForm.purchase_price) * 100)}%
                          </span>
                        </div>
                      )}
                    </div>

                  </div>

                  {/* Fixed / Sticky Footer Action Bar on Desktop */}
                  <div className="shrink-0 px-6 py-3.5 bg-slate-50/95 border-t border-slate-200 flex items-center justify-between gap-2.5 z-10">
                    <button
                      type="button"
                      onClick={() => {
                        setModalViewMode('RECEIVE_STOCK')
                        setDetectedDuplicate(null)
                      }}
                      className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer transition-all shadow-2xs"
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-extrabold text-xs shadow-md shadow-[#0091EA]/25 cursor-pointer transition-all"
                    >
                      Register Medicine &amp; Continue to Receive Stock →
                    </button>
                  </div>
                </div>

              </form>
            )}

            {/* ================= VIEW 3: BULK IMPORT EXCEL / CSV ================= */}
            {modalViewMode === 'IMPORT_EXCEL' && (
              <div className="flex flex-col flex-1 min-h-0">
                {/* Scrollable Content Area */}
                <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-4 overscroll-contain text-xs">
                  
                  {/* File Upload Drop Zone */}
                  <div className="p-5 sm:p-6 bg-slate-50/80 rounded-2xl border-2 border-dashed border-slate-300 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center text-2xl mx-auto shadow-2xs">
                     
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-slate-800">
                        Select or Drop Excel (.xlsx, .xls) or CSV File
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-1 max-w-lg mx-auto">
                        Columns recognized: <strong>Medicine Name</strong>, <strong>Strength</strong>, <strong>Form</strong>, <strong>Quantity</strong>, <strong>Expiry Date</strong>, <strong>Purchase Cost</strong>, <strong>Selling Price</strong>, <strong>Supplier</strong>, <strong>Batch Number</strong>.
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-3 pt-1 flex-wrap">
                      <label className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer transition-all shadow-sm shadow-emerald-600/20">
                        <span><FolderOpen className="w-4 h-4 inline mr-1" />Choose File (.xlsx, .xls, .csv)</span>
                        <input
                          type="file"
                          accept=".xlsx, .xls, .csv"
                          className="hidden"
                          onChange={handleExcelOrCsvUpload}
                        />
                      </label>

                      {importFileName && (
                        <span className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-slate-700 font-mono text-[11px] font-bold">
                          {importFileName}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Import Summary & Validation Stats */}
                  {importRows.length > 0 && (
                    <div className="space-y-3 animate-fade-in">
                      
                      {/* Import Summary (Total, Success, Failed) */}
                      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                        <div className="bg-slate-50 p-2.5 sm:p-3 rounded-2xl border border-slate-200 text-center">
                          <span className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">Total Rows</span>
                          <span className="text-base sm:text-lg font-black text-slate-900 mt-0.5 block">{importRows.length}</span>
                        </div>

                        <div className="bg-emerald-50 p-2.5 sm:p-3 rounded-2xl border border-emerald-200 text-center">
                          <span className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block">Valid / Ready</span>
                          <span className="text-base sm:text-lg font-black text-emerald-800 mt-0.5 block">
                            {importRows.filter(r => r.isValid).length}
                          </span>
                        </div>

                        <div className="bg-rose-50 p-2.5 sm:p-3 rounded-2xl border border-rose-200 text-center">
                          <span className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-rose-700 block">Failed / Errors</span>
                          <span className="text-base sm:text-lg font-black text-rose-800 mt-0.5 block">
                            {importRows.filter(r => !r.isValid).length}
                          </span>
                        </div>
                      </div>

                      {/* Preview Table Header & Filter Tabs */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setImportFilter('all')}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${importFilter === 'all' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                          >
                            All ({importRows.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setImportFilter('valid')}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${importFilter === 'valid' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}
                          >
                            Valid ({importRows.filter(r => r.isValid).length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setImportFilter('errors')}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${importFilter === 'errors' ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700 hover:bg-rose-100'}`}
                          >
                            Errors ({importRows.filter(r => !r.isValid).length})
                          </button>
                        </div>

                        <span className="text-[10px] text-slate-400 font-medium">
                          Showing {importRows.filter(r => importFilter === 'all' ? true : importFilter === 'valid' ? r.isValid : !r.isValid).length} rows
                        </span>
                      </div>

                      {/* Preview Table */}
                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden max-h-56 overflow-y-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="py-2.5 px-3">#</th>
                              <th className="py-2.5 px-3">Medicine</th>
                              <th className="py-2.5 px-3 hidden md:table-cell">Strength &amp; Form</th>
                              <th className="py-2.5 px-3 hidden md:table-cell">Qty</th>
                              <th className="py-2.5 px-3 hidden md:table-cell">Expiry Date</th>
                              <th className="py-2.5 px-3 hidden md:table-cell">Cost / Price</th>
                              <th className="py-2.5 px-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {importRows
                              .filter(r => importFilter === 'all' ? true : importFilter === 'valid' ? r.isValid : !r.isValid)
                              .map((row) => (
                                <tr key={row.rowNumber} className={row.isValid ? 'hover:bg-slate-50/60' : 'bg-rose-50/30'}>
                                  <td className="py-2 px-3 font-mono text-slate-400 text-[11px]">{row.rowNumber}</td>
                                  <td className="py-2 px-3">
                                    <span className="font-bold text-slate-900 block">{row.name || '—'}</span>
                                    {row.isExistingMedicine && (
                                      <span className="text-[9px] font-extrabold text-[#0091EA] bg-sky-50 px-1.5 py-0.2 rounded border border-sky-100 inline-block mt-0.5">
                                        Existing (Stock Received)
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-slate-600 hidden md:table-cell">
                                    {row.strength || '—'} {row.dosage_form}
                                  </td>
                                  <td className="py-2 px-3 font-bold text-slate-900 hidden md:table-cell">{row.quantity}</td>
                                  <td className="py-2 px-3 font-mono text-slate-700 hidden md:table-cell">{row.expiry_date || '—'}</td>
                                  <td className="py-2 px-3 font-mono hidden md:table-cell">
                                    ${row.purchase_price.toFixed(2)} / ${row.selling_price.toFixed(2)}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    {row.isValid ? (
                                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                                        ✓ Valid
                                      </span>
                                    ) : (
                                      <div className="space-y-0.5">
                                        {row.errors.map((err, errIdx) => (
                                          <span key={errIdx} className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-extrabold text-[9px] block whitespace-nowrap">
                                            ✕ {err}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>

                    </div>
                  )}

                </div>

                {/* Fixed / Sticky Footer Action Bar */}
                <div className="shrink-0 px-4 py-3 sm:px-6 sm:py-3.5 bg-slate-50/95 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5 z-10">
                  <button
                    type="button"
                    onClick={() => {
                      setImportRows([])
                      setImportFileName('')
                      setModalViewMode('RECEIVE_STOCK')
                    }}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer transition-all shadow-2xs"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    disabled={isImporting || importRows.filter(r => r.isValid).length === 0}
                    onClick={handleExecuteImportAll}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-black text-xs cursor-pointer transition-all shadow-md shadow-emerald-600/25"
                  >
                    {isImporting
                      ? 'Importing Valid Rows...'
                      : `Import All Valid (${importRows.filter(r => r.isValid).length} Rows) `}
                  </button>
                </div>

              </div>
            )}

          </div>
        </div>
      )}

      {/* ================= MODAL: MEDICINE DETAILS (EYE ICON) ================= */}
      {selectedMedicineForDetails !== null && (
        <MedicineDetailsModal
          medicineId={selectedMedicineForDetails}
          onClose={() => setSelectedMedicineForDetails(null)}
          onReceiveStockClick={openAddStockModalForMedicine}
        />
      )}

      {/* ================= MODAL: EDIT SUPPLIER ================= */}
      {showEditSupplierModal && editingSupplier && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden border border-slate-100 flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-sky-100 text-[#0091EA] flex items-center justify-center text-lg font-black">
                  
                </span>
                <div>
                  <h3 className="text-base font-black text-slate-900">Edit Supplier</h3>
                  <p className="text-xs text-slate-500">ID: {editingSupplier.supplier_id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowEditSupplierModal(false)
                  setEditingSupplier(null)
                }}
                className="w-8 h-8 rounded-full bg-white hover:bg-slate-100 text-slate-500 border border-slate-200 flex items-center justify-center text-xs font-bold cursor-pointer transition-all"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateSupplierSubmit} className="p-6 space-y-4 text-xs overflow-y-auto">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Company / Vendor Name *
                </label>
                <input
                  type="text"
                  required
                  value={editingSupplier.name}
                  onChange={(e) => setEditingSupplier({ ...editingSupplier, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={editingSupplier.contact_person || ''}
                    onKeyDown={blockNumberKeyDown}
                    onChange={(e) => setEditingSupplier({ ...editingSupplier, contact_person: sanitizeNameInput(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={editingSupplier.phone || ''}
                    onKeyDown={blockLetterKeyDown}
                    onChange={(e) => setEditingSupplier({ ...editingSupplier, phone: sanitizePhoneInput(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={editingSupplier.email || ''}
                    onChange={(e) => setEditingSupplier({ ...editingSupplier, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Status
                  </label>
                  <select
                    value={editingSupplier.status || 'Active'}
                    onChange={(e) => setEditingSupplier({ ...editingSupplier, status: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Address / Location
                </label>
                <input
                  type="text"
                  value={editingSupplier.address || ''}
                  onChange={(e) => setEditingSupplier({ ...editingSupplier, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditSupplierModal(false)
                    setEditingSupplier(null)
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-extrabold shadow-md shadow-[#0091EA]/25 cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: CAMERA / PACKAGE SCANNER ================= */}
      {showScannerModal && (
        <MedicineScannerModal
          onClose={() => setShowScannerModal(false)}
          onScanComplete={handleScanComplete}
          suppliers={suppliers}
          existingMedicines={medicines}
        />
      )}

      {/* ================= UNIFIED EDIT PROFILE & PASSWORD MODAL ================= */}
      <UserProfileSettingsModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        initialTab={profileModalTab}
        userRoleHint="PHARMACIST"
        portalName="Hospital Central Pharmacy Portal"
      />

      {/* ================= MODAL: PAYMENT DETAILS (READ-ONLY) ================= */}
      {selectedLedgerPayment && (() => {
        const p = selectedLedgerPayment
        const invoiceNo = p.invoice_no || p.invoice || p.receipt_no || 'N/A'
        const patientName = p.patient_name || p.customer_name || 'Walk-in Customer'
        const patientId = p.patient_id || p.customer_id || 'N/A'

        const paymentDateObj = p.date ? new Date(p.date) : (p.created_at ? new Date(p.created_at) : new Date())
        const paymentDateFormatted = paymentDateObj.toLocaleDateString('en-US', {
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        })
        const paymentTimeFormatted = paymentDateObj.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit'
        })

        const cashier = p.cashier || p.pharmacist || 'Staff Pharmacist'
        const paymentMethod = p.payment_method || 'Cash'

        const rawSource = String(p.source || p.service_type || '').toLowerCase()
        let sourceText: 'Prescription Payment' | 'Debt Repayment' | 'OTC Sale' | 'Other' = 'Other'
        let sourceBadgeClass = 'bg-slate-100 text-slate-700 border-slate-200'

        if (rawSource.includes('prescription')) {
          sourceText = 'Prescription Payment'
          sourceBadgeClass = 'bg-sky-50 text-[#0091EA] border-sky-200'
        } else if (rawSource.includes('debt') || rawSource.includes('credit')) {
          sourceText = 'Debt Repayment'
          sourceBadgeClass = 'bg-amber-50 text-amber-800 border-amber-200'
        } else if (rawSource.includes('otc') || rawSource.includes('walk-in') || rawSource.includes('direct') || rawSource.includes('sale')) {
          sourceText = 'OTC Sale'
          sourceBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200'
        } else {
          sourceText = 'Other'
          sourceBadgeClass = 'bg-slate-100 text-slate-700 border-slate-200'
        }

        const medsList = parseLedgerPaymentMedicines(p, medicines)

        const subtotal = Number(p.subtotal !== undefined ? p.subtotal : (p.amount !== undefined ? p.amount : 0))
        const discount = Number(p.discount || 0)
        const tax = Number(p.tax || 0)
        const grandTotal = Number(p.total !== undefined ? p.total : (p.amount || (subtotal - discount + tax)))

        const transactionId = p.transaction_id || `TXN-${String(p.id || 0).padStart(6, '0')}`
        const receiptNumber = p.receipt_no || p.invoice_no || p.invoice || `REC-${p.id || 0}`
        const status = p.status || 'Paid'

        return (
          <div className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-6 overflow-y-auto bg-slate-900/60 backdrop-blur-xs pt-8 sm:pt-12 animate-in fade-in">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden animate-in zoom-in-95 my-auto sm:my-0">

              {/* Modal Header */}
              <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-sky-100 text-[#0091EA] flex items-center justify-center text-lg font-bold shadow-2xs border border-sky-200/60">
                    
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
                      <span>Payment Details</span>
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">Payment transaction audit & itemized dispensation</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLedgerPayment(null)}
                  className="w-8 h-8 rounded-lg bg-white hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer border border-slate-200 text-sm font-bold shadow-2xs"
                  title="Close"
                >
                  ✕
                </button>
              </div>

              {/* Modal Body - Scrollable */}
              <div className="overflow-y-auto p-5 sm:p-6 space-y-6">

                {/* 1. Transaction Header Metadata */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/60">
                    <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider block">Invoice Number</span>
                    <span className="font-mono font-black text-[#0091EA] text-xs mt-0.5 block truncate">{invoiceNo}</span>
                  </div>
                  <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/60">
                    <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider block">Patient Name</span>
                    <span className="font-black text-slate-900 text-xs mt-0.5 block truncate">{patientName}</span>
                  </div>
                  <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/60">
                    <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider block">Patient ID</span>
                    <span className="font-mono font-bold text-slate-600 text-xs mt-0.5 block truncate">{patientId}</span>
                  </div>
                  <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/60">
                    <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider block">Payment Date</span>
                    <span className="font-bold text-slate-800 text-xs mt-0.5 block">
                      {paymentDateFormatted} <span className="text-slate-400 font-normal">({paymentTimeFormatted})</span>
                    </span>
                  </div>
                  <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/60">
                    <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider block">Cashier</span>
                    <span className="font-bold text-slate-800 text-xs mt-0.5 block truncate">{cashier}</span>
                  </div>
                  <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/60">
                    <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider block">Source</span>
                    <div className="mt-0.5">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black border ${sourceBadgeClass}`}>
                        {sourceText}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Medicines Purchased */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Pill className="w-4 h-4" />
                      <span>Medicines Purchased</span>
                    </h4>
                    <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                      {medsList.length} {medsList.length === 1 ? 'Item' : 'Items'}
                    </span>
                  </div>

                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {medsList.map((med, idx) => (
                      <div
                        key={idx}
                        className="bg-white rounded-xl p-3.5 border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-sky-300 transition-colors"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-lg bg-sky-50 text-[#0091EA] flex items-center justify-center font-bold text-base shrink-0 border border-sky-100 mt-0.5">
                            
                          </div>
                          <div>
                            <div className="font-extrabold text-slate-900 text-sm flex items-center gap-2 flex-wrap">
                              <span>{med.name}</span>
                              {med.strength && med.strength !== 'Standard' && (
                                <span className="px-2 py-0.5 rounded-md bg-sky-50 text-[#0091EA] font-black text-[10px] border border-sky-200">
                                  {med.strength}
                                </span>
                              )}
                              {med.form && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px] border border-slate-200">
                                  {med.form}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 mt-1 flex items-center gap-3 flex-wrap font-medium">
                              <span><strong className="text-slate-700 font-bold">Qty:</strong> {med.quantity}</span>
                              <span className="text-slate-300">•</span>
                              <span><strong className="text-slate-700 font-bold">Unit Price:</strong> ${med.unit_price.toFixed(2)}</span>
                            </div>
                          </div>
                        </div>
                        <div className="text-left sm:text-right sm:border-l sm:border-slate-100 sm:pl-4 shrink-0">
                          <div className="text-[10px] text-slate-400 uppercase font-black tracking-wider">Subtotal</div>
                          <div className="text-sm font-black font-mono text-emerald-700">${med.line_total.toFixed(2)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Payment Summary */}
                <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-200/80 space-y-2.5">
                  <div className="text-xs font-black text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Banknote className="w-4 h-4" />
                    <span>Payment Summary</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span className="font-medium">Subtotal</span>
                    <span className="font-mono font-bold text-slate-800">${subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span className="font-medium">Discount</span>
                    <span className="font-mono font-bold text-rose-600">
                      {discount > 0 ? `-$${discount.toFixed(2)}` : '$0.00'}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span className="font-medium">Tax</span>
                    <span className="font-mono font-bold text-slate-800">${tax.toFixed(2)}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex justify-between items-center">
                    <span className="text-sm font-black text-slate-900">Grand Total</span>
                    <span className="text-base font-black font-mono text-emerald-700">${grandTotal.toFixed(2)}</span>
                  </div>
                </div>

                {/* 4. Transaction Information */}
                <div className="bg-white rounded-xl p-4 border border-slate-200/80 space-y-3">
                  <div className="text-xs font-black text-slate-800 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                    <Receipt className="w-4 h-4" />
                    <span>Transaction Information</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Payment Method</div>
                      <div className="font-extrabold text-slate-800 mt-0.5 flex items-center gap-1.5">
                        <CreditCard className="w-4 h-4" />
                        <span>{paymentMethod}</span>
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Cashier</div>
                      <div className="font-extrabold text-slate-800 mt-0.5 flex items-center gap-1.5 truncate">
                        <UserRound className="w-4 h-4" />
                        <span className="truncate">{cashier}</span>
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Transaction ID</div>
                      <div className="font-mono font-extrabold text-[#0091EA] mt-0.5 truncate">
                        {transactionId}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Receipt Number</div>
                      <div className="font-mono font-extrabold text-slate-800 mt-0.5 truncate">
                        {receiptNumber}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100 col-span-2 sm:col-span-1">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Status</div>
                      <div className="mt-0.5">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                          ✓ {status}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

              </div>

              {/* Modal Footer - Actions */}
              <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedLedgerPayment(null)}
                  className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-extrabold text-xs transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const receiptData = resolvePharmacyReceiptData(p)
                    printPharmacyReceiptPure(receiptData)
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-black text-xs shadow-md shadow-[#0091EA]/25 cursor-pointer flex items-center gap-2 transition-transform active:scale-95"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Receipt</span>
                </button>
              </div>

            </div>
          </div>
        )
      })()}

      </div>
    </PortalPrivacyGuard>
  )
}




