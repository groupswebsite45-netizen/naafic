import api from './api'

export const labService = {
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
      urgency: data.urgency || 'Normal',
      results_summary: data.resultsSummary || data.results_summary || null,
      notes: data.notes || null,
      performed_by: data.performedBy || data.performed_by || null
    }
    const response = await api.post('/lab-requests', payload)
    return response.data
  },

  async updateLabRequest(id: number | string, data: any) {
    const payload: any = {}
    if (data.status !== undefined) payload.status = data.status
    if (data.urgency !== undefined) payload.urgency = data.urgency
    if (data.resultsSummary !== undefined || data.results_summary !== undefined) {
      payload.results_summary = data.resultsSummary ?? data.results_summary
    }
    if (data.notes !== undefined) payload.notes = data.notes
    if (data.performedBy !== undefined || data.performed_by !== undefined) {
      payload.performed_by = data.performedBy ?? data.performed_by
    }
    if (data.attachmentUrl !== undefined || data.attachment_url !== undefined) {
      payload.attachment_url = data.attachmentUrl ?? data.attachment_url
    }
    if (data.panel_items !== undefined || data.panelItems !== undefined) {
      payload.panel_items = data.panel_items ?? data.panelItems
    }
    if (data.test_prices_json !== undefined || data.testPricesJson !== undefined) {
      payload.test_prices_json = data.test_prices_json ?? data.testPricesJson
    }

    const response = await api.put(`/lab-requests/${id}`, payload)
    return response.data
  },

  async deleteLabRequest(id: number | string) {
    const response = await api.delete(`/lab-requests/${id}`)
    return response.data
  }
}

export default labService
