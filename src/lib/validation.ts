/**
 * Centralized Validation Core Library for SOMALI AMERICAN HOSPITAL Management System
 * Enforces unified validation rules across Reception, Doctor, and Laboratory portals.
 */

export interface ValidationResult<T = string> {
  valid: boolean
  error?: string
  value: T
}

/**
 * Validates a patient or person's full name.
 * - Required
 * - Min length: 2 characters, Max length: 80 characters
 * - Must contain letters and normal name characters (supports Somali, Arabic transliterated, international names)
 * - Rejects names consisting solely of numbers, spaces, or symbols
 */
export function validatePatientName(rawName: any, fieldName = 'Patient name'): ValidationResult<string> {
  const value = String(rawName || '').trim()
  if (!value) {
    return { valid: false, error: `${fieldName} is required.`, value: '' }
  }
  if (value.length < 2) {
    return { valid: false, error: `${fieldName} must be at least 2 characters.`, value }
  }
  if (value.length > 80) {
    return { valid: false, error: `${fieldName} cannot exceed 80 characters.`, value }
  }
  // Reject ANY numeric digits inside a person's name
  if (/\d/.test(value)) {
    return { valid: false, error: `${fieldName} cannot contain numbers.`, value }
  }
  // Reject forbidden symbols
  if (/[!@#$%^&*+=<>?{}[\]|~`"';:\\/]/.test(value)) {
    return { valid: false, error: `${fieldName} cannot contain invalid symbols.`, value }
  }
  // Must contain at least one alphabetical letter (Latin, accented, or Arabic)
  if (!/[a-zA-Z\u00C0-\u024F\u0600-\u06FF]/.test(value)) {
    return { valid: false, error: `${fieldName} must contain alphabetical letters.`, value }
  }
  // Reject excessive repeating spaces
  const cleanName = value.replace(/\s+/g, ' ')
  return { valid: true, value: cleanName }
}

export type AgeUnit = 'Years' | 'Months' | 'Days'

export function normalizeAgeUnit(rawUnit: any): AgeUnit {
  const u = String(rawUnit || 'Years').trim().toLowerCase()
  if (u === 'month' || u === 'months' || u === 'mo' || u === 'm') return 'Months'
  if (u === 'day' || u === 'days' || u === 'd') return 'Days'
  return 'Years'
}

export interface NormalizedPatientAge {
  age: number          // Whole years stored in patients.age (0 for infants < 1 year)
  age_unit: AgeUnit
  age_months: number | null
  age_display: string  // Human-readable display e.g. "6 Months", "12 Days", "28 Years", "< 1 Year"
}

/**
 * Validates patient age — supports Adults, Children, Infants (Months), and Newborns (Days).
 * - Years: 0 to 130 (0 represents infant < 1 year)
 * - Months: 1 to 23 months (infants/toddlers)
 * - Days: 0 to 30 days (newborns)
 */
export function validateAge(rawAge: any, rawUnit?: any): ValidationResult<number> {
  const unit = normalizeAgeUnit(rawUnit)
  if (rawAge === undefined || rawAge === null || String(rawAge).trim() === '') {
    return { valid: false, error: 'Age is required. For infants under 1 year, select Months or Days (or enter 0 Years).', value: 0 }
  }

  const str = String(rawAge).trim()

  if (str.startsWith('-')) {
    return { valid: false, error: 'Age cannot be negative.', value: 0 }
  }

  // Allow decimal years < 1 (e.g. "0.5" = 6 months) when unit is Years, otherwise pure whole digits
  if (unit === 'Years' && /^0\.\d+$/.test(str)) {
    const dec = parseFloat(str)
    if (!isNaN(dec) && dec >= 0 && dec < 1) {
      return { valid: true, value: 0 }
    }
  }

  if (!/^\d+$/.test(str)) {
    return { valid: false, error: 'Age must contain whole numbers only (no letters, minus sign, or symbols).', value: 0 }
  }

  const parsed = parseInt(str, 10)
  if (isNaN(parsed) || parsed < 0) {
    return { valid: false, error: 'Please enter a valid non-negative numeric age.', value: 0 }
  }

  if (unit === 'Months') {
    if (parsed < 1 || parsed > 23) {
      return { valid: false, error: 'For infants measured in Months, enter between 1 and 23 months (or switch unit to Years / Days).', value: parsed }
    }
    return { valid: true, value: parsed }
  }

  if (unit === 'Days') {
    if (parsed < 0 || parsed > 30) {
      return { valid: false, error: 'For newborns measured in Days, enter between 0 and 30 days (or switch unit to Months).', value: parsed }
    }
    return { valid: true, value: parsed }
  }

  // Years: 0 to 130 (0 = infant < 1 year)
  if (parsed > 130) {
    return { valid: false, error: 'Age cannot exceed 130 years.', value: parsed }
  }

  return { valid: true, value: parsed }
}

/**
 * Validates and builds normalized patient age fields for DB storage & display.
 */
export function validateAndNormalizePatientAge(
  rawAge: any,
  rawUnit?: any,
  rawAgeMonths?: any
): ValidationResult<NormalizedPatientAge> {
  const unit = normalizeAgeUnit(rawUnit)

  // Support decimal years like "0.5" -> automatically convert to Months
  const str = rawAge !== undefined && rawAge !== null ? String(rawAge).trim() : ''
  if (unit === 'Years' && /^0\.\d+$/.test(str)) {
    const months = Math.max(1, Math.min(11, Math.round(parseFloat(str) * 12)))
    return {
      valid: true,
      value: {
        age: 0,
        age_unit: 'Months',
        age_months: months,
        age_display: `${months} ${months === 1 ? 'Month' : 'Months'}`
      }
    }
  }

  // If unit is Years and rawAge is 0 with explicit age_months supplied (e.g. 0 yrs + 6 months)
  if (unit === 'Years' && (str === '0' || rawAge === 0) && rawAgeMonths !== undefined && rawAgeMonths !== null && String(rawAgeMonths).trim() !== '') {
    const mRes = validateAge(rawAgeMonths, 'Months')
    if (!mRes.valid) {
      return { valid: false, error: mRes.error, value: { age: 0, age_unit: 'Months', age_months: 0, age_display: '< 1 Year' } }
    }
    return {
      valid: true,
      value: {
        age: 0,
        age_unit: 'Months',
        age_months: mRes.value,
        age_display: `${mRes.value} ${mRes.value === 1 ? 'Month' : 'Months'}`
      }
    }
  }

  const res = validateAge(rawAge, unit)
  if (!res.valid) {
    return { valid: false, error: res.error, value: { age: 0, age_unit: unit, age_months: null, age_display: '' } }
  }

  if (unit === 'Months') {
    const m = res.value
    return {
      valid: true,
      value: {
        age: m >= 12 ? Math.floor(m / 12) : 0,
        age_unit: 'Months',
        age_months: m,
        age_display: `${m} ${m === 1 ? 'Month' : 'Months'}`
      }
    }
  }

  if (unit === 'Days') {
    const d = res.value
    return {
      valid: true,
      value: {
        age: 0,
        age_unit: 'Days',
        age_months: 0,
        age_display: d === 0 ? 'Newborn (< 1 Day)' : `${d} ${d === 1 ? 'Day' : 'Days'}`
      }
    }
  }

  // Years
  const y = res.value
  return {
    valid: true,
    value: {
      age: y,
      age_unit: 'Years',
      age_months: y === 0 ? 0 : null,
      age_display: y === 0 ? '< 1 Year (Infant)' : `${y} ${y === 1 ? 'Year' : 'Years'}`
    }
  }
}

export function formatPatientAge(patient: { age?: number | null; age_unit?: string | null; age_months?: number | null; age_display?: string | null } | null | undefined): string {
  if (!patient) return 'N/A'
  if (patient.age_display && String(patient.age_display).trim()) return String(patient.age_display).trim()
  const unit = normalizeAgeUnit(patient.age_unit)
  if (unit === 'Months' && patient.age_months != null) {
    return `${patient.age_months} ${patient.age_months === 1 ? 'Month' : 'Months'}`
  }
  if (unit === 'Days') {
    return '< 1 Month'
  }
  if (patient.age === 0) {
    return patient.age_months ? `${patient.age_months} Months` : '< 1 Year'
  }
  if (patient.age != null) {
    return `${patient.age} yrs`
  }
  return 'N/A'
}

/**
 * Local YYYY-MM-DD calendar date helpers (avoids UTC day-shift bugs).
 */
export function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Validates that a medicine/batch/supply expiry date is strictly in the future (NOT past and NOT already expired today).
 */
export function validateFutureExpiryDate(rawDate: any, isRequired = false, fieldLabel = 'Expiry date'): ValidationResult<string> {
  const val = String(rawDate || '').trim()
  if (!val) {
    if (isRequired) {
      return { valid: false, error: `${fieldLabel} is required and must be a future date.`, value: '' }
    }
    return { valid: true, value: '' }
  }

  let iso = val.includes('T') ? val.split('T')[0] : val
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const parsed = new Date(val)
    if (isNaN(parsed.getTime())) {
      return { valid: false, error: `${fieldLabel} is not a valid date (use YYYY-MM-DD).`, value: '' }
    }
    iso = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`
  }

  // Verify calendar date is real (e.g. reject 2027-02-31)
  const [yr, mo, dy] = iso.split('-').map(Number)
  const checkDate = new Date(yr, mo - 1, dy)
  if (checkDate.getFullYear() !== yr || checkDate.getMonth() !== mo - 1 || checkDate.getDate() !== dy) {
    return { valid: false, error: `${fieldLabel} (${iso}) is not a valid calendar date.`, value: '' }
  }

  const today = getLocalIsoDate(0)
  if (iso <= today) {
    return {
      valid: false,
      error: `Past/Expired Date Rejected (${iso}): ${fieldLabel} cannot be in the past or today (${today}). Please select a valid future expiry date.`,
      value: ''
    }
  }

  return { valid: true, value: iso }
}

export * from './somaliPhone'
import { validateSomaliPhone, normalizeSomaliPhone, SOMALIA_PHONE_REGEX, ALLOWED_SOMALI_PREFIXES } from './somaliPhone'

/**
 * Validates Somali phone / contact numbers.
 * - Enforces +252 prefix with 61-66 or 90 followed by 7 digits (Total: +25261XXXXXXX)
 * - Returns normalized standard format (+25261XXXXXXX)
 */
export function validatePhone(rawPhone: any, isRequired = true): ValidationResult<string> {
  const res = validateSomaliPhone(rawPhone, isRequired)
  return {
    valid: res.valid,
    error: res.error,
    value: res.value
  }
}

/**
 * Validates public website phone numbers (supports Somali and international E.164 numbers).
 * - Strictly rejects letters and unauthorized symbols
 * - Allows digits, spaces, hyphens, parentheses, and a single optional leading '+'
 * - Requires 7 to 15 digits
 */
export function validatePublicPhone(rawPhone: any, isRequired = true): ValidationResult<string> {
  const value = String(rawPhone || '').trim()
  if (!value) {
    if (isRequired) {
      return { valid: false, error: 'Phone number is required.', value: '' }
    }
    return { valid: true, value: '' }
  }
  if (/[a-zA-Z\u00C0-\u024F\u0600-\u06FF]/.test(value)) {
    return { valid: false, error: 'Phone number cannot contain letters.', value }
  }
  if (/[^\d+\s\-()]/.test(value)) {
    return { valid: false, error: 'Phone number contains invalid characters. Use digits, +, spaces, or hyphens only.', value }
  }
  if ((value.match(/\+/g) || []).length > 1 || (value.includes('+') && !value.startsWith('+'))) {
    return { valid: false, error: 'Plus (+) sign is only allowed at the beginning of a phone number.', value }
  }
  const digitsOnly = value.replace(/\D/g, '')
  if (digitsOnly.length < 7 || digitsOnly.length > 15) {
    return { valid: false, error: 'Phone number must contain between 7 and 15 digits.', value }
  }
  return { valid: true, value: value.replace(/\s+/g, ' ') }
}

/**
 * Validates an amount or monetary fee (e.g. registration fee, lab fee).
 * - Numeric only
 * - Cannot be negative
 * - Rejects letters
 */
export function validateAmount(rawAmount: any, fieldName = 'Amount', min = 0, max = 1000000): ValidationResult<number> {
  if (rawAmount === undefined || rawAmount === null || String(rawAmount).trim() === '') {
    return { valid: false, error: `${fieldName} is required.`, value: 0 }
  }

  const str = String(rawAmount).trim()
  if (str.startsWith('-')) {
    return { valid: false, error: `${fieldName} cannot be negative.`, value: 0 }
  }
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    return { valid: false, error: `${fieldName} must be a valid positive number (up to 2 decimal places, no letters or symbols).`, value: 0 }
  }

  const parsed = parseFloat(str)
  if (isNaN(parsed) || !isFinite(parsed)) {
    return { valid: false, error: `Please enter a valid numeric ${fieldName.toLowerCase()}.`, value: 0 }
  }
  if (parsed < min) {
    return { valid: false, error: min === 0 ? `${fieldName} cannot be negative.` : `${fieldName} must be at least ${min}.`, value: 0 }
  }
  if (parsed > max) {
    return { valid: false, error: `${fieldName} cannot exceed ${max}.`, value: parsed }
  }

  return { valid: true, value: Math.round(parsed * 100) / 100 }
}

/**
 * Validates a quantity field.
 * - Numbers only
 * - Minimum = 1
 * - Cannot be 0 or negative
 */
export function validateQuantity(rawQty: any, fieldName = 'Quantity'): ValidationResult<number> {
  if (rawQty === undefined || rawQty === null || String(rawQty).trim() === '') {
    return { valid: false, error: `${fieldName} is required.`, value: 1 }
  }

  const str = String(rawQty).trim()
  if (!/^\d+$/.test(str)) {
    return { valid: false, error: `${fieldName} must be a whole number without letters.`, value: 1 }
  }

  const parsed = parseInt(str, 10)
  if (isNaN(parsed) || parsed < 1) {
    return { valid: false, error: `${fieldName} must be at least 1.`, value: 1 }
  }

  return { valid: true, value: parsed }
}

/**
 * Validates a dropdown / select field to prevent empty or placeholder choices.
 */
export function validateSelect(
  rawValue: any,
  placeholderValues: string[] = ['', '-- Choose --', 'Select Doctor', 'Select Patient', 'Unassigned'],
  fieldName = 'Field'
): ValidationResult<string> {
  const value = String(rawValue || '').trim()
  if (!value || placeholderValues.includes(value)) {
    return { valid: false, error: `Please select a valid ${fieldName.toLowerCase()}.`, value: '' }
  }
  return { valid: true, value }
}

/**
 * Validates patient ID format (preserves alphanumeric formats like NH-11, P-001, P-9846, 102).
 */
export function validatePatientId(rawId: any): ValidationResult<string> {
  const value = String(rawId || '').trim()
  if (!value) {
    return { valid: false, error: 'Patient ID is required.', value: '' }
  }
  if (value.length < 1 || value.length > 50) {
    return { valid: false, error: 'Patient ID must be between 1 and 50 characters.', value }
  }
  // Allow alphanumeric with optional hyphens and underscores
  if (!/^[a-zA-Z0-9\-_]+$/.test(value)) {
    return { valid: false, error: 'Patient ID can only contain letters, numbers, and hyphens.', value }
  }
  return { valid: true, value }
}

/**
 * Validates date and time format.
 */
export function validateDateTime(dateStr: string, timeStr?: string): ValidationResult<{ date: string; time: string }> {
  const d = String(dateStr || '').trim()
  if (!d) {
    return { valid: false, error: 'Date is required.', value: { date: '', time: '' } }
  }
  const dateObj = new Date(d)
  if (isNaN(dateObj.getTime())) {
    return { valid: false, error: 'Please enter a valid calendar date.', value: { date: '', time: '' } }
  }

  const t = String(timeStr || '').trim()
  return { valid: true, value: { date: d, time: t } }
}

/**
 * Validates laboratory test result inputs before completion.
 * Ensures either per-test results or overall pathology findings are non-empty.
 */
export function validateLabResults(
  perTestResults: Record<string, string>,
  resultsSummary: string
): ValidationResult<{ summary: string }> {
  const hasPerTest = Object.values(perTestResults).some(val => val && val.trim().length > 0)
  const summaryTrimmed = String(resultsSummary || '').trim()

  if (!hasPerTest && !summaryTrimmed) {
    return {
      valid: false,
      error: 'Please enter diagnostic test findings or results before completing the lab order.',
      value: { summary: '' }
    }
  }

  return { valid: true, value: { summary: summaryTrimmed } }
}

/**
 * Validates prescription inputs.
 */
export function validatePrescription(
  medication: string,
  dosage: string,
  duration: string,
  quantity?: any
): ValidationResult<{ medication: string; dosage: string; duration: string; quantity?: number }> {
  const med = String(medication || '').trim()
  if (!med || med.length < 2) {
    return { valid: false, error: 'Medication name is required (at least 2 characters).', value: { medication: '', dosage: '', duration: '' } }
  }
  if (!/[a-zA-Z\u00C0-\u024F\u0600-\u06FF]/.test(med)) {
    return { valid: false, error: 'Medication name must contain letters (numbers alone are not allowed).', value: { medication: '', dosage: '', duration: '' } }
  }

  const dose = String(dosage || '').trim()
  if (!dose) {
    return { valid: false, error: 'Dosage and frequency are required.', value: { medication: med, dosage: '', duration: '' } }
  }

  const dur = String(duration || '').trim()
  if (!dur) {
    return { valid: false, error: 'Prescription duration is required.', value: { medication: med, dosage: dose, duration: '' } }
  }

  let validatedQty: number | undefined = undefined
  if (quantity !== undefined && quantity !== null && String(quantity).trim() !== '') {
    const qtyRes = validateQuantity(quantity, 'Medication quantity')
    if (!qtyRes.valid) {
      return { valid: false, error: qtyRes.error, value: { medication: med, dosage: dose, duration: dur } }
    }
    if (qtyRes.value > 500) {
      return { valid: false, error: 'Medication quantity cannot exceed 500 units per item.', value: { medication: med, dosage: dose, duration: dur } }
    }
    validatedQty = qtyRes.value
  }

  return { valid: true, value: { medication: med, dosage: dose, duration: dur, quantity: validatedQty } }
}

/**
 * Validates clinical medical notes.
 */
export function validateClinicalNote(
  diagnosis: string,
  clinicalNotes: string
): ValidationResult<{ diagnosis: string; clinicalNotes: string }> {
  const diag = String(diagnosis || '').trim()
  if (!diag || diag.length < 2) {
    return { valid: false, error: 'Primary clinical diagnosis is required.', value: { diagnosis: '', clinicalNotes: '' } }
  }
  if (!/[a-zA-Z\u00C0-\u024F\u0600-\u06FF]/.test(diag)) {
    return { valid: false, error: 'Clinical diagnosis must contain descriptive text (numbers alone are not allowed).', value: { diagnosis: '', clinicalNotes: '' } }
  }

  const notes = String(clinicalNotes || '').trim()
  if (!notes || notes.length < 3) {
    return { valid: false, error: 'Clinical assessment findings and notes are required.', value: { diagnosis: diag, clinicalNotes: '' } }
  }
  if (!/[a-zA-Z\u00C0-\u024F\u0600-\u06FF]/.test(notes)) {
    return { valid: false, error: 'Clinical notes must contain descriptive text (numbers alone are not allowed).', value: { diagnosis: diag, clinicalNotes: '' } }
  }

  return { valid: true, value: { diagnosis: diag, clinicalNotes: notes } }
}

/**
 * Validates email address format.
 */
export function validateEmail(rawEmail: any, isRequired = true): ValidationResult<string> {
  const value = String(rawEmail || '').trim()
  if (!value) {
    if (isRequired) {
      return { valid: false, error: 'Email address is required.', value: '' }
    }
    return { valid: true, value: '' }
  }

  // Reject spaces
  if (/\s/.test(value)) {
    return { valid: false, error: 'Email address cannot contain spaces.', value }
  }

  // RFC standard email pattern
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
  if (!emailRegex.test(value)) {
    return { valid: false, error: 'Please enter a valid email address (e.g. name@hospital.com).', value }
  }

  return { valid: true, value: value.toLowerCase() }
}

/**
 * Validates Blood Pressure format (Systolic / Diastolic).
 */
export function validateBloodPressure(rawBp: any, isRequired = false): ValidationResult<string> {
  const value = String(rawBp || '').trim()
  if (!value) {
    if (isRequired) {
      return { valid: false, error: 'Blood Pressure is required.', value: '' }
    }
    return { valid: true, value: '' }
  }

  // Must match format: number/number
  const match = value.match(/^(\d{2,3})\/(\d{2,3})$/)
  if (!match) {
    return { valid: false, error: 'Blood Pressure must be in format Systolic/Diastolic (e.g. 120/80).', value }
  }

  const systolic = parseInt(match[1], 10)
  const diastolic = parseInt(match[2], 10)

  if (systolic < 50 || systolic > 260) {
    return { valid: false, error: 'Systolic blood pressure must be between 50 and 260 mmHg.', value }
  }
  if (diastolic < 30 || diastolic > 160) {
    return { valid: false, error: 'Diastolic blood pressure must be between 30 and 160 mmHg.', value }
  }
  if (systolic <= diastolic) {
    return { valid: false, error: 'Systolic pressure must be higher than diastolic pressure.', value }
  }

  return { valid: true, value: `${systolic}/${diastolic}` }
}

/**
 * Validates clinical vital signs (Temp, Pulse, SpO2, Resp, Glucose).
 */
export function validateVitalSign(
  type: 'temp' | 'pulse' | 'spo2' | 'resp' | 'glucose',
  rawVal: any,
  isRequired = false
): ValidationResult<number> {
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
    if (isRequired) {
      return { valid: false, error: `${type.toUpperCase()} is required.`, value: 0 }
    }
    return { valid: true, value: 0 }
  }

  const str = String(rawVal).trim()
  if (str.startsWith('-')) {
    return { valid: false, error: `${type.toUpperCase()} cannot be negative.`, value: 0 }
  }
  // Reject letters or non-numeric characters (allow valid decimal format only)
  if (!/^\d+(\.\d+)?$/.test(str)) {
    return { valid: false, error: `${type.toUpperCase()} must be a valid positive number without letters or symbols.`, value: 0 }
  }

  const parsed = parseFloat(str)
  if (isNaN(parsed)) {
    return { valid: false, error: `Invalid ${type.toUpperCase()} value.`, value: 0 }
  }

  switch (type) {
    case 'temp':
      // Support Fahrenheit (90 to 110) or Celsius (32 to 43.5)
      if (parsed < 32 || (parsed > 45 && parsed < 90) || parsed > 115) {
        return { valid: false, error: 'Temperature must be within human physiological range (90°F–110°F or 32°C–43°C).', value: parsed }
      }
      break
    case 'pulse':
      if (parsed < 30 || parsed > 260) {
        return { valid: false, error: 'Heart rate must be between 30 and 260 BPM.', value: parsed }
      }
      break
    case 'spo2':
      if (parsed < 50 || parsed > 100) {
        return { valid: false, error: 'Oxygen saturation (SpO2) must be between 50% and 100%.', value: parsed }
      }
      break
    case 'resp':
      if (parsed < 6 || parsed > 70) {
        return { valid: false, error: 'Respiratory rate must be between 6 and 70 breaths/min.', value: parsed }
      }
      break
    case 'glucose':
      if (parsed < 20 || parsed > 900) {
        return { valid: false, error: 'Blood glucose must be between 20 and 900 mg/dL.', value: parsed }
      }
      break
  }

  return { valid: true, value: parsed }
}

/**
 * Validates Weight (kg: 0.5–400) or Height (cm: 20–260) as positive numbers only.
 */
export function validateBodyMetric(
  type: 'weight' | 'height',
  rawVal: any,
  isRequired = false
): ValidationResult<number> {
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
    if (isRequired) {
      return { valid: false, error: `${type === 'weight' ? 'Weight' : 'Height'} is required.`, value: 0 }
    }
    return { valid: true, value: 0 }
  }
  const str = String(rawVal).trim()
  if (str.startsWith('-')) {
    return { valid: false, error: `${type === 'weight' ? 'Weight' : 'Height'} cannot be negative.`, value: 0 }
  }
  if (!/^\d+(\.\d+)?$/.test(str)) {
    return { valid: false, error: `${type === 'weight' ? 'Weight (kg)' : 'Height (cm)'} must be a valid positive number only.`, value: 0 }
  }
  const parsed = parseFloat(str)
  if (type === 'weight' && (parsed < 0.5 || parsed > 400)) {
    return { valid: false, error: 'Weight must be between 0.5 and 400 kg.', value: parsed }
  }
  if (type === 'height' && (parsed < 20 || parsed > 260)) {
    return { valid: false, error: 'Height must be between 20 and 260 cm.', value: parsed }
  }
  return { valid: true, value: parsed }
}

/**
 * Validates text fields that must represent real text (not pure digits/symbols).
 */
export function validateNonNumericText(
  rawText: any,
  fieldName = 'Field',
  minLen = 2,
  maxLen = 250,
  isRequired = true
): ValidationResult<string> {
  const value = String(rawText || '').trim()
  if (!value) {
    if (isRequired) {
      return { valid: false, error: `${fieldName} is required.`, value: '' }
    }
    return { valid: true, value: '' }
  }
  if (value.length < minLen) {
    return { valid: false, error: `${fieldName} must be at least ${minLen} characters.`, value }
  }
  if (value.length > maxLen) {
    return { valid: false, error: `${fieldName} cannot exceed ${maxLen} characters.`, value }
  }
  if (!/[a-zA-Z\u00C0-\u024F\u0600-\u06FF]/.test(value)) {
    return { valid: false, error: `${fieldName} must contain text letters (numbers or symbols alone are not allowed).`, value }
  }
  return { valid: true, value: value.replace(/\s+/g, ' ') }
}

/**
 * Validates a text field with trimming and length boundaries.
 */
export function validateText(
  rawText: any,
  fieldName = 'Field',
  minLen = 1,
  maxLen = 1000,
  isRequired = true
): ValidationResult<string> {
  const value = String(rawText || '').trim()
  if (!value) {
    if (isRequired) {
      return { valid: false, error: `${fieldName} is required.`, value: '' }
    }
    return { valid: true, value: '' }
  }

  if (value.length < minLen) {
    return { valid: false, error: `${fieldName} must be at least ${minLen} characters.`, value }
  }
  if (value.length > maxLen) {
    return { valid: false, error: `${fieldName} cannot exceed ${maxLen} characters.`, value }
  }

  return { valid: true, value }
}

/**
 * Validates a monetary price / fee.
 */
export function validatePrice(rawPrice: any, fieldName = 'Price', min = 0): ValidationResult<number> {
  return validateAmount(rawPrice, fieldName, min)
}

/**
 * Sanitizes input for name fields by completely blocking/removing numbers and invalid symbols.
 */
export function sanitizeNameInput(val: string): string {
  if (!val) return ''
  return val.replace(/[0-9!@#$%^&*+=<>?{}[\]|~`"';:\\/]/g, '')
}

/**
 * Keydown handler to prevent numeric keys and invalid symbols from being pressed in name/text-only fields.
 */
export function blockNumberKeyDown(e: React.KeyboardEvent<any>): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (['Backspace', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete', 'Home', 'End', 'Escape'].includes(e.key)) {
    return
  }
  if (/^[0-9!@#$%^&*+=<>?{}[\]|~`"';:\\/]$/.test(e.key)) {
    e.preventDefault()
  }
}

/**
 * Sanitizes input for phone fields by completely blocking/removing letters and unauthorized symbols.
 */
export function sanitizePhoneInput(val: string): string {
  if (!val) return ''
  return val.replace(/[^\d+\s\-()]/g, '')
}

/**
 * Keydown handler to prevent letters and unauthorized symbols from being pressed in phone fields.
 */
export function blockLetterKeyDown(e: React.KeyboardEvent<any>): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (['Backspace', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete', 'Home', 'End', 'Escape'].includes(e.key)) {
    return
  }
  if (!/^[\d+\s\-()]$/.test(e.key)) {
    e.preventDefault()
  }
}

/**
 * Keydown handler for POSITIVE INTEGER fields (Age, Room Capacity, Beds, Pulse, SpO2, RespRate).
 * Completely blocks minus (-), plus (+), e/E, decimal (.), letters, and symbols.
 */
export function blockNonIntegerKeyDown(e: React.KeyboardEvent<any>): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (['Backspace', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete', 'Home', 'End', 'Escape'].includes(e.key)) {
    return
  }
  if (!/^[0-9]$/.test(e.key)) {
    e.preventDefault()
  }
}

/**
 * Sanitizes positive integer input (removes non-digits, prevents negative, optional min/max clamping).
 */
export function sanitizeIntegerInput(val: string, maxVal?: number, allowZero = false): string {
  if (!val) return ''
  let digits = String(val).replace(/\D/g, '')
  if (!digits) return ''
  // Prevent leading zeros like "00" or "05"
  digits = digits.replace(/^0+/, '')
  if (!digits) return allowZero ? '0' : ''
  if (maxVal !== undefined) {
    const num = parseInt(digits, 10)
    if (!isNaN(num) && num > maxVal) {
      return String(maxVal)
    }
  }
  return digits
}

/**
 * Keydown handler for POSITIVE DECIMAL fields (Fees, Prices, Discounts, Refunds, Daily Rates, Temp, Weight, Height).
 * Completely blocks minus (-), plus (+), e/E, letters, and symbols; permits digits and one decimal point.
 */
export function blockNonDecimalKeyDown(e: React.KeyboardEvent<any>): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (['Backspace', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete', 'Home', 'End', 'Escape'].includes(e.key)) {
    return
  }
  if (e.key === '.') {
    const current = (e.currentTarget as HTMLInputElement)?.value || ''
    if (current.includes('.')) {
      e.preventDefault()
    }
    return
  }
  if (!/^[0-9]$/.test(e.key)) {
    e.preventDefault()
  }
}

/**
 * Sanitizes positive decimal input (strips letters, minus sign, extra dots; caps decimal places).
 */
export function sanitizeDecimalInput(val: string, maxVal?: number, maxDecimals = 2): string {
  if (!val) return ''
  let cleaned = String(val).replace(/[^0-9.]/g, '')
  const parts = cleaned.split('.')
  if (parts.length > 2) {
    cleaned = parts[0] + '.' + parts.slice(1).join('')
  }
  if (parts.length >= 2 && parts[1].length > maxDecimals) {
    cleaned = parts[0] + '.' + parts[1].slice(0, maxDecimals)
  }
  if (cleaned === '.') return '0.'
  if (maxVal !== undefined && cleaned !== '') {
    const num = parseFloat(cleaned)
    if (!isNaN(num) && num > maxVal) {
      return String(maxVal)
    }
  }
  return cleaned
}

/**
 * Keydown handler for Blood Pressure fields (digits and one '/' only, e.g., 120/80).
 */
export function blockNonBpKeyDown(e: React.KeyboardEvent<any>): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (['Backspace', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete', 'Home', 'End', 'Escape'].includes(e.key)) {
    return
  }
  if (e.key === '/') {
    const current = (e.currentTarget as HTMLInputElement)?.value || ''
    if (current.includes('/') || current.length === 0) {
      e.preventDefault()
    }
    return
  }
  if (!/^[0-9]$/.test(e.key)) {
    e.preventDefault()
  }
}

/**
 * Sanitizes Blood Pressure input to digits + single slash (max 3 digits / 3 digits).
 */
export function sanitizeBpInput(val: string): string {
  if (!val) return ''
  const cleaned = String(val).replace(/[^0-9/]/g, '')
  const parts = cleaned.split('/')
  if (parts.length === 1) {
    return parts[0].slice(0, 3)
  }
  return `${parts[0].slice(0, 3)}/${parts.slice(1).join('').slice(0, 3)}`
}

