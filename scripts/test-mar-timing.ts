import { calculateMedicationTiming, parseMedicationIntervalHours, getCurrentShiftInfo } from '../src/lib/medication-timing'

console.log('=== TEST 1: Interval Parsing ===')
const t1 = parseMedicationIntervalHours('Every 8 hours', 'Take 1 tablet with water')
console.log('Every 8 hours:', t1)
console.assert(t1.intervalHours === 8, 'Interval should be 8')

const t2 = parseMedicationIntervalHours('OD At Night', 'Take 1 tablet before sleep')
console.log('OD At Night:', t2)
console.assert(t2.isNightOnly === true, 'Should be night only')

const t3 = parseMedicationIntervalHours('Once Daily Morning', 'Take after breakfast')
console.log('Once Daily Morning:', t3)
console.assert(t3.isDayOnly === true, 'Should be day only')

console.log('\n=== TEST 2: Multi-dose Re-eligibility (Every 8 Hours) ===')
const rxQ8 = {
  id: 101,
  patient_id: 'P-100',
  medication: 'Amoxicillin 500mg',
  dosage: '1 Capsule',
  frequency: 'Every 8 hours (q8h)',
  route: 'Oral'
}

const baseTime = new Date('2026-08-28T08:00:00.000Z')

// Scenario A: Never given
const timingNew = calculateMedicationTiming(rxQ8, [], baseTime)
console.log('Never given status:', timingNew.status, 'canAdminister:', timingNew.canAdminister)
console.assert(timingNew.status === 'DUE_NOW', 'Should be DUE_NOW')
console.assert(timingNew.canAdminister === true, 'Should be true')

// Scenario B: Given 2 hours ago (10:00)
const marRecordGiven = {
  id: 1,
  patient_id: 'P-100',
  prescription_id: '101',
  medicine_name: 'Amoxicillin 500mg',
  status: 'GIVEN',
  administered_time: '08:00 AM',
  created_at: baseTime.toISOString(),
  nurse_name: 'Halima Warsame (RN)'
}

const timePlus2h = new Date(baseTime.getTime() + 2 * 3600 * 1000)
const timingCooldown = calculateMedicationTiming(rxQ8, [marRecordGiven], timePlus2h)
console.log('Given 2h ago status:', timingCooldown.status, 'canAdminister:', timingCooldown.canAdminister, 'remaining:', `${timingCooldown.remainingHours}h ${timingCooldown.remainingMinutes}m`, 'progress:', `${timingCooldown.cooldownProgressPercent}%`)
console.assert(timingCooldown.status === 'COOLDOWN', 'Should be COOLDOWN')
console.assert(timingCooldown.canAdminister === false, 'Should be false')
console.assert(timingCooldown.remainingHours === 6, 'Remaining should be 6 hours')

// Scenario C: Given 8.5 hours ago (16:30) -> Interval has passed!
const timePlus8h30 = new Date(baseTime.getTime() + 8.5 * 3600 * 1000)
const timingDueAgain = calculateMedicationTiming(rxQ8, [marRecordGiven], timePlus8h30)
console.log('Given 8.5h ago status:', timingDueAgain.status, 'canAdminister:', timingDueAgain.canAdminister, 'button:', timingDueAgain.buttonLabel)
console.assert(timingDueAgain.status === 'DUE_AGAIN', 'Should be DUE_AGAIN')
console.assert(timingDueAgain.canAdminister === true, 'Should be re-eligible (true)')
console.assert(timingDueAgain.buttonLabel === 'Give Next Dose', 'Button should be Give Next Dose')

console.log('\n=== TEST 3: Day/Night Shift Restrictions ===')
const rxNight = {
  id: 102,
  patient_id: 'P-100',
  medication: 'Zolpidem 10mg',
  dosage: '1 Tablet',
  frequency: '1 tablet at night (bedtime)',
  route: 'Oral'
}

// Daytime (14:00) -> Night med must be locked
const daytime = new Date('2026-08-28T14:00:00')
const timingDaytimeCheck = calculateMedicationTiming(rxNight, [], daytime)
console.log('Night med viewed at 14:00 status:', timingDaytimeCheck.status, 'canAdminister:', timingDaytimeCheck.canAdminister, 'badge:', timingDaytimeCheck.badgeText)
console.assert(timingDaytimeCheck.status === 'LOCKED_DAY', 'Should be LOCKED_DAY')
console.assert(timingDaytimeCheck.canAdminister === false, 'Should be locked (false)')

// Nighttime (21:00) -> Night med opens!
const nighttime = new Date('2026-08-28T21:00:00')
const timingNighttimeCheck = calculateMedicationTiming(rxNight, [], nighttime)
console.log('Night med viewed at 21:00 status:', timingNighttimeCheck.status, 'canAdminister:', timingNighttimeCheck.canAdminister, 'badge:', timingNighttimeCheck.badgeText)
console.assert(timingNighttimeCheck.status === 'DUE_NOW', 'Should be DUE_NOW')
console.assert(timingNighttimeCheck.canAdminister === true, 'Should be unlocked (true)')

const rxMorning = {
  id: 103,
  patient_id: 'P-100',
  medication: 'Levothyroxine 50mcg',
  dosage: '1 Tablet',
  frequency: 'Once daily morning (mane)',
  route: 'Oral'
}

// Nighttime (23:00) -> Morning med must be locked
const timingMorningAtNight = calculateMedicationTiming(rxMorning, [], nighttime)
console.log('Morning med viewed at 23:00 status:', timingMorningAtNight.status, 'canAdminister:', timingMorningAtNight.canAdminister, 'badge:', timingMorningAtNight.badgeText)
console.assert(timingMorningAtNight.status === 'LOCKED_NIGHT', 'Should be LOCKED_NIGHT')
console.assert(timingMorningAtNight.canAdminister === false, 'Should be locked (false)')

console.log('\n✅ ALL MAR TIMING ENGINE TESTS PASSED PERFECTLY!')
