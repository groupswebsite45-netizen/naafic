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

export interface UpcomingDoctorDate {
  date: string        // YYYY-MM-DD
  dayShort: string    // Sat, Sun, ...
  soDay: string       // Sabti, Axad, ...
  label: string       // Sat, Dec 19
  slotsCount: number
  hoursSummary: string
}

export interface DoctorAvailabilityRecord {
  doctor_id: number
  doctor_name: string
  is_available: boolean
  available_slots: string[]
  working_days: string[]
  day_slots: Record<string, string[]>
  hours_summary: string
  unavailable_note: string
  updated_at?: string | null
}

const JS_DAY_TO_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SHORT_DAY_SO: Record<string, string> = {
  Sat: 'Sabti',
  Sun: 'Axad',
  Mon: 'Isniin',
  Tue: 'Talaado',
  Wed: 'Arbaco',
  Thu: 'Khamiis',
  Fri: 'Jimco',
}
const SHORT_DAY_FULL: Record<string, string> = {
  Sat: 'Saturday (Sabti)',
  Sun: 'Sunday (Axad)',
  Mon: 'Monday (Isniin)',
  Tue: 'Tuesday (Talaado)',
  Wed: 'Wednesday (Arbaco)',
  Thu: 'Thursday (Khamiis)',
  Fri: 'Friday (Jimco)',
}
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function getHospitalTodayDateStr(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Mogadishu',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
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

export function getWeekdaySomaliName(shortDay: string): string {
  return SHORT_DAY_SO[shortDay] || shortDay
}

export function normalizeSlotLabel(raw: string): string {
  return String(raw || '').trim().replace(/\s+/g, ' ').toUpperCase()
}

function slotSortValue(slot: string): number {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(slot.trim())
  if (!m) return 9999
  let h = Number(m[1])
  const min = Number(m[2])
  const ampm = (m[3] || '').toUpperCase()
  if (ampm === 'PM' && h < 12) h += 12
  if (ampm === 'AM' && h === 12) h = 0
  return h * 60 + min
}

function cleanSlotArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const unique = Array.from(
    new Set<string>(
      raw
        .map((s) => normalizeSlotLabel(String(s)))
        .filter((s) => s.length >= 4 && s.length <= 25)
    )
  )
  return unique.sort((a, b) => slotSortValue(a) - slotSortValue(b))
}

export function formatDoctorHoursSummary(slots: string[]): string {
  if (!Array.isArray(slots) || slots.length === 0) return 'Not Available'
  const sorted = [...slots].sort((a, b) => slotSortValue(a) - slotSortValue(b))
  if (sorted.length === 1) return sorted[0]
  return `${sorted[0]} – ${sorted[sorted.length - 1]}`
}

function normalizeWorkingDays(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_WORKING_DAYS]
  const validSet = new Set<string>(ALL_WEEK_DAYS)
  const cleaned = raw
    .map((d) => String(d || '').trim().slice(0, 3))
    .map((d) => d.charAt(0).toUpperCase() + d.slice(1).toLowerCase())
    .filter((d) => validSet.has(d))
  const unique = Array.from(new Set(cleaned))
  return ALL_WEEK_DAYS.filter((d) => unique.includes(d))
}

function buildDefaultDaySlots(days: string[], slots: string[]): Record<string, string[]> {
  const map: Record<string, string[]> = {}
  for (const d of ALL_WEEK_DAYS) {
    if (days.includes(d)) {
      map[d] = [...slots]
    }
  }
  return map
}

function normalizeDaySlotsMap(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const d of ALL_WEEK_DAYS) {
    const val = (raw as Record<string, unknown>)[d]
    if (Array.isArray(val)) {
      const cleaned = cleanSlotArray(val)
      if (cleaned.length > 0) {
        out[d] = cleaned
      }
    }
  }
  return out
}

function parseScheduleJson(raw: unknown): {
  slots: string[]
  days: string[]
  daySlots: Record<string, string[]>
} {
  if (Array.isArray(raw)) {
    const slots = cleanSlotArray(raw)
    const days = [...DEFAULT_WORKING_DAYS]
    return { slots, days, daySlots: buildDefaultDaySlots(days, slots) }
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        const slots = cleanSlotArray(parsed)
        const days = [...DEFAULT_WORKING_DAYS]
        return { slots, days, daySlots: buildDefaultDaySlots(days, slots) }
      }
      if (parsed && typeof parsed === 'object') {
        const hasDaySlots = Boolean((parsed as any).day_slots && typeof (parsed as any).day_slots === 'object')
        if (hasDaySlots) {
          const daySlots = normalizeDaySlotsMap((parsed as any).day_slots)
          const days = ALL_WEEK_DAYS.filter((d) => Array.isArray(daySlots[d]) && daySlots[d].length > 0)
          const unionSlots = cleanSlotArray(days.flatMap((d) => daySlots[d] || []))
          return { slots: unionSlots, days, daySlots }
        }
        const slots = Array.isArray((parsed as any).slots)
          ? cleanSlotArray((parsed as any).slots)
          : [...DEFAULT_DOCTOR_SLOTS]
        const days = Array.isArray((parsed as any).days)
          ? normalizeWorkingDays((parsed as any).days)
          : [...DEFAULT_WORKING_DAYS]
        return { slots, days, daySlots: buildDefaultDaySlots(days, slots) }
      }
    } catch {}
  }
  const slots = [...DEFAULT_DOCTOR_SLOTS]
  const days = [...DEFAULT_WORKING_DAYS]
  return { slots, days, daySlots: buildDefaultDaySlots(days, slots) }
}

export function getSlotsForDay(record: Pick<DoctorAvailabilityRecord, 'is_available' | 'working_days' | 'day_slots' | 'available_slots'>, dayShort: string): string[] {
  if (!record.is_available) return []
  if (!dayShort || !record.working_days.includes(dayShort)) return []
  if (record.day_slots && Array.isArray(record.day_slots[dayShort])) {
    return record.day_slots[dayShort]
  }
  return record.available_slots || []
}

export function getUpcomingAvailableDates(
  record: Pick<DoctorAvailabilityRecord, 'is_available' | 'working_days' | 'day_slots' | 'available_slots'>,
  horizonDays = 7
): UpcomingDoctorDate[] {
  if (!record.is_available || !record.working_days || record.working_days.length === 0) return []
  const todayStr = getHospitalTodayDateStr()
  const [y, m, d] = todayStr.split('-').map(Number)
  const baseUtc = Date.UTC(y, m - 1, d)
  const results: UpcomingDoctorDate[] = []

  for (let offset = 0; offset < horizonDays; offset++) {
    const dt = new Date(baseUtc + offset * 86400000)
    const yy = dt.getUTCFullYear()
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
    const dd = String(dt.getUTCDate()).padStart(2, '0')
    const dateStr = `${yy}-${mm}-${dd}`
    const dayShort = JS_DAY_TO_SHORT[dt.getUTCDay()]
    const daySlots = getSlotsForDay(record, dayShort)
    if (daySlots.length > 0) {
      results.push({
        date: dateStr,
        dayShort,
        soDay: getWeekdaySomaliName(dayShort),
        label: `${dayShort}, ${MONTH_SHORT[dt.getUTCMonth()]} ${dt.getUTCDate()}`,
        slotsCount: daySlots.length,
        hoursSummary: formatDoctorHoursSummary(daySlots),
      })
    }
  }
  return results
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
    const { slots, days, daySlots } = parseScheduleJson(r.available_slots)
    const isAvail = Boolean(Number(r.is_available)) && slots.length > 0 && days.length > 0
    return {
      doctor_id: Number(r.doctor_id),
      doctor_name: String(r.doctor_name || doctorName || ''),
      is_available: isAvail,
      available_slots: slots,
      working_days: days,
      day_slots: daySlots,
      hours_summary: isAvail ? formatDoctorHoursSummary(slots) : 'Not Available',
      unavailable_note: r.unavailable_note ? String(r.unavailable_note) : '',
      updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : null,
    }
  }

  const defaultDays = [...DEFAULT_WORKING_DAYS]
  const defaultSlots = [...DEFAULT_DOCTOR_SLOTS]
  return {
    doctor_id: Number(doctorId || 0),
    doctor_name: String(doctorName || ''),
    is_available: true,
    available_slots: defaultSlots,
    working_days: defaultDays,
    day_slots: buildDefaultDaySlots(defaultDays, defaultSlots),
    hours_summary: formatDoctorHoursSummary(defaultSlots),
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
      const { slots, days, daySlots } = parseScheduleJson(r.available_slots)
      const docId = Number(r.doctor_id)
      const isAvail = Boolean(Number(r.is_available)) && slots.length > 0 && days.length > 0
      map.set(docId, {
        doctor_id: docId,
        doctor_name: String(r.doctor_name || ''),
        is_available: isAvail,
        available_slots: slots,
        working_days: days,
        day_slots: daySlots,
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
  available_slots?: string[]
  working_days?: string[]
  day_slots?: Record<string, string[]>
  unavailable_note?: string | null
}): Promise<DoctorAvailabilityRecord> {
  await ensureDoctorAvailabilityTable()

  let cleanDaySlots: Record<string, string[]> = {}
  let cleanDays: string[] = []
  let cleanSlots: string[] = []

  if (input.day_slots && typeof input.day_slots === 'object') {
    cleanDaySlots = normalizeDaySlotsMap(input.day_slots)
    cleanDays = ALL_WEEK_DAYS.filter((d) => Array.isArray(cleanDaySlots[d]) && cleanDaySlots[d].length > 0)
    cleanSlots = cleanSlotArray(cleanDays.flatMap((d) => cleanDaySlots[d] || []))
  } else {
    cleanSlots = cleanSlotArray(input.available_slots || [])
    cleanDays = input.working_days !== undefined ? normalizeWorkingDays(input.working_days) : [...DEFAULT_WORKING_DAYS]
    cleanDaySlots = buildDefaultDaySlots(cleanDays, cleanSlots)
  }

  const effectiveAvailable = Boolean(input.is_available) && cleanSlots.length > 0 && cleanDays.length > 0
  const cleanNote = String(input.unavailable_note || '').trim().slice(0, 240)
  const payloadJson = JSON.stringify({
    slots: cleanSlots,
    days: cleanDays,
    day_slots: cleanDaySlots,
  })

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
    day_slots: cleanDaySlots,
    hours_summary: effectiveAvailable ? formatDoctorHoursSummary(cleanSlots) : 'Not Available',
    unavailable_note: cleanNote,
    updated_at: new Date().toISOString(),
  }
}
