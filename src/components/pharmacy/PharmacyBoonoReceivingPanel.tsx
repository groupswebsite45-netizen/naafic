'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { getTabToken } from '@/lib/tabAuthStorage'
import { broadcastRealtimeEvent, HMS_EVENTS } from '@/lib/realtimeSync'
import {
  PackageCheck,
  Lock,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  X,
  RefreshCw,
  Receipt,
  Layers,
  XCircle,
} from 'lucide-react'

interface ReceiveRowState {
  item_id: string
  item_name: string
  strength: string
  dosage_form: string
  quantity_ordered: number
  selling_price: number
  selling_price_per_box: number
  units_per_box: number
  pack_summary: string
  quantity_received: number | string
  batch_number: string
  expiry_date: string
}

function getDefaultFutureDate() {
  const d = new Date()
  d.setFullYear(d.getFullYear() + 1)
  return d.toISOString().split('T')[0]
}

export default function PharmacyBoonoReceivingPanel({ onStockUpdated }: { onStockUpdated?: () => void }) {
  const [vouchers, setVouchers] = useState<any[]>([])
  const [summary, setSummary] = useState<any>({})
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'RECEIVED' | 'OPENING_STOCK'>('ALL')
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState('')

  // Receive Modal State
  const [activeVoucher, setActiveVoucher] = useState<any>(null)
  const [receiveRows, setReceiveRows] = useState<ReceiveRowState[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [modalError, setModalError] = useState('')

  // Reject Modal State
  const [rejectVoucher, setRejectVoucher] = useState<any>(null)
  const [rejectReason, setRejectReason] = useState('')

  // Photo Preview State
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
      console.error('Failed to load pharmacy boonos:', e)
    } finally {
      setLoading(false)
    }
  }, [authHeaders])

  useEffect(() => {
    loadVouchers()
  }, [loadVouchers])

  const openReceiveModal = (voucher: any) => {
    const defaultExp = getDefaultFutureDate()
    const mapped: ReceiveRowState[] = (voucher.items || []).map((it: any, i: number) => ({
      item_id: String(it.id),
      item_name: it.item_name,
      strength: it.strength || 'Standard',
      dosage_form: it.dosage_form || 'Tablet',
      quantity_ordered: Number(it.quantity_ordered) || 0,
      selling_price: Number(it.selling_price) || 0,
      selling_price_per_box: Number(it.selling_price_per_box || it.packaging?.selling_price_per_box || it.selling_price || 0),
      units_per_box: Number(it.packaging?.units_per_box || 1),
      pack_summary: it.packaging?.pack_summary || `${Number(it.quantity_ordered) || 0} Xabo`,
      quantity_received: Number(it.quantity_ordered) || 0,
      batch_number: it.batch_number && !String(it.batch_number).includes('Pending')
        ? it.batch_number
        : `BAT-${new Date().getFullYear()}-${String(100 + i * 17).slice(-3)}`,
      expiry_date: it.expiry_date && /^\d{4}-\d{2}-\d{2}$/.test(it.expiry_date) ? it.expiry_date : defaultExp,
    }))
    setReceiveRows(mapped)
    setModalError('')
    setActiveVoucher(voucher)
  }

  const updateReceiveRow = (idx: number, field: keyof ReceiveRowState, val: string | number) => {
    setReceiveRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r)))
  }

  const handleConfirmReceive = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeVoucher) return
    setModalError('')

    for (const r of receiveRows) {
      const rec = Math.floor(Number(r.quantity_received) || 0)
      if (rec < 0) {
        setModalError(`${r.item_name}: Tirada la guddoomay kama yaraan karto 0.`)
        return
      }
      if (rec > r.quantity_ordered) {
        setModalError(
          `${r.item_name}: Ma xarayn kartid ${rec} — Boonada Maamulka waxay oggoshahay ugu badnaan ${r.quantity_ordered}.`
        )
        return
      }
      if (rec > 0) {
        if (!r.batch_number.trim()) {
          setModalError(`${r.item_name}: Fadlan geli Batch Number-ka.`)
          return
        }
        if (!r.expiry_date.trim()) {
          setModalError(`${r.item_name}: Fadlan geli Expiry Date-ka.`)
          return
        }
      }
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/v1/pharmacy/purchases', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          action: 'approve_receive',
          po_id: activeVoucher.id,
          items: receiveRows.map((r) => ({
            item_id: r.item_id,
            item_name: r.item_name,
            quantity_received: Math.floor(Number(r.quantity_received) || 0),
            batch_number: r.batch_number.trim(),
            expiry_date: r.expiry_date.trim(),
          })),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        setModalError(data.error || data.detail || 'Waa lagu guuldareystay xaraynta daawada.')
        return
      }

      setActiveVoucher(null)
      setToast(data.message || 'Daawada si guul leh ayaa loogu xareeyay Pharmacy-ga!')
      setTimeout(() => setToast(''), 5000)
      broadcastRealtimeEvent({ type: HMS_EVENTS.PRESCRIPTION_UPDATED, data: { action: 'voucher_received' } })
      await loadVouchers()
      onStockUpdated?.()
    } catch (err: any) {
      setModalError(err.message || 'Network error while receiving voucher.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rejectVoucher || !rejectReason.trim()) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/v1/pharmacy/purchases', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          action: 'reject',
          po_id: rejectVoucher.id,
          reason: rejectReason.trim(),
        }),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setRejectVoucher(null)
        setRejectReason('')
        setToast(data.message || 'Boonada waa la diiday, Admin-ka waa la ogeysiiyay.')
        setTimeout(() => setToast(''), 4000)
        await loadVouchers()
      }
    } finally {
      setSubmitting(false)
    }
  }

  const filtered = useMemo(() => {
    return vouchers.filter((v) => {
      if (filter === 'PENDING' && v.status !== 'Pending' && v.status !== 'Delivered') return false
      if (
        filter === 'RECEIVED' &&
        v.status !== 'Received' &&
        v.status !== 'Received with Variance' &&
        v.status !== 'Completed'
      ) {
        return false
      }
      if (filter === 'OPENING_STOCK' && v.voucher_type !== 'OPENING_STOCK') return false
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
  }, [vouchers, filter, search])

  return (
    <div className="space-y-4">
      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {toast}
          </span>
          <button type="button" onClick={() => setToast('')} className="text-emerald-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Governance Notice Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-[#061B3A] to-[#0D2E61] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F50078]/25 border border-[#F50078]/40 text-[#FF8BC2] text-[10px] font-black uppercase tracking-wider">
            <Lock className="w-3 h-3" />
            Admin-Controlled Boono &amp; Opening Stock Receiving
          </div>
          <h3 className="text-base sm:text-lg font-black">
            Xaraynta Daawooyinka (Supplier Boono &amp; Opening Stock)
          </h3>
          <p className="text-xs text-white/75 max-w-2xl">
            Halkan ka guddoom boonada uu Maamulku soo diray adigoo gelinaya <strong>Batch No</strong>,{' '}
            <strong>Expiry Date</strong>, iyo <strong>Tirada dhabta ah</strong>. Qiimaha iibka (Selling Price) wuu xiran yahay (Locked by Admin 🔒).
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0 tabular-nums">
          <div className="px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/30 text-center">
            <div className="text-lg font-black text-amber-300">{summary.total_pending || 0}</div>
            <div className="text-[10px] font-bold uppercase text-white/75">Pending</div>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-center">
            <div className="text-lg font-black text-emerald-300">{summary.total_received || 0}</div>
            <div className="text-[10px] font-bold uppercase text-white/75">Received</div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'ALL', label: `All Vouchers (${vouchers.length})` },
              { id: 'PENDING', label: `Pending Receiving (${summary.total_pending || 0})` },
              { id: 'RECEIVED', label: `Stocked (${summary.total_received || 0})` },
              { id: 'OPENING_STOCK', label: `Opening Stock (${summary.total_opening_stock || 0})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id as any)}
                className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                  filter === f.id ? 'bg-[#061B3A] text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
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
              placeholder="Search Boono #, medicine..."
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 w-full md:w-56"
            />
            <button
              type="button"
              onClick={loadVouchers}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Vouchers Table (NO Cost Price shown to Pharmacist!) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200 text-[10.5px] font-extrabold text-slate-600 uppercase">
                <th className="py-3 px-3">Boono / Ref</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Supplier &amp; Medicines</th>
                <th className="py-3 px-3">Authorized Qty</th>
                <th className="py-3 px-3">Approved Selling Price 🔒</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 font-semibold">
                    Loading Admin Boono &amp; Opening Stock queue...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 font-semibold">
                    No vouchers waiting. Once Admin registers a Supplier Boono or Opening Stock, it appears here immediately.
                  </td>
                </tr>
              ) : (
                filtered.map((v) => {
                  const isPending = v.status === 'Pending' || v.status === 'Delivered'
                  const isOpening = v.voucher_type === 'OPENING_STOCK'
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <div className="font-mono font-black text-slate-900">{v.invoice_no || v.po_number}</div>
                        <div className="text-[10px] text-slate-400">{v.order_date}</div>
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
                        <div className="text-[11px] text-slate-500 max-w-xs truncate" title={v.medicine_name}>
                          {v.items?.length || 1} item(s): {v.medicine_name}
                        </div>
                        {v.items?.[0]?.packaging?.pack_summary && (
                          <div className="text-[10px] font-bold text-indigo-600 mt-0.5">
                            {v.items[0].packaging.pack_summary}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 tabular-nums font-bold text-slate-800">
                        <div>Authorized: {v.requested_quantity}</div>
                        {!isPending && (
                          <div className="text-[10px] text-emerald-700">Stocked: {v.received_quantity}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-black">
                          <Lock className="w-3 h-3 text-emerald-600" />
                          ${(Number(v.selling_price) || 0).toFixed(2)}
                        </span>
                        {(v.items?.length || 0) > 1 && (
                          <div className="text-[10px] text-slate-400 mt-0.5">Per-item locked in modal</div>
                        )}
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
                          {isPending && <Clock className="w-3 h-3" />}
                          {v.status === 'Received' && <CheckCircle2 className="w-3 h-3" />}
                          {v.status === 'Received with Variance' && <AlertTriangle className="w-3 h-3" />}
                          {v.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {v.invoice_photo && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewPhoto({
                                  src: v.invoice_photo,
                                  title: `Boono ${v.invoice_no || v.po_number}`,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Boono
                            </button>
                          )}
                          {isPending ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openReceiveModal(v)}
                                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[11px] inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                              >
                                <PackageCheck className="w-3.5 h-3.5" />
                                Receive &amp; Stock-In
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectVoucher(v)
                                  setRejectReason('')
                                }}
                                className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                title="Reject Voucher"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] font-bold text-slate-400">Completed</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Receive & Stock-In Modal via Portal (100% Mobile & Desktop Safe) */}
      {activeVoucher && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          style={{ height: '100dvh' }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[92dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-gradient-to-r from-[#061B3A] to-emerald-700 text-white flex items-center justify-between shrink-0">
              <div className="min-w-0 pr-3">
                <div className="text-[10px] font-black uppercase tracking-widest text-emerald-200 truncate">
                  PHARMACY STOCK-IN RECEIVING • SELLING PRICES LOCKED BY ADMIN 🔒
                </div>
                <h3 className="text-base sm:text-lg font-black mt-0.5 truncate">
                  Receive {activeVoucher.invoice_no || activeVoucher.po_number} — {activeVoucher.supplier_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveVoucher(null)}
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmReceive} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar-light">
              {modalError && (
                <div className="hms-shake-error p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="space-y-3">
                {receiveRows.map((row, idx) => {
                  const recNum = Math.floor(Number(row.quantity_received) || 0)
                  const diff = recNum - row.quantity_ordered
                  return (
                    <div
                      key={row.item_id}
                      className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-black text-slate-900">
                            {row.item_name}{' '}
                            <span className="text-xs font-semibold text-slate-500">
                              ({row.strength} • {row.dosage_form})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-semibold">
                            Boono Packaging: <strong className="text-indigo-700">{row.pack_summary}</strong>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black tabular-nums">
                            <Lock className="w-3.5 h-3.5 text-emerald-600" />
                            Xabo: ${row.selling_price.toFixed(2)}
                          </div>
                          {row.units_per_box > 1 && (
                            <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-black tabular-nums">
                              Box ({row.units_per_box}): ${row.selling_price_per_box.toFixed(2)}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[10px] font-extrabold text-slate-600 uppercase mb-1">
                            Received Xabo (Max {row.quantity_ordered}) *
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={row.quantity_ordered}
                            required
                            value={row.quantity_received}
                            onChange={(e) => updateReceiveRow(idx, 'quantity_received', e.target.value)}
                            className="w-full px-3 py-2 text-xs font-black rounded-xl tabular-nums"
                          />
                          {row.units_per_box > 1 && recNum > 0 && (
                            <div className="text-[10px] font-bold text-indigo-600 mt-1 tabular-nums">
                              = {Math.floor(recNum / row.units_per_box)} Box
                              {recNum % row.units_per_box > 0 ? ` + ${recNum % row.units_per_box} Xabo` : ''}
                            </div>
                          )}
                        </div>
                        <div>
                          <label className="block text-[10px] font-extrabold text-slate-600 uppercase mb-1">
                            Batch Number *
                          </label>
                          <input
                            type="text"
                            required={recNum > 0}
                            value={row.batch_number}
                            onChange={(e) => updateReceiveRow(idx, 'batch_number', e.target.value)}
                            placeholder="e.g. BAT-2026-01"
                            className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-extrabold text-slate-600 uppercase mb-1">
                            Expiry Date (Future) *
                          </label>
                          <input
                            type="date"
                            required={recNum > 0}
                            value={row.expiry_date}
                            onChange={(e) => updateReceiveRow(idx, 'expiry_date', e.target.value)}
                            className="w-full px-3 py-2 text-xs font-bold rounded-xl"
                          />
                        </div>
                      </div>

                      {diff < 0 && (
                        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>
                            Shortage Detected ({diff} units): Admin will automatically receive a Stock Variance Audit Alert.
                          </span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              </div>

              <div className="px-4 py-3 sm:px-6 sm:py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveVoucher(null)}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <PackageCheck className="w-4 h-4" />
                  <span>{submitting ? 'Stocking Into Pharmacy...' : 'Confirm & Stock Into Pharmacy'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Reject Modal via Portal */}
      {rejectVoucher && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          style={{ height: '100dvh' }}
        >
          <form
            onSubmit={handleReject}
            className="bg-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-slate-200"
          >
            <h4 className="text-base font-black text-slate-900">
              Reject Voucher {rejectVoucher.invoice_no || rejectVoucher.po_number}
            </h4>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why this shipment/voucher is being rejected (e.g. damaged packaging, wrong medicine)..."
              className="w-full p-3 text-xs rounded-xl"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectVoucher(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Boono Photo Preview via Portal */}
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
