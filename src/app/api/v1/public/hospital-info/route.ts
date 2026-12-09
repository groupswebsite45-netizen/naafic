export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { HOSPITAL_INFO } from '@/lib/universalPrint'

const DEFAULT_SLOTS = [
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

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const checkDoctor = searchParams.get('doctor')?.trim()
    const checkDate = searchParams.get('date')?.trim()

    // Optional lightweight slot availability query for the booking form
    if (checkDoctor && checkDate) {
      const existing = await prisma.appointment.findMany({
        where: {
          doctor_name: checkDoctor,
          appointment_time: { startsWith: checkDate },
          status: { notIn: ['Cancelled', 'Cancelled (Refunded)', 'No Show'] },
        },
        select: { appointment_time: true },
      })

      const bookedTimes = existing.map((a) => {
        const raw = (a.appointment_time || '').trim()
        return raw.startsWith(checkDate) ? raw.slice(checkDate.length).trim() : raw
      })

      return NextResponse.json({
        doctor: checkDoctor,
        date: checkDate,
        slots: DEFAULT_SLOTS.map((time) => ({
          time,
          available: !bookedTimes.includes(time),
        })),
      })
    }

    // Parallel live queries for real public hospital overview
    const [doctors, labTests, wardBedsCount, medicinesCount, publicNotices] = await Promise.all([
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
      doctors: doctors.map((d) => ({
        id: d.id,
        name: d.full_name,
        department: d.department || 'General Medicine',
        avatarUrl: d.avatar_url || '',
        status: d.status || 'Active',
      })),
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
      availableSlots: DEFAULT_SLOTS,
    })
  } catch (err: any) {
    console.error('Public hospital-info error:', err)
    return NextResponse.json(
      { detail: 'Unable to load hospital information at this time.' },
      { status: 500 }
    )
  }
}
