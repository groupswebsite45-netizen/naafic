'use client'

import React, { useState, useEffect } from 'react'
import {
  Pill,
  Package,
  Layers,
  History,
  Truck,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  X,
  Plus,
  Building2,
  Calendar,
  Clock,
  ShieldCheck,
  Barcode
} from 'lucide-react'
import pharmacyService from '@/services/pharmacyService'

interface MedicineDetailsModalProps {
  medicineId: number | null
  onClose: () => void
  onReceiveStockClick: (medicine: any) => void
}

export default function MedicineDetailsModal({
  medicineId,
  onClose,
  onReceiveStockClick
}: MedicineDetailsModalProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'batches' | 'transactions' | 'suppliers'>('overview')
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<any>(null)

  const todayStr = new Date().toISOString().split('T')[0]

  useEffect(() => {
    if (!medicineId) return
    const fetchDetails = async () => {
      setLoading(true)
      try {
        const res = await pharmacyService.getMedicineDetails(medicineId)
        setData(res)
      } catch (err: any) {
        console.error('Failed to load medicine details:', err)
      } finally {
        setLoading(false)
      }
    }
    fetchDetails()
  }, [medicineId])

  if (!medicineId) return null

  const getExpiryDaysDiff = (expiryDate: string) => {
    const exp = new Date(expiryDate).getTime()
    const now = new Date().getTime()
    return Math.ceil((exp - now) / (1000 * 60 * 60 * 24))
  }

  const formatBatchEntryDate = (batch: any) => {
    const raw = batch.received_date || batch.purchase_date || batch.created_at
    if (!raw) return '—'
    if (typeof raw === 'string') {
      return raw.includes('T') ? raw.split('T')[0] : raw
    }
    if (raw instanceof Date) {
      return raw.toISOString().split('T')[0]
    }
    try {
      return new Date(raw).toISOString().split('T')[0]
    } catch (_) {
      return String(raw)
    }
  }

  const tabsConfig = [
    { id: 'overview', label: 'Overview & Bio', icon: Layers, count: null },
    { id: 'batches', label: 'Stock Batches', icon: Package, count: data?.batches?.length || 0 },
    { id: 'transactions', label: 'Inventory History', icon: History, count: data?.transactions?.length || 0 },
    { id: 'suppliers', label: 'Suppliers & Vendor', icon: Truck, count: null }
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto font-poppins">
      <div className="bg-white rounded-3xl w-[98vw] max-w-6xl xl:max-w-7xl 2xl:max-w-[1450px] max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden text-slate-800 my-auto animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Top Header (Evenly Distributed) */}
        <div className="p-4 sm:p-5 lg:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-700/60 shrink-0">
          
          {/* Left: Medicine Identity */}
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0091EA] via-sky-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20 shrink-0 border border-white/10">
              <Pill className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-white truncate">
                  {data?.name || 'Medicine Master'}
                </h2>
                <span className="font-mono px-2.5 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-400/30 text-[11px] font-bold shadow-inner">
                  {data?.medicine_id || `MED-${medicineId}`}
                </span>
                {data?.category && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/25 text-indigo-200 border border-indigo-400/40 inline-flex items-center gap-1 shadow-sm">
                    <ShieldCheck className="w-3 h-3 text-indigo-300" />
                    <span>{data.category}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-1 font-medium flex items-center gap-2 flex-wrap">
                <span>{data?.strength || 'Standard Strength'}</span>
                <span className="opacity-50">•</span>
                <span className="text-slate-300">{data?.dosage_form || 'Dosage Form'}</span>
                {data?.generic_name && (
                  <>
                    <span className="opacity-50">•</span>
                    <span className="text-sky-300 font-semibold italic">{data.generic_name}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Center: Glassmorphic Metric Cards Distributed Evenly */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 flex-wrap md:flex-nowrap justify-start md:justify-center flex-1 max-w-2xl px-1 sm:px-4">
            {/* Total Stock */}
            <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/10 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[125px]">
              <div className="w-7 h-7 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center shrink-0">
                <Package className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <div>
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block leading-none">Available Stock</span>
                <span className="text-xs font-black text-white mt-1 block">
                  {data?.valid_stock ?? data?.total_stock ?? 0} {data?.dosage_form || 'Units'}
                </span>
              </div>
            </div>

            {/* Selling Price */}
            <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/10 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[125px]">
              <div className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div>
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block leading-none">Unit Price</span>
                <span className="text-xs font-mono font-black text-emerald-300 mt-1 block">
                  ${Number(data?.selling_price || 0).toFixed(2)}
                </span>
              </div>
            </div>

            {/* Reorder Threshold */}
            <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/10 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[125px]">
              <div className="w-7 h-7 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div>
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block leading-none">Safety Threshold</span>
                <span className="text-xs font-bold text-amber-200 mt-1 block">
                  {data?.min_threshold || 10} min
                </span>
              </div>
            </div>
          </div>

          {/* Right: Actions & Close */}
          <div className="flex items-center gap-2.5 shrink-0 self-end md:self-center">
            <button
              onClick={() => {
                if (data) onReceiveStockClick(data)
              }}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0091EA] to-sky-600 hover:opacity-95 text-white text-xs font-black shadow-md shadow-sky-500/20 flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Receive Stock</span>
            </button>
            <button
              onClick={onClose}
              className="w-10 h-10 rounded-2xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 border border-white/10 hover:scale-105 active:scale-95 shadow-sm"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="bg-slate-100/90 border-b border-slate-200 px-3 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0 scrollbar-thin">
          {tabsConfig.map(tab => {
            const TabIcon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-white text-sky-700 shadow-sm border border-slate-200/90 font-black'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
                }`}
              >
                <TabIcon className={`w-4 h-4 ${isActive ? 'text-sky-600' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                      isActive ? 'bg-sky-100 text-sky-800' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 md:p-8 overflow-y-auto flex-1 bg-[#F8FAFC]">
          {loading ? (
            <div className="py-20 text-center text-slate-400 font-bold flex flex-col items-center justify-center gap-3">
              <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin"></div>
              <div className="text-sm text-slate-600">Retrieving medicine records & stock batches...</div>
            </div>
          ) : !data ? (
            <div className="py-16 text-center text-rose-500 font-bold text-xs bg-white rounded-3xl border border-rose-200 p-8">
              Failed to load medicine details.
            </div>
          ) : (
            <div className="space-y-6">
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  {/* KPI Quick Badges */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-sm space-y-1">
                      <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">TOTAL STOCK</span>
                      <span className="text-2xl font-black text-slate-900 block">{data.total_stock}</span>
                      <span className="text-[11px] text-slate-500 font-semibold">{data.dosage_form} units</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-emerald-200/80 shadow-sm space-y-1">
                      <span className="text-[10px] font-extrabold text-emerald-800 uppercase tracking-wider block">VALID AVAILABLE</span>
                      <span className="text-2xl font-black text-emerald-600 block">{data.valid_stock}</span>
                      <span className="text-[11px] text-emerald-700 font-semibold">Non-expired stock</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-sm space-y-1">
                      <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">MIN THRESHOLD</span>
                      <span className="text-2xl font-black text-slate-900 block">{data.min_threshold}</span>
                      <span className="text-[11px] text-slate-500 font-semibold">Safety reorder level</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-sm space-y-1">
                      <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">STATUS</span>
                      <div className="pt-1">
                        <span className={`px-3 py-1 rounded-full text-xs font-black inline-block ${
                          data.status === 'In Stock'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : data.status === 'Low Stock'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}>
                          {data.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Formulary Details Grid */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">MEDICINE NAME</span>
                      <span className="font-extrabold text-slate-900 text-sm mt-0.5 block">{data.name}</span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">GENERIC NAME</span>
                      <span className="font-bold text-slate-800 text-sm mt-0.5 block">{data.generic_name || '—'}</span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">BRAND NAME</span>
                      <span className="font-semibold text-slate-700 mt-0.5 block">{data.brand || 'Standard Formulary'}</span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">STRENGTH & DOSAGE FORM</span>
                      <span className="font-semibold text-slate-700 mt-0.5 block">{data.strength || 'N/A'} • {data.dosage_form}</span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">CATEGORY / CLASS</span>
                      <span className="font-semibold text-slate-700 mt-0.5 block">{data.category}</span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">BARCODE</span>
                      <span className="font-mono text-slate-700 mt-0.5 block">{data.barcode || 'N/A'}</span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">DEFAULT SUPPLIER</span>
                      <span className="font-semibold text-slate-700 mt-0.5 block">{data.supplier || 'Standard Supply Vendor'}</span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">PURCHASE & SELLING PRICING</span>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="px-2.5 py-0.5 bg-amber-50 text-amber-900 border border-amber-200 rounded-lg font-bold">
                          Cost: ${Number(data.purchase_price || 0).toFixed(2)}
                        </span>
                        <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg font-bold">
                          Selling: ${Number(data.selling_price || 0).toFixed(2)}
                        </span>
                        {data.purchase_price > 0 && (
                          <span className="px-2.5 py-0.5 bg-sky-50 text-[#0091EA] border border-sky-200 rounded-lg font-extrabold text-[10px]">
                            +{Math.round(((data.selling_price - data.purchase_price) / data.purchase_price) * 100)}% Margin
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: STOCK BATCHES */}
              {activeTab === 'batches' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                        FEFO Prioritized Batches
                      </h4>
                      <p className="text-[11px] text-slate-500">Earliest expiration batches are automatically dispatched first.</p>
                    </div>
                    <button
                      onClick={() => onReceiveStockClick(data)}
                      className="px-3.5 py-2 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white text-xs font-black shadow-sm flex items-center gap-1.5 cursor-pointer transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Batch</span>
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-3xl overflow-hidden shadow-sm bg-white">
                    <table className="w-full text-left text-xs text-slate-700 border-collapse">
                      <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                        <tr>
                          <th className="py-3.5 px-4 whitespace-nowrap">Batch Number</th>
                          <th className="py-3.5 px-4 whitespace-nowrap">Remaining Qty</th>
                          <th className="py-3.5 px-4 whitespace-nowrap">Initial Qty</th>
                          <th className="py-3.5 px-4 whitespace-nowrap">Purchase Cost</th>
                          <th className="py-3.5 px-4 whitespace-nowrap">Selling Price</th>
                          <th className="py-3.5 px-4 whitespace-nowrap">Entry Date</th>
                          <th className="py-3.5 px-4 whitespace-nowrap">Expiry Date</th>
                          <th className="py-3.5 px-4 whitespace-nowrap">Days Left</th>
                          <th className="py-3.5 px-4 whitespace-nowrap">Supplier</th>
                          <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {(!data.batches || data.batches.length === 0) ? (
                          <tr>
                            <td colSpan={10} className="py-12 text-center text-slate-400 font-bold">
                              No stock batches recorded yet.
                            </td>
                          </tr>
                        ) : (
                          data.batches.map((b: any) => {
                            const daysLeft = getExpiryDaysDiff(b.expiry_date)
                            const isExpired = b.expiry_date < todayStr
                            const isExpiringSoon = daysLeft > 0 && daysLeft <= 30

                            return (
                              <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                                <td className="py-3.5 px-4 font-mono font-bold text-[#0091EA] whitespace-nowrap">
                                  {b.batch_number}
                                </td>
                                <td className="py-3.5 px-4 font-black text-slate-900">
                                  {b.quantity}
                                </td>
                                <td className="py-3.5 px-4 text-slate-500 font-semibold">
                                  {b.initial_quantity}
                                </td>
                                <td className="py-3.5 px-4 font-semibold text-amber-800 font-mono">
                                  ${Number(b.purchase_price || data.purchase_price || 0).toFixed(2)}
                                </td>
                                <td className="py-3.5 px-4 font-black text-emerald-700 font-mono">
                                  ${Number(b.selling_price || data.selling_price || 0).toFixed(2)}
                                </td>
                                <td className="py-3.5 px-4 font-bold text-slate-700 whitespace-nowrap font-mono">
                                  {formatBatchEntryDate(b)}
                                </td>
                                <td className="py-3.5 px-4 font-bold text-slate-800 whitespace-nowrap font-mono">
                                  {b.expiry_date}
                                </td>
                                <td className="py-3.5 px-4 font-semibold whitespace-nowrap">
                                  {isExpired ? (
                                    <span className="text-rose-600 font-black">Expired</span>
                                  ) : isExpiringSoon ? (
                                    <span className="text-amber-600 font-bold">{daysLeft} days</span>
                                  ) : (
                                    <span className="text-slate-600">{daysLeft} days</span>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                                  {b.supplier || 'Direct'}
                                </td>
                                <td className="py-3.5 px-4 whitespace-nowrap">
                                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                                    isExpired
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                      : isExpiringSoon
                                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                      : b.quantity <= 0
                                      ? 'bg-slate-100 text-slate-600'
                                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  }`}>
                                    {isExpired ? 'Expired' : isExpiringSoon ? 'Expiring Soon' : b.quantity <= 0 ? 'Depleted' : 'Active'}
                                  </span>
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

              {/* TAB 3: INVENTORY TRANSACTIONS */}
              {activeTab === 'transactions' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Immutable Stock Movement Audit Trail
                    </h4>
                    <p className="text-[11px] text-slate-500">Chronological history of all stock-ins, dispensing, and adjustments.</p>
                  </div>

                  <div className="border border-slate-200 rounded-3xl overflow-hidden shadow-sm bg-white">
                    <table className="w-full text-left text-xs text-slate-700 border-collapse">
                      <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] border-b border-slate-200">
                        <tr>
                          <th className="py-3.5 px-4">Txn ID</th>
                          <th className="py-3.5 px-4">Type</th>
                          <th className="py-3.5 px-4">Batch</th>
                          <th className="py-3.5 px-4">Quantity</th>
                          <th className="py-3.5 px-4">Stock Movement</th>
                          <th className="py-3.5 px-4">Staff</th>
                          <th className="py-3.5 px-4">Timestamp</th>
                          <th className="py-3.5 px-4">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {(!data.transactions || data.transactions.length === 0) ? (
                          <tr>
                            <td colSpan={8} className="py-12 text-center text-slate-400 font-bold">
                              No inventory movements recorded yet.
                            </td>
                          </tr>
                        ) : (
                          data.transactions.map((t: any) => (
                            <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3.5 px-4 font-mono font-bold text-[#0091EA]">
                                {t.transaction_id}
                              </td>
                              <td className="py-3.5 px-4">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase font-mono ${
                                  t.transaction_type === 'STOCK_IN' || t.transaction_type === 'RECEIPT'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : t.transaction_type === 'DISPENSE'
                                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                    : 'bg-slate-100 text-slate-700'
                                }`}>
                                  {t.transaction_type}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 font-mono font-semibold text-slate-700">
                                {t.batch_number || 'N/A'}
                              </td>
                              <td className="py-3.5 px-4 font-black">
                                <span className={t.transaction_type === 'DISPENSE' ? 'text-rose-600' : 'text-emerald-700'}>
                                  {t.transaction_type === 'DISPENSE' ? `-${t.quantity}` : `+${t.quantity}`}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-slate-600">
                                {t.previous_stock} → <span className="font-bold text-slate-900">{t.remaining_stock}</span>
                              </td>
                              <td className="py-3.5 px-4 text-slate-700 font-semibold">
                                {t.user_name}
                              </td>
                              <td className="py-3.5 px-4 text-slate-400 text-[10px] font-mono">
                                {new Date(t.created_at).toLocaleString()}
                              </td>
                              <td className="py-3.5 px-4 text-slate-500 text-[11px] max-w-[200px] truncate" title={t.notes}>
                                {t.notes || '—'}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 4: SUPPLIERS */}
              {activeTab === 'suppliers' && (
                <div className="space-y-4">
                  <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm text-xs space-y-2">
                    <span className="text-[10px] font-black text-sky-600 uppercase tracking-wider block">
                      PROCUREMENT & VENDOR INFORMATION
                    </span>
                    <p className="text-slate-700 leading-relaxed font-medium">
                      Primary supplier recorded for <strong>{data.name}</strong>: <span className="font-black text-slate-900">{data.supplier || 'Standard Supply Vendor'}</span>.
                      Stock batches can be procured from any verified vendor while preserving this single Medicine Master identity.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-white flex items-center justify-between text-xs shrink-0">
          <span className="text-[11px] text-slate-400 font-mono">
            {data?.normalized_key || ''}
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-all"
          >
            Close Details
          </button>
        </div>

      </div>
    </div>
  )
}
