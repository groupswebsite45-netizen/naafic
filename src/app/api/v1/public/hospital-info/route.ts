export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { HOSPITAL_INFO } from '@/lib/universalPrint'
import {
  DEFAULT_DOCTOR_SLOTS,
  DEFAULT_WORKING_DAYS,
  formatDoctorHoursSummary,
  getAllDoctorAvailabilities,
  getDoctorAvailability,
  getSlotsForDay,
  getUpcomingAvailableDates,
  getWeekdayDisplayName,
  getWeekdayShortFromDate,
  normalizeSlotLabel,
} from '@/lib/doctorAvailability'
import { autoCancelMissedAppointments } from '@/lib/appointmentExpiry'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const checkDoctor = searchParams.get('doctor')?.trim()
    const checkDate = searchParams.get('date')?.trim()

    // Optional lightweight schedule & slot availability query for the booking form
    // Supports ?doctor=Name (returns available days) AND ?doctor=Name&date=YYYY-MM-DD (returns that exact day's hours)
    if (checkDoctor) {
      await autoCancelMissedAppointments()
      const matchedDoctor = await prisma.user.findFirst({
        where: { role: 'DOCTOR', is_active: true, full_name: checkDoctor },
        select: { id: true, full_name: true },
      })

      const docAvail = await getDoctorAvailability(
        matchedDoctor?.id ?? null,
        matchedDoctor?.full_name || checkDoctor
      )
      const upcomingDates = getUpcomingAvailableDates(docAvail, 7)

      if (!docAvail.is_available || docAvail.available_slots.length === 0 || docAvail.working_days.length === 0) {
        return NextResponse.json({
          doctor: checkDoctor,
          date: checkDate || '',
          isAvailable: false,
          workingDays: docAvail.working_days,
          daySlots: docAvail.day_slots,
          upcomingDates: [],
          hoursSummary: 'Not Available',
          unavailableNote: docAvail.unavailable_note || '',
          slots: [],
        })
      }

      if (!checkDate) {
        return NextResponse.json({
          doctor: checkDoctor,
          date: '',
          isAvailable: true,
          workingDays: docAvail.working_days,
          daySlots: docAvail.day_slots,
          upcomingDates,
          hoursSummary: docAvail.hours_summary,
          unavailableNote: '',
          slots: [],
        })
      }

      const requestedDay = getWeekdayShortFromDate(checkDate)
      const slotsForThisDay = getSlotsForDay(docAvail, requestedDay)
      if (!requestedDay || slotsForThisDay.length === 0) {
        const dayDisplay = getWeekdayDisplayName(requestedDay)
        return NextResponse.json({
          doctor: checkDoctor,
          date: checkDate,
          isAvailable: false,
          dayOff: true,
          dayName: dayDisplay,
          workingDays: docAvail.working_days,
          daySlots: docAvail.day_slots,
          upcomingDates,
          hoursSummary: docAvail.hours_summary,
          unavailableNote: `${checkDoctor} does not work on ${dayDisplay}. Available days: ${docAvail.working_days.join(', ')}.`,
          slots: [],
        })
      }

      const existing = await prisma.appointment.findMany({
        where: {
          doctor_name: checkDoctor,
          appointment_time: { startsWith: checkDate },
          status: { notIn: ['Cancelled', 'Cancelled (Refunded)', 'No Show', 'Completed'] },
        },
        select: { appointment_time: true },
      })

      const bookedTimes = new Set(
        existing.map((a) => {
          const raw = (a.appointment_time || '').trim()
          const t = raw.startsWith(checkDate) ? raw.slice(checkDate.length).trim() : raw
          return normalizeSlotLabel(t)
        })
      )

      return NextResponse.json({
        doctor: checkDoctor,
        date: checkDate,
        dayShort: requestedDay,
        dayName: getWeekdayDisplayName(requestedDay),
        isAvailable: true,
        workingDays: docAvail.working_days,
        daySlots: docAvail.day_slots,
        upcomingDates,
        hoursSummary: formatDoctorHoursSummary(slotsForThisDay),
        unavailableNote: '',
        slots: slotsForThisDay.map((time) => ({
          time,
          available: !bookedTimes.has(normalizeSlotLabel(time)),
        })),
      })
    }

    // Parallel live queries for real public hospital overview
    const [doctors, labTests, wardBedsCount, medicinesCount, publicNotices, availabilityMap] = await Promise.all([
      prisma.user.findMany({
        where: { role: 'DOCTOR', is_active: true },
        select: {
          id: true,
          full_name: true,
          department: true,
          avatar_url: true,
          status: true,
        },
        orderBy: { id: 'asc' },
      }),
      prisma.labTestMaster.findMany({
        where: { status: 'Active' },
        select: { test_name: true, category: true },
        take: 30,
      }).catch(() => [] as { test_name: string; category: string }[]),
      prisma.wardBed.count().catch(() => 0),
      prisma.medicine.count().catch(() => 0),
      prisma.notice.findMany({
        where: {
          notice_type: { in: ['Event', 'Announcement', 'General'] },
        },
        orderBy: { id: 'desc' },
        take: 6,
      }).catch(() => []),
      getAllDoctorAvailabilities().catch(() => new Map()),
    ])

    // Filter out internal staff-only notices so only public/community notices show
    const communityNotices = publicNotices.filter((n) => {
      const text = `${n.title} ${n.content}`.toLowerCase()
      return !text.includes('staff meeting') && !text.includes('triage staff report')
    })

    // Collect genuine clinical departments from live doctors + active hospital clinical modules
    const doctorDepartments = doctors
      .map((d) => (d.department || '').trim())
      .filter(Boolean)

    const coreClinicalDepartments = [
      'General Medicine',
      'Cardiology',
      'Laboratory & Pathology',
      'Radiology & Imaging',
      'Maternity & Newborn Care',
      'Inpatient Nursing & Ward Care',
      'Pharmacy & Dispensary',
      'Emergency & Triage',
    ]

    const departments = Array.from(new Set([...doctorDepartments, ...coreClinicalDepartments]))

    // Group real lab test categories
    const labCategories = Array.from(
      new Set(labTests.map((t) => t.category).filter((c): c is string => Boolean(c)))
    )

    return NextResponse.json({
      hospital: HOSPITAL_INFO,
      stats: {
        doctorsCount: doctors.length,
        wardBedsCount,
        labTestsCount: labTests.length,
        medicinesCount,
        departmentsCount: departments.length,
      },
      doctors: doctors.map((d) => {
        const av = availabilityMap.get(d.id)
        const isAvailableForBooking = av ? Boolean(av.is_available && av.available_slots.length > 0 && av.working_days.length > 0) : true
        const slotsArr = av ? av.available_slots : [...DEFAULT_DOCTOR_SLOTS]
        const daysArr = av ? av.working_days : [...DEFAULT_WORKING_DAYS]
        const daySlotsMap = av?.day_slots || Object.fromEntries(daysArr.map((day) => [day, [...slotsArr]]))
        const upcomingDates = getUpcomingAvailableDates(
          {
            is_available: isAvailableForBooking,
            working_days: daysArr,
            day_slots: daySlotsMap,
            available_slots: slotsArr,
          },
          7
        )
        return {
          id: d.id,
          name: d.full_name,
          department: d.department || 'General Medicine',
          avatarUrl: d.avatar_url || '',
          status: d.status || 'Active',
          isAvailableForBooking,
          unavailableNote: av?.unavailable_note || '',
          availableSlots: slotsArr,
          workingDays: daysArr,
          daySlots: daySlotsMap,
          upcomingDates,
          hoursSummary: isAvailableForBooking ? formatDoctorHoursSummary(slotsArr) : 'Not Available',
        }
      }),
      departments,
      labTests: labTests.slice(0, 12).map((t) => ({
        name: t.test_name,
        category: t.category,
      })),
      labCategories,
      communityNotices: communityNotices.slice(0, 3).map((n) => ({
        id: n.id,
        title: n.title,
        type: n.notice_type,
        content: n.content,
        date: n.date_stamp,
      })),
      availableSlots: [...DEFAULT_DOCTOR_SLOTS],
    })
  } catch (err: any) {
    console.error('Public hospital-info error:', err)
    return NextResponse.json(
      { detail: 'Unable to load hospital information at this time.' },
      { status: 500 }
    )
  }
}
