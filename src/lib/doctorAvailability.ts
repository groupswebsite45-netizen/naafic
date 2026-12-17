import prisma from '@/lib/prisma'

export const DEFAULT_DOCTOR_SLOTS = [
  '08:30 AM',
  '09:00 AM',
  '09:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '02:00 PM',
  '02:30 PM',
  '03:00 PM',
  '03:30 PM',
  '04:00 PM',
  '04:30 PM',
]

export const ALL_WEEK_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const
export const DEFAULT_WORKING_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']

export interface DoctorAvailabilityRecord {
  doctor_id: number
  doctor_name: string
  is_available: boolean
  available_slots: string[]
  working_days: string[]
  hours_summary: string
  unavailable_note: string
  updated_at?: string | null
}

const JS_DAY_TO_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SHORT_DAY_FULL: Record<string, string> = {
  Sat: 'Saturday (Sabti)',
  Sun: 'Sunday (Axad)',
  Mon: 'Monday (Isniin)',
  Tue: 'Tuesday (Talaado)',
  Wed: 'Wednesday (Arbaco)',
  Thu: 'Thursday (Khamiis)',
  Fri: 'Friday (Jimco)',
}

export function getWeekdayShortFromDate(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim())
  if (!m) return ''
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return JS_DAY_TO_SHORT[d.getUTCDay()] || ''
}

export function getWeekdayDisplayName(shortDay: string): string {
  return SHORT_DAY_FULL[shortDay] || shortDay
}

export function formatDoctorHoursSummary(slots: string[]): string {
  if (!Array.isArray(slots) || slots.length === 0) return 'Not Available'
  if (slots.length === 1) return slots[0]
  return `${slots[0]} – ${slots[slots.length - 1]}`
}

let tableEnsured = false

export async function ensureDoctorAvailabilityTable(): Promise<void> {
  if (tableEnsured) return
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS doctor_booking_schedules (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        doctor_id INT NOT NULL UNIQUE,
        doctor_name VARCHAR(255) NOT NULL,
        is_available TINYINT(1) NOT NULL DEFAULT 1,
        available_slots TEXT NOT NULL,
        unavailable_note VARCHAR(255) NULL,
        created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        INDEX idx_doctor_avail_name (doctor_name)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)
    tableEnsured = true
  } catch (err) {
    console.warn('ensureDoctorAvailabilityTable warning:', err)
  }
}

export function normalizeSlotLabel(raw: string): string {
  return String(raw || '').trim().replace(/\s+/g, ' ').toUpperCase()
}

function normalizeWorkingDays(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_WORKING_DAYS]
  const validSet = new Set<string>(ALL_WEEK_DAYS)
  const cleaned = raw
    .map((d) => String(d || '').trim().slice(0, 3))
    .map((d) => d.charAt(0).toUpperCase() + d.slice(1).toLowerCase())
    .filter((d) => validSet.has(d))
  return Array.from(new Set(cleaned))
}

function parseScheduleJson(raw: unknown): { slots: string[]; days: string[] } {
  if (Array.isArray(raw)) {
    return {
      slots: Array.from(new Set(raw.map((s) => normalizeSlotLabel(String(s))).filter(Boolean))),
      days: [...DEFAULT_WORKING_DAYS],
    }
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return {
          slots: Array.from(new Set(parsed.map((s) => normalizeSlotLabel(String(s))).filter(Boolean))),
          days: [...DEFAULT_WORKING_DAYS],
        }
      }
      if (parsed && typeof parsed === 'object') {
        const slots: string[] = Array.isArray((parsed as any).slots)
          ? Array.from(new Set<string>((parsed as any).slots.map((s: any) => normalizeSlotLabel(String(s))).filter(Boolean)))
          : [...DEFAULT_DOCTOR_SLOTS]
        const days = Array.isArray((parsed as any).days)
          ? normalizeWorkingDays((parsed as any).days)
          : [...DEFAULT_WORKING_DAYS]
        return { slots, days }
      }
    } catch {}
  }
  return { slots: [...DEFAULT_DOCTOR_SLOTS], days: [...DEFAULT_WORKING_DAYS] }
}

export async function getDoctorAvailability(
  doctorId?: number | null,
  doctorName?: string | null
): Promise<DoctorAvailabilityRecord> {
  await ensureDoctorAvailabilityTable()

  let rows: any[] = []
  if (doctorId) {
    rows = (await prisma.$queryRawUnsafe(
      `SELECT doctor_id, doctor_name, is_available, available_slots, unavailable_note, updated_at FROM doctor_booking_schedules WHERE doctor_id = ? LIMIT 1`,
      Number(doctorId)
    )) as any[]
  }
  if (rows.length === 0 && doctorName) {
    rows = (await prisma.$queryRawUnsafe(
      `SELECT doctor_id, doctor_name, is_available, available_slots, unavailable_note, updated_at FROM doctor_booking_schedules WHERE LOWER(TRIM(doctor_name)) = LOWER(TRIM(?)) LIMIT 1`,
      String(doctorName)
    )) as any[]
  }

  if (rows.length > 0) {
    const r = rows[0]
    const { slots, days } = parseScheduleJson(r.available_slots)
    const isAvail = Boolean(Number(r.is_available)) && slots.length > 0 && days.length > 0
    return {
      doctor_id: Number(r.doctor_id),
      doctor_name: String(r.doctor_name || doctorName || ''),
      is_available: isAvail,
      available_slots: slots,
      working_days: days,
      hours_summary: isAvail ? formatDoctorHoursSummary(slots) : 'Not Available',
      unavailable_note: r.unavailable_note ? String(r.unavailable_note) : '',
      updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : null,
    }
  }

  // Default: doctor is available Sat-Thu with standard clinic slots until they customize
  return {
    doctor_id: Number(doctorId || 0),
    doctor_name: String(doctorName || ''),
    is_available: true,
    available_slots: [...DEFAULT_DOCTOR_SLOTS],
    working_days: [...DEFAULT_WORKING_DAYS],
    hours_summary: formatDoctorHoursSummary(DEFAULT_DOCTOR_SLOTS),
    unavailable_note: '',
    updated_at: null,
  }
}

export async function getAllDoctorAvailabilities(): Promise<Map<number, DoctorAvailabilityRecord>> {
  await ensureDoctorAvailabilityTable()
  const map = new Map<number, DoctorAvailabilityRecord>()
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT doctor_id, doctor_name, is_available, available_slots, unavailable_note, updated_at FROM doctor_booking_schedules`
    )) as any[]
    for (const r of rows) {
      const { slots, days } = parseScheduleJson(r.available_slots)
      const docId = Number(r.doctor_id)
      const isAvail = Boolean(Number(r.is_available)) && slots.length > 0 && days.length > 0
      map.set(docId, {
        doctor_id: docId,
        doctor_name: String(r.doctor_name || ''),
        is_available: isAvail,
        available_slots: slots,
        working_days: days,
        hours_summary: isAvail ? formatDoctorHoursSummary(slots) : 'Not Available',
        unavailable_note: r.unavailable_note ? String(r.unavailable_note) : '',
        updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : null,
      })
    }
  } catch (err) {
    console.warn('getAllDoctorAvailabilities warning:', err)
  }
  return map
}

export async function saveDoctorAvailability(input: {
  doctor_id: number
  doctor_name: string
  is_available: boolean
  available_slots: string[]
  working_days?: string[]
  unavailable_note?: string | null
}): Promise<DoctorAvailabilityRecord> {
  await ensureDoctorAvailabilityTable()

  const cleanSlots = Array.from(
    new Set(
      (Array.isArray(input.available_slots) ? input.available_slots : [])
        .map((s) => normalizeSlotLabel(String(s)))
        .filter((s) => s.length >= 4 && s.length <= 25)
    )
  )
  const cleanDays = input.working_days !== undefined
    ? normalizeWorkingDays(input.working_days)
    : [...DEFAULT_WORKING_DAYS]
  const effectiveAvailable = Boolean(input.is_available) && cleanSlots.length > 0 && cleanDays.length > 0
  const cleanNote = String(input.unavailable_note || '').trim().slice(0, 240)
  const payloadJson = JSON.stringify({ slots: cleanSlots, days: cleanDays })

  await prisma.$executeRawUnsafe(
    `
    INSERT INTO doctor_booking_schedules (doctor_id, doctor_name, is_available, available_slots, unavailable_note, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, NOW(3), NOW(3))
    ON DUPLICATE KEY UPDATE
      doctor_name = VALUES(doctor_name),
      is_available = VALUES(is_available),
      available_slots = VALUES(available_slots),
      unavailable_note = VALUES(unavailable_note),
      updated_at = NOW(3)
    `,
    Number(input.doctor_id),
    String(input.doctor_name).trim(),
    effectiveAvailable ? 1 : 0,
    payloadJson,
    cleanNote || null
  )

  return {
    doctor_id: Number(input.doctor_id),
    doctor_name: String(input.doctor_name).trim(),
    is_available: effectiveAvailable,
    available_slots: cleanSlots,
    working_days: cleanDays,
    hours_summary: effectiveAvailable ? formatDoctorHoursSummary(cleanSlots) : 'Not Available',
    unavailable_note: cleanNote,
    updated_at: new Date().toISOString(),
  }
}
