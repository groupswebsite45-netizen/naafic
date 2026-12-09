export type UserRoleType =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'DOCTOR'
  | 'NURSE'
  | 'PHARMACIST'
  | 'LAB_TECHNICIAN'
  | 'RADIOLOGIST'
  | 'ACCOUNTANT'
  | 'RECEPTIONIST'
  | 'PATIENT'

export const ROLE_TO_ENUM: Record<string, UserRoleType> = {
  // Super Admin
  'SUPER ADMINISTRATOR': 'SUPER_ADMIN',
  'SUPER_ADMINISTRATOR': 'SUPER_ADMIN',
  'SUPER ADMIN': 'SUPER_ADMIN',
  'SUPER_ADMIN': 'SUPER_ADMIN',

  // Admin
  'ADMIN': 'ADMIN',
  'ADMINISTRATOR': 'ADMIN',

  // Doctor
  'DOCTOR': 'DOCTOR',
  'PHYSICIAN': 'DOCTOR',

  // Nurse
  'NURSE': 'NURSE',
  'NURSE SUPERVISOR': 'NURSE',
  'NURSE_SUPERVISOR': 'NURSE',

  // Pharmacist
  'PHARMACIST': 'PHARMACIST',
  'PHARMACY': 'PHARMACIST',

  // Lab Technician
  'LAB TECHNICIAN': 'LAB_TECHNICIAN',
  'LAB_TECHNICIAN': 'LAB_TECHNICIAN',
  'LAB': 'LAB_TECHNICIAN',
  'LABORATORY': 'LAB_TECHNICIAN',

  // Radiologist / Imaging
  'RADIOLOGIST': 'RADIOLOGIST',
  'RADIOLOGY': 'RADIOLOGIST',
  'RADIOLOGIST / X-RAY': 'RADIOLOGIST',
  'RADIOLOGIST / XRAY': 'RADIOLOGIST',
  'RADIOLOGIST/X-RAY': 'RADIOLOGIST',
  'RADIOLOGIST/XRAY': 'RADIOLOGIST',
  'RADIOLOGIST_/_X-RAY': 'RADIOLOGIST',
  'RADIOLOGIST_/_XRAY': 'RADIOLOGIST',
  'RADIOLOGY & IMAGING': 'RADIOLOGIST',
  'RADIOLOGY_&_IMAGING': 'RADIOLOGIST',
  'RADIOLOGY AND IMAGING': 'RADIOLOGIST',
  'XRAY_TECHNICIAN': 'RADIOLOGIST',
  'XRAY TECHNICIAN': 'RADIOLOGIST',
  'X-RAY TECHNICIAN': 'RADIOLOGIST',
  'X-RAY': 'RADIOLOGIST',
  'XRAY': 'RADIOLOGIST',
  'IMAGING': 'RADIOLOGIST',

  // Accountant
  'ACCOUNTANT': 'ACCOUNTANT',
  'FINANCE': 'ACCOUNTANT',

  // Receptionist
  'RECEPTIONIST': 'RECEPTIONIST',
  'RECEPTION': 'RECEPTIONIST',
  'FRONT DESK': 'RECEPTIONIST',
  'FRONT_DESK': 'RECEPTIONIST',

  // Patient
  'PATIENT': 'PATIENT',
}

export const ENUM_TO_DISPLAY: Record<UserRoleType, string> = {
  SUPER_ADMIN: 'Super Administrator',
  ADMIN: 'Admin',
  DOCTOR: 'Doctor',
  NURSE: 'Nurse',
  PHARMACIST: 'Pharmacist',
  LAB_TECHNICIAN: 'Lab Technician',
  RADIOLOGIST: 'Radiologist',
  ACCOUNTANT: 'Accountant',
  RECEPTIONIST: 'Receptionist',
  PATIENT: 'Patient',
}

export function parseUserRole(roleIn: any): UserRoleType {
  if (!roleIn) return 'ADMIN'
  if (typeof roleIn === 'string') {
    const cleaned = roleIn.trim().toUpperCase()
    if (ROLE_TO_ENUM[cleaned]) return ROLE_TO_ENUM[cleaned]
    const cleanedUnderscore = cleaned.replace(/\s+/g, '_')
    if (ROLE_TO_ENUM[cleanedUnderscore]) return ROLE_TO_ENUM[cleanedUnderscore]

    // Fallback keyword matching to prevent accidental 'ADMIN' assignment
    if (cleaned.includes('RADIO') || cleaned.includes('XRAY') || cleaned.includes('X-RAY') || cleaned.includes('IMAGING')) return 'RADIOLOGIST'
    if (cleaned.includes('DOC') || cleaned.includes('PHYSICIAN')) return 'DOCTOR'
    if (cleaned.includes('NURS')) return 'NURSE'
    if (cleaned.includes('PHARM')) return 'PHARMACIST'
    if (cleaned.includes('LAB')) return 'LAB_TECHNICIAN'
    if (cleaned.includes('RECEPT') || cleaned.includes('FRONT DESK') || cleaned.includes('FRONT_DESK')) return 'RECEPTIONIST'
    if (cleaned.includes('ACCOUNT') || cleaned.includes('FINANCE')) return 'ACCOUNTANT'
    if (cleaned.includes('SUPER')) return 'SUPER_ADMIN'
    if (cleaned.includes('ADMIN')) return 'ADMIN'
    if (cleaned.includes('PATIENT')) return 'PATIENT'
  }
  return 'ADMIN'
}

export function formatUserRole(roleObj: any): string {
  if (!roleObj) return 'Admin'
  const parsed = parseUserRole(roleObj)
  return ENUM_TO_DISPLAY[parsed] || String(roleObj)
}

export function normalizeRole(roleStr: string | null | undefined): string {
  if (!roleStr) return 'PATIENT'
  const clean = roleStr.toString().trim().toUpperCase().replace(/\s+/g, '_')
  if (clean === 'SUPER_ADMINISTRATOR' || clean.includes('SUPER')) return 'SUPER_ADMIN'
  if (clean.includes('RADIO') || clean.includes('XRAY') || clean.includes('X-RAY') || clean.includes('IMAGING')) return 'RADIOLOGIST'
  if (clean.includes('LAB')) return 'LAB_TECHNICIAN'
  if (clean.includes('NURSE')) return 'NURSE'
  if (clean.includes('DOC') || clean.includes('DR.')) return 'DOCTOR'
  if (clean.includes('RECEPT') || clean.includes('FRONT_DESK')) return 'RECEPTIONIST'
  if (clean.includes('PHARM')) return 'PHARMACIST'
  if (clean.includes('ACCOUNT') || clean.includes('FINANCE')) return 'ACCOUNTANT'
  if (clean.includes('ADMIN')) return 'ADMIN'
  return clean
}

export function getRoleRoute(roleStr: string | null | undefined): string {
  const r = normalizeRole(roleStr)
  if (r === 'RECEPTIONIST') return '/reception/dashboard'
  if (r === 'DOCTOR') return '/doctor/dashboard'
  if (r === 'NURSE' || r === 'NURSE_SUPERVISOR') return '/nurse/dashboard'
  if (r === 'LAB_TECHNICIAN') return '/lab/dashboard'
  if (r === 'PHARMACIST') return '/pharmacy/dashboard'
  if (r === 'RADIOLOGIST' || r.includes('RADIO') || r.includes('XRAY')) return '/radiology/dashboard'
  if (r === 'ADMIN' || r === 'SUPER_ADMIN') return '/admin/dashboard'
  return '/role/dashboard'
}

export function cleanScanType(str: string | null | undefined): string {
  if (!str) return 'Radiology Scan'
  let cleaned = str.trim()
  cleaned = cleaned.replace(/(X-Ray:\s*)+/gi, 'X-Ray: ')
  cleaned = cleaned.replace(/(CT Scan:\s*|CT:\s*)+/gi, 'CT Scan: ')
  cleaned = cleaned.replace(/(MRI:\s*)+/gi, 'MRI: ')
  cleaned = cleaned.replace(/(Ultrasound:\s*|US:\s*)+/gi, 'Ultrasound: ')
  cleaned = cleaned.replace(/(Mammography:\s*)+/gi, 'Mammography: ')
  cleaned = cleaned.replace(/(Fluoroscopy:\s*)+/gi, 'Fluoroscopy: ')
  cleaned = cleaned.split(',').map(s => {
    let segment = s.trim()
    segment = segment.replace(/(X-Ray:\s*)+/gi, 'X-Ray: ')
    segment = segment.replace(/(CT Scan:\s*|CT:\s*)+/gi, 'CT Scan: ')
    segment = segment.replace(/(MRI:\s*)+/gi, 'MRI: ')
    segment = segment.replace(/(Ultrasound:\s*|US:\s*)+/gi, 'Ultrasound: ')
    segment = segment.replace(/(Mammography:\s*)+/gi, 'Mammography: ')
    segment = segment.replace(/(Fluoroscopy:\s*)+/gi, 'Fluoroscopy: ')
    return segment
  }).filter(Boolean).join(', ')
  return cleaned
}

export function validateRealEmail(email: string): { valid: boolean; error?: string } {
  if (!email || !email.trim()) {
    return { valid: false, error: 'Email address is required.' }
  }

  const clean = email.trim().toLowerCase()

  // Standard RFC 5322 Compliant Email Syntax Check
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,63}$/
  if (!emailRegex.test(clean)) {
    return { valid: false, error: 'Invalid email address format (e.g. name@gmail.com or user@hospital.so).' }
  }

  const [userPart, domainPart] = clean.split('@')

  // Rule 1: Username before @ must be at least 2 characters long
  if (userPart.length < 2) {
    return { valid: false, error: 'Email username before @ must be at least 2 characters long.' }
  }

  // Rule 2: Cannot be pure digits only without any letters or symbols (e.g., 123456@gmail.com)
  if (/^\d+$/.test(userPart)) {
    return { valid: false, error: 'Email username cannot be pure numbers only.' }
  }

  // Rule 3: Must contain a valid Top-Level Domain (TLD) with 2+ characters
  const domainParts = domainPart.split('.')
  const tld = domainParts[domainParts.length - 1]
  if (!tld || tld.length < 2) {
    return { valid: false, error: 'Email domain must have a valid extension (e.g. .com, .so, .net).' }
  }

  // Rule 4: Block known disposable / temporary fake email services
  const disposableDomains = [
    'tempmail.com', 'mailinator.com', 'guerrillamail.com', '10minutemail.com',
    'trashmail.com', 'yopmail.com', 'dispostable.com', 'getnada.com',
    'fake.com', 'example.com', 'test.com', 'dummy.com', 'invalid.com', 'fakemail.com'
  ]
  if (disposableDomains.includes(domainPart)) {
    return { valid: false, error: `Disposable email domain @${domainPart} is not allowed.` }
  }

  return { valid: true }
}
