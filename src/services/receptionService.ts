import api from './api'

export const receptionService = {
  async getPatients(params?: { type?: string; status?: string; search?: string }) {
    const response = await api.get('/patients', { params })
    return response.data
  },

  async createPatient(patientData: any) {
    const payload = {
      full_name: patientData.name || patientData.full_name,
      phone: patientData.phone || null,
      blood_group: patientData.blood_group || patientData.bloodGroup || 'Unknown',
      age: (patientData.age !== undefined && patientData.age !== null && String(patientData.age).trim() !== '') ? Number(patientData.age) : null,
      age_unit: patientData.age_unit || patientData.ageUnit || 'Years',
      age_months: (patientData.age_months !== undefined && patientData.age_months !== null && String(patientData.age_months).trim() !== '') ? Number(patientData.age_months) : null,
      gender: patientData.gender || 'Male',
      address: patientData.address || null,
      patient_type: patientData.patientType || patientData.patient_type || 'OUTPATIENT',
      assigned_doctor: patientData.doctor || patientData.assigned_doctor || null,
      vitals: patientData.recordVitals ? patientData.vitals : null,
      allow_duplicate: Boolean(patientData.allow_duplicate)
    }
    const response = await api.post('/patients', payload)
    return response.data
  },

  async checkDuplicatePatient(params: { name?: string; phone?: string; age?: number | string; gender?: string; exclude_id?: number | string }) {
    try {
      const response = await api.get('/patients/check-duplicate', { params })
      return response.data
    } catch (err: any) {
      console.error('Check duplicate patient error:', err)
      return { exists: false, isDuplicate: false }
    }
  },

  async updatePatient(id: number | string, patientData: any) {
    const payload = {
      full_name: patientData.name || patientData.full_name,
      phone: patientData.phone,
      blood_group: patientData.blood_group || patientData.bloodGroup,
      age: (patientData.age !== undefined && patientData.age !== null && String(patientData.age).trim() !== '') ? Number(patientData.age) : undefined,
      age_unit: patientData.age_unit || patientData.ageUnit || undefined,
      age_months: (patientData.age_months !== undefined && patientData.age_months !== null && String(patientData.age_months).trim() !== '') ? Number(patientData.age_months) : undefined,
      gender: patientData.gender,
      address: patientData.address,
      assigned_doctor: patientData.doctor || patientData.assigned_doctor,
      patient_type: patientData.patientType || patientData.patient_type
    }
    const response = await api.put(`/patients/${id}`, payload)
    return response.data
  },

  async deletePatient(id: number | string) {
    const response = await api.delete(`/patients/${id}`)
    return response.data
  },

  // Appointments API
  async getAppointments() {
    const response = await api.get('/appointments')
    return response.data
  },

  async createAppointment(appointmentData: any) {
    const payload = {
      patient_name: appointmentData.patientName || appointmentData.patient_name,
      patient_id: appointmentData.patientId || appointmentData.patient_id,
      doctor_name: appointmentData.doctor || appointmentData.doctor_name,
      time: appointmentData.time || appointmentData.appointment_time,
      date: appointmentData.date,
      appointment_time: appointmentData.time || appointmentData.appointment_time,
      appointment_type: appointmentData.type || appointmentData.appointment_type || 'General Consultation',
      status: appointmentData.status || 'Waiting',
      fee: appointmentData.fee !== undefined ? Number(appointmentData.fee) : 0,
      payment_status: appointmentData.payment_status || appointmentData.paymentStatus || (Number(appointmentData.fee) > 0 ? 'Unpaid' : 'Free'),
      payment_method: appointmentData.payment_method || appointmentData.paymentMethod || 'Cash'
    }
    const response = await api.post('/appointments', payload)
    return response.data
  },

  async updateAppointment(id: number | string, appointmentData: any) {
    const response = await api.put(`/appointments/${id}`, appointmentData)
    return response.data
  },

  async collectAppointmentFee(id: number | string, paymentData?: { payment_method?: string; amount?: number; paid_amount?: number }) {
    const response = await api.put(`/appointments/${id}`, {
      action: 'COLLECT_PAYMENT',
      payment_status: 'Paid',
      payment_method: paymentData?.payment_method || 'Cash',
      fee: paymentData?.amount ?? paymentData?.paid_amount
    })
    return response.data
  },

  async deleteAppointment(id: number | string) {
    const response = await api.delete(`/appointments/${id}`)
    return response.data
  },

  // Queue Visits API
  async getQueueVisits() {
    const response = await api.get('/queue')
    return response.data
  },

  async createQueueVisit(queueData: any) {
    const rawPid = queueData.patient_id || queueData.patientId || null
    const cleanPid = rawPid ? String(rawPid).trim().replace(/^#+/, '') : null
    const payload = {
      patient_name: queueData.patient_name || queueData.patientName || queueData.full_name || queueData.name || 'Patient',
      patient_id: cleanPid,
      token_no: queueData.token_no || queueData.tokenNo || cleanPid || null,
      doctor_name: queueData.doctor_name || queueData.doctor || queueData.doctorName || 'Unassigned',
      department: queueData.department || 'General Practice',
      visit_time: queueData.visit_time || queueData.time || queueData.visitTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: queueData.status || 'Waiting'
    }
    const response = await api.post('/queue', payload)
    return response.data
  },

  async callQueueToken(visitId: number | string) {
    const response = await api.put(`/queue/${visitId}/call`)
    return response.data
  },

  async updateQueueStatus(visitId: number | string, status: string, extraData?: any) {
    const response = await api.put(`/queue/${visitId}/status`, { status, ...(extraData || {}) })
    return response.data
  },

  async updateQueueVisit(visitId: number | string, queueData: any) {
    const payload: any = {}
    if (queueData.doctor_name || queueData.doctor || queueData.doctorName) {
      payload.doctor_name = queueData.doctor_name || queueData.doctor || queueData.doctorName
    }
    if (queueData.department !== undefined) payload.department = queueData.department
    if (queueData.status !== undefined) payload.status = queueData.status
    if (queueData.visit_time || queueData.time || queueData.visitTime) {
      payload.visit_time = queueData.visit_time || queueData.time || queueData.visitTime
    }
    if (queueData.chief_complaint !== undefined || queueData.chiefComplaint !== undefined) {
      payload.chief_complaint = queueData.chief_complaint ?? queueData.chiefComplaint
    }
    const response = await api.put(`/queue/${visitId}`, payload)
    return response.data
  },

  async deleteQueueVisit(visitId: number | string) {
    const response = await api.delete(`/queue/${visitId}`)
    return response.data
  },

  // Payments API
  async getPayments() {
    const response = await api.get('/payments')
    return response.data
  },

  async createPayment(paymentData: any) {
    const payload = {
      patient_name: paymentData.patientName || paymentData.patient_name,
      patient_id: paymentData.patientId || paymentData.patient_id || null,
      visit_id: paymentData.visitId || paymentData.visit_id || null,
      doctor_name: paymentData.doctorName || paymentData.doctor_name || null,
      department: paymentData.department || null,
      invoice_no: paymentData.invoiceNo || paymentData.invoice_no || null,
      receipt_no: paymentData.receiptNo || paymentData.receipt_no || null,
      service_type: paymentData.serviceType || paymentData.service_type || (paymentData.department || 'General'),
      related_id: paymentData.relatedId || paymentData.related_id ? String(paymentData.relatedId || paymentData.related_id) : null,
      services_summary: paymentData.servicesSummary || paymentData.services_summary || null,
      items_json: paymentData.itemsJson ? (typeof paymentData.itemsJson === 'string' ? paymentData.itemsJson : JSON.stringify(paymentData.itemsJson)) : null,
      subtotal: paymentData.subtotal !== undefined ? Number(paymentData.subtotal) : Number(paymentData.amount),
      discount: Number(paymentData.discount || 0),
      tax: Number(paymentData.tax || 0),
      amount: Number(paymentData.amount),
      payment_method: paymentData.method || paymentData.payment_method || 'EVC Plus',
      status: paymentData.status || 'Paid',
      received_by_name: paymentData.receivedByName || paymentData.received_by_name || 'Sarah Johnson',
      received_by_role: paymentData.receivedByRole || paymentData.received_by_role || 'RECEPTIONIST'
    }
    const response = await api.post('/payments', payload)
    return response.data
  },

  async updatePayment(id: number | string, paymentData: any) {
    const payload = {
      patient_name: paymentData.patientName || paymentData.patient_name,
      patient_id: paymentData.patientId || paymentData.patient_id,
      visit_id: paymentData.visitId || paymentData.visit_id,
      doctor_name: paymentData.doctorName || paymentData.doctor_name,
      department: paymentData.department,
      invoice_no: paymentData.invoiceNo || paymentData.invoice_no,
      receipt_no: paymentData.receiptNo || paymentData.receipt_no,
      service_type: paymentData.serviceType || paymentData.service_type,
      related_id: paymentData.relatedId || paymentData.related_id ? String(paymentData.relatedId || paymentData.related_id) : undefined,
      services_summary: paymentData.servicesSummary || paymentData.services_summary,
      items_json: paymentData.itemsJson ? (typeof paymentData.itemsJson === 'string' ? paymentData.itemsJson : JSON.stringify(paymentData.itemsJson)) : undefined,
      subtotal: paymentData.subtotal !== undefined ? Number(paymentData.subtotal) : undefined,
      discount: paymentData.discount !== undefined ? Number(paymentData.discount) : undefined,
      tax: paymentData.tax !== undefined ? Number(paymentData.tax) : undefined,
      amount: paymentData.amount !== undefined ? Number(paymentData.amount) : undefined,
      payment_method: paymentData.method || paymentData.payment_method,
      status: paymentData.status,
      received_by_name: paymentData.receivedByName || paymentData.received_by_name || 'Sarah Johnson',
      received_by_role: paymentData.receivedByRole || paymentData.received_by_role || 'RECEPTIONIST'
    }
    const response = await api.put(`/payments/${id}`, payload)
    return response.data
  },

  async deletePayment(id: number | string) {
    const response = await api.delete(`/payments/${id}`)
    return response.data
  },

  // Notices API
  async getNotices() {
    const response = await api.get('/notices')
    return response.data
  },

  async createNotice(noticeData: any) {
    const payload = {
      title: noticeData.title,
      notice_type: noticeData.type || noticeData.notice_type || 'Event',
      content: noticeData.content,
      date_stamp: noticeData.date || noticeData.date_stamp
    }
    const response = await api.post('/notices', payload)
    return response.data
  },

  // Laboratory Billing & Dispatch
  async getLabRequests() {
    const response = await api.get('/lab-requests')
    return response.data
  },

  async updateLabRequest(id: number | string, data: any) {
    const response = await api.put(`/lab-requests/${id}`, data)
    return response.data
  }
}

export default receptionService
