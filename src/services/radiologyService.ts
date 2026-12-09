import api from './api'

export const radiologyService = {
  async getScanRequests() {
    const response = await api.get('/radiology')
    return response.data
  },

  async getRadiologyRequests() {
    return this.getScanRequests()
  },

  async createScanRequest(data: any) {
    const payload = {
      patient_name: data.patientName || data.patient_name,
      patient_id: data.patientId || data.patient_id,
      visit_id: data.visitId || data.visit_id || null,
      doctor_name: data.doctorName || data.doctor_name || 'General Physician',
      scan_type: data.scanType || data.scan_type || data.test_names || 'X-Ray Chest PA',
      body_part: data.bodyPart || data.body_part || 'Chest',
      clinical_reason: data.clinicalReason || data.clinical_reason || 'Diagnostic Imaging Evaluation',
      requested_date: data.requestedDate || data.requested_date || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      status: data.status || 'Pending',
      urgency: data.urgency || 'Normal',
      payment_status: data.paymentStatus || data.payment_status || 'PAID',
      findings: data.findings || null,
      impression: data.impression || null,
      recommendations: data.recommendations || null,
      performed_by: data.performedBy || data.performed_by || null,
      attachment_url: data.attachmentUrl || data.attachment_url || null
    }
    const response = await api.post('/radiology', payload)
    return response.data
  },

  async updateScanRequest(id: number | string, data: any) {
    const payload: any = {}
    if (data.status !== undefined) payload.status = data.status
    if (data.urgency !== undefined) payload.urgency = data.urgency
    if (data.scanType !== undefined || data.scan_type !== undefined) payload.scan_type = data.scanType ?? data.scan_type
    if (data.bodyPart !== undefined || data.body_part !== undefined) payload.body_part = data.bodyPart ?? data.body_part
    if (data.clinicalReason !== undefined || data.clinical_reason !== undefined) payload.clinical_reason = data.clinicalReason ?? data.clinical_reason
    if (data.paymentStatus !== undefined || data.payment_status !== undefined) payload.payment_status = data.paymentStatus ?? data.payment_status
    if (data.findings !== undefined) payload.findings = data.findings
    if (data.impression !== undefined) payload.impression = data.impression
    if (data.recommendations !== undefined) payload.recommendations = data.recommendations
    if (data.performedBy !== undefined || data.performed_by !== undefined) payload.performed_by = data.performedBy ?? data.performed_by
    if (data.attachmentUrl !== undefined || data.attachment_url !== undefined) payload.attachment_url = data.attachmentUrl ?? data.attachment_url
    if (data.total_fee !== undefined || data.totalFee !== undefined) payload.total_fee = data.total_fee ?? data.totalFee
    if (data.test_prices_json !== undefined || data.testPricesJson !== undefined) payload.test_prices_json = data.test_prices_json ?? data.testPricesJson

    const response = await api.put(`/radiology/${id}`, payload)
    return response.data
  },

  async deleteScanRequest(id: number | string) {
    const response = await api.delete(`/radiology/${id}`)
    return response.data
  }
}

export default radiologyService
