export const dynamic = 'force-dynamic'

import type { Metadata } from 'next'
import prisma from '@/lib/prisma'
import { HOSPITAL_INFO } from '@/lib/universalPrint'
import NaaficPublicWebsite from '@/components/public/NaaficPublicWebsite'
import { PublicHospitalData } from '@/components/public/types'

export const metadata: Metadata = {
  title: 'NAAFIC Specialist Hospital | Modern Healthcare & Diagnostic Centre in Abudwak',
  description:
    'NAAFIC Specialist Hospital in Ceelsacudi, Horseed, Abudwak offers 24/7 emergency care, specialist doctors, digital radiology (X-Ray, CT, MRI, Ultrasound), clinical pathology laboratory, monitored inpatient wards, maternity care, and an in-house pharmacy.',
  keywords: [
    'NAAFIC Hospital',
    'NAAFIC Specialist Hospital',
    'Abudwak Hospital',
    'Ceelsacudi Horseed Abudwak',
    'Somalia Healthcare',
    'Online Doctor Appointment Abudwak',
    'Clinical Laboratory',
    'Radiology Imaging',
    'Cardiology',
    'Maternity Care',
  ],
  openGraph: {
    title: 'NAAFIC Specialist Hospital — Modern Healthcare & Diagnostic Centre',
    description:
      'Book appointments online with NAAFIC Specialist Hospital doctors. 24/7 Emergency, Clinical Pathology Lab, Digital Radiology, Inpatient Wards & Pharmacy.',
    type: 'website',
    locale: 'en_US',
    siteName: 'NAAFIC Specialist Hospital',
    images: [
      {
        url: '/hospital_exterior.jpg',
        width: 1200,
        height: 630,
        alt: 'NAAFIC Specialist Hospital Building',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'NAAFIC Specialist Hospital — Specialized Medical & Diagnostic Centre',
    description:
      'Book appointments online directly into NAAFIC Specialist Hospital in Ceelsacudi, Horseed, Abudwak, Somalia.',
    images: ['/hospital_exterior.jpg'],
  },
}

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

async function getInitialHospitalData(): Promise<PublicHospitalData> {
  try {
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
        where: { notice_type: { in: ['Event', 'Announcement', 'General'] } },
        orderBy: { id: 'desc' },
        take: 6,
      }).catch(() => []),
    ])

    const communityNotices = publicNotices.filter((n) => {
      const text = `${n.title} ${n.content}`.toLowerCase()
      return !text.includes('staff meeting') && !text.includes('triage staff report')
    })

    const doctorDepartments = doctors
      .map((d) => (d.department || '').trim())
      .filter(Boolean)

    const coreDepartments = [
      'General Medicine',
      'Cardiology',
      'Laboratory & Pathology',
      'Radiology & Imaging',
      'Maternity & Newborn Care',
      'Inpatient Nursing & Ward Care',
      'Pharmacy & Dispensary',
      'Emergency & Triage',
    ]

    const departments: string[] = Array.from(new Set<string>([...doctorDepartments, ...coreDepartments]))
    const labCategories: string[] = Array.from(
      new Set<string>(labTests.map((t) => t.category).filter((c): c is string => Boolean(c)))
    )

    return {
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
    }
  } catch (err) {
    console.error('SSR getInitialHospitalData fallback:', err)
    return {
      hospital: HOSPITAL_INFO,
      stats: {
        doctorsCount: 0,
        wardBedsCount: 44,
        labTestsCount: 18,
        medicinesCount: 30,
        departmentsCount: 8,
      },
      doctors: [],
      departments: [
        'General Medicine',
        'Cardiology',
        'Laboratory & Pathology',
        'Radiology & Imaging',
        'Maternity & Newborn Care',
        'Inpatient Nursing & Ward Care',
        'Pharmacy & Dispensary',
        'Emergency & Triage',
      ],
      labTests: [],
      labCategories: [],
      communityNotices: [],
      availableSlots: DEFAULT_SLOTS,
    }
  }
}

export default async function HomePage() {
  const initialData = await getInitialHospitalData()
  return <NaaficPublicWebsite initialData={initialData} />
}
