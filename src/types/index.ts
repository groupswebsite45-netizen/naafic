import { UserRoleType } from '@/lib/roleUtils'

export interface UserType {
  id: number
  full_name: string
  email: string
  role: string
  department?: string | null
  phone?: string | null
  avatar_url?: string | null
  status: string
  is_active: boolean
  is_superuser?: boolean
  created_at?: string | Date
  updated_at?: string | Date
  last_login?: string
  lastLogin?: string
  name?: string
  password?: string
  is_impersonating?: boolean
  [key: string]: any
}

export interface PatientType {
  id: number
  patient_id: string
  patientId?: string
  full_name: string
  name?: string
  phone?: string | null
  blood_group?: string | null
  bloodGroup?: string | null
  age?: number | null
  gender?: string | null
  address?: string | null
  assigned_doctor?: string | null
  doctor?: string | null
  patient_type?: string | null
  patientType?: string | null
  allergies?: string | null
  medical_history?: string | null
  medicalHistory?: string | null
  created_at?: string | Date
  updated_at?: string | Date
  [key: string]: any
}

export interface AppointmentType {
  id: number
  patient_id?: string | null
  patientId?: string | null
  patient_name: string
  patientName?: string
  doctor_name: string
  doctorName?: string
  doctor?: string
  department?: string | null
  appointment_date?: string | null
  date?: string | null
  appointment_time: string
  appointmentTime?: string | null
  time?: string
  appointment_type?: string | null
  appointmentType?: string | null
  type?: string | null
  status: string
  created_at?: string | Date
  [key: string]: any
}

export interface QueueVisitType {
  id: number
  token_no: string
  tokenNo?: string
  token?: string
  patient_name: string
  patientName?: string
  patient_id?: string | null
  patientId?: string | null
  doctor_name: string
  doctorName?: string
  doctor?: string
  department?: string | null
  visit_time: string
  time?: string
  status: string
  priority?: string | null
  chief_complaint?: string | null
  chiefComplaint?: string | null
  vitals?: any
  created_at?: string | Date
  [key: string]: any
}

export interface PaymentType {
  id: number
  patient_name: string
  patientName?: string
  patient_id?: string | null
  patientId?: string | null
  doctor_name?: string | null
  doctorName?: string | null
  department?: string | null
  invoice_no?: string | null
  invoiceNo?: string | null
  services_summary?: string | null
  servicesSummary?: string | null
  items_json?: string | null
  itemsJson?: any
  subtotal?: number | null
  discount?: number | null
  tax?: number | null
  amount: number
  payment_method: string
  method?: string
  date?: string | null
  payment_date?: string | null
  status: string
  created_at?: string | Date
  [key: string]: any
}

export interface NoticeType {
  id: number
  title: string
  notice_type: string
  type?: string
  content: string
  date_stamp: string
  date?: string
  created_at?: string | Date
  createdAt?: string | Date
  [key: string]: any
}

export interface PrescriptionItemType {
  id?: number
  prescription_id?: number
  medicine_name: string
  medicine?: string
  strength?: string | null
  dosage_form?: string | null
  quantity: number
  dispensed_quantity?: number
  dose?: string | null
  dosage?: string | null
  frequency?: string | null
  duration?: string | null
  route?: string | null
  instructions?: string | null
  unit_price?: number
  total_price?: number
  dispense_status?: string
  dispensed_at?: string | Date | null
  dispensed_by?: string | null
  batch_number?: string | null
  created_at?: string | Date
  [key: string]: any
}

export interface PrescriptionType {
  id: number
  prescription_id?: string | null
  patient_name: string
  patientName?: string
  patient_id: string
  patientId?: string
  visit_id?: string | null
  doctor_name: string
  doctorName?: string
  medication?: string
  strength?: string | null
  dosage?: string
  frequency?: string | null
  duration?: string | null
  quantity?: number
  paid_amount?: number
  dispensed_quantity?: number
  route?: string | null
  instructions?: string | null
  notes?: string | null
  total_amount?: number
  payment_status?: string
  dispense_status?: string
  status?: string
  reception_verified?: boolean
  reception_stamped?: boolean
  items?: PrescriptionItemType[]
  created_at?: string | Date
  [key: string]: any
}


export interface LabRequestType {
  id: number
  patient_name: string
  patientName?: string
  patient_id: string
  patientId?: string
  doctor_name: string
  doctorName?: string
  test_names: string
  testNames?: string
  requested_date: string
  requestedDate?: string
  status: string
  urgency?: string | null
  results_summary?: string | null
  resultsSummary?: string | null
  notes?: string | null
  performed_by?: string | null
  performedBy?: string | null
  attachment_url?: string | null
  attachmentUrl?: string | null
  created_at?: string | Date
  [key: string]: any
}

export interface MedicalNoteType {
  id: number
  patient_name: string
  patientName?: string
  patient_id: string
  patientId?: string
  doctor_name: string
  doctorName?: string
  diagnosis: string
  clinical_notes: string
  notes?: string
  referral_dept?: string | null
  referralDept?: string | null
  created_at?: string | Date
  [key: string]: any
}

export interface RadiologyRequestType {
  id: number
  request_id?: string | null
  requestId?: string | null
  patient_name: string
  patientName?: string
  patient_id: string
  patientId?: string
  visit_id?: string | null
  visitId?: string | null
  doctor_name: string
  doctorName?: string
  scan_type: string
  scanType?: string
  body_part?: string | null
  bodyPart?: string | null
  clinical_reason?: string | null
  clinicalReason?: string | null
  requested_date: string
  requestedDate?: string
  status: string
  urgency?: string | null
  payment_status?: string | null
  paymentStatus?: string | null
  findings?: string | null
  impression?: string | null
  recommendations?: string | null
  performed_by?: string | null
  performedBy?: string | null
  attachment_url?: string | null
  attachmentUrl?: string | null
  created_at?: string | Date
  [key: string]: any
}


