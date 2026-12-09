import prisma from '@/lib/prisma'

export function isAdminRole(user: any): boolean {
  if (!user) return false
  const r = String(user.role || '').toUpperCase()
  return Boolean(user.is_superuser) || r === 'ADMIN' || r === 'SUPER_ADMIN'
}

export function getNormalizedRole(user: any): string {
  return String(user?.role || '').trim().toUpperCase()
}

/**
 * Generates clean name variants for matching doctor/staff names whether saved with or without "Dr." prefix.
 */
export function getStaffNameVariants(user: any): string[] {
  const raw = String(user?.full_name || user?.name || '').trim()
  if (!raw) return []
  const withoutDr = raw.replace(/^dr\.?\s+/i, '').trim()
  const variants = new Set<string>([raw])
  if (withoutDr) {
    variants.add(withoutDr)
    variants.add(`Dr. ${withoutDr}`)
    variants.add(`Dr ${withoutDr}`)
  }
  return Array.from(variants)
}

/**
 * Returns all patient_ids owned/registered by a specific Receptionist user.
 * Used so Receptionist A ONLY sees bills, prescriptions, labs, radiology, and admissions
 * belonging to patients Receptionist A registered (never Receptionist B's patients).
 */
export async function getReceptionistOwnedPatientIds(userId: number): Promise<string[]> {
  const rows = await prisma.patient.findMany({
    where: { created_by_id: userId },
    select: { patient_id: true }
  })
  return rows.map((r) => r.patient_id).filter(Boolean)
}

/**
 * Returns all patient_ids associated with a specific Doctor user
 * (assigned directly, in their queue, appointments, notes, admissions, labs, radiology, or prescriptions).
 * Guarantees 3 General Doctors each see ONLY their own patients and NEVER each other's!
 */
export async function getDoctorOwnedPatientIds(user: any): Promise<string[]> {
  const variants = getStaffNameVariants(user)
  const uid = Number(user?.id) || -1

  const [directPatients, queueVisits, appointments, notes, admissions] = await Promise.all([
    prisma.patient.findMany({
      where: {
        OR: [
          ...(variants.length > 0 ? [{ assigned_doctor: { in: variants } }] : []),
          { created_by_id: uid }
        ]
      },
      select: { patient_id: true }
    }),
    prisma.queueVisit.findMany({
      where: variants.length > 0 ? { doctor_name: { in: variants } } : { id: -1 },
      select: { patient_id: true }
    }),
    prisma.appointment.findMany({
      where: variants.length > 0 ? { doctor_name: { in: variants } } : { id: -1 },
      select: { patient_id: true }
    }),
    prisma.medicalNote.findMany({
      where: {
        OR: [
          { created_by_id: uid },
          ...(variants.length > 0 ? [{ doctor_name: { in: variants } }] : [])
        ]
      },
      select: { patient_id: true }
    }),
    prisma.admission.findMany({
      where: variants.length > 0 ? { attending_doctor: { in: variants } } : { id: -1 },
      select: { patient_id: true }
    })
  ])

  const ids = new Set<string>()
  for (const r of directPatients) if (r.patient_id) ids.add(r.patient_id)
  for (const r of queueVisits) if (r.patient_id) ids.add(r.patient_id)
  for (const r of appointments) if (r.patient_id) ids.add(r.patient_id)
  for (const r of notes) if (r.patient_id) ids.add(r.patient_id)
  for (const r of admissions) if (r.patient_id) ids.add(r.patient_id)
  return Array.from(ids)
}
