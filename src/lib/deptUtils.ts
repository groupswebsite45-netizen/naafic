export function normalizeDept(dept?: string | null, role?: string | null): string {
  const d = (dept || '').toLowerCase()
  const r = (role || '').toUpperCase()

  if (d.includes('pharm') || r === 'PHARMACIST') return 'Pharmacy'
  if (d.includes('recept') || d.includes('front') || d.includes('admiss') || r === 'RECEPTIONIST') return 'Reception'
  if (d.includes('doc') || d.includes('cardio') || d.includes('medic') || d.includes('surg') || d.includes('pediat') || d.includes('ortho') || d.includes('clinic') || r === 'DOCTOR') return 'Doctors'
  if (d.includes('nurs') || d.includes('mater') || d.includes('icu') || d.includes('triage') || d.includes('ward') || r === 'NURSE') return 'Nurses'
  if (d.includes('lab') || r === 'LAB_TECHNICIAN') return 'Laboratory'
  if (d.includes('radio') || d.includes('imag') || d.includes('x-ray') || d.includes('ct') || r === 'RADIOLOGIST') return 'Radiology'
  if (d.includes('admin') || r === 'ADMIN' || r === 'SUPER_ADMIN') return 'Administration'
  if (d === 'all' || d.includes('staff')) return 'ALL'
  return dept ? dept.trim() : 'General'
}

export function getDeptSlug(dept?: string | null, role?: string | null): string {
  const norm = normalizeDept(dept, role)
  if (norm === 'Administration') return 'admin'
  return norm.toLowerCase()
}

export const STANDARD_DEPARTMENTS: Array<{
  slug: string
  name: string
  label: string
  deptName: string
}> = [
  { slug: 'reception', name: 'Frontdesk & Reception', label: 'Reception', deptName: 'Reception' },
  { slug: 'pharmacy', name: 'Central Pharmacy', label: 'Pharmacy', deptName: 'Pharmacy' },
  { slug: 'doctors', name: 'Doctors & Specialists', label: 'Doctors', deptName: 'Doctors' },
  { slug: 'nurses', name: 'Nursing Department', label: 'Nurses', deptName: 'Nurses' },
  { slug: 'laboratory', name: 'Diagnostic Laboratory', label: 'Laboratory', deptName: 'Laboratory' },
  { slug: 'radiology', name: 'Radiology & Imaging', label: 'Radiology', deptName: 'Radiology' },
  { slug: 'admin', name: 'Administration', label: 'Administration', deptName: 'Administration' }
]
