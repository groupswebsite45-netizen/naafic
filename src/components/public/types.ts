export interface PublicUpcomingDate {
  date: string
  dayShort: string
  soDay: string
  label: string
  slotsCount: number
  hoursSummary: string
}

export interface PublicDoctor {
  id: number
  name: string
  department: string
  avatarUrl: string
  status: string
  isAvailableForBooking?: boolean
  unavailableNote?: string
  availableSlots?: string[]
  workingDays?: string[]
  daySlots?: Record<string, string[]>
  upcomingDates?: PublicUpcomingDate[]
  hoursSummary?: string
}

export interface PublicLabTest {
  name: string
  category: string
}

export interface PublicNotice {
  id: number
  title: string
  type: string
  content: string
  date: string
}

export interface PublicHospitalData {
  hospital: {
    name: string
    tagline: string
    address: string
    phone: string
    email: string
    website: string
    licenseNo: string
  }
  stats: {
    doctorsCount: number
    wardBedsCount: number
    labTestsCount: number
    medicinesCount: number
    departmentsCount: number
  }
  doctors: PublicDoctor[]
  departments: string[]
  labTests: PublicLabTest[]
  labCategories: string[]
  communityNotices: PublicNotice[]
  availableSlots: string[]
}
