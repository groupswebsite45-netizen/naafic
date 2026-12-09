import api from './api'

export interface InventoryItemPayload {
  id?: number
  name: string
  generic_name?: string
  brand?: string
  item_code?: string
  sku?: string
  category_name?: string
  category_id?: number
  item_type?: string
  description?: string
  unit?: string
  quantity?: number
  min_stock?: number
  reorder_level?: number
  purchase_price?: number
  selling_price?: number
  supplier_name?: string
  supplier_id?: number
  batch_number?: string
  mfg_date?: string
  expiry_date?: string
  location?: string
}

export interface PurchaseOrderPayload {
  supplier_name: string
  supplier_id?: number
  order_date?: string
  expected_delivery?: string
  payment_method?: string
  payment_status?: string
  amount_paid?: number
  due_date?: string
  notes?: string
  created_by?: string
  items: Array<{
    item_id?: number
    item_name: string
    category?: string
    quantity?: number
    quantity_ordered?: number
    unit?: string
    unit_price?: number
    purchase_price?: number
    selling_price?: number
    batch_number?: string
    expiry_date?: string
  }>
}

export interface ReceivePOPayload {
  received_items: Array<{
    id: number
    quantity_ordered?: number
    quantity_received: number
    quantity_damaged?: number
    batch_number?: string
    expiry_date?: string
    location?: string
    unit_price?: number
    selling_price?: number
  }>
  received_date?: string
  received_by?: string
  supplier_invoice?: string
  location?: string
  notes?: string
}

export interface SupplierPaymentPayload {
  po_id?: string
  po_number?: string
  supplier_name?: string
  supplier_id?: number
  amount: number
  payment_method?: string
  payment_date?: string
  reference_no?: string
  paid_by?: string
  notes?: string
}

export interface PharmacyRequestPayload {
  item_name: string
  item_id?: number
  category?: string
  quantity_requested: number
  unit?: string
  urgency?: string
  requested_by?: string
  reason?: string
  notes?: string
}

export const inventoryService = {
  // Dashboard Metrics
  async getDashboard() {
    const res = await api.get('/inventory/dashboard')
    return res.data
  },

  // Items
  async getItems(params?: any) {
    const res = await api.get('/inventory/items', { params })
    return res.data
  },

  async getItemDetails(id: string | number) {
    const res = await api.get(`/inventory/items/${id}`)
    return res.data
  },

  async createItem(data: InventoryItemPayload) {
    const res = await api.post('/inventory/items', data)
    return res.data
  },

  async updateItem(id: string | number, data: Partial<InventoryItemPayload>) {
    const res = await api.put(`/inventory/items/${id}`, data)
    return res.data
  },

  async deleteItem(id: string | number) {
    const res = await api.delete(`/inventory/items/${id}`)
    return res.data
  },

  // Purchase Orders
  async getPurchaseOrders(params?: any) {
    const res = await api.get('/inventory/purchase-orders', { params })
    return res.data
  },

  async getPurchaseOrder(id: string) {
    const res = await api.get(`/inventory/purchase-orders/${id}`)
    return res.data
  },

  async createPurchaseOrder(data: PurchaseOrderPayload) {
    const res = await api.post('/inventory/purchase-orders', data)
    return res.data
  },

  async updatePurchaseOrder(id: string, data: any) {
    const res = await api.put(`/inventory/purchase-orders/${id}`, data)
    return res.data
  },

  async deletePurchaseOrder(id: string) {
    const res = await api.delete(`/inventory/purchase-orders/${id}`)
    return res.data
  },

  async receivePurchaseOrder(id: string, data: ReceivePOPayload) {
    const res = await api.post(`/inventory/purchase-orders/${id}/receive`, data)
    return res.data
  },

  // Supplier Debts / Payables
  async getSupplierDebts(params?: any) {
    const res = await api.get('/inventory/supplier-debts', { params })
    return res.data
  },

  async recordSupplierPayment(data: SupplierPaymentPayload) {
    const res = await api.post('/inventory/supplier-debts', data)
    return res.data
  },

  // Pharmacy Requests
  async getPharmacyRequests(params?: any) {
    const res = await api.get('/inventory/pharmacy-requests', { params })
    return res.data
  },

  async createPharmacyRequest(data: PharmacyRequestPayload) {
    const res = await api.post('/inventory/pharmacy-requests', data)
    return res.data
  },

  async updatePharmacyRequest(data: {
    id?: number
    request_no?: string
    action: 'APPROVE' | 'REJECT' | 'FULFILL' | 'TRANSFER'
    quantity_approved?: number
    approved_by?: string
    fulfilled_by?: string
    reason?: string
    notes?: string
  }) {
    const res = await api.put('/inventory/pharmacy-requests', data)
    return res.data
  },

  // Stock In / GRN
  async getStockIns(params?: any) {
    const res = await api.get('/inventory/stock-in', { params })
    return res.data
  },

  async createStockIn(data: any) {
    const res = await api.post('/inventory/stock-in', data)
    return res.data
  },

  // Stock Out / Departmental Transfers
  async getStockOuts(params?: any) {
    const res = await api.get('/inventory/stock-out', { params })
    return res.data
  },

  async createStockOut(data: any) {
    const res = await api.post('/inventory/stock-out', data)
    return res.data
  },

  // Adjustments
  async getAdjustments(params?: any) {
    const res = await api.get('/inventory/adjustments', { params })
    return res.data
  },

  async createAdjustment(data: any) {
    const res = await api.post('/inventory/adjustments', data)
    return res.data
  },

  // Suppliers
  async getSuppliers(params?: any) {
    const res = await api.get('/inventory/suppliers', { params })
    return res.data
  },

  async createSupplier(data: any) {
    const res = await api.post('/inventory/suppliers', data)
    return res.data
  },

  async updateSupplier(data: any) {
    const res = await api.put('/inventory/suppliers', data)
    return res.data
  },

  async deleteSupplier(id: number) {
    const res = await api.delete('/inventory/suppliers', { params: { id } })
    return res.data
  },

  // Pharmacy Medicines (read-only view for Admin Inventory)
  async getPharmacyInventory(params?: any) {
    const res = await api.get('/pharmacy/inventory', { params })
    return res.data
  },

  // Categories
  async getCategories() {
    const res = await api.get('/inventory/categories')
    return res.data
  },

  async createCategory(data: any) {
    const res = await api.post('/inventory/categories', data)
    return res.data
  }
}

export default inventoryService
