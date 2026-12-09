import api from './api'

export const pharmacyService = {
  // Prescriptions
  async getPrescriptions(params?: any) {
    const response = await api.get('/pharmacy', { params })
    return response.data
  },

  async getPrescriptionQueue(params?: any) {
    return this.getPrescriptions(params)
  },

  async createPrescription(data: any) {
    const payload = {
      patient_name: data.patientName || data.patient_name,
      patient_id: data.patientId || data.patient_id,
      doctor_name: data.doctorName || data.doctor_name || 'General Physician',
      medication: data.medication,
      strength: data.strength || null,
      dosage: data.dosage,
      frequency: data.frequency || null,
      duration: data.duration || '7 Days',
      quantity: data.quantity || 1,
      route: data.route || 'Oral',
      instructions: data.instructions || null,
      notes: data.notes || null,
      items: data.items || undefined
    }
    const response = await api.post('/pharmacy', payload)
    return response.data
  },

  async updatePrescription(id: number | string, data: any) {
    const response = await api.put(`/pharmacy/${id}`, data)
    return response.data
  },

  async deletePrescription(id: number | string) {
    const response = await api.delete(`/pharmacy/${id}`)
    return response.data
  },

  // Dispensing & Approval
  async dispensePrescription(data: {
    prescription_id: string | number
    patient_id: string
    pharmacist_name: string
    medicine_name?: string
    item_id?: number | string
    batch_id?: string
    quantity?: number
    action?: string
    notes?: string
  }) {
    const response = await api.post('/pharmacy/dispense', data)
    return response.data
  },

  // Medicines Master
  async getMedicines(params?: any) {
    const response = await api.get('/pharmacy/inventory', { params })
    return response.data
  },

  async getMedicineDetails(id: number | string) {
    const response = await api.get(`/pharmacy/inventory/${id}`)
    return response.data
  },

  async createMedicine(data: any) {
    const response = await api.post('/pharmacy/inventory', data)
    return response.data
  },

  async updateMedicine(id: number | string, data: any) {
    const response = await api.put(`/pharmacy/inventory/${id}`, data)
    return response.data
  },

  async deleteMedicine(id: number | string) {
    const response = await api.delete(`/pharmacy/inventory/${id}`)
    return response.data
  },

  async checkDuplicateMedicine(params: {
    name: string
    generic_name?: string
    strength?: string
    dosage_form?: string
  }) {
    const response = await api.get('/pharmacy/inventory', {
      params: { ...params, check_duplicate: 'true' }
    })
    return response.data
  },

  // Batches
  async getBatches(params?: any) {
    const response = await api.get('/pharmacy/batches', { params })
    return response.data
  },

  async receiveStock(data: any) {
    const response = await api.post('/pharmacy/batches', data)
    return response.data
  },

  // Suppliers
  async getSuppliers() {
    const response = await api.get('/pharmacy/suppliers')
    return response.data
  },

  async createSupplier(data: any) {
    const response = await api.post('/pharmacy/suppliers', data)
    return response.data
  },

  async updateSupplier(id: number | string, data: any) {
    const response = await api.put(`/pharmacy/suppliers/${id}`, data)
    return response.data
  },

  async deleteSupplier(id: number | string) {
    const response = await api.delete(`/pharmacy/suppliers/${id}`)
    return response.data
  },

  // Alerts
  async getAlerts(params?: any) {
    const response = await api.get('/pharmacy/alerts', { params })
    return response.data
  },

  async markAlertRead(alert_id?: string, mark_all_read?: boolean) {
    const response = await api.put('/pharmacy/alerts', { alert_id, mark_all_read })
    return response.data
  },

  // Reports
  async getReports(type: string) {
    const response = await api.get('/pharmacy/reports', { params: { type } })
    return response.data
  },

  // 1. Customers
  async getCustomers(params?: any) {
    const response = await api.get('/pharmacy/customers', { params })
    return response.data
  },

  async createCustomer(data: {
    full_name: string
    phone?: string
    gender?: string
    address?: string
    notes?: string
  }) {
    const response = await api.post('/pharmacy/customers', data)
    return response.data
  },

  // 2. POS & Direct Sales
  async getSales(params?: any) {
    const response = await api.get('/pharmacy/sales', { params })
    return response.data
  },

  async createSale(data: any) {
    const response = await api.post('/pharmacy/sales', data)
    return response.data
  },

  // 3. Purchases (Supplier stock replenishment)
  async getPurchases(params?: any) {
    const response = await api.get('/pharmacy/purchases', { params })
    return response.data
  },

  async createPurchase(data: any) {
    const response = await api.post('/pharmacy/purchases', data)
    return response.data
  },

  // 4. Debt & Credit
  async getDebts(params?: any) {
    const response = await api.get('/pharmacy/debts', { params })
    return response.data
  },

  async recordDebtPayment(data: {
    payment_id: number
    installment_amount: number
    payment_method?: string
    recorded_by?: string
    notes?: string
  }) {
    const response = await api.post('/pharmacy/debts', { ...data, action: 'RECORD_PAYMENT' })
    return response.data
  },

  async recordCustomerDebtPayment(data: {
    customer_id: string
    customer_name?: string
    payment_amount: number
    payment_method: string
    payment_date?: string
    recorded_by?: string
    notes?: string
    reference_no?: string
  }) {
    const response = await api.post('/pharmacy/debts', { ...data, action: 'RECORD_CUSTOMER_PAYMENT' })
    return response.data
  },

  async createDebt(data: any) {
    const response = await api.post('/pharmacy/debts', { ...data, action: 'CREATE_DEBT' })
    return response.data
  },

  async updateDebt(data: {
    id?: number | string
    invoice_no?: string
    amount?: number
    paid_amount?: number
    borrow_date?: string
    due_date?: string
    notes?: string
    items_summary?: string
  }) {
    const response = await api.patch('/pharmacy/debts', { ...data, action: 'UPDATE_DEBT' })
    return response.data
  },

  async updatePayment(data: {
    id?: number | string
    invoice_no?: string
    payment_id?: string
    amount?: number
    payment_method?: string
    cashier?: string
    reference_no?: string
    notes?: string
    date?: string
  }) {
    const response = await api.patch('/pharmacy/debts', { ...data, action: 'UPDATE_PAYMENT' })
    return response.data
  },

  // 5. Pharmacy Payments & Billing
  async getPharmacyPayments(params?: any) {
    const response = await api.get('/pharmacy/payments', { params })
    return response.data
  },

  async processPrescriptionPayment(data: any) {
    const response = await api.post('/pharmacy/payments', data)
    return response.data
  },

  // 6. Pharmacy Internal Prescription Requests
  async getPharmacyRequests() {
    const response = await api.get('/pharmacy/requests')
    return response.data
  },

  async createPharmacyRequest(data: any) {
    const response = await api.post('/pharmacy/requests', data)
    return response.data
  },

  async updatePharmacyRequest(requestId: string, status: string, notes?: string) {
    const response = await api.put('/pharmacy/requests', { requestId, status, pharmacistNotes: notes })
    return response.data
  },

  async getExpiryAlerts() {
    const response = await api.get('/pharmacy/alerts')
    return response.data
  },

  async getDispensingReports(params?: any) {
    const response = await api.get('/pharmacy/reports', { params })
    return response.data
  },

  // 7. Supplier Purchases (Admin Purchase Orders Receiving)
  async approveReceivePurchase(poId: string, receivedBy?: string) {
    const response = await api.post('/pharmacy/purchases', {
      action: 'approve_receive',
      po_id: poId,
      received_by: receivedBy
    })
    return response.data
  },

  async rejectPurchase(poId: string, reason: string, rejectedBy?: string) {
    const response = await api.post('/pharmacy/purchases', {
      action: 'reject',
      po_id: poId,
      reason,
      rejected_by: rejectedBy
    })
    return response.data
  }
}

export default pharmacyService
