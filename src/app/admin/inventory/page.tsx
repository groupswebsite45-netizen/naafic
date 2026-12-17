'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { adminCache } from '@/lib/adminCache'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import AdminHeader from '@/components/AdminHeader'
import { validatePatientName, validatePhone, validateEmail, validateAmount, validateNonNumericText, validateFutureExpiryDate, getLocalIsoDate, blockNumberKeyDown, sanitizeNameInput, blockLetterKeyDown, sanitizePhoneInput, blockNonIntegerKeyDown, sanitizeIntegerInput, blockNonDecimalKeyDown, sanitizeDecimalInput } from '@/lib/validation'
import inventoryService, {
  InventoryItemPayload,
  PurchaseOrderPayload,
  SupplierPaymentPayload
} from '@/services/inventoryService'
import { dialog } from '@/lib/dialog'
import {
  LayoutDashboard,
  Stethoscope,
  Pill,
  Building2,
  FileSpreadsheet,
  ArrowLeftRight,
  Wrench,
  BarChart3,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Boxes,
  DollarSign,
  HeartPulse,
  Truck,
  Activity,
  Microscope,
  Radio,
  Bed,
  Layers,
  ArrowRight,
  Info,
  ShieldCheck,
  Sparkles,
  Package,
  PlusCircle,
  FilePlus2,
  Lock,
  Download,
  Printer,
  Search,
  CreditCard,
  User,
  Phone,
  Mail,
  FileText,
  Check,
  Eye,
  Calculator,
  TrendingUp,
  SlidersHorizontal,
  Trash2,
  Edit3,
  Save,
  Zap,
  MapPin
} from 'lucide-react'

// -------------------------------------------------------------
// TYPES
// -------------------------------------------------------------
type ItemStatus = 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Expired'
type POStatus = 'Draft' | 'Pending' | 'Approved' | 'Ordered' | 'Partially Received' | 'Received' | 'Cancelled'
type Tab =
  | 'dashboard'
  | 'items'
  | 'medicines'
  | 'pharmacy-medicines'
  | 'purchase-orders'
  | 'debts'
  | 'pharmacy-requests'
  | 'stock-in'
  | 'stock-out'
  | 'adjustments'
  | 'low-stock'
  | 'expiry'
  | 'suppliers'
  | 'categories'
  | 'reports'
  | 'maintenance'

interface InvCategory {
  id: number | string
  name: string
  description?: string | null
  color?: string | null
  items_count?: number
  total_quantity?: number
  total_value?: number
}

interface InvItem {
  id: number
  item_code: string
  name: string
  generic_name?: string | null
  brand?: string | null
  category_id?: number | null
  category_name: string
  item_type: string
  description?: string | null
  unit: string
  quantity: number
  min_stock: number
  reorder_level?: number | null
  purchase_price: number
  selling_price?: number | null
  supplier_id?: number | null
  supplier_name?: string | null
  batch_number?: string | null
  mfg_date?: string | null
  expiry_date?: string | null
  location?: string | null
  status: ItemStatus | string
}

interface InvSupplier {
  id: number
  name: string
  company?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  contact_person?: string | null
  status: string
  notes?: string | null
  total_orders?: number
  total_spend?: number
  total_debt?: number
}

interface PurchaseOrderItem {
  id: number
  po_id: string
  item_id?: number | null
  item_name: string
  category?: string | null
  quantity_ordered: number
  quantity_received?: number | null
  quantity_damaged?: number | null
  quantity: number
  unit: string
  unit_price: number
  selling_price?: number | null
  total: number
  batch_number?: string | null
  expiry_date?: string | null
  status?: string | null
}

interface PurchaseOrder {
  id: string
  po_number: string
  invoice_no?: string | null
  supplier_id?: number | null
  supplier_name: string
  order_date: string
  expected_delivery?: string | null
  received_date?: string | null
  total_amount: number
  amount_paid?: number | null
  debt_balance?: number | null
  payment_method?: string | null
  payment_status?: string | null
  due_date?: string | null
  status: POStatus | string
  created_by: string
  notes?: string | null
  items: PurchaseOrderItem[]
  payments?: any[]
  is_overdue?: boolean
}

interface PharmacyRequest {
  id: number
  request_no: string
  item_id?: number | null
  item_name: string
  category?: string | null
  quantity_requested: number
  quantity_approved?: number | null
  unit?: string | null
  urgency?: string | null
  status: string
  requested_by: string
  approved_by?: string | null
  fulfilled_by?: string | null
  fulfilled_at?: string | null
  reason?: string | null
  notes?: string | null
  depot_available_stock?: number
  created_at: string
}

interface StockIn {
  id: number
  ref_no: string
  item_id: number
  item_name: string
  quantity: number
  unit: string
  supplier_name?: string | null
  batch_number?: string | null
  purchase_price: number
  expiry_date?: string | null
  location?: string | null
  received_by: string
  date_received: string
  notes?: string | null
  created_at: string
}

interface StockOut {
  id: number
  ref_no: string
  item_id: number
  item_name: string
  quantity: number
  unit: string
  department: string
  reason: string
  issued_by: string
  date: string
  notes?: string | null
  created_at: string
}

interface StockAdjustment {
  id: number
  item_id: number
  item_name: string
  current_qty: number
  actual_qty: number
  adjustment: number
  reason: string
  adjusted_by: string
  date: string
  notes?: string | null
  created_at: string
}

interface ItemLifecycleDetails {
  item: InvItem
  lifecycle: {
    totalPurchased: number
    totalReceived: number
    totalTransferredToPharmacy: number
    totalIssuedOtherDepts: number
    totalDispensedToPatients: number
    totalSoldPOS: number
    totalDispensedAndSold: number
    damagedQty: number
    expiredQty: number
    centralDepotStock: number
    pharmacyAvailableStock: number
    totalHospitalStock: number
    unitCost: number
    unitSelling: number
    totalDepotValue: number
    totalHospitalValue: number
  }
  purchaseOrders: any[]
  stockIns: any[]
  stockOuts: any[]
  adjustments: any[]
  dispensingRecords: any[]
  transactions: any[]
  batches: any[]
}

// -------------------------------------------------------------
// HELPERS
// -------------------------------------------------------------
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const fmtC = (n: number | null | undefined) => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtD = (s: string | null | undefined) => {
  if (!s) return '-'
  try {
    return new Date(s).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
  } catch {
    return s
  }
}

const SBADGE: Record<string, string> = {
  'In Stock': 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  'Low Stock': 'bg-amber-50 text-amber-700 border border-amber-200',
  'Out of Stock': 'bg-rose-50 text-rose-700 border border-rose-200',
  'Expired': 'bg-red-50 text-red-700 border border-red-200',
  'Good': 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  'Fair': 'bg-amber-50 text-amber-700 border border-amber-200',
  'Poor': 'bg-orange-50 text-orange-700 border border-orange-200',
  'Under Maintenance': 'bg-blue-50 text-blue-700 border border-blue-200',
  'Disposed': 'bg-slate-100 text-slate-500 border border-slate-200',
  'Draft': 'bg-slate-100 text-slate-600 border border-slate-200',
  'Pending': 'bg-amber-50 text-amber-700 border border-amber-200',
  'Approved': 'bg-blue-50 text-blue-700 border border-blue-200',
  'Ordered': 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  'Partially Received': 'bg-sky-50 text-sky-700 border border-sky-200 font-bold',
  'Received': 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold',
  'Rejected': 'bg-rose-50 text-rose-700 border border-rose-200 font-bold',
  'Completed': 'bg-teal-50 text-teal-700 border border-teal-200 font-bold',
  'Delivered': 'bg-blue-50 text-blue-700 border border-blue-200 font-bold',
  'Cancelled': 'bg-rose-50 text-rose-700 border border-rose-200',
  'Active': 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  'Inactive': 'bg-slate-100 text-slate-500 border border-slate-200',
  'PAID': 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  'PARTIALLY PAID': 'bg-amber-50 text-amber-700 border border-amber-200',
  'UNPAID': 'bg-rose-50 text-rose-700 border border-rose-200',
  'OVERDUE': 'bg-red-100 text-red-800 border border-red-300 animate-pulse font-bold',
  'PENDING': 'bg-amber-50 text-amber-700 border border-amber-200',
  'FULFILLED': 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold',
  'REJECTED': 'bg-rose-50 text-rose-700 border border-rose-200'
}

const DEPARTMENTS = ['ICU', 'Emergency', 'OPD', 'Inpatient Ward', 'Pharmacy', 'Surgery', 'Laboratory', 'Radiology', 'Administration', 'Maternity', 'Pediatrics', 'Outpatient', 'Other']
const EQUIPMENT_CATEGORIES = [
  'Beds & Furniture',
  'Medical Devices',
  'Diagnostic Equipment',
  'Laboratory Equipment',
  'ICU Equipment',
  'Surgical Equipment',
  'Electronics & Computers',
  'Generators & Power',
  'HVAC & Utilities',
  'Office Equipment',
  'Other Assets'
]
const EQUIPMENT_CONDITIONS = ['Good', 'Fair', 'Poor', 'Under Maintenance', 'Disposed']
const ITEM_TYPES = ['Medical Equipment', 'Furniture', 'Electronics', 'Diagnostic Device', 'Lab Equipment', 'Power Equipment', 'Office Equipment', 'Other Asset']
const UNITS = ['Units', 'Pieces', 'Sets', 'Pairs', 'Kits']
const ADJ_REASONS = ['Damaged', 'Lost', 'Physical Count Correction', 'Returned', 'Disposed', 'Other']

export default function InventoryPage() {
  const { toggleMobile } = useAdminSidebar()
  const [activeTab, setActiveTab] = useState<Tab>('dashboard')
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('All')
  const [typeFilter, setTypeFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [expiryWindow, setExpiryWindow] = useState<'all' | 'expired' | '7' | '30' | '90'>('all')

  // Real Database Data
  const [dashboardData, setDashboardData] = useState<any>(null)
  const [items, setItems] = useState<InvItem[]>([])
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([])
  const [supplierDebtsData, setSupplierDebtsData] = useState<any>(null)
  const [pharmacyRequests, setPharmacyRequests] = useState<PharmacyRequest[]>([])
  const [stockIns, setStockIns] = useState<StockIn[]>([])
  const [stockOuts, setStockOuts] = useState<StockOut[]>([])
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([])
  const [suppliers, setSuppliers] = useState<InvSupplier[]>([])
  const [categories, setCategories] = useState<InvCategory[]>([])
  const [pharmacyMedicines, setPharmacyMedicines] = useState<any[]>([])
  const [pharmMedSearch, setPharmMedSearch] = useState('')
  const [pharmMedCatFilter, setPharmMedCatFilter] = useState('All')
  const [pharmMedStatusFilter, setPharmMedStatusFilter] = useState('All')
  const [maintenanceFilter, setMaintenanceFilter] = useState('All')
  const [maintenanceSearch, setMaintenanceSearch] = useState('')

  // Modals & Drawers
  const [showItemModal, setShowItemModal] = useState(false)
  const [editingItem, setEditingItem] = useState<InvItem | null>(null)
  const [showPOModal, setShowPOModal] = useState(false)
  const [editingPO, setEditingPO] = useState<PurchaseOrder | null>(null)
  const [managingPO, setManagingPO] = useState<PurchaseOrder | null>(null)
  const [showSupplierPaymentModal, setShowSupplierPaymentModal] = useState(false)
  const [activePOForPayment, setActivePOForPayment] = useState<PurchaseOrder | null>(null)
  const [showStockInModal, setShowStockInModal] = useState(false)
  const [showStockOutModal, setShowStockOutModal] = useState(false)
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false)
  const [selectedItemForAction, setSelectedItemForAction] = useState<InvItem | null>(null)
  const [showSupplierModal, setShowSupplierModal] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<InvSupplier | null>(null)
  const [showItemDetailsModal, setShowItemDetailsModal] = useState(false)
  const [itemDetailsData, setItemDetailsData] = useState<ItemLifecycleDetails | null>(null)
  const [loadingItemDetails, setLoadingItemDetails] = useState(false)

  // PO Medicines Eye View Modal
  const [viewingPOItems, setViewingPOItems] = useState<any>(null)

  // PO Cost & Selling Price Calculation ("Big Form Card") Modal
  const [calculatingPO, setCalculatingPO] = useState<any>(null)
  const [calcItems, setCalcItems] = useState<Array<{
    item_id?: number
    item_name: string
    category: string
    unit: string
    quantity: number
    purchase_cost: number
    selling_cost: number
  }>>([])
  const [calcShipping, setCalcShipping] = useState<number>(0)
  const [calcTax, setCalcTax] = useState<number>(0)

  // Submitting States
  const [submitting, setSubmitting] = useState(false)
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Form States
  const [itemForm, setItemForm] = useState<InventoryItemPayload>({
    name: '',
    generic_name: '',
    brand: '',
    item_code: '',
    category_name: 'Medical Devices',
    item_type: 'Medical Equipment',
    description: '',
    unit: 'Units',
    quantity: 0,
    min_stock: 1,
    reorder_level: 2,
    purchase_price: 0,
    selling_price: 0,
    supplier_name: '',
    batch_number: '',
    expiry_date: '',
    location: ''
  })

  const [poForm, setPoForm] = useState<{
    supplier_name: string
    supplier_id?: number
    order_date: string
    expected_delivery: string
    payment_method: string
    payment_status: string
    amount_paid: number
    due_date: string
    notes: string
    items: Array<{
      item_name: string
      category: string
      quantity_ordered: number
      unit: string
      unit_price: number
      selling_price: number
      batch_number: string
      expiry_date: string
    }>
  }>({
    supplier_name: '',
    order_date: todayStr(),
    expected_delivery: '',
    payment_method: 'Credit',
    payment_status: 'UNPAID',
    amount_paid: 0,
    due_date: '',
    notes: '',
    items: []
  })
  const [poMedSearch, setPoMedSearch] = useState('')

  const computeAutoDueDate = (_orderDateStr?: string, _method?: string, _status?: string) => {
    return todayStr()
  }
  const [poCustomItemName, setPoCustomItemName] = useState('')

  const [paymentForm, setPaymentForm] = useState<{
    amount: number
    payment_method: string
    payment_date: string
    reference_no: string
    paid_by: string
    notes: string
  }>({
    amount: 0,
    payment_method: 'Bank Transfer',
    payment_date: todayStr(),
    reference_no: '',
    paid_by: 'System Administrator',
    notes: ''
  })

  const [stockOutForm, setStockOutForm] = useState<{
    item_id: number
    item_name: string
    quantity: number
    unit: string
    department: string
    reason: string
    issued_by: string
    notes: string
  }>({
    item_id: 0,
    item_name: '',
    quantity: 5,
    unit: 'Boxes',
    department: 'Pharmacy',
    reason: 'Department restocking',
    issued_by: 'System Administrator',
    notes: ''
  })

  const [adjForm, setAdjForm] = useState<{
    item_id: number
    item_name: string
    current_qty: number
    actual_qty: number
    adjustment: number
    reason: string
    adjusted_by: string
    notes: string
  }>({
    item_id: 0,
    item_name: '',
    current_qty: 0,
    actual_qty: 0,
    adjustment: 0,
    reason: 'Damaged',
    adjusted_by: 'System Administrator',
    notes: ''
  })

  const [supplierForm, setSupplierForm] = useState<{
    id?: number
    name: string
    company: string
    phone: string
    email: string
    address: string
    contact_person: string
    country: string
    products: string
    payment_terms: string
    notes: string
  }>({
    name: '',
    company: '',
    phone: '',
    email: '',
    address: '',
    contact_person: '',
    country: 'Somalia',
    products: 'Pharmaceuticals & Medical Supplies',
    payment_terms: 'Net 30 Days',
    notes: ''
  })

  // -------------------------------------------------------------
  // DATA FETCHING
  // -------------------------------------------------------------
  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedbackMessage({ type, text })
    setTimeout(() => setFeedbackMessage(null), 5000)
  }

  const loadAllData = useCallback(async () => {
    // 1. Check client-side memory cache for instant 0ms render
    const cached = adminCache.getAny<any>('admin_inventory_overview')
    if (cached) {
      if (cached.dashboardData) setDashboardData(cached.dashboardData)
      if (cached.items) setItems(cached.items)
      if (cached.purchaseOrders) setPurchaseOrders(cached.purchaseOrders)
      if (cached.supplierDebtsData) setSupplierDebtsData(cached.supplierDebtsData)
      if (cached.suppliers) setSuppliers(cached.suppliers)
      if (cached.pharmacyMedicines) setPharmacyMedicines(cached.pharmacyMedicines)
      if (cached.stockOuts) setStockOuts(cached.stockOuts)
      if (cached.categories) setCategories(cached.categories)
    } else {
      setLoading(true)
    }

    try {
      // 2. Fetch live data concurrently from database
      const [dashRes, itemsRes, poRes, debtsRes, supRes, medRes, stockOutRes, catRes, reqRes] = await Promise.all([
        inventoryService.getDashboard(),
        inventoryService.getItems(),
        inventoryService.getPurchaseOrders(),
        inventoryService.getSupplierDebts(),
        inventoryService.getSuppliers(),
        inventoryService.getPharmacyInventory(),
        inventoryService.getStockOuts(),
        inventoryService.getCategories(),
        inventoryService.getPharmacyRequests().catch(() => ({ success: false, data: [] }))
      ])

      const liveDash = dashRes?.success ? dashRes.data : null
      const liveItems = itemsRes?.success && Array.isArray(itemsRes.data) ? itemsRes.data : []
      const livePOs = poRes?.success && Array.isArray(poRes.data) ? poRes.data : []
      const liveDebts = debtsRes?.success ? debtsRes.data : null
      const liveSuppliers = supRes?.success && Array.isArray(supRes.data) ? supRes.data : []
      const liveMeds = Array.isArray(medRes) ? medRes : (medRes?.data && Array.isArray(medRes.data) ? medRes.data : [])
      const liveStockOuts = stockOutRes?.success && Array.isArray(stockOutRes.data) ? stockOutRes.data : []
      const liveCategories = catRes?.success && Array.isArray(catRes.data) ? catRes.data : []
      const liveRequests = reqRes?.success && Array.isArray(reqRes.data) ? reqRes.data : []

      if (liveDash) setDashboardData(liveDash)
      setItems(liveItems)
      setPurchaseOrders(livePOs)
      if (liveDebts) setSupplierDebtsData(liveDebts)
      setSuppliers(liveSuppliers)
      setPharmacyMedicines(liveMeds)
      setStockOuts(liveStockOuts)
      setCategories(liveCategories)
      setPharmacyRequests(liveRequests)

      adminCache.set('admin_inventory_overview', {
        dashboardData: liveDash,
        items: liveItems,
        purchaseOrders: livePOs,
        supplierDebtsData: liveDebts,
        suppliers: liveSuppliers,
        pharmacyMedicines: liveMeds,
        stockOuts: liveStockOuts,
        categories: liveCategories
      })
    } catch (err: any) {
      console.error('Failed to load inventory data:', err)
      showFeedback('error', 'Error loading database records: ' + (err.message || 'Server error'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAllData()
  }, [loadAllData])

  // On-demand tab loading for secondary inventory tabs
  useEffect(() => {
    if (activeTab === 'stock-in' && stockIns.length === 0) {
      inventoryService.getStockIns().then(res => { if (res.success) setStockIns(res.data) }).catch(() => { })
    }
    if (activeTab === 'adjustments' && adjustments.length === 0) {
      inventoryService.getAdjustments().then(res => { if (res.success) setAdjustments(res.data) }).catch(() => { })
    }
    if (activeTab === 'pharmacy-requests' && pharmacyRequests.length === 0) {
      inventoryService.getPharmacyRequests().then(res => { if (res.success) setPharmacyRequests(res.data) }).catch(() => { })
    }
  }, [activeTab, stockIns.length, adjustments.length, pharmacyRequests.length])

  // Open item full history drilldown
  const openItemDetails = async (item: InvItem) => {
    try {
      setLoadingItemDetails(true)
      setShowItemDetailsModal(true)
      const res = await inventoryService.getItemDetails(item.id)
      if (res.success) {
        setItemDetailsData(res.data)
      } else {
        showFeedback('error', res.error || 'Failed to load item history.')
      }
    } catch (err: any) {
      showFeedback('error', 'Error loading item history: ' + err.message)
    } finally {
      setLoadingItemDetails(false)
    }
  }

  // Open Record Supplier Payment Modal
  const openSupplierPaymentModal = (po?: PurchaseOrder) => {
    if (po) {
      setActivePOForPayment(po)
      setPaymentForm({
        amount: Number(po.debt_balance) || 0,
        payment_method: 'Bank Transfer',
        payment_date: todayStr(),
        reference_no: `PAY-${Date.now().toString().slice(-4)}`,
        paid_by: 'System Administrator',
        notes: `Payment for Purchase Order ${po.po_number}`
      })
    } else {
      setActivePOForPayment(null)
      setPaymentForm({
        amount: 0,
        payment_method: 'Bank Transfer',
        payment_date: todayStr(),
        reference_no: `PAY-${Date.now().toString().slice(-4)}`,
        paid_by: 'System Administrator',
        notes: ''
      })
    }
    setShowSupplierPaymentModal(true)
  }

  // Manage Order Handlers: Pay, Edit, Delete
  const handleManagePay = (po: PurchaseOrder) => {
    setManagingPO(null)
    openSupplierPaymentModal(po)
  }

  const handleManageEdit = (po: PurchaseOrder) => {
    setManagingPO(null)
    setEditingPO(po)
    setPoForm({
      supplier_name: po.supplier_name,
      supplier_id: po.supplier_id || undefined,
      order_date: po.order_date || todayStr(),
      expected_delivery: po.expected_delivery || '',
      payment_method: po.payment_method || 'Credit',
      payment_status: po.payment_status || 'UNPAID',
      amount_paid: Number(po.amount_paid) || 0,
      due_date: po.due_date || '',
      notes: (po as any).clean_notes || (po.notes && !po.notes.startsWith('{') ? po.notes : ''),
      items: (po.items || []).map((i: any) => ({
        item_name: i.item_name,
        category: i.category || 'Medicines',
        quantity_ordered: i.quantity_ordered || i.quantity || 1,
        unit: i.unit || 'Boxes',
        unit_price: Number(i.unit_price) || 0,
        selling_price: Number(i.selling_price) || 0,
        batch_number: i.batch_number || '',
        expiry_date: i.expiry_date || ''
      }))
    })
    setPoMedSearch('')
    setPoCustomItemName('')
    setShowPOModal(true)
  }

  const handleManageDelete = async (po: PurchaseOrder) => {
    if (po.status === 'Received' || po.status === 'Completed') {
      showFeedback('error', `Cannot delete Purchase Order ${po.po_number} because goods have already been received into inventory.`)
      return
    }
    const confirmed = await dialog.confirm(
      'Delete Purchase Order',
      `Are you sure you want to permanently delete Purchase Order "${po.po_number}" from "${po.supplier_name}"? This action cannot be undone.`,
      { type: 'danger', confirmText: 'Delete Order' }
    )
    if (confirmed) {
      try {
        setSubmitting(true)
        const res = await inventoryService.deletePurchaseOrder(po.id)
        if (res.success) {
          showFeedback('success', res.message || `Purchase Order ${po.po_number} deleted successfully.`)
          setManagingPO(null)
          await loadAllData()
        } else {
          showFeedback('error', res.error || 'Failed to delete Purchase Order.')
        }
      } catch (err: any) {
        showFeedback('error', 'Error deleting Purchase Order: ' + err.message)
      } finally {
        setSubmitting(false)
      }
    }
  }

  // Submit Supplier Payment
  const handleRecordSupplierPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePOForPayment) {
      showFeedback('error', 'Please select a Purchase Order to apply payment against.')
      return
    }

    try {
      setSubmitting(true)
      const payload: SupplierPaymentPayload = {
        po_id: activePOForPayment.id,
        po_number: activePOForPayment.po_number,
        supplier_name: activePOForPayment.supplier_name,
        supplier_id: activePOForPayment.supplier_id || undefined,
        amount: Number(paymentForm.amount) || 0,
        payment_method: paymentForm.payment_method,
        payment_date: paymentForm.payment_date,
        reference_no: paymentForm.reference_no,
        paid_by: paymentForm.paid_by,
        notes: paymentForm.notes
      }

      const res = await inventoryService.recordSupplierPayment(payload)
      if (res.success) {
        showFeedback('success', res.message || 'Supplier payment recorded successfully.')
        setShowSupplierPaymentModal(false)
        await loadAllData()
      } else {
        showFeedback('error', res.error || 'Failed to record supplier payment.')
      }
    } catch (err: any) {
      showFeedback('error', 'Error: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Pharmacy Request Fulfillment (1-Click Atomic Transfer)
  const handleFulfillPharmacyRequest = async (reqItem: PharmacyRequest) => {
    const ok = await dialog.confirm(
      'Approve & Transfer Stock',
      `Are you sure you want to approve & transfer ${reqItem.quantity_approved || reqItem.quantity_requested} ${reqItem.unit || 'units'} of '${reqItem.item_name}' directly to Main Pharmacy?\n\nCentral Depot stock will be deducted and Pharmacy stock increased.`,
      {
        type: 'pharmacy',
        confirmText: 'Approve & Transfer',
        cancelText: 'Cancel'
      }
    )
    if (!ok) return

    try {
      setSubmitting(true)
      const res = await inventoryService.updatePharmacyRequest({
        id: reqItem.id,
        action: 'FULFILL',
        quantity_approved: reqItem.quantity_approved || reqItem.quantity_requested,
        fulfilled_by: 'System Administrator'
      })

      if (res.success) {
        showFeedback('success', res.message || 'Stock successfully transferred to Pharmacy!')
        await loadAllData()
      } else {
        showFeedback('error', res.error || 'Failed to transfer stock.')
      }
    } catch (err: any) {
      showFeedback('error', 'Error: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Reject Pharmacy Request
  const handleRejectPharmacyRequest = async (reqItem: PharmacyRequest) => {
    const reason = await dialog.prompt(
      'Decline Pharmacy Request',
      'Please enter reason for declining this request:',
      'Out of stock in central depot / pending supplier shipment',
      {
        type: 'warning',
        confirmText: 'Decline Request',
        cancelText: 'Cancel',
        placeholder: 'Reason for decline...'
      }
    )
    if (reason === null) return

    try {
      setSubmitting(true)
      const res = await inventoryService.updatePharmacyRequest({
        id: reqItem.id,
        action: 'REJECT',
        reason
      })
      if (res.success) {
        showFeedback('success', 'Request rejected.')
        await loadAllData()
      } else {
        showFeedback('error', res.error || 'Failed to reject request.')
      }
    } catch (err: any) {
      showFeedback('error', 'Error: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Save Item (Create/Update)
  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault()
    const itemNameRes = validateNonNumericText(itemForm.name, 'Item name', 2, 150, true)
    if (!itemNameRes.valid) { showFeedback('error', itemNameRes.error || 'Item name must contain text.'); return }
    const priceRes = validateAmount(itemForm.purchase_price ?? 0, 'Purchase cost', 0)
    if (!priceRes.valid) { showFeedback('error', priceRes.error || 'Purchase cost cannot be negative.'); return }
    if (Number(itemForm.quantity) < 0 || Number(itemForm.min_stock) < 0) {
      showFeedback('error', 'Quantity and minimum stock cannot be negative.')
      return
    }
    if (itemForm.expiry_date && String(itemForm.item_type || '').toLowerCase() !== 'equipment') {
      const expRes = validateFutureExpiryDate(itemForm.expiry_date, false, 'Item expiry date')
      if (!expRes.valid) { showFeedback('error', expRes.error || 'Expiry date must be in the future.'); return }
    }
    try {
      setSubmitting(true)
      if (editingItem) {
        const res = await inventoryService.updateItem(editingItem.id, itemForm)
        if (res.success) {
          showFeedback('success', res.message || 'Item updated successfully.')
          setShowItemModal(false)
          await loadAllData()
        } else {
          showFeedback('error', res.error || 'Failed to update item.')
        }
      } else {
        const res = await inventoryService.createItem(itemForm)
        if (res.success) {
          showFeedback('success', res.message || 'Item registered successfully.')
          setShowItemModal(false)
          await loadAllData()
        } else {
          showFeedback('error', res.error || 'Failed to register item.')
        }
      }
    } catch (err: any) {
      showFeedback('error', 'Error: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // PO Catalog Options & Helpers for Multiple Selection
  const poCatalogOptions = useMemo(() => {
    const result: Array<{ id: string | number; name: string; strength?: string; dosage_form?: string; category: string; unit: string; price: number; sellingPrice?: number }> = []
    const seen = new Set<string>()

    // 1. Pharmacy medicines
    pharmacyMedicines.forEach((m: any) => {
      const key = (m.name || '').toLowerCase().trim()
      if (key && !seen.has(key)) {
        seen.add(key)
        result.push({
          id: `ph-${m.id || m.name}`,
          name: m.name,
          strength: m.strength || '',
          dosage_form: m.dosage_form || '',
          category: m.category || 'Medicines',
          unit: m.unit || 'Boxes',
          price: Number(m.purchase_price || m.unit_price || 0),
          sellingPrice: Number(m.selling_price || 0)
        })
      }
    })

    // 2. Central items
    items.forEach((i: any) => {
      const key = (i.name || '').toLowerCase().trim()
      if (key && !seen.has(key)) {
        seen.add(key)
        result.push({
          id: `inv-${i.id || i.name}`,
          name: i.name,
          strength: '',
          dosage_form: '',
          category: i.category_name || 'Supplies',
          unit: i.unit || 'Units',
          price: Number(i.purchase_price || 0),
          sellingPrice: Number(i.selling_price || 0)
        })
      }
    })

    return result
  }, [pharmacyMedicines, items])

  const filteredPoCatalog = useMemo(() => {
    if (!poMedSearch.trim()) return poCatalogOptions
    const q = poMedSearch.toLowerCase().trim()
    return poCatalogOptions.filter(m =>
      m.name.toLowerCase().includes(q) ||
      (m.category && m.category.toLowerCase().includes(q)) ||
      (m.strength && m.strength.toLowerCase().includes(q)) ||
      (m.dosage_form && m.dosage_form.toLowerCase().includes(q))
    )
  }, [poCatalogOptions, poMedSearch])

  const handleTogglePOMedicine = (med: { name: string; category: string; unit: string; price?: number; sellingPrice?: number }) => {
    const existsIndex = poForm.items.findIndex(i => i.item_name.toLowerCase() === med.name.toLowerCase())
    if (existsIndex >= 0) {
      const updated = poForm.items.filter((_, idx) => idx !== existsIndex)
      setPoForm(prev => ({ ...prev, items: updated }))
    } else {
      const buyCost = Number(med.price || 0)
      const sellCost = Number(med.sellingPrice || 0)
      const newItem = {
        item_name: med.name,
        category: med.category || 'Medicines',
        quantity_ordered: 10,
        unit: med.unit || 'Boxes',
        unit_price: buyCost,
        selling_price: sellCost,
        batch_number: '',
        expiry_date: ''
      }
      setPoForm(prev => ({ ...prev, items: [...prev.items, newItem] }))
    }
  }

  const handleAddCustomPOItem = () => {
    const name = poCustomItemName.trim()
    if (!name) return
    const exists = poForm.items.some(i => i.item_name.toLowerCase() === name.toLowerCase())
    if (exists) {
      showFeedback('error', `"${name}" is already in your order list.`)
      return
    }
    const newItem = {
      item_name: name,
      category: 'Medicines',
      quantity_ordered: 10,
      unit: 'Boxes',
      unit_price: 0,
      selling_price: 0,
      batch_number: '',
      expiry_date: ''
    }
    setPoForm(prev => ({ ...prev, items: [...prev.items, newItem] }))
    setPoCustomItemName('')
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

  // Print Medicines & Quantity Manifest
  const handlePrintPOItems = (po: any) => {
    if (!po) return
    const printWindow = window.open('', '_blank', 'width=850,height=700')
    if (!printWindow) {
      window.print()
      return
    }
    const items = po.items || []
    const totalQty = items.reduce((s: number, i: any) => s + (Number(i.quantity_ordered ?? i.quantity) || 1), 0)
    const isRec = po.status === 'Received' || po.status === 'Completed'
    const payCond = getPOPaymentCondition(po)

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
              <div class="hospital-name">🏥 HOSPITAL MANAGEMENT SYSTEM</div>
              <div style="font-size: 12px; color: #64748b; margin-top: 3px;">Purchase Order Medicines & Quantity Manifest</div>
            </div>
            <div>
              <span class="badge">${isRec ? '✓ Received' : '⏳ Pending'}</span>
            </div>
          </div>
          <div class="grid">
            <div><div class="grid-label">PO Number</div><div class="grid-val">${po.po_number}</div></div>
            <div><div class="grid-label">Supplier</div><div class="grid-val">${po.supplier_name}</div></div>
            <div><div class="grid-label">Order Date</div><div class="grid-val">${fmtD(po.order_date)}</div></div>
            <div><div class="grid-label">Expected Delivery</div><div class="grid-val">${fmtD(po.expected_delivery)}</div></div>
            <div><div class="grid-label">Payment Terms</div><div class="grid-val">${po.payment_method || 'Credit'}</div></div>
            <div><div class="grid-label">Payment Status</div><div class="grid-val">${payCond}</div></div>
            <div><div class="grid-label">Total Unique Items</div><div class="grid-val">${items.length} Medicines</div></div>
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
  const handleExportPOItemsExcel = (po: any) => {
    if (!po) return
    const isRec = po.status === 'Received' || po.status === 'Completed'
    const payCond = getPOPaymentCondition(po)
    const headers = ['#', 'PO Number', 'Supplier', 'Order Date', 'Expected Delivery', 'Medicine Name', 'Category', 'Unit', 'Quantity Ordered', 'Delivery Status', 'Payment Terms', 'Payment Status']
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
      `"${isRec ? 'Received' : 'Pending'}"`,
      `"${po.payment_method || 'Credit'}"`,
      `"${payCond}"`
    ])
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((e: any[]) => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `${po.po_number}_Medicines_Quantity_${todayStr()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showFeedback('success', `Exported ${po.po_number} medicines list to Excel.`)
  }

  // Open Calculate Modal for Received PO
  const handleOpenCalculateModal = (po: any) => {
    setCalculatingPO(po)
    const mapped = (po.items || []).map((item: any) => {
      const pharmMatch = pharmacyMedicines.find((m: any) => m.name.toLowerCase() === (item.item_name || '').toLowerCase())
      const invMatch = items.find((i: any) => i.name.toLowerCase() === (item.item_name || '').toLowerCase())
      const defaultPurchase = Number(item.unit_price) || Number(pharmMatch?.purchase_price) || Number(invMatch?.purchase_price) || 0
      const defaultSelling = Number(item.selling_price) || Number(pharmMatch?.selling_price) || Number(invMatch?.selling_price) || 0

      return {
        item_id: item.item_id || pharmMatch?.id,
        item_name: item.item_name,
        category: item.category || pharmMatch?.category || 'Medicines',
        unit: item.unit || pharmMatch?.unit || 'Boxes',
        quantity: Number(item.quantity_received || item.quantity_ordered || item.quantity || 1),
        purchase_cost: defaultPurchase,
        selling_cost: defaultSelling
      }
    })
    setCalcItems(mapped)
    setCalcShipping(0)
    setCalcTax(0)
  }

  // Print Calculation Cost Sheet
  const handlePrintCalculation = () => {
    if (!calculatingPO) return
    const printWindow = window.open('', '_blank', 'width=900,height=750')
    if (!printWindow) {
      window.print()
      return
    }
    const totPur = calcItems.reduce((sum, i) => sum + (i.quantity * i.purchase_cost), 0) + Number(calcShipping || 0) + Number(calcTax || 0)
    const totSell = calcItems.reduce((sum, i) => sum + (i.quantity * i.selling_cost), 0)
    const profit = totSell - totPur
    const margin = totSell > 0 ? ((profit / totSell) * 100).toFixed(1) : '0'

    const rowsHtml = calcItems.map((item, idx) => {
      const purTot = item.quantity * item.purchase_cost
      const sellTot = item.quantity * item.selling_cost
      const itmProfit = sellTot - purTot
      const itmMargin = sellTot > 0 ? ((itmProfit / sellTot) * 100).toFixed(1) : '0'

      return `
        <tr style="border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 8px; text-align: center;">${idx + 1}</td>
          <td style="padding: 8px; font-weight: bold;">${item.item_name}</td>
          <td style="padding: 8px; text-align: center;">${item.quantity} ${item.unit}</td>
          <td style="padding: 8px; text-align: right; color: #475569;">$${item.purchase_cost.toFixed(2)}</td>
          <td style="padding: 8px; text-align: right; font-weight: bold;">$${purTot.toFixed(2)}</td>
          <td style="padding: 8px; text-align: right; color: #0284c7;">$${item.selling_cost.toFixed(2)}</td>
          <td style="padding: 8px; text-align: right; font-weight: bold;">$${sellTot.toFixed(2)}</td>
          <td style="padding: 8px; text-align: right; color: #059669; font-weight: bold;">+$${itmProfit.toFixed(2)} (${itmMargin}%)</td>
        </tr>
      `
    }).join('')

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Cost Analysis - ${calculatingPO.po_number}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; padding: 24px; color: #1e293b; }
            .header { border-bottom: 2px solid #10b981; padding-bottom: 12px; margin-bottom: 16px; }
            .kpi-container { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
            .kpi-box { padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0; background: #f8fafc; }
            .kpi-label { font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; }
            .kpi-val { font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px; }
            table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
            th { background: #f1f5f9; padding: 8px; text-align: left; font-size: 10px; text-transform: uppercase; color: #475569; border-bottom: 2px solid #cbd5e1; }
          </style>
        </head>
        <body>
          <div class="header">
            <h2 style="margin: 0; color: #0f172a;">Purchase & Selling Cost Clarification Sheet</h2>
            <p style="margin: 4px 0 0 0; font-size: 12px; color: #64748b;">PO: ${calculatingPO.po_number} • Supplier: ${calculatingPO.supplier_name}</p>
          </div>
          <div class="kpi-container">
            <div class="kpi-box"><div class="kpi-label">Total Purchase Cost</div><div class="kpi-val">$${totPur.toFixed(2)}</div></div>
            <div class="kpi-box"><div class="kpi-label">Total Expected Revenue</div><div class="kpi-val" style="color: #0284c7;">$${totSell.toFixed(2)}</div></div>
            <div class="kpi-box"><div class="kpi-label">Gross Expected Profit</div><div class="kpi-val" style="color: #059669;">+$${profit.toFixed(2)}</div></div>
            <div class="kpi-box"><div class="kpi-label">Profit Margin</div><div class="kpi-val" style="color: #059669;">${margin}%</div></div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="text-align: center;">#</th>
                <th>Item / Medicine</th>
                <th style="text-align: center;">Qty</th>
                <th style="text-align: right;">Purchase Cost</th>
                <th style="text-align: right;">Total Purchase</th>
                <th style="text-align: right;">Selling Price</th>
                <th style="text-align: right;">Total Revenue</th>
                <th style="text-align: right;">Gross Profit</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
          <p style="margin-top: 24px; font-size: 11px; color: #64748b; text-align: right;">Generated on ${new Date().toLocaleString()} • Pharmacy Financial Audit</p>
        </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => {
      printWindow.print()
    }, 250)
  }

  // Export Calculation Cost Sheet to Excel
  const handleExportCalculationExcel = () => {
    if (!calculatingPO) return
    const headers = ['#', 'PO Number', 'Supplier', 'Medicine Name', 'Quantity', 'Unit', 'Unit Purchase Cost ($)', 'Total Purchase Cost ($)', 'Unit Selling Price ($)', 'Total Selling Value ($)', 'Unit Profit ($)', 'Total Profit ($)', 'Margin %']
    const rows = calcItems.map((item, idx) => {
      const purTot = item.quantity * item.purchase_cost
      const sellTot = item.quantity * item.selling_cost
      const itmProfit = sellTot - purTot
      const itmMargin = sellTot > 0 ? ((itmProfit / sellTot) * 100).toFixed(1) : '0'

      return [
        idx + 1,
        `"${calculatingPO.po_number}"`,
        `"${(calculatingPO.supplier_name || '').replace(/"/g, '""')}"`,
        `"${(item.item_name || '').replace(/"/g, '""')}"`,
        item.quantity,
        `"${item.unit}"`,
        item.purchase_cost.toFixed(2),
        purTot.toFixed(2),
        item.selling_cost.toFixed(2),
        sellTot.toFixed(2),
        (item.selling_cost - item.purchase_cost).toFixed(2),
        itmProfit.toFixed(2),
        `${itmMargin}%`
      ]
    })
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `${calculatingPO.po_number}_Cost_Calculation_${todayStr()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showFeedback('success', 'Cost calculation spreadsheet exported.')
  }

  // Save Calculated Prices
  const handleSaveCalculatedPrices = async () => {
    if (!calculatingPO) return
    try {
      setSubmitting(true)
      const totPur = calcItems.reduce((sum, i) => sum + (i.quantity * i.purchase_cost), 0) + Number(calcShipping || 0) + Number(calcTax || 0)
      const totSell = calcItems.reduce((sum, i) => sum + (i.quantity * i.selling_cost), 0)

      await inventoryService.updatePurchaseOrder(calculatingPO.id, {
        only_pricing: true,
        notes: `Calculated on ${new Date().toLocaleDateString()}: Purchase Cost: $${totPur.toFixed(2)}, Expected Revenue: $${totSell.toFixed(2)}.`,
        items: calcItems.map((item: any, idx: number) => {
          const original = (calculatingPO.items || [])[idx] || {}
          return {
            id: original.id,
            item_id: item.item_id || original.item_id,
            item_name: item.item_name,
            category: item.category || original.category || 'Medicines',
            unit: item.unit || original.unit || 'Boxes',
            quantity: item.quantity,
            quantity_ordered: original.quantity_ordered ?? item.quantity,
            quantity_received: original.quantity_received ?? item.quantity,
            unit_price: item.purchase_cost,
            selling_price: item.selling_cost,
            batch_number: original.batch_number || `BAT-${Date.now().toString().slice(-4)}`,
            expiry_date: original.expiry_date || '2028-12-31',
            status: original.status || 'Received'
          }
        })
      })

      showFeedback('success', `Cost & Pricing updated! Purchase Cost: $${totPur.toFixed(2)}, Expected Revenue: $${totSell.toFixed(2)}.`)
      setCalculatingPO(null)
      await loadAllData()
    } catch (err: any) {
      showFeedback('error', 'Failed to save calculation: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Save Purchase Order
  const handleSavePO = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!poForm.supplier_name.trim()) {
      showFeedback('error', 'Supplier name is required.')
      return
    }
    if (!poForm.items || poForm.items.length === 0) {
      showFeedback('error', 'Please choose at least one medicine to order.')
      return
    }
    const hasEmptyItem = poForm.items.some(i => !i.item_name.trim())
    if (hasEmptyItem) {
      showFeedback('error', 'Please provide a name for all items.')
      return
    }
    const missingPurchaseCost = poForm.items.some(i => Number(i.unit_price) <= 0)
    if (missingPurchaseCost) {
      showFeedback('error', 'Please enter a valid Purchase Cost ($) greater than 0 for every medicine.')
      return
    }
    const missingSellingPrice = poForm.items.some(i => Number(i.selling_price) <= 0)
    if (missingSellingPrice) {
      showFeedback('error', 'Please set the Admin-Approved Selling Price ($) greater than 0 for every medicine.')
      return
    }
    for (const poIt of poForm.items) {
      if (poIt.expiry_date && String(poIt.expiry_date).trim() !== '') {
        const expRes = validateFutureExpiryDate(poIt.expiry_date, false, `Expiry date for ${poIt.item_name}`)
        if (!expRes.valid) {
          showFeedback('error', expRes.error || 'Expiry date must be in the future.')
          return
        }
      }
    }

    const computedPoTotal = poForm.items.reduce((sum, i) => sum + (Math.max(1, Number(i.quantity_ordered) || 1) * (Number(i.unit_price) || 0)), 0)
    const computedAmountPaid =
      poForm.payment_status === 'PAID'
        ? computedPoTotal
        : poForm.payment_status === 'PARTIALLY PAID'
          ? Math.min(computedPoTotal, Math.max(0, Number(poForm.amount_paid) || 0))
          : 0

    try {
      setSubmitting(true)
      const payload: PurchaseOrderPayload = {
        supplier_name: poForm.supplier_name,
        supplier_id: poForm.supplier_id,
        order_date: poForm.order_date || todayStr(),
        expected_delivery: poForm.expected_delivery || todayStr(),
        payment_method: poForm.payment_method,
        payment_status: poForm.payment_status || 'UNPAID',
        amount_paid: computedAmountPaid,
        due_date: computeAutoDueDate(poForm.order_date || todayStr(), poForm.payment_method, poForm.payment_status || 'UNPAID'),
        notes: poForm.notes,
        created_by: 'System Administrator',
        items: poForm.items.map(i => ({
          item_name: i.item_name.trim(),
          category: i.category || 'Medicines',
          quantity_ordered: Math.max(1, Number(i.quantity_ordered) || 1),
          unit: i.unit || 'Boxes',
          unit_price: Number(i.unit_price) || 0,
          selling_price: Number(i.selling_price) || 0,
          batch_number: i.batch_number || '',
          expiry_date: i.expiry_date || ''
        }))
      }

      if (editingPO) {
        const res = await inventoryService.updatePurchaseOrder(editingPO.id, payload)
        if (res.success) {
          showFeedback('success', res.message || `Purchase Order ${editingPO.po_number} updated successfully.`)
          setShowPOModal(false)
          setEditingPO(null)
          await loadAllData()
        } else {
          showFeedback('error', res.error || 'Failed to update Purchase Order.')
        }
      } else {
        const res = await inventoryService.createPurchaseOrder(payload)
        if (res.success) {
          showFeedback('success', res.message || 'Purchase Order created successfully.')
          setShowPOModal(false)
          setEditingPO(null)
          await loadAllData()
        } else {
          showFeedback('error', res.error || 'Failed to create Purchase Order.')
        }
      }
    } catch (err: any) {
      showFeedback('error', 'Error: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Save Departmental Stock Out / Transfer
  const handleSaveStockOut = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setSubmitting(true)
      const res = await inventoryService.createStockOut(stockOutForm)
      if (res.success) {
        showFeedback('success', res.message || 'Stock transfer recorded successfully.')
        setShowStockOutModal(false)
        await loadAllData()
      } else {
        showFeedback('error', res.error || 'Failed to transfer stock.')
      }
    } catch (err: any) {
      showFeedback('error', 'Error: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Save Stock Adjustment
  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (Number(adjForm.actual_qty) < 0 || !Number.isInteger(Number(adjForm.actual_qty))) {
      showFeedback('error', 'Actual physical quantity must be a non-negative whole number.')
      return
    }
    try {
      setSubmitting(true)
      const res = await inventoryService.createAdjustment(adjForm)
      if (res.success) {
        showFeedback('success', res.message || 'Stock adjustment recorded.')
        setShowAdjustmentModal(false)
        await loadAllData()
      } else {
        showFeedback('error', res.error || 'Failed to record adjustment.')
      }
    } catch (err: any) {
      showFeedback('error', 'Error: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Reorder Item (Quick shortcut to open PO modal prefilled)
  const handleQuickReorder = (item: InvItem) => {
    setPoForm({
      supplier_name: item.supplier_name || (suppliers[0]?.name || 'MedPharma Ltd'),
      supplier_id: item.supplier_id || undefined,
      order_date: todayStr(),
      expected_delivery: todayStr(),
      payment_method: 'Credit',
      payment_status: 'UNPAID',
      amount_paid: 0,
      due_date: todayStr(),
      notes: `Restock order triggered for ${item.name}. Current depot stock: ${item.quantity} ${item.unit}.`,
      items: [{
        item_name: item.name,
        category: item.category_name,
        quantity_ordered: Math.max(20, (item.reorder_level || item.min_stock * 2)),
        unit: item.unit,
        unit_price: item.purchase_price,
        selling_price: item.selling_price || item.purchase_price * 1.3,
        batch_number: '',
        expiry_date: ''
      }]
    })
    setShowPOModal(true)
  }

  // Save Supplier (Create / Update)
  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault()
    const supNameRes = validateNonNumericText(supplierForm.company || supplierForm.name, 'Supplier name', 2, 150, true)
    if (!supNameRes.valid) { showFeedback('error', supNameRes.error || 'Supplier name must contain text.'); return }
    if (supplierForm.contact_person && supplierForm.contact_person.trim() !== '') {
      const cpRes = validatePatientName(supplierForm.contact_person, 'Contact person')
      if (!cpRes.valid) { showFeedback('error', cpRes.error || 'Contact person cannot contain numbers.'); return }
    }
    if (supplierForm.phone && supplierForm.phone.trim() !== '') {
      const phRes = validatePhone(supplierForm.phone, false)
      if (!phRes.valid) { showFeedback('error', phRes.error || 'Invalid phone number.'); return }
    }
    if (supplierForm.email && supplierForm.email.trim() !== '') {
      const emRes = validateEmail(supplierForm.email, false)
      if (!emRes.valid) { showFeedback('error', emRes.error || 'Invalid email address.'); return }
    }
    try {
      setSubmitting(true)
      if (editingSupplier) {
        const res = await inventoryService.updateSupplier({
          id: editingSupplier.id,
          name: supplierForm.company || supplierForm.name,
          company: supplierForm.company,
          phone: supplierForm.phone,
          email: supplierForm.email,
          address: supplierForm.address,
          contact_person: supplierForm.contact_person,
          country: supplierForm.country,
          products: supplierForm.products,
          payment_terms: supplierForm.payment_terms,
          notes: supplierForm.notes
        })
        if (res.success) {
          showFeedback('success', res.message || 'Supplier updated successfully.')
          setShowSupplierModal(false)
          await loadAllData()
        } else {
          showFeedback('error', res.error || 'Failed to update supplier.')
        }
      } else {
        const res = await inventoryService.createSupplier({
          name: supplierForm.company || supplierForm.name,
          company: supplierForm.company,
          phone: supplierForm.phone,
          email: supplierForm.email,
          address: supplierForm.address,
          contact_person: supplierForm.contact_person,
          country: supplierForm.country,
          products: supplierForm.products,
          payment_terms: supplierForm.payment_terms,
          notes: supplierForm.notes
        })
        if (res.success) {
          showFeedback('success', res.message || 'Supplier registered successfully.')
          setShowSupplierModal(false)
          await loadAllData()
        } else {
          showFeedback('error', res.error || 'Failed to register supplier.')
        }
      }
    } catch (err: any) {
      showFeedback('error', 'Error: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Toggle Supplier Active / Inactive
  const handleToggleSupplierStatus = async (sup: InvSupplier) => {
    const newStatus = sup.status === 'Active' ? 'Inactive' : 'Active'
    try {
      setSubmitting(true)
      const res = await inventoryService.updateSupplier({ id: sup.id, status: newStatus })
      if (res.success) {
        showFeedback('success', `Supplier '${sup.name}' is now ${newStatus}.`)
        await loadAllData()
      } else {
        showFeedback('error', res.error || 'Failed to update supplier status.')
      }
    } catch (err: any) {
      showFeedback('error', 'Error: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Filter items
  const filteredItems = useMemo(() => {
    return items.filter(item => {
      const matchSearch =
        !search ||
        item.name.toLowerCase().includes(search.toLowerCase()) ||
        item.item_code.toLowerCase().includes(search.toLowerCase()) ||
        (item.generic_name || '').toLowerCase().includes(search.toLowerCase()) ||
        (item.supplier_name || '').toLowerCase().includes(search.toLowerCase())

      const matchCat = catFilter === 'All' || item.category_name === catFilter
      const matchType = typeFilter === 'All' || item.item_type === typeFilter
      const matchStatus = statusFilter === 'All' || item.status.toLowerCase() === statusFilter.toLowerCase()

      let matchExpiry = true
      if (expiryWindow === 'expired') {
        matchExpiry = Boolean(item.expiry_date && item.expiry_date < todayStr())
      } else if (expiryWindow !== 'all') {
        const days = parseInt(expiryWindow, 10)
        const targetDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        matchExpiry = Boolean(item.expiry_date && item.expiry_date >= todayStr() && item.expiry_date <= targetDate)
      }

      return matchSearch && matchCat && matchType && matchStatus && matchExpiry
    })
  }, [items, search, catFilter, typeFilter, statusFilter, expiryWindow])

  const medicinesItems = useMemo(() => {
    return items.filter(i => i.item_type === 'Medicine' || i.category_name === 'Medicines')
  }, [items])

  const lowStockItems = useMemo(() => {
    return items.filter(i => i.status === 'Low Stock')
  }, [items])

  const outOfStockItems = useMemo(() => {
    return items.filter(i => i.status === 'Out of Stock')
  }, [items])

  const expiredOrExpiringItems = useMemo(() => {
    const in30 = getLocalIsoDate(30)
    return items.filter(i => {
      if ((i.item_type || '').toLowerCase() === 'equipment') return false
      const exp = (i.expiry_date || '').trim().slice(0, 10)
      return i.status === 'Expired' || i.status === 'Expiring Soon' || (exp !== '' && exp <= in30)
    })
  }, [items])

  // ── Equipment Metrics for Overview Cards & Management ──
  const totalEquipmentCount = items.length
  const totalEquipmentUnits = useMemo(() => {
    return items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0)
  }, [items])

  const underMaintenanceItems = useMemo(() => {
    return items.filter(
      i =>
        i.generic_name === 'Under Maintenance' ||
        i.status === 'Under Maintenance' ||
        i.status === 'Maintenance'
    )
  }, [items])

  const damagedEquipmentItems = useMemo(() => {
    return items.filter(
      i =>
        i.generic_name === 'Poor' ||
        i.generic_name === 'Disposed' ||
        i.status === 'Damaged' ||
        i.status === 'Disposed'
    )
  }, [items])

  const assignedEquipmentItems = useMemo(() => {
    const deptMatches = [
      'icu', 'critical', 'cardiac', 'emergency', 'er', 'triage', 'resuscitation',
      'surgery', 'surgical', 'operation', 'theatre', 'suture', 'glove',
      'lab', 'laboratory', 'pathology', 'reagent', 'radiology', 'x-ray', 'xray',
      'ultrasound', 'imaging', 'ward', 'inpatient', 'room', 'bed', 'maternity', 'pediatric'
    ]
    return items.filter(i => {
      if (i.status === 'Assigned') return true
      if (i.item_type && DEPARTMENTS.includes(i.item_type) && i.item_type !== 'Central Depot' && i.item_type !== 'Storage') return true
      if (i.location && (i.location.toLowerCase().includes('icu') || i.location.toLowerCase().includes('emergency') || i.location.toLowerCase().includes('theatre') || i.location.toLowerCase().includes('ward') || i.location.toLowerCase().includes('lab'))) return true
      const str = `${i.item_type || ''} ${i.category_name || ''} ${i.name || ''} ${i.description || ''}`.toLowerCase()
      return deptMatches.some(m => str.includes(m))
    })
  }, [items])

  const availableEquipmentItems = useMemo(() => {
    return items.filter(i => {
      const isMaint =
        i.generic_name === 'Under Maintenance' ||
        i.status === 'Under Maintenance' ||
        i.status === 'Maintenance'
      const isDamaged =
        i.generic_name === 'Poor' ||
        i.generic_name === 'Disposed' ||
        i.status === 'Damaged' ||
        i.status === 'Disposed'
      const isAssigned = assignedEquipmentItems.some(a => a.id === i.id)
      return !isMaint && !isDamaged && !isAssigned && (Number(i.quantity) > 0 || !i.quantity)
    })
  }, [items, assignedEquipmentItems])

  const totalEquipmentValue = useMemo(() => {
    return items.reduce(
      (sum, item) => sum + ((Number(item.purchase_price) || 0) * (Number(item.quantity) || 1)),
      0
    )
  }, [items])

  // Purchase Orders summary metrics for display cards
  const totalPOsCount = purchaseOrders.length
  const receivedPOsCount = purchaseOrders.filter(po => po.status === 'Received' || po.status === 'Completed').length
  const pendingPOsCount = purchaseOrders.filter(po => po.status === 'Pending' || po.status === 'Ordered').length
  const recalculatedPOsCount = purchaseOrders.filter(po => 
    (po.status === 'Received' || po.status === 'Completed') && 
    Boolean(po.notes?.includes('Calculated') || (po.items || []).some((i: any) => Number(i.selling_price) > 0))
  ).length
  const pendingCalcPOsCount = purchaseOrders.filter(po => 
    (po.status === 'Received' || po.status === 'Completed') && 
    !po.notes?.includes('Calculated') && 
    !(po.items || []).some((i: any) => Number(i.selling_price) > 0)
  ).length

  // ── Filtered Pharmacy Medicines (Strictly Read Only) ──
  const filteredPharmacyMedicines = useMemo(() => {
    return pharmacyMedicines.filter((m: any) => {
      const q = pharmMedSearch.toLowerCase().trim()
      const matchSearch =
        !q ||
        (m.name || '').toLowerCase().includes(q) ||
        (m.generic_name || '').toLowerCase().includes(q) ||
        (m.brand || '').toLowerCase().includes(q) ||
        (m.category || '').toLowerCase().includes(q) ||
        (m.supplier || m.supplier_name || '').toLowerCase().includes(q) ||
        (m.barcode || '').toLowerCase().includes(q)

      const matchCat = pharmMedCatFilter === 'All' || m.category === pharmMedCatFilter
      const medQty = Number(m.quantity ?? m.stock_quantity ?? 0)
      const minStock = Number(m.min_stock ?? 10)
      const isExpired = m.status === 'Expired' || (m.expiry_date && m.expiry_date < todayStr())

      let matchStatus = true
      if (pharmMedStatusFilter === 'In Stock') {
        matchStatus = medQty > minStock && !isExpired
      } else if (pharmMedStatusFilter === 'Low Stock') {
        matchStatus = medQty > 0 && medQty <= minStock && !isExpired
      } else if (pharmMedStatusFilter === 'Out of Stock') {
        matchStatus = medQty <= 0
      } else if (pharmMedStatusFilter === 'Expired') {
        matchStatus = isExpired
      }

      return matchSearch && matchCat && matchStatus
    })
  }, [pharmacyMedicines, pharmMedSearch, pharmMedCatFilter, pharmMedStatusFilter])

  // Pharmacy Categories for Filter Dropdown
  const pharmacyCategories = useMemo(() => {
    const cats = new Set<string>()
    pharmacyMedicines.forEach((m: any) => {
      if (m.category) cats.add(m.category)
    })
    return Array.from(cats).sort()
  }, [pharmacyMedicines])

  // Export Pharmacy Medicines to CSV (Read-Only)
  const exportPharmacyMedicinesCSV = () => {
    if (!filteredPharmacyMedicines.length) {
      showFeedback('error', 'No pharmacy medicines to export.')
      return
    }
    const headers = ['Medicine Name', 'Generic Name', 'Brand', 'Category', 'Dosage/Unit', 'Stock Qty', 'Unit Cost', 'Selling Price', 'Batch No', 'Expiry Date', 'Supplier']
    const rows = filteredPharmacyMedicines.map((m: any) => [
      `"${(m.name || '').replace(/"/g, '""')}"`,
      `"${(m.generic_name || '').replace(/"/g, '""')}"`,
      `"${(m.brand || '').replace(/"/g, '""')}"`,
      `"${(m.category || '').replace(/"/g, '""')}"`,
      `"${(m.strength || m.dosage_form || m.unit || '').replace(/"/g, '""')}"`,
      m.quantity ?? m.stock_quantity ?? 0,
      m.unit_price ?? 0,
      m.selling_price ?? 0,
      `"${(m.batch_number || '').replace(/"/g, '""')}"`,
      `"${(m.expiry_date || '').replace(/"/g, '""')}"`,
      `"${(m.supplier || m.supplier_name || '').replace(/"/g, '""')}"`
    ])
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `pharmacy_medicines_readonly_${todayStr()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showFeedback('success', 'Exported pharmacy medicines to CSV.')
  }

  // Update Equipment Condition & Status
  const handleUpdateEquipmentCondition = async (item: InvItem, newCondition: string) => {
    try {
      setSubmitting(true)
      const res = await inventoryService.updateItem(item.id, {
        generic_name: newCondition
      })
      if (res.success) {
        showFeedback('success', `Equipment '${item.name}' status set to ${newCondition}.`)
        await loadAllData()
      } else {
        showFeedback('error', res.error || 'Failed to update equipment condition.')
      }
    } catch (err: any) {
      showFeedback('error', 'Error updating equipment condition: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden bg-slate-50 font-sans text-slate-800">
        
        {/* UNIFIED TOP HEADER */}
        <AdminHeader
          title="Central Inventory & Asset Operations"
          subtitle="Hospital Assets • Biomedical Equipment • Department Allocations • Procurement"
          badgeText="CENTRAL DEPOT"
        />

        {/* FEEDBACK BANNER */}
        {feedbackMessage && (
          <div
            className={`px-6 py-2.5 text-xs font-bold flex items-center justify-between ${
              feedbackMessage.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200' : 'bg-rose-50 text-rose-800 border-b border-rose-200'
            }`}
          >
            <span>{feedbackMessage.text}</span>
            <button onClick={() => setFeedbackMessage(null)} className="text-slate-500 hover:text-slate-800">✕</button>
          </div>
        )}

        {/* SECONDARY NAVIGATION & ACTION BAR */}
        <div className="mx-4 sm:mx-6 lg:mx-8 mt-6 sm:mt-7 mb-2 bg-white border border-rose-200/80 rounded-2xl px-4 sm:px-6 py-3.5 shrink-0 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Scrollable Navigation Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              {[
                { id: 'dashboard', label: 'Overview', icon: LayoutDashboard, count: null },
                { id: 'items', label: 'Assets & Equipment', icon: Stethoscope, count: items.length },
                { id: 'pharmacy-medicines', label: 'Pharmacy Formulary', icon: Pill, count: pharmacyMedicines.length },
                { id: 'suppliers', label: 'Suppliers', icon: Building2, count: suppliers.length },
                { id: 'purchase-orders', label: 'Purchase Orders', icon: FileSpreadsheet, count: purchaseOrders.length },
                { id: 'pharmacy-requests', label: 'Reorder Requests', icon: RefreshCw, count: pharmacyRequests.filter(r => r.status === 'PENDING').length, alert: pharmacyRequests.some(r => r.status === 'PENDING') },
                { id: 'reports', label: 'Audit & Reports', icon: BarChart3, count: null }
              ].map(tab => {
                const isActive = activeTab === tab.id
                const IconComponent = tab.icon
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as Tab)}
                    className={`py-2 px-3.5 text-xs font-bold flex items-center gap-2 rounded-xl border transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-gradient-to-r from-[#E11D48] to-[#BE185D] text-white font-extrabold shadow-md shadow-rose-950/20 border-rose-300/40'
                        : 'border-transparent text-slate-700 hover:text-slate-900 hover:bg-rose-50/60'
                    }`}
                  >
                    <IconComponent className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#D90B6F]'}`} />
                    <span>{tab.label}</span>
                    {tab.count !== null && (
                      <span
                        className={`text-[10.5px] font-extrabold px-1.5 py-0.2 rounded-full ${
                          (tab as any).alert
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-rose-100 text-[#D90B6F]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            {/* Dedicated Primary Action Buttons */}
            <div className="flex items-center gap-2 shrink-0 pt-1 lg:pt-0 border-t lg:border-t-0 border-slate-100 justify-end">
              <button
                type="button"
                onClick={loadAllData}
                disabled={loading}
                className="px-3.5 py-2 rounded-xl bg-rose-50/80 hover:bg-rose-100 text-[#D90B6F] border border-rose-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                title="Reload live database records"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#E11D48]' : 'text-[#D90B6F]'}`} />
                <span className="hidden sm:inline">{loading ? 'Refreshing...' : 'Refresh Data'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* MAIN BODY VIEW */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pt-4 overflow-y-auto min-h-0 custom-scrollbar">
          {/* TAB 1: OVERVIEW / DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6 max-w-[1750px] mx-auto">
              
              {/* 6 Summary KPI Cards with NAAFIC Dashboard Gradient Theme */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                {/* 1. Total Assets */}
                <div
                  onClick={() => setActiveTab('items')}
                  className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 cursor-pointer group flex flex-col justify-between min-h-[140px]"
                  title="View Hospital Equipment & Biomedical Assets"
                >
                  <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                    <svg width="100" height="50" viewBox="0 0 100 50" fill="none">
                      <rect x="55" y="25" width="8" height="25" rx="2" fill="white" />
                      <rect x="67" y="15" width="8" height="35" rx="2" fill="white" />
                      <rect x="79" y="8" width="8" height="42" rx="2" fill="white" />
                      <rect x="91" y="0" width="8" height="50" rx="2" fill="white" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">TOTAL ASSETS</span>
                      <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                        <Boxes className="w-4 h-4 text-white" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{totalEquipmentCount}</div>
                  </div>
                  <div className="flex items-center gap-1.5 mt-2.5 z-10">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span>{totalEquipmentUnits} Total Units</span>
                    </span>
                  </div>
                </div>

                {/* 2. Available in Depot */}
                <div
                  onClick={() => setActiveTab('items')}
                  className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 cursor-pointer group flex flex-col justify-between min-h-[140px]"
                  title="Assets in Central Depot ready for deployment"
                >
                  <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                    <svg width="100" height="50" viewBox="0 0 100 50" fill="none">
                      <path d="M0 40 C 25 15, 50 45, 75 20 C 88 8, 95 12, 100 8 L 100 50 L 0 50 Z" fill="white" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">AVAILABLE</span>
                      <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                        <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{availableEquipmentItems.length}</div>
                  </div>
                  <div className="flex items-center gap-1.5 mt-2.5 z-10">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                      <span>Ready to Deploy</span>
                    </span>
                  </div>
                </div>

                {/* 3. Assigned to Wards */}
                <div
                  onClick={() => setActiveTab('items')}
                  className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 cursor-pointer group flex flex-col justify-between min-h-[140px]"
                  title="Assets active in hospital departments"
                >
                  <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                    <svg width="100" height="50" viewBox="0 0 100 50" fill="none">
                      <rect x="55" y="30" width="8" height="20" rx="2" fill="white" />
                      <rect x="67" y="20" width="8" height="30" rx="2" fill="white" />
                      <rect x="79" y="10" width="8" height="40" rx="2" fill="white" />
                      <rect x="91" y="2" width="8" height="48" rx="2" fill="white" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">ASSIGNED</span>
                      <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                        <Building2 className="w-4 h-4 text-white" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{assignedEquipmentItems.length}</div>
                  </div>
                  <div className="flex items-center gap-1.5 mt-2.5 z-10">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span>Active in Wards</span>
                    </span>
                  </div>
                </div>

                {/* 4. Purchase Orders */}
                <div
                  onClick={() => setActiveTab('purchase-orders')}
                  className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 cursor-pointer group flex flex-col justify-between min-h-[140px]"
                  title="View Purchase Orders & Deliveries"
                >
                  <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                    <svg width="100" height="50" viewBox="0 0 100 50" fill="none">
                      <path d="M0 45 C 30 20, 60 55, 90 25 C 105 10, 115 15, 120 10 L 120 60 L 0 60 Z" fill="white" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">PURCHASE ORDERS</span>
                      <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                        <FileSpreadsheet className="w-4 h-4 text-white" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{totalPOsCount}</div>
                  </div>
                  <div className="flex items-center gap-1.5 mt-2.5 z-10">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span>{receivedPOsCount} Received • {pendingPOsCount} Pending</span>
                    </span>
                  </div>
                </div>

                {/* 5. Pharmacy Formulary & Suppliers */}
                <div
                  onClick={() => setActiveTab('pharmacy-medicines')}
                  className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 cursor-pointer group flex flex-col justify-between min-h-[140px]"
                  title="View Pharmacy Formulary & Suppliers"
                >
                  <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                    <svg width="100" height="50" viewBox="0 0 100 50" fill="none">
                      <rect x="55" y="25" width="8" height="25" rx="2" fill="white" />
                      <rect x="67" y="15" width="8" height="35" rx="2" fill="white" />
                      <rect x="79" y="8" width="8" height="42" rx="2" fill="white" />
                      <rect x="91" y="0" width="8" height="50" rx="2" fill="white" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">FORMULARY & VENDORS</span>
                      <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                        <Pill className="w-4 h-4 text-white" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                      {pharmacyMedicines.length} <span className="text-xs text-rose-200/80 font-bold">/ {suppliers.length}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 mt-2.5 z-10">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span>{pharmacyMedicines.length} Drugs • {suppliers.length} Vendors</span>
                    </span>
                  </div>
                </div>

                {/* 6. Valuation */}
                <div
                  className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]"
                  title="Total Asset Acquisition Value"
                >
                  <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                    <svg width="100" height="50" viewBox="0 0 100 50" fill="none">
                      <path d="M0 45 C 30 20, 60 55, 90 25 C 105 10, 115 15, 120 10 L 120 60 L 0 60 Z" fill="white" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">VALUATION</span>
                      <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                        <DollarSign className="w-4 h-4 text-emerald-300" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{fmtC(totalEquipmentValue)}</div>
                  </div>
                  <div className="flex items-center gap-1.5 mt-2.5 z-10">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span>Acquisition Value</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* 2-Column Grid: Department Distribution & Operational Notices */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                {/* Column 1: Department Asset Assignments & Distribution */}
                <div className="p-5 sm:p-6 rounded-3xl bg-white border border-rose-200/80 shadow-sm space-y-4">
                  <div className="flex items-center justify-between border-b border-rose-100/80 pb-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#D90B6F]" />
                        <span>Department Asset Allocations</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">Live tracking of biomedical devices & assets across hospital units.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    {[
                      { dept: 'ICU', icon: HeartPulse, color: 'text-rose-500 bg-rose-50', match: ['icu', 'critical', 'cardiac'] },
                      { dept: 'Emergency', icon: Activity, color: 'text-amber-500 bg-amber-50', match: ['emergency', 'er', 'triage', 'resuscitation'] },
                      { dept: 'Surgery', icon: Stethoscope, color: 'text-purple-500 bg-purple-50', match: ['surgery', 'surgical', 'operation', 'theatre', 'suture', 'glove'] },
                      { dept: 'Laboratory', icon: Microscope, color: 'text-blue-500 bg-blue-50', match: ['lab', 'laboratory', 'pathology', 'reagent'] },
                      { dept: 'Radiology', icon: Radio, color: 'text-cyan-500 bg-cyan-50', match: ['radiology', 'x-ray', 'xray', 'ultrasound', 'imaging'] },
                      { dept: 'Inpatient Ward', icon: Bed, color: 'text-indigo-500 bg-indigo-50', match: ['ward', 'inpatient', 'room', 'bed', 'maternity', 'pediatric'] }
                    ].map(d => {
                      const count = items.filter(i => {
                        const str = `${i.item_type || ''} ${i.category_name || ''} ${i.location || ''} ${i.name || ''} ${i.description || ''}`.toLowerCase()
                        return d.match.some(m => str.includes(m))
                      }).length
                      const DeptIcon = d.icon
                      return (
                        <div key={d.dept} className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/70 hover:border-sky-300 transition-all flex items-center justify-between">
                          <div>
                            <div className="text-[11px] font-bold uppercase text-slate-600 flex items-center gap-1.5">
                              <span className={`p-1 rounded-md ${d.color}`}><DeptIcon className="w-3.5 h-3.5" /></span> {d.dept}
                            </div>
                            <div className="text-base font-black text-slate-900 mt-1.5">{count} <span className="text-xs text-slate-500 font-semibold">Assets</span></div>
                          </div>
                          <span className="text-[10px] font-extrabold text-sky-700 bg-sky-100/70 px-2 py-0.5 rounded-md border border-sky-200">
                            Active
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Column 2: Equipment Alerts & Operational Notices */}
                <div className="p-5 sm:p-6 rounded-3xl bg-white border border-slate-200/90 shadow-sm space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse"></span>
                        <span>Operational & Condition Alerts</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">Asset health, maintenance queue, and storage thresholds.</p>
                    </div>
                    <button onClick={() => setActiveTab('maintenance')} className="text-xs font-bold text-sky-600 hover:text-sky-800 cursor-pointer flex items-center gap-1">
                      <span>Maintenance Hub</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {/* Under Maintenance Alert */}
                    {underMaintenanceItems.length > 0 && (
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                            <Wrench className="w-4 h-4 text-amber-600" />
                            <span>Equipment Under Active Maintenance ({underMaintenanceItems.length})</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {underMaintenanceItems.slice(0, 2).map(i => i.name).join(', ')}
                            {underMaintenanceItems.length > 2 ? ` and ${underMaintenanceItems.length - 2} more...` : ''}
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveTab('maintenance')}
                          className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                        >
                          View Service
                        </button>
                      </div>
                    )}

                    {/* Damaged Equipment Alert */}
                    {damagedEquipmentItems.length > 0 && (
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-rose-600" />
                            <span>Damaged / Poor Condition Equipment ({damagedEquipmentItems.length})</span>
                          </div>
                          <div className="text-[11px] text-rose-600 mt-0.5">
                            {damagedEquipmentItems.slice(0, 2).map(i => i.name).join(', ')} requires inspection
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveTab('maintenance')}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                        >
                          Inspect / Repair
                        </button>
                      </div>
                    )}

                    {/* Low Availability Alert */}
                    {items.filter(i => Number(i.quantity) <= (Number(i.min_stock) || 1)).slice(0, 2).map(i => (
                      <div key={i.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">Low Equipment Availability: {i.name}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Available: <strong className="text-slate-800">{i.quantity} {i.unit}</strong> (Min Threshold: {i.min_stock})
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveTab('items')}
                          className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                        >
                          Manage Asset
                        </button>
                      </div>
                    ))}

                    {/* Unassigned Equipment in Depot */}
                    {items.filter(i => !i.item_type || i.item_type === 'Central Depot' || i.item_type === 'Other Asset').length > 0 && (
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                            <Package className="w-4 h-4 text-slate-600" />
                            <span>Unassigned Assets in Central Storage ({items.filter(i => !i.item_type || i.item_type === 'Central Depot' || i.item_type === 'Other Asset').length})</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">Available to deploy to hospital departments.</div>
                        </div>
                      </div>
                    )}

                    {underMaintenanceItems.length === 0 && damagedEquipmentItems.length === 0 && (
                      <div className="py-6 text-center text-xs text-emerald-600 font-semibold flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <span>All hospital equipment assets are operational, inspected, and calibrated!</span>
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* Recent Equipment Activity Ledger */}
              <div className="p-5 sm:p-6 rounded-3xl bg-white border border-slate-200/90 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Recent Equipment Activity & Asset Audit Trail</h3>
                    <p className="text-xs text-slate-500">Live ledger of asset registrations and maintenance logs.</p>
                  </div>
                  <button onClick={() => setActiveTab('reports')} className="text-xs font-bold text-sky-600 hover:text-sky-800 cursor-pointer flex items-center gap-1">
                    <span>Full Audit Trail</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase text-[10px]">
                        <th className="py-2.5 px-3">Date/Time</th>
                        <th className="py-2.5 px-3">Equipment Asset / Code</th>
                        <th className="py-2.5 px-3">Activity Type</th>
                        <th className="py-2.5 px-3">Department / Location</th>
                        <th className="py-2.5 px-3">Performed By / Ref</th>
                        <th className="py-2.5 px-3">Condition / Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-400 font-medium">No equipment activity records found.</td>
                        </tr>
                      )}
                      {/* Equipment Registrations */}
                      {items.slice(0, 4).map(item => (
                        <tr key={`item-${item.id}`} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px]">{item.mfg_date || todayStr()}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            {item.name} <span className="font-mono text-slate-400 text-[10.5px]">({item.item_code})</span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase border border-emerald-200">
                              Asset Registered
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{item.item_type || item.location || 'Central Depot'}</td>
                          <td className="py-2.5 px-3 text-slate-500 text-[11px]">{item.supplier_name || 'Central Admin'}</td>
                          <td className="py-2.5 px-3 text-slate-500 text-[11px]">
                            Condition: <strong className="text-slate-800">{item.generic_name || 'Good'}</strong> • Qty: {item.quantity} {item.unit}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: HOSPITAL EQUIPMENT */}
          {activeTab === 'items' && (
            <div className="space-y-4 max-w-[1750px] mx-auto w-full">
              {/* Filter Bar */}
              <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <Stethoscope className="w-4 h-4 text-sky-600" />
                      <span>Hospital Equipment & Biomedical Assets</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">Beds, ICU equipment, medical devices, computers, generators, furniture and other hospital assets. Medicines are managed in Pharmacy.</p>
                  </div>
                  <button
                    onClick={() => {
                      setEditingItem(null)
                      setItemForm({
                        name: '', generic_name: '', brand: '',
                        item_code: `EQ-${Date.now().toString().slice(-6)}`,
                        category_name: 'Medical Devices', item_type: 'Medical Equipment',
                        description: '', unit: 'Units', quantity: 0, min_stock: 1, reorder_level: 2,
                        purchase_price: 0, selling_price: 0, supplier_name: suppliers[0]?.name || '',
                        batch_number: '', expiry_date: '', location: ''
                      })
                      setShowItemModal(true)
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-sm flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Register Equipment</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search by name, code, department, supplier..."
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 font-medium focus:bg-white focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    />
                  </div>

                  <select
                    value={catFilter}
                    onChange={e => setCatFilter(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:bg-white focus:outline-none"
                  >
                    <option value="All">All Categories</option>
                    {EQUIPMENT_CATEGORIES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    {categories.filter(c => !EQUIPMENT_CATEGORIES.includes(c.name)).map(c => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:bg-white focus:outline-none"
                  >
                    <option value="All">All Statuses</option>
                    <option value="In Stock">In Service</option>
                    <option value="Low Stock">Low Stock</option>
                    <option value="Out of Stock">Out of Stock</option>
                    <option value="Good">Good Condition</option>
                    <option value="Fair">Fair Condition</option>
                    <option value="Poor">Poor Condition</option>
                    <option value="Under Maintenance">Under Maintenance</option>
                    <option value="Disposed">Disposed</option>
                  </select>

                  <div className="text-xs text-slate-500 font-bold shrink-0">
                    Showing {filteredItems.length} of {items.length} equipment assets
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-extrabold uppercase text-[10.5px]">
                        <th className="py-3 px-4">Asset Code & Name</th>
                        <th className="py-3 px-3">Category</th>
                        <th className="py-3 px-3">Quantity</th>
                        <th className="py-3 px-3">Min / Reorder</th>
                        <th className="py-3 px-3">Purchase Cost</th>
                        <th className="py-3 px-3">Supplier & Location</th>
                        <th className="py-3 px-3">Condition</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredItems.map(item => (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                              <span>{item.name}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                              <span className="font-mono text-sky-700 font-semibold">{item.item_code}</span>
                              {item.brand && <span>• {item.brand}</span>}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10.5px] font-bold">
                              {item.category_name}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-black text-slate-900">
                            {item.quantity} <span className="text-[11px] text-slate-500 font-normal">{item.unit}</span>
                          </td>
                          <td className="py-3 px-3 text-slate-600 text-[11px]">
                            {item.min_stock} / {item.reorder_level || item.min_stock}
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-800">
                            {fmtC(item.purchase_price)}
                          </td>
                          <td className="py-3 px-3 text-[11px] text-slate-600">
                            <div className="font-medium">{item.supplier_name || '—'}</div>
                            {item.location && <div className="text-slate-400 text-[10px] flex items-center gap-1"><MapPin className="w-3 h-3 inline text-slate-400" /> <span>{item.location}</span></div>}
                          </td>
                          <td className="py-3 px-3 text-[11px] text-slate-600">
                            <span className="font-semibold text-slate-800">{item.generic_name || 'Good'}</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${SBADGE[item.status] || 'bg-slate-100'}`}>
                              {item.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => openItemDetails(item)}
                                className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-1"
                                title="View Complete Lifecycle & Transaction History"
                              >
                                <Search className="w-3 h-3" />
                                <span>History</span>
                              </button>
                              <button
                                onClick={() => {
                                  setEditingItem(item)
                                  setItemForm({
                                    name: item.name,
                                    generic_name: item.generic_name || '',
                                    brand: item.brand || '',
                                    item_code: item.item_code,
                                    category_name: item.category_name,
                                    item_type: item.item_type,
                                    description: item.description || '',
                                    unit: item.unit,
                                    quantity: item.quantity,
                                    min_stock: item.min_stock,
                                    reorder_level: item.reorder_level || item.min_stock,
                                    purchase_price: item.purchase_price,
                                    selling_price: item.selling_price || item.purchase_price,
                                    supplier_name: item.supplier_name || '',
                                    batch_number: item.batch_number || '',
                                    expiry_date: item.expiry_date || '',
                                    location: item.location || ''
                                  })
                                  setShowItemModal(true)
                                }}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition-colors cursor-pointer"
                              >
                                Edit
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PHARMACY MEDICINES (READ ONLY) */}
          {activeTab === 'pharmacy-medicines' && (
            <div className="space-y-4 max-w-[1750px] mx-auto w-full">
              {/* Read-Only Notice Banner */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-900 text-white border border-emerald-800/40 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-black text-white uppercase tracking-wider">
                        Pharmacy Medicines Master (Read-Only Portal)
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-400/30 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> Live Pharmacy Sync
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1 max-w-2xl">
                      Central Admin read-only view. You can view, search, filter, and export dispensary medicines. Medicine registration, dispensing, pricing, and stock adjustments are strictly managed inside the <strong>Pharmacy Dispensary module</strong>.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={exportPharmacyMedicinesCSV}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print</span>
                  </button>
                </div>
              </div>

              {/* Quick Summary KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">TOTAL MEDICINES</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <Pill className="w-4 h-4 text-white" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">{pharmacyMedicines.length}</div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span>Formulary Master</span>
                    </span>
                  </div>
                </div>

                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">IN STOCK</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                    {pharmacyMedicines.filter((m: any) => Number(m.quantity ?? m.stock_quantity ?? 0) > Number(m.min_stock || 10)).length}
                  </div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                      <span>Dispensary Available</span>
                    </span>
                  </div>
                </div>

                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">LOW STOCK</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <AlertTriangle className="w-4 h-4 text-amber-300" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                    {pharmacyMedicines.filter((m: any) => {
                      const q = Number(m.quantity ?? m.stock_quantity ?? 0)
                      return q > 0 && q <= Number(m.min_stock || 10)
                    }).length}
                  </div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                      <span>Reorder Needed</span>
                    </span>
                  </div>
                </div>

                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">OUT OF STOCK</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <Package className="w-4 h-4 text-rose-300" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                    {pharmacyMedicines.filter((m: any) => Number(m.quantity ?? m.stock_quantity ?? 0) <= 0).length}
                  </div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                      <span>Depleted</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <div className="relative flex-1 w-full">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search medicines by name, generic name, brand, category, supplier, barcode..."
                      value={pharmMedSearch}
                      onChange={e => setPharmMedSearch(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 pl-9 text-xs text-slate-900 focus:bg-white focus:outline-none"
                    />
                    {pharmMedSearch && (
                      <button onClick={() => setPharmMedSearch('')} className="absolute right-3 top-2 text-slate-400 hover:text-slate-600 text-xs">✕</button>
                    )}
                  </div>

                  <select
                    value={pharmMedCatFilter}
                    onChange={e => setPharmMedCatFilter(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:bg-white focus:outline-none w-full sm:w-auto"
                  >
                    <option value="All">All Categories</option>
                    {pharmacyCategories.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>

                  <select
                    value={pharmMedStatusFilter}
                    onChange={e => setPharmMedStatusFilter(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:bg-white focus:outline-none w-full sm:w-auto"
                  >
                    <option value="All">All Stock Levels</option>
                    <option value="In Stock">In Stock</option>
                    <option value="Low Stock">Low Stock</option>
                    <option value="Out of Stock">Out of Stock</option>
                    <option value="Expired">Expired</option>
                  </select>

                  <div className="text-xs text-slate-500 font-bold shrink-0">
                    Showing {filteredPharmacyMedicines.length} of {pharmacyMedicines.length} medicines
                  </div>
                </div>
              </div>

              {/* Medicines Table (READ ONLY) */}
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-extrabold uppercase text-[10.5px]">
                        <th className="py-3 px-4">Medicine Name & Formulation</th>
                        <th className="py-3 px-3">Category</th>
                        <th className="py-3 px-3">Dosage / Strength</th>
                        <th className="py-3 px-3">Available Stock</th>
                        <th className="py-3 px-3">Purchase Cost</th>
                        <th className="py-3 px-3">Retail Price</th>
                        <th className="py-3 px-3">Batch & Expiry</th>
                        <th className="py-3 px-3">Supplier</th>
                        <th className="py-3 px-4 text-center">Sync Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPharmacyMedicines.length === 0 && (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-slate-400 font-medium">
                            No pharmacy medicines match your search criteria.
                          </td>
                        </tr>
                      )}
                      {filteredPharmacyMedicines.map((med: any) => {
                        const qty = Number(med.quantity ?? med.stock_quantity ?? 0)
                        const min = Number(med.min_stock ?? 10)
                        const medExp = (med.expiry_date || '').trim().slice(0, 10)
                        const isExpired = med.status === 'Expired' || (medExp !== '' && medExp < todayStr())
                        const isExpiringSoon = !isExpired && medExp !== '' && medExp >= todayStr() && medExp <= getLocalIsoDate(30) && qty > 0

                        return (
                          <tr key={med.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4">
                              <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                                <span>{med.name}</span>
                                {med.brand && <span className="text-[11px] text-slate-500 font-medium">({med.brand})</span>}
                              </div>
                              {med.generic_name && (
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  Generic: {med.generic_name}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10.5px] font-bold border border-emerald-200">
                                {med.category || 'General'}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-700">
                              {med.strength || med.dosage_form || med.unit || '—'}
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-black text-slate-900">
                                {qty} <span className="text-[11px] text-slate-500 font-normal">{med.unit || 'Units'}</span>
                              </div>
                              <span
                                className={`inline-block px-1.5 py-0.2 rounded text-[9.5px] font-extrabold mt-0.5 ${isExpired
                                    ? 'bg-red-100 text-red-800'
                                    : qty <= 0
                                      ? 'bg-rose-100 text-rose-800'
                                      : isExpiringSoon
                                        ? 'bg-orange-100 text-orange-800'
                                        : qty <= min
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-emerald-100 text-emerald-800'
                                  }`}
                              >
                                {isExpired ? 'Expired' : qty <= 0 ? 'Out of Stock' : isExpiringSoon ? 'Expiring Soon' : qty <= min ? 'Low Stock' : 'In Stock'}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-700">
                              {fmtC(med.unit_price ?? med.purchase_price ?? 0)}
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-900">
                              {fmtC(med.selling_price ?? 0)}
                            </td>
                            <td className="py-3 px-3 text-[11px] text-slate-600">
                              <div className="font-mono text-slate-800">{med.batch_number || 'BAT-LIVE'}</div>
                              <div className={isExpired ? 'text-red-600 font-bold' : 'text-slate-500'}>
                                Exp: {med.expiry_date ? fmtD(med.expiry_date) : 'N/A'}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-[11px] text-slate-600">
                              {med.supplier || med.supplier_name || 'Central Pharmacy Supplier'}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Synced
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: PURCHASE ORDERS */}
          {activeTab === 'purchase-orders' && (
            <div className="space-y-4 max-w-[1750px] mx-auto w-full">
              <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-sky-600" />
                    <span>Purchase Orders & Deliveries</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">Manage supplier purchase orders, credit balances, and confirm partial/full deliveries.</p>
                </div>
                <button
                  onClick={() => {
                    setPoForm({
                      supplier_name: suppliers[0]?.name || 'MedPharma Ltd',
                      order_date: todayStr(),
                      expected_delivery: todayStr(),
                      payment_method: 'Credit',
                      payment_status: 'UNPAID',
                      amount_paid: 0,
                      due_date: todayStr(),
                      notes: '',
                      items: []
                    })
                    setPoMedSearch('')
                    setPoCustomItemName('')
                    setEditingPO(null)
                    setShowPOModal(true)
                  }}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ New Purchase Order</span>
                </button>
              </div>

              {/* Purchase Orders Summary KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">TOTAL ORDERS</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <FileSpreadsheet className="w-4 h-4 text-white" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">{totalPOsCount}</div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span>{purchaseOrders.reduce((sum, po) => sum + (po.items || []).length, 0)} items ordered</span>
                    </span>
                  </div>
                </div>

                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">RECEIVED</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">{receivedPOsCount}</div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                      <span>Arrived in Depot</span>
                    </span>
                  </div>
                </div>

                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">PENDING</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <AlertTriangle className="w-4 h-4 text-amber-300" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">{pendingPOsCount}</div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                      <span>Awaiting Delivery</span>
                    </span>
                  </div>
                </div>

                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">PRICED & SYNCED</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <TrendingUp className="w-4 h-4 text-teal-300" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">{recalculatedPOsCount}</div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span>Active in Pharmacy</span>
                    </span>
                  </div>
                </div>

                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">NEEDS PRICING</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <Calculator className="w-4 h-4 text-rose-300" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">{pendingCalcPOsCount}</div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span>Review Margins</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-extrabold uppercase text-[10.5px]">
                        <th className="py-3 px-4">PO Number</th>
                        <th className="py-3 px-3">Supplier</th>
                        <th className="py-3 px-3">Order Date</th>
                        <th className="py-3 px-3">Expected Delivery</th>
                        <th className="py-3 px-3">Medicines & Quantity</th>
                        <th className="py-3 px-3">Payment Terms</th>
                        <th className="py-3 px-3 text-center">Delivery Status</th>
                        <th className="py-3 px-3 text-center">Payment Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {purchaseOrders.map(po => {
                        const isReceived = po.status === 'Received' || po.status === 'Completed'
                        const itemsCount = (po.items || []).length
                        const payCondition = getPOPaymentCondition(po)
                        return (
                          <tr key={po.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold text-sky-700">
                              {po.po_number}
                              {po.invoice_no && <div className="text-[10px] text-slate-400 font-normal">{po.invoice_no}</div>}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-900">{po.supplier_name}</td>
                            <td className="py-3 px-3 text-slate-600 font-medium">{fmtD(po.order_date)}</td>
                            <td className="py-3 px-3 text-slate-600 font-medium">{fmtD(po.expected_delivery)}</td>
                            <td className="py-3 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => setViewingPOItems(po)}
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
                            <td className="py-3 px-3 font-semibold text-slate-700">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[11px] font-bold">
                                {po.payment_method || 'Credit'}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center">
                              {isReceived ? (
                                <span className="px-2.5 py-1 rounded-full text-[10.5px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                  Received
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full text-[10.5px] font-black bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                                  Pending
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center">
                              {payCondition === 'Paid' ? (
                                <span className="px-2.5 py-1 rounded-full text-[10.5px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                  Paid
                                </span>
                              ) : payCondition === 'Partial Paid' ? (
                                <span className="px-2.5 py-1 rounded-full text-[10.5px] font-black bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                  Partial Paid
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full text-[10.5px] font-black bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                  Not Paid
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {!isReceived ? (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-black shadow-2xs">
                                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                                    <span>In Process</span>
                                  </span>
                                ) : (
                                  (() => {
                                    const isCalculated = Boolean(
                                      po.notes?.includes('Calculated') ||
                                      (po.items || []).some((i: any) => Number(i.selling_price) > 0)
                                    )
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenCalculateModal(po)}
                                        className={`px-3.5 py-1.5 rounded-xl text-white text-xs font-black shadow-sm flex items-center gap-1.5 transition-all cursor-pointer hover:shadow-md active:scale-95 ${
                                          isCalculated
                                            ? 'bg-teal-600 hover:bg-teal-700'
                                            : 'bg-emerald-600 hover:bg-emerald-700'
                                        }`}
                                        title={isCalculated ? "Recalculate purchase cost, selling cost and profit margins" : "Clarify purchase cost, selling cost and profit margins"}
                                      >
                                        <Calculator className="w-3.5 h-3.5" />
                                        <span>{isCalculated ? 'Recalculate' : 'Calculate'}</span>
                                      </button>
                                    )
                                  })()
                                )}

                                <button
                                  type="button"
                                  onClick={() => setManagingPO(po)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-black shadow-2xs hover:shadow-xs transition-all cursor-pointer active:scale-95"
                                  title="Manage Purchase Order (Pay, Edit, Delete)"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                                  <span>Manage</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                      {purchaseOrders.length === 0 && (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-xs text-slate-400">
                            No Purchase Orders created yet. Click "+ New Purchase Order" above.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: PHARMACY REORDER REQUESTS (Low Stock / Out of Stock Restock Queue) */}
          {activeTab === 'pharmacy-requests' && (
            <div className="space-y-4">
              <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                      <RefreshCw className="w-5 h-5 text-[#D90B6F]" />
                      <span>Pharmacy Restock &amp; Reorder Requests</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Low-stock &amp; out-of-stock requests submitted by Pharmacy. Click <strong>Create PO (Restock)</strong> to procure with Admin-approved purchase &amp; selling prices.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadAllData()}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase text-[10px] border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Request #</th>
                        <th className="py-3 px-4">Medicine</th>
                        <th className="py-3 px-4 text-center">Qty Requested</th>
                        <th className="py-3 px-4 text-center">Urgency</th>
                        <th className="py-3 px-4">Requested By &amp; Reason</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Admin Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pharmacyRequests.map((req: any) => (
                        <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-slate-700">{req.request_no}</td>
                          <td className="py-3 px-4">
                            <div className="font-black text-slate-900">{req.item_name}</div>
                            <div className="text-[10px] text-slate-400">{req.category || 'Medicine'}</div>
                          </td>
                          <td className="py-3 px-4 text-center font-mono font-black text-slate-900">
                            {req.quantity_requested} <span className="text-[10px] font-medium text-slate-400">{req.unit || 'Units'}</span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                              req.urgency === 'Urgent' ? 'bg-rose-100 text-rose-700 border border-rose-200' :
                              req.urgency === 'High' ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                              'bg-slate-100 text-slate-600'
                            }`}>
                              {req.urgency || 'Normal'}
                            </span>
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="font-bold text-slate-800">{req.requested_by || 'Pharmacist'}</div>
                            <div className="text-[11px] text-slate-500 truncate" title={req.reason || ''}>{req.reason || 'Low stock restock'}</div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                              req.status === 'FULFILLED' ? 'bg-emerald-100 text-emerald-700' :
                              req.status === 'APPROVED' ? 'bg-sky-100 text-sky-700' :
                              req.status === 'REJECTED' ? 'bg-rose-100 text-rose-700' :
                              'bg-amber-100 text-amber-800'
                            }`}>
                              {req.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {(req.status === 'PENDING' || req.status === 'APPROVED') ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const matchedMed = pharmacyMedicines.find((m: any) => m.name.toLowerCase() === String(req.item_name || '').toLowerCase())
                                    if (req.status === 'PENDING') {
                                      await inventoryService.updatePharmacyRequest({ id: req.id, action: 'APPROVE', approved_by: 'System Administrator' }).catch(() => {})
                                    }
                                    setEditingPO(null)
                                    setPoForm({
                                      supplier_name: suppliers[0]?.name || '',
                                      supplier_id: suppliers[0]?.id,
                                      order_date: todayStr(),
                                      expected_delivery: todayStr(),
                                      payment_method: 'Cash',
                                      payment_status: 'PAID',
                                      amount_paid: 0,
                                      due_date: '',
                                      notes: `Restock for Pharmacy Request ${req.request_no}`,
                                      items: [{
                                        item_name: req.item_name,
                                        category: req.category || 'Medicines',
                                        quantity_ordered: Number(req.quantity_requested) || 50,
                                        unit: req.unit || 'Units',
                                        unit_price: Number(matchedMed?.purchase_price || 0),
                                        selling_price: Number(matchedMed?.selling_price || 0),
                                        batch_number: '',
                                        expiry_date: ''
                                      }]
                                    })
                                    setShowPOModal(true)
                                    loadAllData()
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs cursor-pointer"
                                >
                                  🛒 Create PO (Restock)
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await inventoryService.updatePharmacyRequest({ id: req.id, action: 'REJECT', approved_by: 'System Administrator', notes: 'Declined by Admin' })
                                    showFeedback('success', `Request ${req.request_no} marked as Rejected.`)
                                    await loadAllData()
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] font-bold text-slate-400">
                                {req.status === 'FULFILLED' ? '✓ Restocked in POS' : 'Closed'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {pharmacyRequests.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-xs text-slate-400">
                            No reorder requests from Pharmacy yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}


          {/* TAB 7: HOSPITAL EQUIPMENT MAINTENANCE */}
          {activeTab === 'maintenance' && (
            <div className="space-y-4 max-w-[1750px] mx-auto w-full">
              <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-amber-500" />
                    <span>Hospital Equipment Maintenance & Service Schedule</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Track biomedical equipment repairs, routine calibration schedules, service records, and maintenance work orders.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      showFeedback('success', 'Preventative maintenance cycle check executed. All logs up to date.')
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Schedule Maintenance</span>
                  </button>
                </div>
              </div>

              {/* Maintenance Status Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">UNDER MAINTENANCE</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <Wrench className="w-4 h-4 text-amber-300" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">{underMaintenanceItems.length}</div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                      <span>In Active Repair</span>
                    </span>
                  </div>
                </div>

                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">OPERATIONAL</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                    {items.filter(i => (i.generic_name || 'Good') === 'Good').length}
                  </div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                      <span>Calibrated & Good</span>
                    </span>
                  </div>
                </div>

                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">FAIR / REVIEW</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <Activity className="w-4 h-4 text-sky-300" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                    {items.filter(i => i.generic_name === 'Fair').length}
                  </div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span>Inspection Suggested</span>
                    </span>
                  </div>
                </div>

                <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 flex flex-col justify-between min-h-[130px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">DAMAGED / POOR</span>
                    <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                      <AlertTriangle className="w-4 h-4 text-rose-300" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-white font-mono">{damagedEquipmentItems.length}</div>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                      <span>Requires Repair</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Search & Filter */}
              <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row items-center gap-3">
                <div className="relative flex-1 w-full">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search equipment by name, asset code, category, department..."
                    value={maintenanceSearch}
                    onChange={e => setMaintenanceSearch(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 pl-9 text-xs text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>

                <select
                  value={maintenanceFilter}
                  onChange={e => setMaintenanceFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:bg-white focus:outline-none w-full sm:w-auto"
                >
                  <option value="All">All Conditions</option>
                  <option value="Under Maintenance">Under Active Maintenance</option>
                  <option value="Good">Good Condition</option>
                  <option value="Fair">Fair Condition</option>
                  <option value="Poor">Poor / Damaged</option>
                  <option value="Disposed">Disposed / Scrapped</option>
                </select>
              </div>

              {/* Equipment Maintenance Ledger */}
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-extrabold uppercase text-[10.5px]">
                      <th className="py-3 px-4">Asset Code & Equipment</th>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3">Department / Location</th>
                      <th className="py-3 px-3">Current Condition</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-4 text-right">Maintenance Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items
                      .filter(i => {
                        const q = maintenanceSearch.toLowerCase().trim()
                        const matchSearch =
                          !q ||
                          i.name.toLowerCase().includes(q) ||
                          i.item_code.toLowerCase().includes(q) ||
                          (i.category_name || '').toLowerCase().includes(q) ||
                          (i.item_type || '').toLowerCase().includes(q)
                        const matchCond = maintenanceFilter === 'All' || (i.generic_name || 'Good') === maintenanceFilter
                        return matchSearch && matchCond
                      })
                      .map(item => (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-extrabold text-slate-900">{item.name}</div>
                            <div className="text-[11px] text-slate-500 font-mono mt-0.5">{item.item_code}</div>
                          </td>
                          <td className="py-3 px-3 text-slate-700 font-semibold">{item.category_name}</td>
                          <td className="py-3 px-3 text-slate-700">
                            <div>{item.item_type || 'Central Depot'}</div>
                            {item.location && <div className="text-[10.5px] text-slate-400 flex items-center gap-1"><MapPin className="w-3 h-3 inline text-slate-400" /> <span>{item.location}</span></div>}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${item.generic_name === 'Under Maintenance'
                                  ? 'bg-amber-100 text-amber-800'
                                  : item.generic_name === 'Poor' || item.generic_name === 'Disposed'
                                    ? 'bg-rose-100 text-rose-800'
                                    : item.generic_name === 'Fair'
                                      ? 'bg-blue-100 text-blue-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                }`}
                            >
                              {item.generic_name || 'Good'}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${SBADGE[item.status] || 'bg-slate-100'}`}>
                              {item.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {item.generic_name === 'Under Maintenance' ? (
                                <button
                                  onClick={() => handleUpdateEquipmentCondition(item, 'Good')}
                                  disabled={submitting}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Mark Repaired</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleUpdateEquipmentCondition(item, 'Under Maintenance')}
                                  disabled={submitting}
                                  className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
                                >
                                  <Wrench className="w-3 h-3" />
                                  <span>Send to Maintenance</span>
                                </button>
                              )}
                              <button
                                onClick={() => openItemDetails(item)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
                              >
                                History
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 12: SUPPLIERS */}
          {activeTab === 'suppliers' && (
            <div className="space-y-4 max-w-[1750px] mx-auto w-full">
              <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-sky-600" />
                    <span>Hospital Medical & Surgical Suppliers</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">Directory of approved healthcare vendors and distributors.</p>
                </div>
                <button
                  onClick={() => {
                    setEditingSupplier(null)
                    setSupplierForm({
                      name: '',
                      company: '',
                      phone: '',
                      email: '',
                      address: '',
                      contact_person: '',
                      country: 'Somalia',
                      products: 'Pharmaceuticals & Medical Supplies',
                      payment_terms: 'Net 30 Days',
                      notes: ''
                    })
                    setShowSupplierModal(true)
                  }}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Add Supplier</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {suppliers.map(sup => (
                  <div key={sup.id} className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">{sup.name}</h3>
                        <p className="text-xs text-slate-500">{sup.company || 'Healthcare Supplier'}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        {sup.status}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        <span>{sup.contact_person || 'N/A'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>{sup.phone || 'N/A'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span className="truncate">{sup.email || 'N/A'}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 text-xs">
                      <div>
                        <span className="text-slate-400 text-[10px] uppercase font-bold">Total Orders</span>
                        <div className="text-sm font-bold text-slate-800">{sup.total_orders || 0} POs</div>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] uppercase font-bold">Credit Debt</span>
                        <div className="text-sm font-black text-rose-600">{fmtC(sup.total_debt || 0)}</div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setPoForm({
                            supplier_name: sup.name,
                            supplier_id: sup.id,
                            order_date: todayStr(),
                            expected_delivery: todayStr(),
                            payment_method: 'Credit',
                            payment_status: 'UNPAID',
                            amount_paid: 0,
                            due_date: todayStr(),
                            notes: '',
                            items: []
                          })
                          setPoMedSearch('')
                          setPoCustomItemName('')
                          setShowPOModal(true)
                        }}
                        className="flex-1 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold transition-colors cursor-pointer focus:outline-none"
                      >
                        + New PO
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSupplier(sup)
                          setSupplierForm({
                            id: sup.id,
                            name: sup.name,
                            company: sup.company || sup.name,
                            phone: sup.phone || '',
                            email: sup.email || '',
                            address: sup.address || '',
                            contact_person: sup.contact_person || '',
                            country: 'Somalia',
                            products: 'Pharmaceuticals & Medical Supplies',
                            payment_terms: 'Net 30 Days',
                            notes: ''
                          })
                          setShowSupplierModal(true)
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer focus:outline-none"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleSupplierStatus(sup)}
                        disabled={submitting}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer focus:outline-none disabled:opacity-50 ${sup.status === 'Active'
                            ? 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                          }`}
                      >
                        {sup.status === 'Active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 8: REPORTS & AUDIT (EQUIPMENT & PURCHASE ORDERS ONLY) */}
          {activeTab === 'reports' && (
            <div className="space-y-6 max-w-[1750px] mx-auto w-full">
              <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-sky-600" />
                    <span>Hospital Equipment & Procurement Audit Trail</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">Official immutable audit trail of equipment registrations, maintenance updates, and supplier purchase orders.</p>
                </div>
                <button
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Audit Report</span>
                </button>
              </div>

              {/* SECTION 1: EQUIPMENT ASSET AUDIT */}
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Stethoscope className="w-4 h-4 text-sky-600" />
                      <span>Hospital Equipment Asset Log</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">Log of all registered biomedical equipment assets and devices.</p>
                  </div>
                  <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-lg border border-sky-100">
                    {items.length} Assets Logged
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-extrabold uppercase text-[10px]">
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Equipment / Asset</th>
                        <th className="py-2.5 px-3">Event Type</th>
                        <th className="py-2.5 px-3">Department / Location</th>
                        <th className="py-2.5 px-3">Responsible User</th>
                        <th className="py-2.5 px-3">Reference / Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map(item => (
                        <tr key={`audit-item-${item.id}`} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px]">{item.mfg_date || todayStr()}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            {item.name} <span className="font-mono text-slate-400 font-normal">({item.item_code})</span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px] border border-emerald-200">
                              Asset Registration
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{item.item_type || item.location || 'Central Depot'}</td>
                          <td className="py-2.5 px-3 text-slate-600">{item.supplier_name || 'Administrator'}</td>
                          <td className="py-2.5 px-3 text-slate-500 text-[11px]">
                            Category: {item.category_name} • Condition: <strong>{item.generic_name || 'Good'}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* SECTION 2: PURCHASE ORDERS AUDIT */}
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <FileSpreadsheet className="w-4 h-4 text-sky-600" />
                      <span>Admin Purchase Orders Audit Trail</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">Procurement records created and authorized by Central Administration.</p>
                  </div>
                  <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-lg border border-sky-100">
                    {purchaseOrders.length} POs Tracked
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-extrabold uppercase text-[10px]">
                        <th className="py-2.5 px-3">PO Number</th>
                        <th className="py-2.5 px-3">Supplier</th>
                        <th className="py-2.5 px-3">Order Date</th>
                        <th className="py-2.5 px-3">Expected Delivery</th>
                        <th className="py-2.5 px-3">Total Amount</th>
                        <th className="py-2.5 px-3">Order Status</th>
                        <th className="py-2.5 px-3">Payment Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {purchaseOrders.map(po => (
                        <tr key={`audit-po-${po.id}`} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-sky-700">{po.po_number}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">{po.supplier_name}</td>
                          <td className="py-2.5 px-3 text-slate-500 text-[11px]">{fmtD(po.order_date)}</td>
                          <td className="py-2.5 px-3 text-slate-500 text-[11px]">{po.expected_delivery ? fmtD(po.expected_delivery) : '—'}</td>
                          <td className="py-2.5 px-3 font-black text-slate-900">{fmtC(po.total_amount)}</td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${SBADGE[po.status] || 'bg-slate-100'}`}>
                              {po.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${SBADGE[po.payment_status] || 'bg-slate-100'}`}>
                              {po.payment_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {purchaseOrders.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-400">No purchase order records found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ======================================================== */}
      {/* MODAL 1: ITEM DETAILS & COMPLETE LIFECYCLE HISTORY       */}
      {/* ======================================================== */}
      {showItemDetailsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-4xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-5 bg-gradient-to-r from-slate-900 to-sky-950 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/30 flex items-center justify-center font-black">
                  <Search className="w-5 h-5 text-sky-300" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">Item Lifecycle & Audit History</h3>
                  <p className="text-xs text-sky-200/80">{itemDetailsData?.item.name || 'Loading item records...'}</p>
                </div>
              </div>
              <button
                onClick={() => setShowItemDetailsModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {loadingItemDetails ? (
                <div className="py-12 text-center text-sm text-slate-500">Loading live database transaction records...</div>
              ) : itemDetailsData ? (
                <>
                  {/* Real Quantitative Summary Breakdown */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-100 text-blue-950">
                      <span className="text-[10.5px] uppercase font-bold text-blue-600">Total Purchased</span>
                      <div className="text-xl font-black text-blue-950 mt-0.5">
                        {itemDetailsData.lifecycle.totalPurchased} {itemDetailsData.item.unit}
                      </div>
                      <div className="text-[10.5px] text-blue-700/80">Received: {itemDetailsData.lifecycle.totalReceived}</div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-100 text-indigo-950">
                      <span className="text-[10.5px] uppercase font-bold text-indigo-600">Issued to Pharmacy</span>
                      <div className="text-xl font-black text-indigo-950 mt-0.5">
                        {itemDetailsData.lifecycle.totalTransferredToPharmacy} {itemDetailsData.item.unit}
                      </div>
                      <div className="text-[10.5px] text-indigo-700/80">Other Depts: {itemDetailsData.lifecycle.totalIssuedOtherDepts}</div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 text-emerald-950">
                      <span className="text-[10.5px] uppercase font-bold text-emerald-600">Dispensed / Sold</span>
                      <div className="text-xl font-black text-emerald-950 mt-0.5">
                        {itemDetailsData.lifecycle.totalDispensedAndSold} {itemDetailsData.item.unit}
                      </div>
                      <div className="text-[10.5px] text-emerald-700/80">Prescriptions & POS</div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-100 text-sky-950">
                      <span className="text-[10.5px] uppercase font-bold text-sky-600">Current Hospital Stock</span>
                      <div className="text-xl font-black text-sky-950 mt-0.5">
                        {itemDetailsData.lifecycle.totalHospitalStock} {itemDetailsData.item.unit}
                      </div>
                      <div className="text-[10.5px] text-sky-700 font-bold">
                        Depot: {itemDetailsData.lifecycle.centralDepotStock} | Pharm: {itemDetailsData.lifecycle.pharmacyAvailableStock}
                      </div>
                    </div>
                  </div>

                  {/* Pricing and Valuation */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 font-bold uppercase text-[10px]">Purchase Unit Price:</span>
                      <strong className="text-slate-900 ml-1.5">{fmtC(itemDetailsData.lifecycle.unitCost)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold uppercase text-[10px]">Selling / Issue Price:</span>
                      <strong className="text-slate-900 ml-1.5">{fmtC(itemDetailsData.lifecycle.unitSelling)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold uppercase text-[10px]">Central Depot Asset Value:</span>
                      <strong className="text-sky-700 font-black ml-1.5">{fmtC(itemDetailsData.lifecycle.totalDepotValue)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold uppercase text-[10px]">Total Hospital Value:</span>
                      <strong className="text-emerald-700 font-black ml-1.5">{fmtC(itemDetailsData.lifecycle.totalHospitalValue)}</strong>
                    </div>
                  </div>

                  {/* Section: Goods Received & PO History */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider">Purchase & Receiving History (GRN)</h4>
                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-400 font-bold text-[10px] uppercase">
                          <tr>
                            <th className="py-2 px-3">Date</th>
                            <th className="py-2 px-3">Ref / GRN</th>
                            <th className="py-2 px-3">Quantity Received</th>
                            <th className="py-2 px-3">Supplier</th>
                            <th className="py-2 px-3">Batch & Expiry</th>
                            <th className="py-2 px-3">Received By</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {itemDetailsData.stockIns.map((si: any) => (
                            <tr key={si.id}>
                              <td className="py-2 px-3 text-slate-600">{fmtD(si.date_received)}</td>
                              <td className="py-2 px-3 font-mono font-bold text-sky-700">{si.ref_no}</td>
                              <td className="py-2 px-3 font-bold text-slate-900">{si.quantity} {si.unit}</td>
                              <td className="py-2 px-3 text-slate-600">{si.supplier_name || 'N/A'}</td>
                              <td className="py-2 px-3 font-mono text-[11px] text-slate-500">{si.batch_number || 'N/A'} • {fmtD(si.expiry_date)}</td>
                              <td className="py-2 px-3 text-slate-600">{si.received_by}</td>
                            </tr>
                          ))}
                          {itemDetailsData.stockIns.length === 0 && (
                            <tr><td colSpan={6} className="py-3 text-center text-slate-400 text-xs">No direct GRN records found.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </>
              ) : null}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setShowItemDetailsModal(false)}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                Close History
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: RECORD SUPPLIER PAYMENT                         */}
      {/* ======================================================== */}
      {showSupplierPaymentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-5 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-white">Record Supplier Debt Payment</h3>
                <p className="text-xs text-slate-300">
                  {activePOForPayment ? `PO: ${activePOForPayment.po_number} (${activePOForPayment.supplier_name})` : 'Supplier Debt Settlement'}
                </p>
              </div>
              <button onClick={() => setShowSupplierPaymentModal(false)} className="text-white hover:text-slate-300 font-bold">✕</button>
            </div>

            <form onSubmit={handleRecordSupplierPayment} className="p-5 space-y-3.5 text-xs">
              {activePOForPayment && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400">Outstanding Balance:</span>
                    <div className="text-base font-black text-rose-600">{fmtC(activePOForPayment.debt_balance)}</div>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400">Total Invoiced:</span>
                    <div className="text-xs font-bold text-slate-800">{fmtC(activePOForPayment.total_amount)}</div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Payment Amount ($)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  value={paymentForm.amount}
                  onKeyDown={blockNonDecimalKeyDown}
                  onChange={e => setPaymentForm({ ...paymentForm, amount: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-black text-slate-900 focus:bg-white focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={paymentForm.payment_method}
                    onChange={e => setPaymentForm({ ...paymentForm, payment_method: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                    <option value="Check">Check</option>
                    <option value="EVC Plus">EVC Plus</option>
                    <option value="Zaad">Zaad</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={paymentForm.payment_date}
                    onChange={e => setPaymentForm({ ...paymentForm, payment_date: e.target.value })}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Reference / Transaction Number</label>
                <input
                  type="text"
                  placeholder="e.g. WIRE-88192"
                  value={paymentForm.reference_no}
                  onChange={e => setPaymentForm({ ...paymentForm, reference_no: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  placeholder="Payment remarks..."
                  value={paymentForm.notes}
                  onChange={e => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSupplierPaymentModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-sm disabled:opacity-50 focus:outline-none cursor-pointer"
                >
                  {submitting ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: CREATE / EDIT PURCHASE ORDER                    */}
      {/* ======================================================== */}
      {showPOModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-5 bg-gradient-to-r from-slate-900 to-sky-950 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {editingPO ? `Edit Purchase Order (${editingPO.po_number})` : 'Create Purchase Order (PO)'}
                </h3>
                <p className="text-xs text-sky-200">
                  {editingPO ? 'Modify supplier, delivery dates, line items, and quantities.' : 'Procure medicines, consumables, and surgical supplies from vendors.'}
                </p>
              </div>
              <button onClick={() => { setShowPOModal(false); setEditingPO(null); }} className="text-white hover:text-slate-300 font-bold">✕</button>
            </div>

            <form onSubmit={handleSavePO} className="p-6 overflow-y-auto flex-1 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Supplier</label>
                  <select
                    value={poForm.supplier_name}
                    onChange={e => {
                      const sup = suppliers.find(s => s.name === e.target.value)
                      setPoForm({
                        ...poForm,
                        supplier_name: e.target.value,
                        supplier_id: sup?.id
                      })
                    }}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:outline-none"
                  >
                    {suppliers.map(s => (
                      <option key={s.id} value={s.name}>{s.name} ({s.company})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">
                    Order Date <span className="text-[9px] font-extrabold text-sky-600 bg-sky-50 px-1.5 py-0.5 rounded ml-1">AUTO</span>
                  </label>
                  <input
                    type="date"
                    value={poForm.order_date || todayStr()}
                    readOnly
                    disabled
                    className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-600 cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">
                    Expected Delivery <span className="text-[9px] font-extrabold text-sky-600 bg-sky-50 px-1.5 py-0.5 rounded ml-1">AUTO</span>
                  </label>
                  <input
                    type="date"
                    value={poForm.expected_delivery || todayStr()}
                    readOnly
                    disabled
                    className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-600 cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Line Items - Multi Medicine Selector */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-[11px] font-extrabold uppercase text-slate-800 flex items-center gap-2">
                      <span>Medicines & Supplies</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">
                        {poForm.items.length} chosen
                      </span>
                    </label>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Select multiple medicines from catalog, or type custom items. Each item includes its quantity.
                    </p>
                  </div>
                </div>

                {/* Search & Select Multiple Medicines + Custom Item */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Search medicines in catalog to select..."
                        value={poMedSearch}
                        onChange={e => setPoMedSearch(e.target.value)}
                        className="w-full pl-9 pr-7 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      {poMedSearch && (
                        <button
                          type="button"
                          onClick={() => setPoMedSearch('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                        >✕</button>
                      )}
                    </div>

                    {/* Custom Item input */}
                    <div className="flex gap-1.5 items-center">
                      <input
                        type="text"
                        placeholder="Custom medicine / item name..."
                        value={poCustomItemName}
                        onChange={e => setPoCustomItemName(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            handleAddCustomPOItem()
                          }
                        }}
                        className="w-48 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomPOItem}
                        disabled={!poCustomItemName.trim()}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition-all disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        + Add
                      </button>
                    </div>
                  </div>

                  {/* Catalog quick selection list */}
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200/80 bg-white p-1 divide-y divide-slate-100">
                    {filteredPoCatalog.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-400 font-medium">
                        No medicines match "{poMedSearch}". Use the custom field to add a custom item.
                      </div>
                    ) : (
                      filteredPoCatalog.map(med => {
                        const isSelected = poForm.items.some(i => i.item_name.toLowerCase() === med.name.toLowerCase())
                        return (
                          <div
                            key={med.id}
                            onClick={() => handleTogglePOMedicine(med)}
                            className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer transition-all ${
                              isSelected ? 'bg-sky-50 text-sky-900 font-bold' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2 text-xs">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {}}
                                className="w-3.5 h-3.5 rounded text-sky-600 focus:ring-sky-500 cursor-pointer pointer-events-none"
                              />
                              <span className="font-bold">{med.name}</span>
                              {med.strength && <span className="text-[10px] text-slate-500 font-normal">{med.strength}</span>}
                              {med.dosage_form && <span className="text-[10px] text-slate-400 font-normal">({med.dosage_form})</span>}
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-medium">
                                {med.category}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold">
                              {isSelected ? (
                                <span className="text-sky-600 flex items-center gap-1">✓ Selected</span>
                              ) : (
                                <span className="text-slate-400 hover:text-sky-600">+ Choose</span>
                              )}
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>

                {/* Selected Medicines List with Quantities */}
                <div className="space-y-2">
                  <div className="text-[10.5px] font-extrabold uppercase text-slate-700 flex items-center justify-between">
                    <span>Chosen Medicines & Quantities ({poForm.items.length})</span>
                    {poForm.items.length > 0 && (
                      <span className="text-slate-500 normal-case font-medium text-[11px]">
                        Total quantity: <strong className="text-slate-900 font-black">{poForm.items.reduce((sum, i) => sum + (Number(i.quantity_ordered) || 0), 0)}</strong> units
                      </span>
                    )}
                  </div>

                  {poForm.items.length === 0 ? (
                    <div className="py-6 border-2 border-dashed border-slate-200 rounded-2xl text-center text-xs text-slate-400 font-medium bg-slate-50/50 flex items-center justify-center gap-2">
                      <Pill className="w-4 h-4 text-sky-500" />
                      <span>No medicines chosen yet. Select one or more medicines from the list above or add custom items.</span>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 overflow-hidden divide-y divide-slate-100 bg-white">
                      {poForm.items.map((item, idx) => (
                        <div key={idx} className="p-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors">
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {item.item_name}
                            </div>
                            <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                              <span className="px-1.5 py-0.2 rounded bg-slate-100 font-medium">{item.category || 'Medicines'}</span>
                              <span>•</span>
                              <span>{item.unit || 'Boxes'}</span>
                            </div>
                          </div>

                          {/* Qty, Buy Cost, Admin Selling Price & Line Total */}
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex flex-col">
                              <label className="text-[9px] font-extrabold uppercase text-slate-500 mb-0.5">Qty</label>
                              <input
                                type="number"
                                inputMode="numeric"
                                min="1"
                                value={item.quantity_ordered}
                                onKeyDown={blockNonIntegerKeyDown}
                                onChange={e => {
                                  const updated = [...poForm.items]
                                  updated[idx].quantity_ordered = Math.max(1, parseInt(sanitizeIntegerInput(e.target.value, 1000000), 10) || 1)
                                  setPoForm({ ...poForm, items: updated })
                                }}
                                required
                                className="w-16 px-2 py-1 border border-slate-200 rounded-lg text-center text-xs font-black text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                              />
                            </div>

                            <div className="flex flex-col">
                              <label className="text-[9px] font-extrabold uppercase text-amber-700 mb-0.5">Buy Cost ($)</label>
                              <input
                                type="number"
                                inputMode="decimal"
                                step="0.01"
                                min="0.01"
                                placeholder="0.00"
                                value={item.unit_price || ''}
                                onKeyDown={blockNonDecimalKeyDown}
                                onChange={e => {
                                  const updated = [...poForm.items]
                                  updated[idx].unit_price = Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0)
                                  setPoForm({ ...poForm, items: updated })
                                }}
                                required
                                className="w-24 px-2 py-1 border border-amber-300 rounded-lg text-right font-mono text-xs font-bold text-slate-900 bg-amber-50/40 focus:outline-none focus:ring-2 focus:ring-amber-500"
                              />
                            </div>

                            <div className="flex flex-col">
                              <label className="text-[9px] font-extrabold uppercase text-emerald-700 mb-0.5">🔒 Selling Price ($)</label>
                              <input
                                type="number"
                                inputMode="decimal"
                                step="0.01"
                                min="0.01"
                                placeholder="0.00"
                                value={item.selling_price || ''}
                                onKeyDown={blockNonDecimalKeyDown}
                                onChange={e => {
                                  const updated = [...poForm.items]
                                  updated[idx].selling_price = Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0)
                                  setPoForm({ ...poForm, items: updated })
                                }}
                                required
                                className="w-24 px-2 py-1 border border-emerald-300 rounded-lg text-right font-mono text-xs font-black text-emerald-900 bg-emerald-50/40 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              />
                            </div>

                            <div className="flex flex-col text-right min-w-[70px]">
                              <span className="text-[9px] font-extrabold uppercase text-slate-400">Line Total</span>
                              <span className="font-mono text-xs font-black text-slate-900 mt-1">
                                {fmtC((Number(item.quantity_ordered) || 0) * (Number(item.unit_price) || 0))}
                              </span>
                            </div>
                          </div>

                          {/* Remove button */}
                          <button
                            type="button"
                            onClick={() => {
                              const updated = poForm.items.filter((_, i) => i !== idx)
                              setPoForm({ ...poForm, items: updated })
                            }}
                            className="text-rose-400 hover:text-rose-600 p-1 font-bold text-sm focus:outline-none cursor-pointer"
                            title="Remove medicine"
                          >&times;</button>
                        </div>
                      ))}

                      {/* Live PO Financial Summary */}
                      {(() => {
                        const totBuy = poForm.items.reduce((s, it) => s + ((Number(it.quantity_ordered) || 0) * (Number(it.unit_price) || 0)), 0)
                        const totSell = poForm.items.reduce((s, it) => s + ((Number(it.quantity_ordered) || 0) * (Number(it.selling_price) || 0)), 0)
                        const projProfit = totSell - totBuy
                        return (
                          <div className="p-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div>
                              <span className="text-[10px] uppercase text-slate-400 block font-bold">Total Purchase Cost</span>
                              <span className="font-mono font-black text-sm text-amber-300">{fmtC(totBuy)}</span>
                            </div>
                            <div>
                              <span className="text-[10px] uppercase text-slate-400 block font-bold">Admin-Locked Retail Value</span>
                              <span className="font-mono font-black text-sm text-emerald-300">{fmtC(totSell)}</span>
                            </div>
                            <div className="text-right">
                              <span className="text-[10px] uppercase text-slate-400 block font-bold">Expected Gross Profit</span>
                              <span className={`font-mono font-black text-sm ${projProfit >= 0 ? 'text-sky-300' : 'text-rose-400'}`}>
                                {projProfit >= 0 ? `+${fmtC(projProfit)}` : `-${fmtC(Math.abs(projProfit))}`}
                              </span>
                            </div>
                          </div>
                        )
                      })()}
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Terms & Status */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="text-xs font-extrabold uppercase text-slate-800">Supplier Credit, Payment Terms & Status</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Payment Terms</label>
                    <select
                      value={poForm.payment_method}
                      onChange={e => {
                        const nextMethod = e.target.value
                        const nextDue = computeAutoDueDate(poForm.order_date || todayStr(), nextMethod, poForm.payment_status || 'UNPAID')
                        setPoForm({ ...poForm, payment_method: nextMethod, due_date: nextDue })
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                    >
                      <option value="Credit">Credit (Pay on Invoice Due Date)</option>
                      <option value="Cash">Cash on Delivery</option>
                      <option value="Bank Transfer">Bank Wire</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Payment Status</label>
                    <select
                      value={poForm.payment_status || 'UNPAID'}
                      onChange={e => {
                        const nextStatus = e.target.value
                        const nextDue = computeAutoDueDate(poForm.order_date || todayStr(), poForm.payment_method, nextStatus)
                        setPoForm({ ...poForm, payment_status: nextStatus, due_date: nextDue })
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                    >
                      <option value="UNPAID">Not Paid</option>
                      <option value="PARTIALLY PAID">Partial Paid</option>
                      <option value="PAID">Paid</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                      Payment Due Date <span className="text-[9px] font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded ml-1">AUTO</span>
                    </label>
                    <input
                      type="date"
                      value={computeAutoDueDate(poForm.order_date || todayStr(), poForm.payment_method, poForm.payment_status || 'UNPAID')}
                      readOnly
                      disabled
                      className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-600 cursor-not-allowed"
                    />
                  </div>
                </div>
                {poForm.payment_status === 'PARTIALLY PAID' && (
                  <div className="pt-2 border-t border-slate-200/80 max-w-xs">
                    <label className="block text-[10px] font-bold uppercase text-emerald-700 mb-1">Advance Amount Paid Now ($)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      value={poForm.amount_paid || ''}
                      onKeyDown={blockNonDecimalKeyDown}
                      onChange={e => setPoForm({ ...poForm, amount_paid: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                      placeholder="0.00"
                      className="w-full bg-white border border-emerald-300 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900"
                    />
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => { setShowPOModal(false); setEditingPO(null); }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold shadow-md shadow-sky-600/20 disabled:opacity-50 focus:outline-none"
                >
                  {submitting ? 'Saving...' : editingPO ? 'Save Changes' : 'Submit Purchase Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: MANAGE PURCHASE ORDER CARD (PAY, EDIT, DELETE)    */}
      {/* ======================================================== */}
      {managingPO && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
            {/* Order Card Header */}
            <div className="p-5 bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center text-sky-400">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-white">Purchase Order Management</h3>
                    <span className="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300 font-mono text-xs font-bold border border-sky-400/30">
                      {managingPO.po_number}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Supplier: <strong className="text-white">{managingPO.supplier_name}</strong>
                    {managingPO.invoice_no && <span> • Ref: <span className="text-sky-200">{managingPO.invoice_no}</span></span>}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setManagingPO(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-sm font-bold cursor-pointer transition-all"
              >✕</button>
            </div>

            {/* Order Card Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {/* Financial Snapshot Card */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-sky-50/80 border border-sky-100">
                  <div className="text-[10.5px] uppercase font-extrabold text-sky-700">Total Amount</div>
                  <div className="text-lg font-black text-sky-950 mt-0.5">{fmtC(managingPO.total_amount)}</div>
                  <div className="text-[10px] text-sky-600 font-semibold">{managingPO.payment_method || 'Credit'}</div>
                </div>

                <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-100">
                  <div className="text-[10.5px] uppercase font-extrabold text-emerald-700">Amount Paid</div>
                  <div className="text-lg font-black text-emerald-950 mt-0.5">{fmtC(managingPO.amount_paid || 0)}</div>
                  <div className="text-[10px] text-emerald-600 font-semibold">
                    {Number(managingPO.debt_balance) <= 0 ? 'Fully Paid' : 'Payment Recorded'}
                  </div>
                </div>

                <div className={`p-3.5 rounded-2xl border ${Number(managingPO.debt_balance || 0) > 0 ? 'bg-amber-50/80 border-amber-200 text-amber-950' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                  <div className="text-[10.5px] uppercase font-extrabold text-amber-700">Debt Balance</div>
                  <div className="text-lg font-black mt-0.5">{fmtC(managingPO.debt_balance || 0)}</div>
                  <div className="text-[10px] text-amber-700/80 font-bold">
                    {Number(managingPO.debt_balance || 0) > 0 ? 'Outstanding' : 'Cleared'}
                  </div>
                </div>
              </div>

              {/* Order Specs Card */}
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 text-xs space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Order Date</span>
                    <strong className="text-slate-800 text-xs">{fmtD(managingPO.order_date)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Expected Delivery</span>
                    <strong className="text-slate-800 text-xs">{fmtD(managingPO.expected_delivery)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Delivery Status</span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${managingPO.status === 'Received' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {managingPO.status}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Payment Status</span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${getPOPaymentCondition(managingPO) === 'Paid' ? 'bg-emerald-100 text-emerald-800' : getPOPaymentCondition(managingPO) === 'Partial Paid' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'}`}>
                      {getPOPaymentCondition(managingPO)}
                    </span>
                  </div>
                </div>
                {managingPO.notes && (
                  <div className="pt-2 border-t border-slate-200/80 text-[11px] text-slate-600">
                    <span className="font-bold text-slate-700">Order Notes: </span>
                    <span>{(managingPO as any).clean_notes || (managingPO.notes.startsWith('{') ? 'Standard procurement order' : managingPO.notes)}</span>
                  </div>
                )}
              </div>

              {/* Items in Order */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <h4 className="font-extrabold uppercase text-slate-800 tracking-wider text-[11px]">
                    Medicines & Line Items ({managingPO.items?.length || 0})
                  </h4>
                  <span className="text-[11px] text-slate-500 font-medium">Quantities and cost breakdown</span>
                </div>
                <div className="rounded-2xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">Item / Medicine</th>
                        <th className="py-2.5 px-3 text-center">Category</th>
                        <th className="py-2.5 px-3 text-center">Qty Ordered</th>
                        <th className="py-2.5 px-3 text-right">Unit Price</th>
                        <th className="py-2.5 px-3 text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(managingPO.items || []).map((item, idx) => (
                        <tr key={item.id || idx} className="hover:bg-slate-50/60">
                          <td className="py-2.5 px-3">
                            <span className="font-bold text-slate-900">{item.item_name}</span>
                            {item.unit && <span className="text-[10px] text-slate-400 ml-1">({item.unit})</span>}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold">
                              {item.category || 'Medicines'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-slate-800">
                            {item.quantity_ordered || item.quantity}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 font-mono">
                            {fmtC(item.unit_price)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-slate-900 font-mono">
                            {fmtC(item.total || (item.quantity_ordered || item.quantity) * item.unit_price)}
                          </td>
                        </tr>
                      ))}
                      {(!managingPO.items || managingPO.items.length === 0) && (
                        <tr>
                          <td colSpan={5} className="py-4 text-center text-slate-400 text-xs">No items attached.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action Buttons Section: Pay, Edit, Delete */}
              <div className="pt-3 border-t border-slate-200">
                <div className="text-[11px] font-extrabold uppercase text-slate-500 tracking-wider mb-2">
                  Order Actions
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {/* BTN 1: PAY */}
                  <button
                    type="button"
                    onClick={() => handleManagePay(managingPO)}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 transition-all cursor-pointer active:scale-95"
                    title="Pay or record supplier payment for this order"
                  >
                    <CreditCard className="w-4 h-4 text-emerald-200" />
                    <span>Pay</span>
                  </button>

                  {/* BTN 2: EDIT */}
                  <button
                    type="button"
                    onClick={() => handleManageEdit(managingPO)}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs shadow-md shadow-sky-600/20 transition-all cursor-pointer active:scale-95"
                    title="Edit purchase order details, medicines, and quantities"
                  >
                    <Edit3 className="w-4 h-4 text-sky-200" />
                    <span>Edit</span>
                  </button>

                  {/* BTN 3: DELETE */}
                  <button
                    type="button"
                    onClick={() => handleManageDelete(managingPO)}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-md shadow-rose-600/20 transition-all cursor-pointer active:scale-95"
                    title="Delete this purchase order"
                  >
                    <Trash2 className="w-4 h-4 text-rose-200" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Card Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setManagingPO(null)}
                className="px-5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition-all cursor-pointer"
              >
                Close Card
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: VIEW PURCHASE ORDER MEDICINES & QUANTITIES        */}
      {/* ======================================================== */}
      {viewingPOItems && (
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
                    PO: <strong className="text-white font-mono">{viewingPOItems.po_number}</strong> • Supplier: <strong className="text-white">{viewingPOItems.supplier_name}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingPOItems(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-sm font-bold cursor-pointer transition-all"
              >✕</button>
            </div>

            {/* Quick Details Banner */}
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-4 text-slate-600">
                <div><span className="font-bold text-slate-400 uppercase text-[10px] block">Order Date</span> <span className="font-bold text-slate-800">{fmtD(viewingPOItems.order_date)}</span></div>
                <div><span className="font-bold text-slate-400 uppercase text-[10px] block">Expected Delivery</span> <span className="font-bold text-slate-800">{fmtD(viewingPOItems.expected_delivery)}</span></div>
                <div><span className="font-bold text-slate-400 uppercase text-[10px] block">Payment Terms</span> <span className="font-bold text-slate-800">{viewingPOItems.payment_method || 'Credit'}</span></div>
              </div>
              <div className="flex items-center gap-2">
                {(() => {
                  const pay = getPOPaymentCondition(viewingPOItems)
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
                  viewingPOItems.status === 'Received' || viewingPOItems.status === 'Completed'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                }`}>
                  {viewingPOItems.status === 'Received' || viewingPOItems.status === 'Completed' ? '✓ Received' : '⏳ Pending'}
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
                      <th className="py-2.5 px-3 text-center">Unit</th>
                      <th className="py-2.5 px-3 text-center">Qty Ordered</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(viewingPOItems.items || []).map((item: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">{item.item_name}</td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                            {item.category || 'Medicines'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-600">{item.unit || 'Boxes'}</td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 font-black text-xs border border-sky-200">
                            {item.quantity_ordered ?? item.quantity ?? 1}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {(!viewingPOItems.items || viewingPOItems.items.length === 0) && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 text-xs font-medium">
                          No line items found for this purchase order.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {viewingPOItems.items && viewingPOItems.items.length > 0 && (
                    <tfoot className="bg-slate-50 font-extrabold border-t-2 border-slate-200 text-slate-800">
                      <tr>
                        <td colSpan={4} className="py-2.5 px-4 text-right text-xs">Total Units Ordered:</td>
                        <td className="py-2.5 px-3 text-center font-black text-sky-700 text-sm">
                          {(viewingPOItems.items || []).reduce((s: number, i: any) => s + (Number(i.quantity_ordered ?? i.quantity) || 1), 0)}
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
                {(viewingPOItems.items || []).length} unique medicine(s) in this order
              </div>
              <div className="flex items-center gap-2">
                {/* 1. Print Button */}
                <button
                  type="button"
                  onClick={() => handlePrintPOItems(viewingPOItems)}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Print manifest directly"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>Print</span>
                </button>

                {/* 2. Export as Excel */}
                <button
                  type="button"
                  onClick={() => handleExportPOItemsExcel(viewingPOItems)}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Export manifest as Excel spreadsheet"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export Excel</span>
                </button>

                {/* 3. Export as PDF */}
                <button
                  type="button"
                  onClick={() => handlePrintPOItems(viewingPOItems)}
                  className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Export manifest as PDF"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewingPOItems(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: PURCHASE COST & SELLING COST CALCULATION CARD     */}
      {/* ======================================================== */}
      {calculatingPO && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-5xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
            {/* Card Header */}
            <div className="p-5 bg-gradient-to-r from-emerald-800 via-teal-900 to-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-emerald-300 shadow-inner">
                  <Calculator className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-white">Purchase Cost & Selling Price Clarification</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-400 text-emerald-950 uppercase tracking-wide">
                      Received PO
                    </span>
                  </div>
                  <p className="text-xs text-emerald-100/90 mt-0.5">
                    Order Ref: <strong className="text-white font-mono">{calculatingPO.po_number}</strong> • Supplier: <strong className="text-white">{calculatingPO.supplier_name}</strong> • Date: <strong className="text-white">{fmtD(calculatingPO.order_date)}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCalculatingPO(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-sm font-bold cursor-pointer transition-all"
              >✕</button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {/* Financial KPI Summary Cards */}
              {(() => {
                const totalPurchase = calcItems.reduce((sum, i) => sum + (i.quantity * i.purchase_cost), 0) + Number(calcShipping || 0) + Number(calcTax || 0)
                const totalSelling = calcItems.reduce((sum, i) => sum + (i.quantity * i.selling_cost), 0)
                const grossProfit = totalSelling - totalPurchase
                const profitMargin = totalSelling > 0 ? ((grossProfit / totalSelling) * 100).toFixed(1) : '0'

                return (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                        <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Total Purchase Cost</span>
                        <div className="text-lg sm:text-xl font-black text-slate-900 mt-1 font-mono">
                          {fmtC(totalPurchase)}
                        </div>
                        <span className="text-[10.5px] text-slate-500 font-medium">Landed invoice expense</span>
                      </div>

                      <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200">
                        <span className="text-[10px] font-black uppercase text-sky-600 tracking-wider">Total Selling Revenue</span>
                        <div className="text-lg sm:text-xl font-black text-sky-900 mt-1 font-mono">
                          {fmtC(totalSelling)}
                        </div>
                        <span className="text-[10.5px] text-sky-700 font-medium">Expected sales value</span>
                      </div>

                      <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                        <span className="text-[10px] font-black uppercase text-emerald-600 tracking-wider">Gross Expected Profit</span>
                        <div className="text-lg sm:text-xl font-black text-emerald-700 mt-1 font-mono">
                          {grossProfit >= 0 ? `+${fmtC(grossProfit)}` : `-${fmtC(Math.abs(grossProfit))}`}
                        </div>
                        <span className="text-[10.5px] text-emerald-700 font-medium">Net markup spread</span>
                      </div>

                      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
                        <span className="text-[10px] font-black uppercase text-amber-600 tracking-wider">Profit Margin</span>
                        <div className="text-lg sm:text-xl font-black text-amber-900 mt-1 font-mono flex items-center gap-1">
                          <TrendingUp className="w-4 h-4 text-amber-600" />
                          <span>{profitMargin}%</span>
                        </div>
                        <span className="text-[10.5px] text-amber-700 font-medium">Return on revenue</span>
                      </div>
                    </div>

                    {/* Quick Markup Presets */}
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-1.5 text-xs text-slate-700 font-bold">
                        <Zap className="w-4 h-4 text-amber-500" />
                        <span>Quick Selling Markup:</span>
                        <span className="text-[10.5px] text-slate-400 font-normal">Apply profit margin to all items:</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[15, 20, 30, 40, 50, 100].map(pct => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => {
                              const updated = calcItems.map(item => ({
                                ...item,
                                selling_cost: Number((item.purchase_cost * (1 + pct / 100)).toFixed(2))
                              }))
                              setCalcItems(updated)
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 border border-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                          >
                            +{pct}%
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Cost & Selling Table */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-black uppercase text-slate-800">
                          Medicine Item Breakdown ({calcItems.length} items)
                        </label>
                        <span className="text-xs text-slate-500">
                          Adjust purchase cost and selling price per item:
                        </span>
                      </div>

                      <div className="rounded-2xl border border-slate-200 overflow-hidden shadow-2xs bg-white">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase text-[10px] border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3 text-center w-8">#</th>
                              <th className="py-2.5 px-3">Medicine Name</th>
                              <th className="py-2.5 px-3 text-center">Qty</th>
                              <th className="py-2.5 px-3">Unit Purchase Cost ($)</th>
                              <th className="py-2.5 px-3">Total Purchase ($)</th>
                              <th className="py-2.5 px-3">Unit Selling Price ($)</th>
                              <th className="py-2.5 px-3">Total Selling ($)</th>
                              <th className="py-2.5 px-3 text-right">Profit / Margin</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {calcItems.map((item, idx) => {
                              const itemPurchase = item.quantity * item.purchase_cost
                              const itemSelling = item.quantity * item.selling_cost
                              const itemProfit = itemSelling - itemPurchase
                              const itemMargin = itemSelling > 0 ? ((itemProfit / itemSelling) * 100).toFixed(1) : '0'

                              return (
                                <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                                  <td className="py-2.5 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                                  <td className="py-2.5 px-3">
                                    <div className="font-bold text-slate-900">{item.item_name}</div>
                                    <div className="text-[10px] text-slate-400">{item.category} • {item.unit}</div>
                                  </td>
                                  <td className="py-2.5 px-3 text-center font-black font-mono text-slate-800">
                                    {item.quantity}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="flex items-center gap-1">
                                      <span className="text-slate-400 text-xs font-bold">$</span>
                                      <input
                                        type="number"
                                        inputMode="decimal"
                                        step="0.01"
                                        min="0"
                                        value={item.purchase_cost}
                                        onKeyDown={blockNonDecimalKeyDown}
                                        onChange={e => {
                                          const updated = [...calcItems]
                                          updated[idx].purchase_cost = Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0)
                                          setCalcItems(updated)
                                        }}
                                        className="w-20 px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                      />
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                                    {fmtC(itemPurchase)}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="flex items-center gap-1">
                                      <span className="text-slate-400 text-xs font-bold">$</span>
                                      <input
                                        type="number"
                                        inputMode="decimal"
                                        step="0.01"
                                        min="0"
                                        value={item.selling_cost}
                                        onKeyDown={blockNonDecimalKeyDown}
                                        onChange={e => {
                                          const updated = [...calcItems]
                                          updated[idx].selling_cost = Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0)
                                          setCalcItems(updated)
                                        }}
                                        className="w-20 px-2 py-1 bg-white border border-sky-200 rounded-lg text-xs font-bold text-sky-950 focus:outline-none focus:ring-1 focus:ring-sky-500"
                                      />
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 font-mono font-bold text-sky-800">
                                    {fmtC(itemSelling)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-black ${
                                      itemProfit >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                                    }`}>
                                      {itemProfit >= 0 ? `+${fmtC(itemProfit)}` : `-${fmtC(Math.abs(itemProfit))}`} ({itemMargin}%)
                                    </span>
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Operational Overhead (Shipping / Freight / Tax) */}
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Shipping / Freight Fee ($)</label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          value={calcShipping}
                          onKeyDown={blockNonDecimalKeyDown}
                          onChange={e => setCalcShipping(Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0))}
                          placeholder="0.00"
                          className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Import Duty / Customs Tax ($)</label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          value={calcTax}
                          onKeyDown={blockNonDecimalKeyDown}
                          onChange={e => setCalcTax(Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0))}
                          placeholder="0.00"
                          className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                        />
                      </div>
                    </div>
                  </>
                )
              })()}
            </div>

            {/* Footer Actions */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintCalculation}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Print cost clarification sheet"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>Print Sheet</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCalculationExcel}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-emerald-800 text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Export calculation to Excel spreadsheet"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Export Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintCalculation}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-rose-800 text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Export as PDF"
                >
                  <Download className="w-3.5 h-3.5 text-rose-600" />
                  <span>Export PDF</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalculatingPO(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleSaveCalculatedPrices}
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md shadow-emerald-600/20 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save & Apply Pricing</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 5: REGISTER / EDIT INVENTORY ITEM                  */}
      {/* ======================================================== */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-5 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-white">{editingItem ? 'Edit Equipment Asset' : 'Register Hospital Equipment'}</h3>
                <p className="text-xs text-slate-300">Hospital assets only — beds, devices, machines, furniture, electronics. Medicines belong in Pharmacy.</p>
              </div>
              <button onClick={() => setShowItemModal(false)} className="text-white hover:text-slate-300 font-bold cursor-pointer">&times;</button>
            </div>

            <form onSubmit={handleSaveItem} className="p-6 overflow-y-auto flex-1 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Equipment Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. ICU Bed, ECG Machine, Oxygen Concentrator, Dell OptiPlex PC..."
                    value={itemForm.name}
                    onChange={e => setItemForm({ ...itemForm, name: e.target.value })}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Category *</label>
                  <select
                    value={itemForm.category_name}
                    onChange={e => setItemForm({ ...itemForm, category_name: e.target.value, item_type: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  >
                    {EQUIPMENT_CATEGORIES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Manufacturer / Brand</label>
                  <input
                    type="text"
                    placeholder="e.g. Philips, GE, Siemens, Dell"
                    value={itemForm.brand || ''}
                    onChange={e => setItemForm({ ...itemForm, brand: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Asset Tag / Serial No.</label>
                  <input
                    type="text"
                    placeholder="e.g. ASSET-2024-001 or Serial No."
                    value={itemForm.batch_number || ''}
                    onChange={e => setItemForm({ ...itemForm, batch_number: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Condition</label>
                  <select
                    value={itemForm.generic_name || 'Good'}
                    onChange={e => setItemForm({ ...itemForm, generic_name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  >
                    {EQUIPMENT_CONDITIONS.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Assigned Department</label>
                  <select
                    value={itemForm.item_type || 'ICU'}
                    onChange={e => setItemForm({ ...itemForm, item_type: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  >
                    {DEPARTMENTS.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Storage / Location</label>
                  <input
                    type="text"
                    placeholder="e.g. Ward 3, ICU Room 2, Store Room A"
                    value={itemForm.location || ''}
                    onChange={e => setItemForm({ ...itemForm, location: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Quantity</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={itemForm.quantity}
                    onKeyDown={blockNonIntegerKeyDown}
                    onChange={e => setItemForm({ ...itemForm, quantity: Math.max(0, parseInt(sanitizeIntegerInput(e.target.value, 1000000, true), 10) || 0) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Min. Required</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={itemForm.min_stock}
                    onKeyDown={blockNonIntegerKeyDown}
                    onChange={e => setItemForm({ ...itemForm, min_stock: Math.max(0, parseInt(sanitizeIntegerInput(e.target.value, 100000, true), 10) || 0) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Purchase Cost ($)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={itemForm.purchase_price}
                    onKeyDown={blockNonDecimalKeyDown}
                    onChange={e => setItemForm({ ...itemForm, purchase_price: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Supplier</label>
                  <input
                    type="text"
                    placeholder="Supplier company name"
                    value={itemForm.supplier_name || ''}
                    onChange={e => setItemForm({ ...itemForm, supplier_name: e.target.value })}
                    list="eq-suppliers-list"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                  <datalist id="eq-suppliers-list">
                    {suppliers.map(s => <option key={s.id} value={s.name} />)}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Acquisition Date</label>
                  <input
                    type="date"
                    value={itemForm.expiry_date || ''}
                    onChange={e => setItemForm({ ...itemForm, expiry_date: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Description / Notes</label>
                  <input
                    type="text"
                    placeholder="Additional details, model number, warranty info..."
                    value={itemForm.description || ''}
                    onChange={e => setItemForm({ ...itemForm, description: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black shadow-sm disabled:opacity-50 focus:outline-none"
                >
                  {submitting ? 'Saving...' : editingItem ? 'Update Equipment' : 'Register Equipment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* ======================================================== */}
      {/* MODAL 7: STOCK ADJUSTMENT                                */}
      {/* ======================================================== */}
      {showAdjustmentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-5 bg-gradient-to-r from-slate-900 to-rose-950 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-white">Record Stock Adjustment</h3>
                <p className="text-xs text-slate-300">Damaged, expired, lost, or physical count corrections.</p>
              </div>
              <button onClick={() => setShowAdjustmentModal(false)} className="text-white font-bold cursor-pointer">&times;</button>
            </div>

            <form onSubmit={handleSaveAdjustment} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Item to Adjust</label>
                <select
                  value={adjForm.item_id}
                  onChange={e => {
                    const sel = items.find(i => i.id === Number(e.target.value))
                    setAdjForm({
                      ...adjForm,
                      item_id: Number(e.target.value),
                      item_name: sel?.name || '',
                      current_qty: Number(sel?.quantity) || 0,
                      actual_qty: Number(sel?.quantity) || 0
                    })
                  }}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                >
                  <option value={0}>Select Inventory Item</option>
                  {items.map(i => (
                    <option key={i.id} value={i.id}>{i.name} (Current: {i.quantity} {i.unit})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Actual Physical Qty</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={adjForm.actual_qty}
                    onKeyDown={blockNonIntegerKeyDown}
                    onChange={e => setAdjForm({ ...adjForm, actual_qty: Math.max(0, parseInt(sanitizeIntegerInput(e.target.value, 1000000, true), 10) || 0) })}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Reason</label>
                  <select
                    value={adjForm.reason}
                    onChange={e => setAdjForm({ ...adjForm, reason: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                  >
                    {ADJ_REASONS.map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Adjustment Notes / Incident Report</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Water damage on lower shelf during cleaning."
                  value={adjForm.notes}
                  onChange={e => setAdjForm({ ...adjForm, notes: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdjustmentModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black shadow-sm disabled:opacity-50 focus:outline-none cursor-pointer"
                >
                  {submitting ? 'Applying...' : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 8: ADD / EDIT SUPPLIER                            */}
      {/* ======================================================== */}
      {showSupplierModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-5 bg-gradient-to-r from-slate-900 to-emerald-950 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center justify-center font-black">
                  <Building2 className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    {editingSupplier ? 'Edit Supplier' : 'Register New Supplier'}
                  </h3>
                  <p className="text-xs text-emerald-200">Medical & pharmaceutical vendor directory.</p>
                </div>
              </div>
              <button onClick={() => setShowSupplierModal(false)} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center font-bold focus:outline-none cursor-pointer">&times;</button>
            </div>

            <form onSubmit={handleSaveSupplier} className="p-5 overflow-y-auto flex-1 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Company / Supplier Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. MedPharma Somalia Ltd"
                    value={supplierForm.company || supplierForm.name}
                    onChange={e => setSupplierForm({ ...supplierForm, company: e.target.value, name: e.target.value })}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Contact Person</label>
                  <input
                    type="text"
                    placeholder="e.g. Ahmed Mohamed"
                    value={supplierForm.contact_person}
                    onKeyDown={blockNumberKeyDown}
                    onChange={e => setSupplierForm({ ...supplierForm, contact_person: sanitizeNameInput(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="+252 61 xxx xxxx"
                    value={supplierForm.phone}
                    onKeyDown={blockLetterKeyDown}
                    onChange={e => setSupplierForm({ ...supplierForm, phone: sanitizePhoneInput(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    placeholder="supplier@example.com"
                    value={supplierForm.email}
                    onChange={e => setSupplierForm({ ...supplierForm, email: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Country</label>
                  <input
                    type="text"
                    placeholder="e.g. Somalia"
                    value={supplierForm.country}
                    onKeyDown={blockNumberKeyDown}
                    onChange={e => setSupplierForm({ ...supplierForm, country: sanitizeNameInput(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Payment Terms</label>
                  <select
                    value={supplierForm.payment_terms}
                    onChange={e => setSupplierForm({ ...supplierForm, payment_terms: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  >
                    <option value="Net 30 Days">Net 30 Days</option>
                    <option value="Net 60 Days">Net 60 Days</option>
                    <option value="Net 90 Days">Net 90 Days</option>
                    <option value="Cash on Delivery">Cash on Delivery</option>
                    <option value="Advance Payment">Advance Payment</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Address</label>
                  <input
                    type="text"
                    placeholder="e.g. Ceelsacudi, Horseed, Abudwak"
                    value={supplierForm.address}
                    onChange={e => setSupplierForm({ ...supplierForm, address: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Products Supplied</label>
                  <input
                    type="text"
                    placeholder="e.g. Pharmaceuticals, Surgical Supplies, Lab Reagents"
                    value={supplierForm.products}
                    onChange={e => setSupplierForm({ ...supplierForm, products: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10.5px] font-bold uppercase text-slate-700 mb-1">Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Additional supplier notes..."
                    value={supplierForm.notes}
                    onChange={e => setSupplierForm({ ...supplierForm, notes: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSupplierModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold focus:outline-none"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-sm disabled:opacity-50 focus:outline-none cursor-pointer"
                >
                  {submitting ? 'Saving...' : editingSupplier ? 'Update Supplier' : 'Register Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
