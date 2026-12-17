import api from './api'

export interface AdmissionData {
  id?: number
  admission_id?: string
  patient_id: string
  patient_name: string
  visit_id?: string
  ward_name: string
  room_no?: string
  bed_no: string
  daily_rate?: number
  invoice_no?: string
  attending_doctor?: string
  admission_date?: string
  admission_reason: string
  diagnosis?: string
  treatment_plan?: string
  daily_notes?: string
  status?: string
  discharge_date?: string
  discharge_summary?: string
  discharge_notes?: string
  discharged_by?: string
  final_diagnosis?: string
  days_stayed?: number
  total_bed_bill?: number
  amount_paid?: number
  remaining_balance?: number
  billing_status?: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID'
  payments_count?: number
}

export interface AdmissionPaymentRecord {
  id: number
  invoice_no: string
  receipt_no: string
  amount: number
  payment_method: string
  status: string
  services_summary?: string | null
  received_by_name?: string | null
  created_at: string
}

export interface AdmissionBillingSummary {
  admission_id: string
  patient_id: string
  patient_name: string
  ward_name: string
  room_no?: string | null
  bed_no: string
  attending_doctor?: string | null
  admission_date?: string | null
  status: string
  daily_rate: number
  days_stayed: number
  total_bed_bill: number
  amount_paid: number
  remaining_balance: number
  overpaid_credit?: number
  billing_status: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID'
  invoice_no?: string | null
  payments: AdmissionPaymentRecord[]
  clearance?: {
    can_discharge: boolean
    total_outstanding: number
    bed_total: number
    bed_paid: number
    bed_remaining: number
    medication_remaining: number
    lab_remaining: number
    radiology_remaining: number
    other_remaining: number
    unpaid_medications_count: number
    unpaid_lab_count: number
    unpaid_radiology_count: number
    unpaid_other_count: number
    has_uncalculated_orders: boolean
    blocking_reasons: string[]
    items: Array<{
      id: string | number
      label: string
      category: 'BED' | 'MEDICATION' | 'LAB' | 'RADIOLOGY' | 'OTHER'
      total: number
      paid: number
      remaining: number
      status: string
    }>
  }
}

export interface WardBedData {
  id: number
  bed_no: string
  ward_name: string
  room_id?: number | null
  room_no?: string | null
  bed_type?: string
  daily_rate?: number
  dailyRate?: number
  status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'MAINTENANCE'
  patient_id?: string | null
  patient_name?: string | null
  admission_id?: string | null
  admission_date?: string | null
  doctor_name?: string | null
  diagnosis?: string | null
  admission_reason?: string | null
  notes?: string | null
}

export interface RoomHierarchyData {
  id?: number
  roomNo: string
  roomName: string
  roomType: string
  capacity?: number
  daily_rate?: number
  dailyRate?: number
  isFull?: boolean
  statusText?: string
  status: string
  notes?: string
  totalBeds: number
  availableBeds: number
  occupiedBeds: number
  maintenanceBeds: number
  reservedBeds: number
  beds: WardBedData[]
}

export interface WardHierarchyData {
  id?: number
  code: string
  name: string
  description: string
  department: string
  status: string
  totalRooms: number
  totalBeds: number
  availableBeds: number
  occupiedBeds: number
  maintenanceBeds: number
  reservedBeds: number
  occupancyRate: number
  rooms: RoomHierarchyData[]
}

export interface BedTransferData {
  id: number
  patient_id: string
  patient_name: string
  admission_id?: string | null
  from_ward: string
  from_room?: string | null
  from_bed: string
  to_ward: string
  to_room?: string | null
  to_bed: string
  reason?: string | null
  transferred_by?: string | null
  transfer_date: string
}

export const inpatientService = {
  getAdmissions: async (params?: { status?: string; patient_id?: string; ward?: string; search?: string }) => {
    const res = await api.get('/admissions', { params })
    return res.data
  },

  getAdmissionById: async (id: string | number) => {
    const res = await api.get(`/admissions/${id}`)
    return res.data
  },

  createAdmission: async (data: AdmissionData) => {
    const res = await api.post('/admissions', data)
    return res.data
  },

  admitPatient: async (data: any) => {
    const res = await api.post('/admissions', data)
    return res.data
  },

  updateAdmission: async (id: string | number, data: Partial<AdmissionData>) => {
    const res = await api.patch(`/admissions/${id}`, data)
    return res.data
  },

  dischargePatient: async (
    id: string | number,
    dischargeInfo: {
      discharge_summary?: string
      discharge_notes?: string
      final_diagnosis?: string
      discharged_by?: string
      ward_name?: string
      bed_no?: string
    }
  ) => {
    const res = await api.patch(`/admissions/${id}`, {
      status: 'DISCHARGED',
      ...dischargeInfo
    })
    return res.data
  },

  getWardsAndBeds: async (params?: { ward?: string; room?: string; status?: string; search?: string }) => {
    const res = await api.get('/wards', { params })
    return res.data
  },

  createWard: async (data: { ward_name: string; ward_code?: string; description?: string; department?: string; status?: string }) => {
    const res = await api.post('/wards', data)
    return res.data
  },

  updateWard: async (data: { id?: number; ward_name: string; ward_code?: string; description?: string; department?: string; status?: string }) => {
    const res = await api.patch('/wards', data)
    return res.data
  },

  deleteWard: async (params: { id?: number; name?: string }) => {
    const res = await api.delete('/wards', { params })
    return res.data
  },

  createRoom: async (data: { ward_name: string; room_no: string; room_name?: string; room_type?: string; capacity?: number; initial_beds?: number; daily_rate?: number; status?: string; notes?: string }) => {
    const res = await api.post('/wards/rooms', data)
    return res.data
  },

  updateRoom: async (data: { id?: number; ward_name?: string; room_no?: string; room_name?: string; room_type?: string; capacity?: number; daily_rate?: number; update_beds_rate?: boolean; generate_additional_beds?: boolean; status?: string; notes?: string }) => {
    const res = await api.patch('/wards/rooms', data)
    return res.data
  },

  deleteRoom: async (params: { id?: number; ward?: string; room_no?: string }) => {
    const res = await api.delete('/wards/rooms', { params })
    return res.data
  },

  createOrUpdateBed: async (data: { bed_no: string; ward_name: string; room_no?: string; bed_type?: string; daily_rate?: number; status?: string; notes?: string }) => {
    const res = await api.post('/wards/beds', data)
    return res.data
  },

  deleteBed: async (bed_no: string, ward_name?: string, id?: number) => {
    const res = await api.delete('/wards/beds', { params: { bed_no, ...(ward_name ? { ward_name } : {}), ...(id ? { id } : {}) } })
    return res.data
  },

  transferPatient: async (data: {
    patient_id: string
    patient_name?: string
    admission_id?: string
    from_ward: string
    from_room?: string
    from_bed: string
    to_ward: string
    to_room?: string
    to_bed: string
    reason?: string
    transferred_by?: string
  }) => {
    const res = await api.post('/wards/transfer', data)
    return res.data
  },

  getBedTransfers: async (params?: { patient_id?: string; limit?: number }) => {
    const res = await api.get('/wards/transfers', { params })
    return res.data
  },

  updateBedStatus: async (data: { bed_no: string; ward_name: string; room_no?: string; status: string; notes?: string }) => {
    const res = await api.post('/wards/beds', data)
    return res.data
  },

  getPatientFullProfile: async (patientId: string) => {
    const res = await api.get(`/patients/${encodeURIComponent(patientId)}/full-profile`)
    return res.data
  },

  getWardOverview: async () => {
    const res = await api.get('/wards')
    return res.data
  },

  getAdmissionBilling: async (admissionId: string | number): Promise<{ success: boolean; data: AdmissionBillingSummary }> => {
    const res = await api.get(`/admissions/${encodeURIComponent(String(admissionId))}/billing`)
    return res.data
  },

  collectAdmissionPayment: async (
    admissionId: string | number,
    data: { amount: number; payment_method: string; notes?: string }
  ): Promise<{ success: boolean; message?: string; receipt?: any; data: AdmissionBillingSummary }> => {
    const res = await api.post(`/admissions/${encodeURIComponent(String(admissionId))}/billing`, data)
    return res.data
  }
}

export default inpatientService

