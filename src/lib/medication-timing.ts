/**
 * Medication Administration Record (MAR) Timing & Interval Calculation Engine
 * 
 * Handles:
 * - Dynamic interval calculation (e.g. q8h / 8 hours, q12h / BD, q6h, OD / 24h)
 * - Elapsed time and cooldown tracking
 * - Automatic "Give Dose" re-eligibility when the interval passes
 * - Day-only vs Night-only shift locking and window restrictions
 * - Real-time countdowns and progress tracking
 */

export interface MedicationTimingInfo {
  status: 'DUE_NOW' | 'DUE_AGAIN' | 'COOLDOWN' | 'LOCKED_DAY' | 'LOCKED_NIGHT'
  canAdminister: boolean
  intervalHours: number
  isNightOnly: boolean
  isDayOnly: boolean
  lastGivenRecord: any | null
  lastGivenAt: Date | null
  nextDueAt: Date | null
  elapsedHours: number
  elapsedMinutes: number
  remainingHours: number
  remainingMinutes: number
  cooldownProgressPercent: number // 0 to 100
  timeOfDayLockReason: string | null
  badgeText: string
  badgeVariant: 'due' | 'cooldown' | 'locked_day' | 'locked_night' | 'neutral'
  buttonLabel: string
  scheduledSlots: { slotTime: string; label: string; isNight: boolean; isCurrent: boolean }[]
  currentShift: 'DAY' | 'NIGHT'
}

/**
 * Parse frequency and instructions to extract interval in hours and time-of-day restrictions
 */
export function parseMedicationIntervalHours(
  frequencyStr: string = '',
  instructionsStr: string = ''
): {
  intervalHours: number
  isNightOnly: boolean
  isDayOnly: boolean
} {
  const text = `${frequencyStr} ${instructionsStr}`.toLowerCase()

  // 1. Check Night-only restrictions (QHS, Bedtime, Night, Nocturnal, Habeen)
  const hasNightKw = (
    text.includes('night') ||
    text.includes('bedtime') ||
    text.includes('qhs') ||
    text.includes('hs') ||
    text.includes('nocturnal') ||
    text.includes('evening') ||
    text.includes('habeen') ||
    text.includes('q.h.s') ||
    text.includes('10:00 pm') ||
    text.includes('22:00')
  )
  const isMultiDose = (
    text.includes('twice') ||
    text.includes('2 times') ||
    text.includes('tds') ||
    text.includes('tid') ||
    text.includes('three times') ||
    text.includes('3 times') ||
    text.includes('qid') ||
    text.includes('four times') ||
    text.includes('4 times') ||
    text.includes('day and night') ||
    text.includes('bd') ||
    text.includes('bid') ||
    text.includes('every 8') ||
    text.includes('every 6') ||
    text.includes('every 4') ||
    text.includes('every 12')
  )
  const isNightOnly = hasNightKw && !isMultiDose

  // 2. Check Day/Morning-only restrictions (Mane, Morning, Daytime, Malin, Breakfast)
  const hasDayKw = (
    text.includes('morning') ||
    text.includes('mane') ||
    text.includes('breakfast') ||
    text.includes('daytime') ||
    text.includes('malin') ||
    text.includes('od (morning') ||
    text.includes('once daily morning') ||
    text.includes('08:00 am') ||
    text.includes('06:00 am')
  )
  const isDayOnly = hasDayKw && !hasNightKw && !isMultiDose

  // 3. Extract exact numeric hours if explicitly written (e.g. "every 8 hours", "after 8 hours", "q8h", "8hr", "8 hours")
  const explicitHourMatch = text.match(/(?:every|q|after|\/)\s*(\d{1,2})\s*(?:hours|hrs|hr|h)\b/) || text.match(/\b(\d{1,2})\s*(?:hours|hrs|hr|h)\b/)
  if (explicitHourMatch && explicitHourMatch[1]) {
    const parsed = parseInt(explicitHourMatch[1], 10)
    if (parsed > 0 && parsed <= 48) {
      return { intervalHours: parsed, isNightOnly, isDayOnly }
    }
  }

  // 4. Clinical standard frequency abbreviation mapping
  if (text.includes('q4h') || text.includes('every 4') || text.includes('4hr')) return { intervalHours: 4, isNightOnly, isDayOnly }
  if (text.includes('q6h') || text.includes('qid') || text.includes('four times') || text.includes('4 times') || text.includes('6hr')) return { intervalHours: 6, isNightOnly, isDayOnly }
  if (text.includes('q8h') || text.includes('tid') || text.includes('tds') || text.includes('three times') || text.includes('3 times') || text.includes('after 8 hours') || text.includes('8hr') || text.includes('every 8')) return { intervalHours: 8, isNightOnly, isDayOnly }
  if (text.includes('q12h') || text.includes('bid') || text.includes('bd') || text.includes('twice') || text.includes('2 times') || text.includes('12hr') || text.includes('every 12')) return { intervalHours: 12, isNightOnly, isDayOnly }
  if (text.includes('q24h') || text.includes('od') || text.includes('once daily') || text.includes('daily') || text.includes('24h') || isNightOnly || isDayOnly) return { intervalHours: 24, isNightOnly, isDayOnly }
  if (text.includes('stat') || text.includes('prn') || text.includes('sos') || text.includes('as needed')) return { intervalHours: 4, isNightOnly, isDayOnly }

  // Default standard hospital round interval: 8 hours (TID)
  return { intervalHours: 8, isNightOnly, isDayOnly }
}

/**
 * Get current shift and time of day info
 * Day Shift: 06:00 (6 AM) - 18:00 (6 PM)
 * Night Shift: 18:00 (6 PM) - 06:00 (6 AM)
 */
export function getCurrentShiftInfo(now: Date = new Date()): {
  currentShift: 'DAY' | 'NIGHT'
  isDaytime: boolean
  isNighttime: boolean
  currentHour: number
} {
  const currentHour = now.getHours()
  const isDaytime = currentHour >= 6 && currentHour < 18
  const isNighttime = !isDaytime

  return {
    currentShift: isDaytime ? 'DAY' : 'NIGHT',
    isDaytime,
    isNighttime,
    currentHour
  }
}

/**
 * Generate standard hospital scheduled dose slots for an interval
 */
export function generateScheduledSlots(
  intervalHours: number,
  isNightOnly: boolean,
  isDayOnly: boolean,
  now: Date = new Date()
): { slotTime: string; label: string; isNight: boolean; isCurrent: boolean }[] {
  const currentHour = now.getHours()

  if (isNightOnly) {
    return [
      { slotTime: '10:00 PM', label: 'Night / Bedtime Round (22:00)', isNight: true, isCurrent: currentHour >= 18 || currentHour < 6 }
    ]
  }

  if (isDayOnly) {
    return [
      { slotTime: '08:00 AM', label: 'Morning Round (08:00)', isNight: false, isCurrent: currentHour >= 6 && currentHour < 18 }
    ]
  }

  if (intervalHours === 4) {
    return [
      { slotTime: '06:00 AM', label: 'Morning Slot 1', isNight: false, isCurrent: currentHour >= 6 && currentHour < 10 },
      { slotTime: '10:00 AM', label: 'Mid-Morning Slot 2', isNight: false, isCurrent: currentHour >= 10 && currentHour < 14 },
      { slotTime: '02:00 PM', label: 'Afternoon Slot 3', isNight: false, isCurrent: currentHour >= 14 && currentHour < 18 },
      { slotTime: '06:00 PM', label: 'Evening Slot 4', isNight: true, isCurrent: currentHour >= 18 && currentHour < 22 },
      { slotTime: '10:00 PM', label: 'Night Slot 5', isNight: true, isCurrent: currentHour >= 22 || currentHour < 2 },
      { slotTime: '02:00 AM', label: 'Late Night Slot 6', isNight: true, isCurrent: currentHour >= 2 && currentHour < 6 }
    ]
  }

  if (intervalHours === 6) {
    return [
      { slotTime: '06:00 AM', label: 'Morning Round (06:00)', isNight: false, isCurrent: currentHour >= 6 && currentHour < 12 },
      { slotTime: '12:00 PM', label: 'Noon Round (12:00)', isNight: false, isCurrent: currentHour >= 12 && currentHour < 18 },
      { slotTime: '06:00 PM', label: 'Evening Round (18:00)', isNight: true, isCurrent: currentHour >= 18 && currentHour < 24 },
      { slotTime: '12:00 AM', label: 'Midnight Round (00:00)', isNight: true, isCurrent: currentHour >= 0 && currentHour < 6 }
    ]
  }

  if (intervalHours === 8) {
    return [
      { slotTime: '06:00 AM', label: 'Morning Round (06:00)', isNight: false, isCurrent: currentHour >= 6 && currentHour < 14 },
      { slotTime: '02:00 PM', label: 'Afternoon Round (14:00)', isNight: false, isCurrent: currentHour >= 14 && currentHour < 22 },
      { slotTime: '10:00 PM', label: 'Night Round (22:00)', isNight: true, isCurrent: currentHour >= 22 || currentHour < 6 }
    ]
  }

  if (intervalHours === 12) {
    return [
      { slotTime: '08:00 AM', label: 'Morning Round (08:00)', isNight: false, isCurrent: currentHour >= 6 && currentHour < 18 },
      { slotTime: '08:00 PM', label: 'Evening Round (20:00)', isNight: true, isCurrent: currentHour >= 18 || currentHour < 6 }
    ]
  }

  // 24 Hours / Daily
  return [
    { slotTime: '08:00 AM', label: 'Daily Round (08:00)', isNight: false, isCurrent: true }
  ]
}

/**
 * Main function to evaluate medication administration timing & eligibility
 */
export function calculateMedicationTiming(
  rx: any,
  marRecords: any[] = [],
  now: Date = new Date()
): MedicationTimingInfo {
  if (!rx) {
    return {
      status: 'DUE_NOW',
      canAdminister: true,
      intervalHours: 8,
      isNightOnly: false,
      isDayOnly: false,
      lastGivenRecord: null,
      lastGivenAt: null,
      nextDueAt: now,
      elapsedHours: 0,
      elapsedMinutes: 0,
      remainingHours: 0,
      remainingMinutes: 0,
      cooldownProgressPercent: 100,
      timeOfDayLockReason: null,
      badgeText: 'Dose Due',
      badgeVariant: 'due',
      buttonLabel: 'Give Dose',
      scheduledSlots: [],
      currentShift: 'DAY'
    }
  }

  const { intervalHours, isNightOnly, isDayOnly } = parseMedicationIntervalHours(
    rx.frequency || '',
    `${rx.instructions || ''} ${rx.dosage || ''} ${rx.medication || ''}`
  )
  const { isDaytime, isNighttime, currentShift } = getCurrentShiftInfo(now)
  const scheduledSlots = generateScheduledSlots(intervalHours, isNightOnly, isDayOnly, now)

  // Find all MAR records matching this patient and prescription
  const matchingRecords = (marRecords || []).filter((m: any) => {
    const isSamePatient = String(m.patient_id) === String(rx.patient_id)
    const isSameRx = (
      (m.prescription_id && String(m.prescription_id) === String(rx.id)) ||
      (m.medicine_name && rx.medication && (
        m.medicine_name.toLowerCase().trim() === rx.medication.toLowerCase().trim() ||
        m.medicine_name.toLowerCase().includes(rx.medication.toLowerCase().trim()) ||
        rx.medication.toLowerCase().includes(m.medicine_name.toLowerCase().trim())
      ))
    )
    return isSamePatient && isSameRx
  })

  // Filter for GIVEN records and sort by most recent administration
  const givenRecords = matchingRecords
    .filter((m: any) => m.status === 'GIVEN')
    .sort((a: any, b: any) => {
      const timeA = new Date(a.created_at || 0).getTime()
      const timeB = new Date(b.created_at || 0).getTime()
      return timeB - timeA
    })

  const lastGivenRecord = givenRecords[0] || null

  // Check Day / Night Window restrictions
  let timeOfDayLockReason: string | null = null
  let isLockedByTimeOfDay = false

  if (isNightOnly && isDaytime) {
    isLockedByTimeOfDay = true
    timeOfDayLockReason = '🌙 Night Dose: Locked during daytime (06:00 - 18:00). Opens automatically at 18:00 (Night Shift).'
  } else if (isDayOnly && isNighttime) {
    isLockedByTimeOfDay = true
    timeOfDayLockReason = '☀️ Day Dose: Locked during nighttime (18:00 - 06:00). Opens automatically at 06:00 AM (Morning Shift).'
  }

  // CASE 1: Never given before
  if (!lastGivenRecord) {
    if (isLockedByTimeOfDay) {
      const status = isNightOnly ? 'LOCKED_DAY' : 'LOCKED_NIGHT'
      return {
        status,
        canAdminister: false,
        intervalHours,
        isNightOnly,
        isDayOnly,
        lastGivenRecord: null,
        lastGivenAt: null,
        nextDueAt: null,
        elapsedHours: 0,
        elapsedMinutes: 0,
        remainingHours: 0,
        remainingMinutes: 0,
        cooldownProgressPercent: 0,
        timeOfDayLockReason,
        badgeText: isNightOnly ? '🌙 Night Shift Only (Locked during Day)' : '☀️ Morning Shift Only (Locked at Night)',
        badgeVariant: isNightOnly ? 'locked_day' : 'locked_night',
        buttonLabel: isNightOnly ? '🌙 Locked (Night Dose)' : '☀️ Locked (Day Dose)',
        scheduledSlots,
        currentShift
      }
    }

    return {
      status: 'DUE_NOW',
      canAdminister: true,
      intervalHours,
      isNightOnly,
      isDayOnly,
      lastGivenRecord: null,
      lastGivenAt: null,
      nextDueAt: now,
      elapsedHours: 0,
      elapsedMinutes: 0,
      remainingHours: 0,
      remainingMinutes: 0,
      cooldownProgressPercent: 100,
      timeOfDayLockReason: null,
      badgeText: isNightOnly ? '🌙 Night Dose Due' : isDayOnly ? '☀️ Morning Dose Due' : '🟢 Scheduled Dose Due',
      badgeVariant: 'due',
      buttonLabel: 'Give Dose',
      scheduledSlots,
      currentShift
    }
  }

  // CASE 2: Previously given -> calculate elapsed time and remaining interval
  let lastGivenAt = new Date(lastGivenRecord.created_at)
  if (isNaN(lastGivenAt.getTime())) {
    lastGivenAt = new Date()
  }

  const elapsedMs = Math.max(0, now.getTime() - lastGivenAt.getTime())
  const intervalMs = intervalHours * 60 * 60 * 1000
  const nextDueAt = new Date(lastGivenAt.getTime() + intervalMs)

  const elapsedHours = elapsedMs / (1000 * 60 * 60)
  const elapsedMinutes = Math.floor(elapsedMs / (1000 * 60))

  const remainingMs = Math.max(0, nextDueAt.getTime() - now.getTime())
  const remainingHours = Math.floor(remainingMs / (1000 * 60 * 60))
  const remainingMinutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60))

  const cooldownProgressPercent = Math.min(100, Math.max(0, Math.round((elapsedMs / intervalMs) * 100)))
  const isIntervalElapsed = elapsedMs >= intervalMs

  // Format time helper
  const nextDueTimeStr = nextDueAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const lastAdminTimeStr = lastGivenRecord.administered_time || lastGivenAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  // Has interval passed (e.g. >= 8 hours)?
  if (isIntervalElapsed) {
    if (isLockedByTimeOfDay) {
      const status = isNightOnly ? 'LOCKED_DAY' : 'LOCKED_NIGHT'
      return {
        status,
        canAdminister: false,
        intervalHours,
        isNightOnly,
        isDayOnly,
        lastGivenRecord,
        lastGivenAt,
        nextDueAt,
        elapsedHours,
        elapsedMinutes,
        remainingHours: 0,
        remainingMinutes: 0,
        cooldownProgressPercent: 100,
        timeOfDayLockReason,
        badgeText: isNightOnly ? '🌙 Night Shift Only (Locked during Day)' : '☀️ Morning Shift Only (Locked at Night)',
        badgeVariant: isNightOnly ? 'locked_day' : 'locked_night',
        buttonLabel: isNightOnly ? '🌙 Locked (Night Dose)' : '☀️ Locked (Day Dose)',
        scheduledSlots,
        currentShift
      }
    }

    // Interval has passed! Button reverts back to "Give Dose" (Given status resets for next cycle)
    const hoursAgoStr = elapsedHours >= 1 ? `${Math.floor(elapsedHours)}h ago` : `${elapsedMinutes}m ago`
    return {
      status: 'DUE_AGAIN',
      canAdminister: true,
      intervalHours,
      isNightOnly,
      isDayOnly,
      lastGivenRecord,
      lastGivenAt,
      nextDueAt,
      elapsedHours,
      elapsedMinutes,
      remainingHours: 0,
      remainingMinutes: 0,
      cooldownProgressPercent: 100,
      timeOfDayLockReason: null,
      badgeText: `🔔 Next Dose Due (${intervalHours}h elapsed • Last given ${hoursAgoStr})`,
      badgeVariant: 'due',
      buttonLabel: 'Give Next Dose',
      scheduledSlots,
      currentShift
    }
  }

  // Cooldown active (< intervalHours)
  const remainingStr = remainingHours > 0 ? `${remainingHours}h ${remainingMinutes}m` : `${remainingMinutes}m`
  return {
    status: 'COOLDOWN',
    canAdminister: false,
    intervalHours,
    isNightOnly,
    isDayOnly,
    lastGivenRecord,
    lastGivenAt,
    nextDueAt,
    elapsedHours,
    elapsedMinutes,
    remainingHours,
    remainingMinutes,
    cooldownProgressPercent,
    timeOfDayLockReason: null,
    badgeText: `✓ Given (${lastAdminTimeStr}) • Next dose in ${remainingStr} (at ${nextDueTimeStr})`,
    badgeVariant: 'cooldown',
    buttonLabel: `🔒 Cooldown (${remainingStr})`,
    scheduledSlots,
    currentShift
  }
}
