'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { getTabToken } from '@/lib/tabAuthStorage'
import { broadcastRealtimeEvent, HMS_EVENTS } from '@/lib/realtimeSync'
import {
  FileText,
  PackagePlus,
  Plus,
  Trash2,
  Upload,
  Eye,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  X,
  RefreshCw,
  Receipt,
  Layers,
  TrendingUp,
  Box,
} from 'lucide-react'

type PackMode = 'CARTON_BOX_UNIT' | 'BOX_UNIT' | 'UNIT_ONLY'
type CostBasis = 'CARTON' | 'BOX' | 'UNIT'
type SellBasis = 'UNIT' | 'BOX'

interface VoucherItemDraft {
  item_name: string
  generic_name: string
  strength: string
  dosage_form: string
  category: string
  pack_mode: PackMode
  cartons: number | string
  boxes_per_carton: number | string
  units_per_box: number | string
  quantity_ordered: number | string
  cost_basis: CostBasis
  cost_input: number | string
  sell_basis: SellBasis
  sell_input: number | string
}

const EMPTY_ROW: VoucherItemDraft = {
  item_name: '',
  generic_name: '',
  strength: '500mg',
  dosage_form: 'Tablet',
  category: 'General',
  pack_mode: 'CARTON_BOX_UNIT',
  cartons: 1,
  boxes_per_carton: 10,
  units_per_box: 30,
  quantity_ordered: 300,
  cost_basis: 'CARTON',
  cost_input: 0,
  sell_basis: 'UNIT',
  sell_input: 0,
}

function computeRowMetrics(r: VoucherItemDraft) {
  const cartons = r.pack_mode === 'CARTON_BOX_UNIT' ? Math.max(1, Math.floor(Number(r.cartons) || 0)) : 0
  const boxesPerCarton =
    r.pack_mode === 'CARTON_BOX_UNIT'
      ? Math.max(1, Math.floor(Number(r.boxes_per_carton) || 0))
      : r.pack_mode === 'BOX_UNIT'
        ? Math.max(1, Math.floor(Number(r.boxes_per_carton) || 0))
        : 0
  const unitsPerBox = r.pack_mode === 'UNIT_ONLY' ? 1 : Math.max(1, Math.floor(Number(r.units_per_box) || 0))
  const totalBoxes =
    r.pack_mode === 'CARTON_BOX_UNIT'
      ? cartons * boxesPerCarton
      : r.pack_mode === 'BOX_UNIT'
        ? boxesPerCarton
        : 0
  const totalUnits =
    r.pack_mode === 'CARTON_BOX_UNIT'
      ? cartons * boxesPerCarton * unitsPerBox
      : r.pack_mode === 'BOX_UNIT'
        ? boxesPerCarton * unitsPerBox
        : Math.max(0, Math.floor(Number(r.quantity_ordered) || 0))

  const costIn = Math.max(0, Number(r.cost_input) || 0)
  const costPerUnit =
    r.cost_basis === 'CARTON' && r.pack_mode === 'CARTON_BOX_UNIT'
      ? costIn / Math.max(1, boxesPerCarton * unitsPerBox)
      : r.cost_basis === 'BOX' && r.pack_mode !== 'UNIT_ONLY'
        ? costIn / Math.max(1, unitsPerBox)
        : costIn

  const sellIn = Math.max(0, Number(r.sell_input) || 0)
  const sellPerUnit =
    r.sell_basis === 'BOX' && r.pack_mode !== 'UNIT_ONLY' ? sellIn / Math.max(1, unitsPerBox) : sellIn
  const sellPerBox = sellPerUnit * unitsPerBox
  const totalCost = costPerUnit * totalUnits
  const totalRevenue = sellPerUnit * totalUnits
  const totalProfit = totalRevenue - totalCost

  return {
    cartons,
    boxesPerCarton,
    unitsPerBox,
    totalBoxes,
    totalUnits,
    costPerUnit,
    sellPerUnit,
    sellPerBox,
    totalCost,
    totalRevenue,
    totalProfit,
  }
}

export default function AdminPharmacyBoonoPanel({ onVoucherCreated }: { onVoucherCreated?: () => void }) {
  const [vouchers, setVouchers] = useState<any[]>([])
  const [summary, setSummary] = useState<any>({})
  const [loading, setLoading] = useState(true)
  const [filterType, setFilterType] = useState<'ALL' | 'SUPPLIER_INVOICE' | 'OPENING_STOCK' | 'PENDING' | 'VARIANCE'>('ALL')
  const [search, setSearch] = useState('')

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [voucherType, setVoucherType] = useState<'SUPPLIER_INVOICE' | 'OPENING_STOCK'>('SUPPLIER_INVOICE')
  const [supplierName, setSupplierName] = useState('')
  const [invoiceNo, setInvoiceNo] = useState('')
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().split('T')[0])
  const [notes, setNotes] = useState('')
  const [invoicePhoto, setInvoicePhoto] = useState<string | null>(null)
  const [rows, setRows] = useState<VoucherItemDraft[]>([{ ...EMPTY_ROW }])
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [toast, setToast] = useState('')

  // Photo Preview Modal
  const [previewPhoto, setPreviewPhoto] = useState<{ src: string; title: string } | null>(null)

  const authHeaders = useCallback(() => {
    const token = typeof window !== 'undefined' ? getTabToken() : null
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }
  }, [])

  const loadVouchers = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/v1/pharmacy/purchases', {
        headers: authHeaders(),
        cache: 'no-store',
      })
      const data = await res.json()
      if (data?.success) {
        setVouchers(data.purchases || [])
        setSummary(data.summary || {})
      }
    } catch (e) {
      console.error('Failed to load admin boonos:', e)
    } finally {
      setLoading(false)
    }
  }, [authHeaders])

  useEffect(() => {
    loadVouchers()
  }, [loadVouchers])

  const openCreate = (type: 'SUPPLIER_INVOICE' | 'OPENING_STOCK') => {
    setVoucherType(type)
    setSupplierName(type === 'OPENING_STOCK' ? 'Opening Stock (Existing Shelf Inventory)' : '')
    setInvoiceNo('')
    setOrderDate(new Date().toISOString().split('T')[0])
    setNotes('')
    setInvoicePhoto(null)
    setRows([
      {
        ...EMPTY_ROW,
        pack_mode: type === 'OPENING_STOCK' ? 'BOX_UNIT' : 'CARTON_BOX_UNIT',
        cost_basis: type === 'OPENING_STOCK' ? 'BOX' : 'CARTON',
      },
    ])
    setFormError('')
    setShowCreateModal(true)
  }

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Sawirka boonada wuu ka weyn yahay 5MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') return
      const img = new Image()
      img.onload = () => {
        const maxW = 720
        const scale = img.width > maxW ? maxW / img.width : 1
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          setInvoicePhoto(canvas.toDataURL('image/jpeg', 0.65))
          setFormError('')
        }
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  }

  const updateRow = (idx: number, field: keyof VoucherItemDraft, val: string | number) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r
        const next = { ...r, [field]: val }
        if (field === 'pack_mode') {
          if (val === 'UNIT_ONLY') {
            next.cost_basis = 'UNIT'
            next.sell_basis = 'UNIT'
          } else if (val === 'BOX_UNIT' && next.cost_basis === 'CARTON') {
            next.cost_basis = 'BOX'
          }
        }
        return next
      })
    )
  }

  const addRow = () => setRows((prev) => [...prev, { ...EMPTY_ROW }])
  const removeRow = (idx: number) => setRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))

  const draftTotals = useMemo(() => {
    let totalUnits = 0
    let totalBoxes = 0
    let totalCost = 0
    let totalRevenue = 0
    rows.forEach((r) => {
      const m = computeRowMetrics(r)
      totalUnits += m.totalUnits
      totalBoxes += m.totalBoxes
      totalCost += m.totalCost
      totalRevenue += m.totalRevenue
    })
    return {
      totalUnits,
      totalBoxes,
      totalCost: Number(totalCost.toFixed(2)),
      totalRevenue: Number(totalRevenue.toFixed(2)),
      totalProfit: Number((totalRevenue - totalCost).toFixed(2)),
    }
  }, [rows])

  const handleSubmitVoucher = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')

    if (voucherType === 'SUPPLIER_INVOICE' && !supplierName.trim()) {
      setFormError('Fadlan geli magaca Supplier-ka (Shirkadda daawada keentay).')
      return
    }

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      const m = computeRowMetrics(r)
      if (!r.item_name.trim()) {
        setFormError(`Saf ${i + 1}: Fadlan geli magaca daawada.`)
        return
      }
      if (m.totalUnits <= 0) {
        setFormError(`Saf ${i + 1} (${r.item_name}): Tirada guud (Total Xabo) waa inay ka weynaataa 0.`)
        return
      }
      if (m.sellPerUnit <= 0) {
        setFormError(`Saf ${i + 1} (${r.item_name}): Qiimaha iibka (Approved Selling Price) waa inuu ka weynaadaa $0.`)
        return
      }
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/v1/pharmacy/purchases', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          action: 'create_voucher',
          voucher_type: voucherType,
          supplier_name: supplierName.trim(),
          invoice_no: invoiceNo.trim() || undefined,
          order_date: orderDate,
          notes: notes.trim(),
          invoice_photo: invoicePhoto,
          items: rows.map((r) => {
            const m = computeRowMetrics(r)
            return {
              item_name: r.item_name.trim(),
              generic_name: r.generic_name.trim(),
              strength: r.strength.trim() || 'Standard',
              dosage_form: r.dosage_form || 'Tablet',
              category: r.category || 'General',
              pack_mode: r.pack_mode,
              cartons: m.cartons,
              boxes_per_carton: m.boxesPerCarton,
              units_per_box: m.unitsPerBox,
              quantity_ordered: m.totalUnits,
              cost_basis: r.cost_basis,
              cost_input: Number(r.cost_input) || 0,
              sell_basis: r.sell_basis,
              sell_input: Number(r.sell_input) || 0,
              unit_price: Number(m.costPerUnit.toFixed(4)),
              selling_price: Number(m.sellPerUnit.toFixed(4)),
            }
          }),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        setFormError(data.error || data.detail || 'Waa lagu guuldareystay keydinta boonada.')
        return
      }

      setShowCreateModal(false)
      setToast(data.message || 'Boonada si guul leh ayaa loogu diray Pharmacy-ga!')
      setTimeout(() => setToast(''), 5000)
      broadcastRealtimeEvent({ type: HMS_EVENTS.PRESCRIPTION_UPDATED, data: { action: 'voucher_created' } })
      await loadVouchers()
      onVoucherCreated?.()
    } catch (err: any) {
      setFormError(err.message || 'Network error while saving voucher.')
    } finally {
      setSubmitting(false)
    }
  }

  const filteredVouchers = useMemo(() => {
    return vouchers.filter((v) => {
      if (filterType === 'SUPPLIER_INVOICE' && v.voucher_type !== 'SUPPLIER_INVOICE') return false
      if (filterType === 'OPENING_STOCK' && v.voucher_type !== 'OPENING_STOCK') return false
      if (filterType === 'PENDING' && v.status !== 'Pending' && v.status !== 'Delivered') return false
      if (filterType === 'VARIANCE' && !v.has_variance) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        return (
          (v.po_number || '').toLowerCase().includes(q) ||
          (v.invoice_no || '').toLowerCase().includes(q) ||
          (v.supplier_name || '').toLowerCase().includes(q) ||
          (v.medicine_name || '').toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [vouchers, filterType, search])

  return (
    <div className="space-y-5">
      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {toast}
          </span>
          <button type="button" onClick={() => setToast('')} className="text-emerald-600 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Action Header & Governance Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#061B3A] via-[#0B2A59] to-[#061B3A] p-5 sm:p-6 text-white shadow-xl border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F50078]/20 border border-[#F50078]/40 text-[#FF7AB8] text-[11px] font-black uppercase tracking-wider">
              <Lock className="w-3.5 h-3.5" />
              Admin Procurement &amp; Multi-Unit Price Governance
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Supplier Boono &amp; Opening Stock Control (Kartoon → Box → Xabo)
            </h2>
            <p className="text-xs sm:text-sm text-white/75 max-w-2xl">
              Maamulku wuxuu diiwaangeliyaa <strong>Boonada Daawooyinka Cusub</strong> iyo{' '}
              <strong>Opening Stock</strong> isagoo sheegaya inta <strong>Kartoon, Box, iyo Xabo</strong> ay tahay, qiimaha soo iibsiga (Sirta Admin), iyo Qiimaha Iibka ee Go&apos;an (Locked 🔒).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openCreate('SUPPLIER_INVOICE')}
              className="px-4 py-3 rounded-2xl bg-[#F50078] hover:bg-[#D9006A] text-white text-xs font-extrabold shadow-lg flex items-center gap-2 cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              <span>+ New Supplier Boono</span>
            </button>
            <button
              type="button"
              onClick={() => openCreate('OPENING_STOCK')}
              className="px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-lg flex items-center gap-2 cursor-pointer"
            >
              <PackagePlus className="w-4 h-4" />
              <span>+ Opening Stock (Hore u Yaallay)</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Audit KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Vouchers</div>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{summary.total_purchases_count || 0}</div>
          <div className="text-[11px] text-slate-500 mt-1 font-semibold">
            {summary.total_supplier_boonos || 0} Boonos • {summary.total_opening_stock || 0} Opening Stock
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Pending Pharmacy</div>
          <div className="text-2xl font-black text-amber-900 mt-1 tabular-nums">{summary.total_pending || 0}</div>
          <div className="text-[11px] text-amber-700 mt-1 font-semibold">Awaiting Batch &amp; Expiry Entry</div>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Received &amp; Stocked</div>
          <div className="text-2xl font-black text-emerald-900 mt-1 tabular-nums">{summary.total_received || 0}</div>
          <div className="text-[11px] text-emerald-700 mt-1 font-semibold">
            Cost Total: ${(Number(summary.total_spend) || 0).toFixed(2)}
          </div>
        </div>
        <div
          className={`p-4 rounded-2xl border shadow-xs ${
            (summary.total_with_variance || 0) > 0 ? 'bg-rose-50 border-rose-300' : 'bg-white border-slate-200'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            Variance / Shortage Alerts
          </div>
          <div className="text-2xl font-black text-rose-700 mt-1 tabular-nums">{summary.total_with_variance || 0}</div>
          <div className="text-[11px] text-rose-600 mt-1 font-semibold">Boono Qty vs Pharmacy Qty</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'ALL', label: 'All Vouchers' },
              { id: 'SUPPLIER_INVOICE', label: 'Supplier Boono' },
              { id: 'OPENING_STOCK', label: 'Opening Stock' },
              { id: 'PENDING', label: 'Pending Pharmacy' },
              { id: 'VARIANCE', label: 'Variance Alerts' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterType(f.id as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filterType === f.id ? 'bg-[#061B3A] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Boono #, supplier, medicine..."
              className="px-3.5 py-2 text-xs rounded-xl border border-slate-200 w-full md:w-64"
            />
            <button
              type="button"
              onClick={loadVouchers}
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              title="Refresh Vouchers"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Vouchers Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase">
                <th className="py-3 px-3">Boono / Ref</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Supplier &amp; Packaging</th>
                <th className="py-3 px-3">Qty Audit (Xabo)</th>
                <th className="py-3 px-3">Cost (Admin Only)</th>
                <th className="py-3 px-3">Locked Sell Value</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Boono Photo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400 font-semibold">
                    Loading Admin Boono &amp; Opening Stock records...
                  </td>
                </tr>
              ) : filteredVouchers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400 font-semibold">
                    No vouchers found. Click &ldquo;+ New Supplier Boono&rdquo; or &ldquo;+ Opening Stock&rdquo; above to begin.
                  </td>
                </tr>
              ) : (
                filteredVouchers.map((v) => {
                  const isOpening = v.voucher_type === 'OPENING_STOCK'
                  const firstPack = v.items?.[0]?.packaging?.pack_summary
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <div className="font-mono font-black text-slate-900">{v.invoice_no || v.po_number}</div>
                        <div className="text-[10px] text-slate-400 font-semibold">{v.order_date}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                            isOpening
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-pink-50 text-[#C80062] border border-pink-200'
                          }`}
                        >
                          {isOpening ? <Layers className="w-3 h-3" /> : <Receipt className="w-3 h-3" />}
                          {isOpening ? 'Opening Stock' : 'Supplier Boono'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{v.supplier_name}</div>
                        <div className="text-[11px] text-slate-600 max-w-xs truncate" title={v.medicine_name}>
                          {v.items?.length || 1} item(s): {v.medicine_name}
                        </div>
                        {firstPack && (
                          <div className="text-[10px] font-bold text-indigo-600 mt-0.5">{firstPack}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <div className="font-bold text-slate-900">
                          Boono: {v.requested_quantity} • Received: {v.received_quantity}
                        </div>
                        {v.has_variance ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 mt-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">
                            <AlertTriangle className="w-3 h-3" />
                            Shortage ({v.total_variance} xabo)
                          </span>
                        ) : v.status === 'Received' ? (
                          <span className="text-[10px] font-bold text-emerald-600">✓ 100% Matched</span>
                        ) : (
                          <span className="text-[10px] font-semibold text-amber-600">Awaiting Pharmacy Count</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-black text-slate-800 tabular-nums">
                        ${(Number(v.total_amount) || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <div className="font-black text-emerald-700">
                          ${(Number(v.projected_revenue) || 0).toFixed(2)}
                        </div>
                        <div className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                          <TrendingUp className="w-3 h-3 text-emerald-500" />
                          Est. Profit: ${(Number(v.projected_profit) || 0).toFixed(2)}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                            v.status === 'Received'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : v.status === 'Received with Variance'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : v.status === 'Rejected'
                                  ? 'bg-slate-100 text-slate-600 border border-slate-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {v.status === 'Pending' && <Clock className="w-3 h-3" />}
                          {v.status === 'Received' && <CheckCircle2 className="w-3 h-3" />}
                          {v.status === 'Received with Variance' && <AlertTriangle className="w-3 h-3" />}
                          {v.status}
                        </span>
                        {v.received_by && (
                          <div className="text-[10px] text-slate-400 mt-0.5">By {v.received_by}</div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {v.invoice_photo ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPhoto({
                                src: v.invoice_photo,
                                title: `Boono ${v.invoice_no || v.po_number} — ${v.supplier_name}`,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View Boono
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">No scan</span>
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

      {/* Create Voucher Modal rendered directly on document.body via Portal (100% Mobile & Desktop Safe) */}
      {showCreateModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          style={{ height: '100dvh' }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[92dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div
              className={`px-4 py-3.5 sm:px-6 sm:py-4 text-white flex items-center justify-between shrink-0 ${
                voucherType === 'OPENING_STOCK'
                  ? 'bg-gradient-to-r from-emerald-700 to-teal-700'
                  : 'bg-gradient-to-r from-[#061B3A] to-[#C80062]'
              }`}
            >
              <div className="min-w-0 pr-3">
                <div className="text-[10px] font-black uppercase tracking-widest text-white/80 truncate">
                  {voucherType === 'OPENING_STOCK'
                    ? 'INITIAL PHYSICAL STOCK COUNT (EXISTING SHELF STOCK)'
                    : 'NEW INCOMING SUPPLIER DELIVERY VOUCHER (BOONO)'}
                </div>
                <h3 className="text-base sm:text-xl font-black mt-0.5 truncate">
                  {voucherType === 'OPENING_STOCK'
                    ? 'Register Opening Stock (Daawooyinkii Horay u Yaallay)'
                    : 'Register Supplier Boono (Kartoon → Box → Xabo)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitVoucher} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar-light">
              {formError && (
                <div className="hms-shake-error p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Header Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                    {voucherType === 'OPENING_STOCK' ? 'Stock Source Label' : 'Supplier / Company Name *'}
                  </label>
                  <input
                    type="text"
                    required={voucherType === 'SUPPLIER_INVOICE'}
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder={
                      voucherType === 'OPENING_STOCK'
                        ? 'Opening Stock (Shelf Count)'
                        : 'e.g. Horn Pharma Wholesale'
                    }
                    className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                    {voucherType === 'OPENING_STOCK' ? 'Reference Code (Auto if blank)' : 'Boono / Invoice Number'}
                  </label>
                  <input
                    type="text"
                    value={invoiceNo}
                    onChange={(e) => setInvoiceNo(e.target.value)}
                    placeholder={voucherType === 'OPENING_STOCK' ? 'Auto: OPENING-YYYYMMDD' : 'e.g. INV-88421'}
                    className="w-full px-3.5 py-2.5 text-xs font-mono font-semibold rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl"
                  />
                </div>
              </div>

              {/* Optional Boono Photo Upload */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-dashed border-slate-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-[#F50078]">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-800">
                      Attach Boono / Invoice Photo (Optional)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Upload a photo/scan of the paper supplier voucher for permanent audit trail
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {invoicePhoto && (
                    <img
                      src={invoicePhoto}
                      alt="Boono preview"
                      className="w-10 h-10 rounded-lg object-cover border border-slate-300"
                    />
                  )}
                  <label className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer">
                    {invoicePhoto ? 'Change Photo' : 'Choose Image'}
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                </div>
              </div>

              {/* Multi-Row Medicines Builder with Carton -> Box -> Xabo */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#F50078]" />
                    Medicines, Packaging (Kartoon → Box → Xabo) &amp; Locked Prices
                  </div>
                  <button
                    type="button"
                    onClick={addRow}
                    className="px-3 py-1.5 rounded-xl bg-[#FFF0F7] hover:bg-pink-100 text-[#C80062] text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Medicine Row
                  </button>
                </div>

                <div className="space-y-3">
                  {rows.map((row, idx) => {
                    const m = computeRowMetrics(row)
                    return (
                      <div
                        key={idx}
                        className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200 space-y-3"
                      >
                        {/* Row Line 1: Identity & Pack Mode */}
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                          <div className="sm:col-span-4">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Medicine Name *
                            </label>
                            <input
                              type="text"
                              required
                              value={row.item_name}
                              onChange={(e) => updateRow(idx, 'item_name', e.target.value)}
                              placeholder="e.g. Amoxicillin"
                              className="w-full px-3 py-2 text-xs font-bold rounded-xl"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Strength
                            </label>
                            <input
                              type="text"
                              value={row.strength}
                              onChange={(e) => updateRow(idx, 'strength', e.target.value)}
                              placeholder="500mg"
                              className="w-full px-2.5 py-2 text-xs font-semibold rounded-xl"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Form
                            </label>
                            <select
                              value={row.dosage_form}
                              onChange={(e) => updateRow(idx, 'dosage_form', e.target.value)}
                              className="w-full px-2 py-2 text-xs font-semibold rounded-xl"
                            >
                              <option value="Tablet">Tablet</option>
                              <option value="Capsule">Capsule</option>
                              <option value="Syrup">Syrup</option>
                              <option value="Injection">Injection</option>
                              <option value="Cream">Cream</option>
                              <option value="Drops">Drops</option>
                            </select>
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-extrabold text-indigo-700 uppercase mb-1">
                              Packaging Mode
                            </label>
                            <select
                              value={row.pack_mode}
                              onChange={(e) => updateRow(idx, 'pack_mode', e.target.value as PackMode)}
                              className="w-full px-2.5 py-2 text-xs font-extrabold text-indigo-900 rounded-xl"
                            >
                              <option value="CARTON_BOX_UNIT">Kartoon → Box → Xabo</option>
                              <option value="BOX_UNIT">Box → Xabo</option>
                              <option value="UNIT_ONLY">Xabo / Bottles Kaliya</option>
                            </select>
                          </div>
                          <div className="sm:col-span-1 flex justify-end">
                            {rows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeRow(idx)}
                                className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                title="Remove row"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Row Line 2: Carton -> Box -> Xabo Quantity Breakdown */}
                        <div className="p-2.5 rounded-xl bg-white border border-slate-200/80 grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-center">
                          {row.pack_mode === 'CARTON_BOX_UNIT' && (
                            <>
                              <div className="sm:col-span-2">
                                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                  Kartoon (Cartons)
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  required
                                  value={row.cartons}
                                  onChange={(e) => updateRow(idx, 'cartons', e.target.value)}
                                  className="w-full px-2.5 py-1.5 text-xs font-black rounded-lg tabular-nums"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                  Box / Kartoon
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  required
                                  value={row.boxes_per_carton}
                                  onChange={(e) => updateRow(idx, 'boxes_per_carton', e.target.value)}
                                  className="w-full px-2.5 py-1.5 text-xs font-black rounded-lg tabular-nums"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                  Xabo / Box (Units)
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  required
                                  value={row.units_per_box}
                                  onChange={(e) => updateRow(idx, 'units_per_box', e.target.value)}
                                  className="w-full px-2.5 py-1.5 text-xs font-black rounded-lg tabular-nums"
                                />
                              </div>
                            </>
                          )}

                          {row.pack_mode === 'BOX_UNIT' && (
                            <>
                              <div className="sm:col-span-3">
                                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                  Tirada Boxes
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  required
                                  value={row.boxes_per_carton}
                                  onChange={(e) => updateRow(idx, 'boxes_per_carton', e.target.value)}
                                  className="w-full px-2.5 py-1.5 text-xs font-black rounded-lg tabular-nums"
                                />
                              </div>
                              <div className="sm:col-span-4">
                                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                  Xabo / Box (Units inside Box)
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  required
                                  value={row.units_per_box}
                                  onChange={(e) => updateRow(idx, 'units_per_box', e.target.value)}
                                  className="w-full px-2.5 py-1.5 text-xs font-black rounded-lg tabular-nums"
                                />
                              </div>
                            </>
                          )}

                          {row.pack_mode === 'UNIT_ONLY' && (
                            <div className="sm:col-span-7">
                              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                Total Xabo / Bottles / Vials *
                              </label>
                              <input
                                type="number"
                                min={1}
                                required
                                value={row.quantity_ordered}
                                onChange={(e) => updateRow(idx, 'quantity_ordered', e.target.value)}
                                className="w-full px-3 py-1.5 text-xs font-black rounded-lg tabular-nums"
                              />
                            </div>
                          )}

                          <div className="col-span-2 sm:col-span-5">
                            <div className="px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-900 text-[11px] font-extrabold flex items-center justify-between gap-2 tabular-nums">
                              <span className="inline-flex items-center gap-1.5">
                                <Box className="w-3.5 h-3.5 text-indigo-600" />
                                {row.pack_mode === 'UNIT_ONLY' ? 'Total Units' : `${m.totalBoxes} Box`}
                              </span>
                              <span className="text-xs font-black text-[#C80062]">= {m.totalUnits} Xabo</span>
                            </div>
                          </div>
                        </div>

                        {/* Row Line 3: Cost Basis (Secret) & Locked Selling Price */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* Cost Price Block */}
                          <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-extrabold text-amber-800 uppercase">
                              <span>Cost Price (Admin Secret)</span>
                              <span className="tabular-nums">
                                Cost/Xabo: ${m.costPerUnit.toFixed(2)} • Total: ${m.totalCost.toFixed(2)}
                              </span>
                            </div>
                            <div className="grid grid-cols-5 gap-2">
                              <select
                                value={row.cost_basis}
                                onChange={(e) => updateRow(idx, 'cost_basis', e.target.value as CostBasis)}
                                className="col-span-2 px-2 py-1.5 text-xs font-bold rounded-lg bg-white"
                              >
                                {row.pack_mode === 'CARTON_BOX_UNIT' && <option value="CARTON">Per Kartoon</option>}
                                {row.pack_mode !== 'UNIT_ONLY' && <option value="BOX">Per Box</option>}
                                <option value="UNIT">Per Xabo</option>
                              </select>
                              <input
                                type="number"
                                step="0.01"
                                min={0}
                                value={row.cost_input}
                                onChange={(e) => updateRow(idx, 'cost_input', e.target.value)}
                                placeholder="$0.00"
                                className="col-span-3 px-2.5 py-1.5 text-xs font-black rounded-lg tabular-nums bg-white"
                              />
                            </div>
                          </div>

                          {/* Locked Selling Price Block */}
                          <div className="p-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-extrabold text-emerald-800 uppercase">
                              <span className="inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                Approved Sell Price *
                              </span>
                              <span className="tabular-nums">
                                Xabo: ${m.sellPerUnit.toFixed(2)}
                                {row.pack_mode !== 'UNIT_ONLY' ? ` • Box: $${m.sellPerBox.toFixed(2)}` : ''}
                              </span>
                            </div>
                            <div className="grid grid-cols-5 gap-2">
                              <select
                                value={row.sell_basis}
                                onChange={(e) => updateRow(idx, 'sell_basis', e.target.value as SellBasis)}
                                className="col-span-2 px-2 py-1.5 text-xs font-bold rounded-lg bg-white"
                              >
                                <option value="UNIT">Per Xabo</option>
                                {row.pack_mode !== 'UNIT_ONLY' && <option value="BOX">Per Box</option>}
                              </select>
                              <input
                                type="number"
                                step="0.01"
                                min={0.01}
                                required
                                value={row.sell_input}
                                onChange={(e) => updateRow(idx, 'sell_input', e.target.value)}
                                placeholder="$0.00"
                                className="col-span-3 px-2.5 py-1.5 text-xs font-black text-emerald-900 rounded-lg tabular-nums bg-white"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Financial Summary Bar */}
              <div className="p-4 rounded-2xl bg-[#061B3A] text-white grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div>
                  <div className="text-[10px] uppercase text-white/60 font-bold">Total Stock</div>
                  <div className="text-lg font-black">
                    {draftTotals.totalUnits} <span className="text-xs font-bold text-white/70">Xabo</span>
                  </div>
                  {draftTotals.totalBoxes > 0 && (
                    <div className="text-[10px] text-emerald-300 font-bold">{draftTotals.totalBoxes} Total Boxes</div>
                  )}
                </div>
                <div>
                  <div className="text-[10px] uppercase text-white/60 font-bold">Total Cost (Admin)</div>
                  <div className="text-lg font-black text-amber-300">${draftTotals.totalCost.toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-white/60 font-bold">Approved Sell Value</div>
                  <div className="text-lg font-black text-emerald-300">${draftTotals.totalRevenue.toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-white/60 font-bold">Est. Gross Profit</div>
                  <div className="text-lg font-black text-[#FF7AB8]">${draftTotals.totalProfit.toFixed(2)}</div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                  Admin Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Verified cartons & boxes at main store before handover to pharmacy"
                  className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl"
                />
              </div>
              </div>

              {/* Sticky Responsive Action Footer */}
              <div className="px-4 py-3 sm:px-6 sm:py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-6 py-2.5 rounded-xl text-white text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-50 ${
                    voucherType === 'OPENING_STOCK'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-[#F50078] hover:bg-[#D9006A]'
                  }`}
                >
                  {submitting
                    ? 'Saving & Sending to Pharmacy...'
                    : voucherType === 'OPENING_STOCK'
                      ? 'Save Opening Stock & Send to Pharmacy'
                      : 'Save Supplier Boono & Send to Pharmacy'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Boono Photo Preview Modal via Portal */}
      {previewPhoto && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          style={{ height: '100dvh' }}
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-slate-900">{previewPhoto.title}</h4>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewPhoto.src}
              alt={previewPhoto.title}
              className="w-full max-h-[70vh] object-contain rounded-2xl border border-slate-200 bg-slate-50"
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
