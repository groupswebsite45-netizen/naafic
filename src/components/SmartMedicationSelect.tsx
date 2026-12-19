'use client'

import React, { useState, useEffect, useRef, useMemo } from 'react'
import pharmacyService from '@/services/pharmacyService'
import { broadcastRealtimeEvent, playRealtimeSound } from '@/lib/realtimeSync'

export interface SmartMedicationSelectProps {
  value: string
  onChange: (value: string) => void
  onSelectMedicine?: (medicine: any) => void
  patientName?: string
  patientId?: string
  prescriptionId?: string
  doctorName?: string
  selectedFormulation?: string
  currentDuration?: string
  currentDose?: string
  currentFrequency?: string
  prescribedQuantity?: number
  placeholder?: string
  className?: string
  required?: boolean
}

// Canonical formulation matching helper
const getCanonicalForm = (rawForm?: string): string => {
  if (!rawForm) return ''
  const f = rawForm.toLowerCase().trim()
  if (f.includes('capsule') || f.includes('cap')) return 'capsule'
  if (f.includes('tablet') || f.includes('tab')) return 'tablet'
  if (f.includes('syrup') || f.includes('liquid') || f.includes('solution') || f.includes('elixir')) return 'syrup'
  if (f.includes('suspension')) return 'suspension'
  if (f.includes('injection') || f.includes('vial') || f.includes('ampoule') || f.includes('inj')) return 'injection'
  if (f.includes('drop')) return 'drops'
  if (f.includes('cream') || f.includes('ointment') || f.includes('gel')) return 'cream'
  if (f.includes('inhaler') || f.includes('nebul')) return 'inhaler'
  if (f.includes('suppository')) return 'suppository'
  if (f.includes('infusion') || f.includes('iv fluid') || f.includes('iv infusion')) return 'iv infusion'
  return f
}

export default function SmartMedicationSelect({
  value,
  onChange,
  onSelectMedicine,
  patientName = 'Patient',
  patientId = 'P-001',
  prescriptionId,
  doctorName = 'Doctor',
  selectedFormulation,
  currentDuration = '7 Days',
  currentDose = '1 Tablet',
  currentFrequency = 'Twice daily (BD)',
  prescribedQuantity,
  placeholder = 'e.g. Lisinopril 10mg, Amoxicillin 500mg...',
  className = '',
  required = false
}: SmartMedicationSelectProps) {
  const [query, setQuery] = useState(value || '')
  const [medicines, setMedicines] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [selectedMed, setSelectedMed] = useState<any>(null)
  const [sendingRequest, setSendingRequest] = useState(false)
  const [requestSent, setRequestSent] = useState(false)
  const [activeIndex, setActiveIndex] = useState<number>(-1)
  const [filterByFormulation, setFilterByFormulation] = useState(true)

  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Keep query in sync with incoming value
  useEffect(() => {
    setQuery(value || '')
  }, [value])

  // Automatically enable formulation filter when user changes Formulation dropdown
  useEffect(() => {
    if (selectedFormulation) {
      setFilterByFormulation(true)
    }
  }, [selectedFormulation])

  // Load pharmacy inventory list
  const fetchInventory = async (searchTerm = '') => {
    try {
      setLoading(true)
      const data = await pharmacyService.getMedicines({ search: searchTerm.trim() })
      if (Array.isArray(data)) {
        setMedicines(data)
      }
    } catch (err) {
      console.error('Failed to load pharmacy medicines:', err)
    } finally {
      setLoading(false)
    }
  }

  // Load initial inventory on mount
  useEffect(() => {
    fetchInventory('')
  }, [])

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Filter medicines based on user input and selected formulation (e.g., Capsule, Tablet)
  const filteredMedicines = useMemo(() => {
    const q = query.toLowerCase().trim()
    const targetCanonical = selectedFormulation ? getCanonicalForm(selectedFormulation) : ''

    // Step 1: Filter by search terms if any
    let list = medicines
    if (q) {
      list = list.filter((med) => {
        const name = (med.name || '').toLowerCase()
        const generic = (med.generic_name || '').toLowerCase()
        const brand = (med.brand || '').toLowerCase()
        const strength = (med.strength || '').toLowerCase()
        const barcode = (med.barcode || '').toLowerCase()
        const form = (med.dosage_form || '').toLowerCase()

        return (
          name.includes(q) ||
          generic.includes(q) ||
          brand.includes(q) ||
          strength.includes(q) ||
          barcode.includes(q) ||
          form.includes(q)
        )
      })
    }

    // Step 2: Strictly filter by selected formulation if active
    if (targetCanonical && filterByFormulation) {
      list = list.filter((med) => {
        const medCanonical = getCanonicalForm(med.dosage_form)
        return medCanonical === targetCanonical
      })
    }

    return list.slice(0, 30)
  }, [medicines, query, selectedFormulation, filterByFormulation])

  // Calculate required quantity based on duration and frequency to check shortage
  const calculatedUnitsNeeded = useMemo(() => {
    if (prescribedQuantity && prescribedQuantity > 0) {
      return prescribedQuantity
    }

    let days = 7
    if (currentDuration.includes('3 Days')) days = 3
    else if (currentDuration.includes('5 Days')) days = 5
    else if (currentDuration.includes('10 Days')) days = 10
    else if (currentDuration.includes('14 Days') || currentDuration.includes('2 Weeks')) days = 14
    else if (currentDuration.includes('21 Days') || currentDuration.includes('3 Weeks')) days = 21
    else if (currentDuration.includes('30 Days') || currentDuration.includes('1 Month')) days = 30
    else if (currentDuration.includes('60 Days') || currentDuration.includes('2 Months')) days = 60
    else if (currentDuration.includes('90 Days') || currentDuration.includes('3 Months')) days = 90

    let freqPerDay = 2
    const fLower = currentFrequency.toLowerCase()
    if (fLower.includes('once') || fLower.includes('od') || fLower.includes('daily')) freqPerDay = 1
    else if (fLower.includes('twice') || fLower.includes('bd') || fLower.includes('bid')) freqPerDay = 2
    else if (fLower.includes('three') || fLower.includes('tds') || fLower.includes('tid')) freqPerDay = 3
    else if (fLower.includes('four') || fLower.includes('qid') || fLower.includes('qds')) freqPerDay = 4

    let doseMultiplier = 1
    const dLower = currentDose.toLowerCase()
    if (dLower.includes('2 ') || dLower.includes('2x')) doseMultiplier = 2
    else if (dLower.includes('3 ') || dLower.includes('3x')) doseMultiplier = 3
    else if (dLower.includes('4 ') || dLower.includes('4x')) doseMultiplier = 4

    return days * freqPerDay * doseMultiplier
  }, [prescribedQuantity, currentDuration, currentFrequency, currentDose])

  // Handle selecting a medicine
  const handleSelect = (med: any) => {
    setSelectedMed(med)
    const formattedName = `${med.name}${med.strength && !med.name.includes(med.strength) ? ` ${med.strength}` : ''}`
    setQuery(formattedName)
    onChange(formattedName)
    setIsOpen(false)
    setRequestSent(false)

    if (onSelectMedicine) {
      onSelectMedicine(med)
    }
  }

  // Handle sending a pharmacy restock / supply request
  const handleNotifyPharmacy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!selectedMed && !query) return

    setSendingRequest(true)
    try {
      const medName = selectedMed?.name || query
      const medStrength = selectedMed?.strength || ''
      const medForm = selectedMed?.dosage_form || 'Tablet'
      const qtyRequested = calculatedUnitsNeeded || 30

      const payload = {
        patientName,
        patientId,
        prescriptionId: prescriptionId || `RX-${Date.now().toString().slice(-5)}`,
        doctorName,
        medicine: medName,
        strength: medStrength,
        dosageForm: medForm,
        quantityRequested: qtyRequested,
        priority: (selectedMed?.valid_stock ?? selectedMed?.quantity ?? 0) <= 0 ? 'High' : 'Normal',
        status: 'Pending Pharmacy',
        notes: `Clinical stock request by ${doctorName}. Required: ${qtyRequested} units for patient ${patientName}.`
      }

      await pharmacyService.createPharmacyRequest(payload)

      // Broadcast real-time event to Pharmacy portal
      try {
        broadcastRealtimeEvent({
          type: 'PHARMACY_PRESCRIPTION_REQUEST',
          sender: doctorName,
          senderRole: 'DOCTOR',
          senderDept: 'Clinical Consultation',
          targetDept: 'Pharmacy',
          patientId,
          patientName,
          data: payload,
          timestamp: Date.now()
        })
        playRealtimeSound('ping')
      } catch (bcErr) {
        console.warn('Realtime broadcast error:', bcErr)
      }

      setRequestSent(true)
    } catch (err: any) {
      alert(`Error notifying pharmacy: ${err.message}`)
    } finally {
      setSendingRequest(false)
    }
  }

  // Stock status helper
  const getStockStatus = (med: any) => {
    const stock = med.valid_stock ?? med.quantity ?? 0
    const threshold = med.min_threshold ?? 15

    if (stock <= 0) {
      return {
        label: 'OUT OF STOCK',
        shortLabel: 'Out of Stock',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        dotColor: 'bg-rose-500',
        icon: '●',
        stock: 0,
        isOut: true,
        isLow: false
      }
    } else if (stock <= threshold) {
      return {
        label: 'LOW STOCK',
        shortLabel: 'Low Stock',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        dotColor: 'bg-amber-500',
        icon: '●',
        stock,
        isOut: false,
        isLow: true
      }
    } else {
      return {
        label: 'IN STOCK',
        shortLabel: 'Available',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dotColor: 'bg-emerald-500',
        icon: '●',
        stock,
        isOut: false,
        isLow: false
      }
    }
  }

  // Active status of the currently selected or matched medicine
  const activeMedStock = useMemo(() => {
    if (selectedMed) return getStockStatus(selectedMed)
    const match = medicines.find(
      (m) =>
        m.name.toLowerCase() === query.toLowerCase().trim() ||
        `${m.name} ${m.strength || ''}`.toLowerCase().trim() === query.toLowerCase().trim()
    )
    if (match) return getStockStatus(match)
    return null
  }, [selectedMed, medicines, query])

  // Nearest expiry date helper
  const getNearestExpiry = (med: any) => {
    if (med.batches && med.batches.length > 0) {
      const activeBatches = med.batches
        .filter((b: any) => b.quantity > 0)
        .sort((a: any, b: any) => (a.expiry_date || '').localeCompare(b.expiry_date || ''))
      if (activeBatches[0]?.expiry_date) return activeBatches[0].expiry_date
    }
    return med.expiry_date || 'N/A'
  }

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown') setIsOpen(true)
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev < filteredMedicines.length - 1 ? prev + 1 : prev))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : -1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (activeIndex >= 0 && activeIndex < filteredMedicines.length) {
        handleSelect(filteredMedicines[activeIndex])
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false)
    }
  }

  // Shortage calculation
  const shortageUnits = activeMedStock ? Math.max(0, calculatedUnitsNeeded - activeMedStock.stock) : 0
  const hasShortage = activeMedStock && activeMedStock.stock < calculatedUnitsNeeded

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      {/* Input Field Container */}
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          required={required}
          value={query}
          onFocus={() => {
            setIsOpen(true)
            if (medicines.length === 0) fetchInventory('')
          }}
          onChange={(e) => {
            const val = e.target.value
            setQuery(val)
            onChange(val)
            setIsOpen(true)
            setActiveIndex(-1)
            if (selectedMed && val !== `${selectedMed.name} ${selectedMed.strength || ''}`.trim()) {
              setSelectedMed(null)
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full h-11 px-3.5 pr-32 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs transition-all"
        />

        {/* Right Inside Badges: Stock Status / Drop indicator */}
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-auto">
          {activeMedStock && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border flex items-center gap-1 shadow-2xs ${activeMedStock.badgeClass}`}
              title={`Stock Level: ${activeMedStock.stock} units`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${activeMedStock.dotColor}`} />
              <span>{activeMedStock.shortLabel}</span>
            </span>
          )}

          {/* Small drop indicator */}
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="text-slate-400 hover:text-slate-700 p-0.5 rounded transition-colors cursor-pointer"
          >
            <svg className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Low Stock / Out of Stock Warning Banner & Shortage Display & Notify Pharmacy Button */}
      {activeMedStock && (activeMedStock.isOut || activeMedStock.isLow || hasShortage) && (
        <div className="mt-1.5 p-2 px-2.5 rounded-xl bg-amber-50/90 border border-amber-200/90 text-xs flex flex-wrap items-center justify-between gap-2 shadow-2xs animate-fadeIn">
          <div className="flex items-center gap-2">
            <span className="text-sm">{activeMedStock.isOut ? '🔴' : '⚠️'}</span>
            <div className="text-[11px] font-bold text-amber-950">
              {activeMedStock.isOut ? (
                <span>
                  <strong className="text-rose-700 uppercase tracking-wide">OUT OF STOCK</strong> — Stock: 0. You can still prescribe; pharmacy will be notified.
                </span>
              ) : hasShortage ? (
                <span>
                  Only <strong>{activeMedStock.stock} units</strong> available. Shortage: <strong className="text-rose-700">{shortageUnits} Units</strong>.
                </span>
              ) : (
                <span>
                  <strong className="text-amber-800 uppercase tracking-wide">LOW STOCK</strong> — Stock: {activeMedStock.stock} Units remaining in Pharmacy.
                </span>
              )}
            </div>
          </div>

          {/* Small Pharmacy Request Button (Only for Out of Stock or Low Stock) */}
          {(activeMedStock.isOut || activeMedStock.isLow) && (
            <div>
              {requestSent ? (
                <span className="px-2.5 py-0.5 rounded-lg text-[10.5px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1 shadow-2xs">
                  <span>✓</span>
                  <span>Pharmacy Notified</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleNotifyPharmacy}
                  disabled={sendingRequest}
                  className="px-2.5 py-0.5 rounded-lg bg-[#0080FF] hover:bg-[#0070E0] active:scale-95 text-white font-extrabold text-[10.5px] flex items-center gap-1 shadow-xs transition-all cursor-pointer disabled:opacity-50"
                  title="Creates internal Pharmacy Request for supply & stock allocation"
                >
                  <span>{sendingRequest ? '⏳' : '📨'}</span>
                  <span>{sendingRequest ? 'Sending...' : 'Notify Pharmacy'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Floating Searchable Formulary Dropdown */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-72 overflow-y-auto custom-scrollbar animate-in fade-in duration-150">
          {/* Formulary Header */}
          <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
            <div className="flex items-center gap-1.5">
              <span>Formulary</span>
              {selectedFormulation && filterByFormulation && (
                <span className="px-1.5 py-0.5 rounded bg-blue-100 text-[#0080FF] border border-blue-200 font-black normal-case">
                  {selectedFormulation} Only
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {selectedFormulation && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setFilterByFormulation((prev) => !prev)
                  }}
                  className="text-[10px] text-blue-600 hover:text-blue-800 underline lowercase font-bold cursor-pointer"
                >
                  {filterByFormulation ? 'show all forms' : `filter by ${selectedFormulation}`}
                </button>
              )}
              <span>{loading ? 'Searching...' : `${filteredMedicines.length} Available`}</span>
            </div>
          </div>

          {/* List of Results */}
          <div className="divide-y divide-slate-100">
            {filteredMedicines.map((med, idx) => {
              const stockMeta = getStockStatus(med)
              const expiry = getNearestExpiry(med)
              const isSelected = activeIndex === idx

              return (
                <div
                  key={med.id || idx}
                  onClick={() => handleSelect(med)}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`p-2.5 px-3 cursor-pointer transition-colors flex items-start justify-between gap-3 ${
                    isSelected ? 'bg-sky-50/90' : 'hover:bg-slate-50/90'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-xs text-slate-900">{med.name}</span>
                      {med.strength && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-blue-50 text-[#0080FF] border border-blue-200">
                          {med.strength}
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                        {med.dosage_form || 'Tablet'}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500 font-medium flex-wrap">
                      {med.generic_name && (
                        <span>Generic: <strong className="text-slate-700">{med.generic_name}</strong></span>
                      )}
                      {med.brand && (
                        <span>Brand: <strong className="text-slate-700">{med.brand}</strong></span>
                      )}
                      <span>Exp: <strong className="text-slate-700 font-mono">{expiry}</strong></span>
                    </div>
                  </div>

                  {/* Stock Badge & Unit Price */}
                  <div className="text-right shrink-0 space-y-1">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border inline-flex items-center gap-1 ${stockMeta.badgeClass}`}
                    >
                      <span>{stockMeta.icon}</span>
                      <span>
                        {stockMeta.isOut ? 'Stock: 0' : `Stock: ${stockMeta.stock} Units`}
                      </span>
                    </span>
                    <p className="text-[10.5px] font-mono font-extrabold text-slate-700">
                      ${(med.selling_price || 0).toFixed(2)}
                    </p>
                  </div>
                </div>
              )
            })}

            {filteredMedicines.length === 0 && !loading && (
              <div className="p-4 text-center text-xs text-slate-500 font-medium space-y-2">
                <p>
                  No {selectedFormulation && filterByFormulation ? <strong className="text-slate-800">{selectedFormulation}s</strong> : 'inventory'} found {query ? <>for &quot;{query}&quot;</> : ''}.
                </p>
                {selectedFormulation && filterByFormulation && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setFilterByFormulation(false)
                    }}
                    className="px-3 py-1 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 font-extrabold text-[11px] border border-blue-200 cursor-pointer"
                  >
                    Show All Formulations
                  </button>
                )}
                <p className="text-[11px] text-slate-400">
                  Doctor can still type custom medication name and strength.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

