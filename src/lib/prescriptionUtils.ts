/**
 * Utility functions for Prescription Quantity and Regimen Calculations
 */

export interface MedicationDosageSpec {
  dosage_form?: string | null
  type?: string | null
  dose?: string | null
  dosage?: string | null
  frequency?: string | null
  duration?: string | null
  quantity?: number | null
}

/**
 * Parses daily intake frequency multiplier from frequency string
 * Examples:
 * - "Twice daily (BD)" -> 2
 * - "Three times daily (TDS / TID)" -> 3
 * - "Four times daily (QDS / QID)" -> 4
 * - "Every 4 hours (Q4H)" -> 6
 * - "Once daily (OD)" -> 1
 * - "Once weekly" -> 1 / 7
 * - "As needed (PRN)" -> 2 (estimated)
 */
export function getDailyFrequencyMultiplier(frequencyStr?: string | null): number {
  if (!frequencyStr) return 1
  const s = frequencyStr.toLowerCase()

  if (s.includes('every 4 hours') || s.includes('q4h')) return 6
  if (s.includes('four times') || s.includes('qds') || s.includes('qid') || s.includes('every 6 hours') || s.includes('every 6h')) return 4
  if (s.includes('three times') || s.includes('tds') || s.includes('tid') || s.includes('every 8 hours') || s.includes('every 8h')) return 3
  if (s.includes('twice daily') || s.includes('twice') || s.includes('bd') || s.includes('bid') || s.includes('every 12 hours') || s.includes('every 12h')) return 2
  if (s.includes('once weekly') || s.includes('weekly')) return 1 / 7
  if (s.includes('once daily') || s.includes('od') || s.includes('morning') || s.includes('night') || s.includes('bedtime') || s.includes('daily')) return 1
  if (s.includes('prn') || s.includes('as needed')) return 2

  return 1
}

/**
 * Extracts number of days from duration string
 * Examples:
 * - "14 Days (2 Weeks)" -> 14
 * - "7 Days" -> 7
 * - "1 Month (30 Days)" -> 30
 * - "3 Weeks" -> 21
 */
export function parseDurationInDays(durationStr?: string | null): number {
  if (!durationStr) return 7
  const s = durationStr.toLowerCase()

  if (s.includes('month')) {
    const m = s.match(/(\d+)\s*month/)
    if (m) return parseInt(m[1], 10) * 30
    return 30
  }
  if (s.includes('week')) {
    const m = s.match(/(\d+)\s*week/)
    if (m) return parseInt(m[1], 10) * 7
    return 7
  }

  const m = s.match(/(\d+)/)
  if (m) return parseInt(m[1], 10)

  return 7
}

/**
 * Extracts number of unit items per dose from dose string
 * Examples:
 * - "2 Tablet" or "2 Tablets" -> 2
 * - "1 Capsule" -> 1
 * - "½ Tablet" -> 0.5
 * - "10 ml (2 Tsp)" -> 10
 */
export function parseUnitsPerDose(doseStr?: string | null): number {
  if (!doseStr) return 1
  const s = doseStr.toLowerCase()

  if (s.includes('½') || s.includes('half') || s.includes('0.5')) return 0.5

  const m = s.match(/^(\d+(?:\.\d+)?)/)
  if (m) {
    const val = parseFloat(m[1])
    return isNaN(val) || val <= 0 ? 1 : val
  }

  return 1
}

/**
 * Calculates recommended total prescription units based on clinical regimen:
 * Total Units = (Units per Dose) * (Times per Day) * (Days)
 */
export function calculatePrescriptionQuantity(spec: MedicationDosageSpec): number {
  if (spec.quantity && spec.quantity > 0) {
    return Math.round(spec.quantity)
  }

  const formType = (spec.dosage_form || spec.type || 'Tablet').toLowerCase()
  const days = parseDurationInDays(spec.duration)
  const timesPerDay = getDailyFrequencyMultiplier(spec.frequency)
  const unitsPerDose = parseUnitsPerDose(spec.dose || spec.dosage)

  // Liquid medicines (Syrup, Suspension) -> calculate bottles (standard bottle 100ml)
  if (formType.includes('syrup') || formType.includes('suspension')) {
    const mlPerDose = (spec.dose || '').includes('ml') ? unitsPerDose : unitsPerDose * 5
    const totalMl = mlPerDose * timesPerDay * days
    return Math.max(1, Math.ceil(totalMl / 100))
  }

  // Topicals, Inhalers, Drops -> typically 1-2 container units
  if (formType.includes('cream') || formType.includes('ointment') || formType.includes('drops') || formType.includes('inhaler')) {
    return Math.max(1, Math.ceil(days / 30))
  }

  // Tablets, Capsules, Suppositories, Injections
  const totalUnits = Math.ceil(unitsPerDose * timesPerDay * days)
  return Math.max(1, totalUnits)
}

/**
 * Calculates realistic remaining days based on remaining units and daily dose requirement
 */
export function calculateRealisticRemainingDays(params: {
  remainingUnits: number
  totalUnits: number
  prescribedDuration?: string | null
  frequency?: string | null
  dose?: string | null
}): number {
  const { remainingUnits, totalUnits, prescribedDuration, frequency, dose } = params

  if (remainingUnits <= 0) return 0

  const days = parseDurationInDays(prescribedDuration)
  const timesPerDay = getDailyFrequencyMultiplier(frequency)
  const unitsPerDose = parseUnitsPerDose(dose)
  const unitsPerDay = unitsPerDose * timesPerDay

  if (unitsPerDay > 0) {
    const daysFromUnits = Math.ceil(remainingUnits / unitsPerDay)
    return Math.min(days, daysFromUnits)
  }

  if (totalUnits > 0) {
    const ratio = remainingUnits / totalUnits
    return Math.max(1, Math.ceil(days * ratio))
  }

  return Math.max(1, remainingUnits)
}

/**
 * Matches a prescribed medicine name, strength, and dosage form with the Pharmacy Inventory.
 * Returns the matched medicine record from inventory, including selling_price and quantity (stock).
 */
export function findMatchingInventoryMedicine(
  queryMedicineName: string,
  medicinesList: any[],
  spec?: { strength?: string | null; dosage_form?: string | null }
): any | null {
  if (!queryMedicineName || !Array.isArray(medicinesList) || medicinesList.length === 0) {
    return null
  }

  const q = queryMedicineName.toLowerCase().trim()
  const cleanQ = q.replace(/[\s\-_(),]/g, '')

  // 1. Exact match by ID or medicine_id if specified
  const byId = medicinesList.find(m => String(m.id) === q || (m.medicine_id && m.medicine_id.toLowerCase() === q))
  if (byId) return byId

  // 2. Exact match by name
  let found = medicinesList.find(m => m.name && m.name.toLowerCase().trim() === q)
  if (found) return found

  // 3. Exact match by brand or generic_name
  found = medicinesList.find(m => 
    (m.brand && m.brand.toLowerCase().trim() === q) || 
    (m.generic_name && m.generic_name.toLowerCase().trim() === q)
  )
  if (found) return found

  // 4. Normalized key match
  found = medicinesList.find(m => {
    if (!m.name) return false
    const cleanM = m.name.toLowerCase().replace(/[\s\-_(),]/g, '')
    return cleanQ === cleanM
  })
  if (found) return found

  // 5. Query contains medicine name and strength (e.g. "Amoxicillin 500mg Capsule")
  const specStr = (spec?.strength || '').toLowerCase().replace(/[\s\-_(),]/g, '')
  found = medicinesList.find(m => {
    if (!m.name) return false
    const mName = m.name.toLowerCase().replace(/[\s\-_(),]/g, '')
    const mStr = (m.strength || '').toLowerCase().replace(/[\s\-_(),]/g, '')
    const nameMatch = cleanQ.includes(mName) || mName.includes(cleanQ)
    const strMatch = (!mStr && !specStr) || (mStr && cleanQ.includes(mStr)) || (specStr && mStr === specStr)
    return nameMatch && strMatch
  })
  if (found) return found

  // 6. Fuzzy prefix / substring match
  found = medicinesList.find(m => {
    if (!m.name) return false
    const mName = m.name.toLowerCase().trim()
    return q.startsWith(mName) || mName.startsWith(q)
  })
  if (found) return found

  // 7. Generic keyword match
  const queryTokens = q.split(/\s+/).filter(t => t.length > 2 && !['tablet', 'capsule', 'syrup', 'suspension', 'oral', 'drop', 'cream', 'mg', 'ml'].includes(t))
  if (queryTokens.length > 0) {
    found = medicinesList.find(m => {
      const mText = `${m.name || ''} ${m.generic_name || ''} ${m.brand || ''}`.toLowerCase()
      return queryTokens.every(tok => mText.includes(tok))
    })
    if (found) return found
  }

  return null
}
