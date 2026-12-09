import api from './api'

export const doctorService = {
  // Prescriptions API
  async getPrescriptions() {
    const response = await api.get('/prescriptions')
    return response.data
  },

  async createPrescription(data: any) {
    const payload = {
      patient_name: data.patientName || data.patient_name,
      patient_id: data.patientId || data.patient_id,
      doctor_name: data.doctorName || data.doctor_name || 'General Physician',
      visit_id: data.visitId || data.visit_id || null,
      medication: data.medication || (data.items && data.items.length > 0 ? `${data.items.length} Medicines` : 'Prescription Medication'),
      dosage: data.dosage || 'As directed',
      duration: data.duration || '7 Days',
      notes: data.notes || null,
      total_amount: data.total_amount || 0,
      payment_status: data.payment_status || 'PENDING',
      dispense_status: data.dispense_status || 'PENDING',
      status: data.status || 'Pending',
      items: data.items || undefined
    }
    const response = await api.post('/prescriptions', payload)
    return response.data
  },

  async updatePrescription(id: number | string, data: any) {
    const payload: any = {}
    if (data.medication !== undefined) payload.medication = data.medication
    if (data.dosage !== undefined) payload.dosage = data.dosage
    if (data.duration !== undefined) payload.duration = data.duration
    if (data.notes !== undefined) payload.notes = data.notes

    const response = await api.put(`/prescriptions/${id}`, payload)
    return response.data
  },

  async deletePrescription(id: number | string) {
    const response = await api.delete(`/prescriptions/${id}`)
    return response.data
  },

  // Lab Requests API
  async getLabRequests() {
    const response = await api.get('/lab-requests')
    return response.data
  },

  async createLabRequest(data: any) {
    const payload = {
      patient_name: data.patientName || data.patient_name,
      patient_id: data.patientId || data.patient_id,
      doctor_name: data.doctorName || data.doctor_name || 'General Physician',
      test_names: data.testNames || data.test_names,
      requested_date: data.requestedDate || data.requested_date || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      status: data.status || 'Pending',
      urgency: data.urgency || data.labUrgency || 'Normal',
      notes: data.notes || data.labNotes || null
    }
    const response = await api.post('/lab-requests', payload)
    return response.data
  },

  async deleteLabRequest(id: number | string) {
    const response = await api.delete(`/lab-requests/${id}`)
    return response.data
  },

  async updateLabRequest(id: number | string, data: any) {
    const payload: any = {}
    if (data.test_names !== undefined || data.testNames !== undefined) payload.test_names = data.test_names ?? data.testNames
    if (data.urgency !== undefined) payload.urgency = data.urgency
    if (data.notes !== undefined) payload.notes = data.notes
    if (data.status !== undefined) payload.status = data.status
    const response = await api.put(`/lab-requests/${id}`, payload)
    return response.data
  },

  // Medical Notes API
  async getMedicalNotes() {
    const response = await api.get('/medical-notes')
    return response.data
  },

  async createMedicalNote(data: any) {
    const payload = {
      patient_name: data.patientName || data.patient_name,
      patient_id: data.patientId || data.patient_id,
      doctor_name: data.doctorName || data.doctor_name || 'General Physician',
      diagnosis: data.diagnosis,
      clinical_notes: data.notes || data.clinical_notes,
      referral_dept: data.referralDept || data.referral_dept || null,
      chief_complaint: data.chiefComplaint || data.chief_complaint || null,
      treatment_plan: data.treatmentPlan || data.treatment_plan || null,
      visit_id: data.visitId || data.visit_id || null
    }
    const response = await api.post('/medical-notes', payload)
    return response.data
  },

  async updateMedicalNote(id: number | string, data: any) {
    const payload: any = {}
    if (data.diagnosis !== undefined) payload.diagnosis = data.diagnosis
    if (data.clinical_notes !== undefined || data.notes !== undefined) {
      payload.clinical_notes = data.clinical_notes ?? data.notes
    }
    if (data.referral_dept !== undefined || data.referralDept !== undefined) {
      payload.referral_dept = data.referral_dept ?? data.referralDept
    }
    if (data.chief_complaint !== undefined || data.chiefComplaint !== undefined) {
      payload.chief_complaint = data.chief_complaint ?? data.chiefComplaint
    }
    if (data.treatment_plan !== undefined || data.treatmentPlan !== undefined) {
      payload.treatment_plan = data.treatment_plan ?? data.treatmentPlan
    }
    if (data.visit_id !== undefined || data.visitId !== undefined) {
      payload.visit_id = data.visit_id ?? data.visitId
    }
    if (data.medication !== undefined) payload.medication = data.medication
    if (data.dosage !== undefined) payload.dosage = data.dosage
    if (data.duration !== undefined) payload.duration = data.duration
    if (data.instructions !== undefined) payload.instructions = data.instructions
    const response = await api.put(`/medical-notes/${id}`, payload)
    return response.data
  },

  async deleteMedicalNote(id: number | string) {
    const response = await api.delete(`/medical-notes/${id}`)
    return response.data
  },

  // Radiology Requests API
  async getRadiologyRequests() {
    const response = await api.get('/radiology')
    return response.data
  },

  async createRadiologyRequest(data: any) {
    const payload = {
      patient_name: data.patientName || data.patient_name,
      patient_id: data.patientId || data.patient_id,
      doctor_name: data.doctorName || data.doctor_name || 'General Physician',
      scan_type: data.scanType || data.scan_type || data.test_names || 'X-Ray Chest PA',
      body_part: data.bodyPart || data.body_part || 'Chest',
      clinical_reason: data.clinicalReason || data.clinical_reason || 'Clinical Consultation Evaluation',
      requested_date: data.requestedDate || data.requested_date || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      status: data.status || 'Pending',
      urgency: data.urgency || 'Normal',
      payment_status: data.payment_status || data.paymentStatus || 'PENDING'
    }
    const response = await api.post('/radiology', payload)
    return response.data
  },

  async deleteRadiologyRequest(id: number | string) {
    const response = await api.delete(`/radiology/${id}`)
    return response.data
  },

  async updateRadiologyRequest(id: number | string, data: any) {
    const payload: any = {}
    if (data.scan_type !== undefined || data.scanType !== undefined) payload.scan_type = data.scan_type ?? data.scanType
    if (data.body_part !== undefined || data.bodyPart !== undefined) payload.body_part = data.body_part ?? data.bodyPart
    if (data.clinical_reason !== undefined || data.clinicalReason !== undefined) payload.clinical_reason = data.clinical_reason ?? data.clinicalReason
    if (data.urgency !== undefined) payload.urgency = data.urgency
    if (data.status !== undefined) payload.status = data.status
    const response = await api.put(`/radiology/${id}`, payload)
    return response.data
  },

  async orderInpatientAdmission(data: {
    patient_id: string
    patient_name: string
    visit_id?: string
    recommended_ward?: string
    admission_reason: string
    diagnosis?: string
    treatment_plan?: string
    daily_notes?: string
    priority?: string
    attending_doctor?: string
  }) {
    const response = await api.post('/admissions/order', data)
    return response.data
  },

  async getDoctors() {
    const response = await api.get('/users')
    const users = Array.isArray(response.data) ? response.data : []
    return users.filter((u: any) => (u.role || '').toLowerCase().includes('doc'))
  }
}

export default doctorService
