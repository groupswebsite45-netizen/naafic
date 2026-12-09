import api from './api'

export interface LabTestMasterItem {
  id?: number
  test_code?: string
  test_name: string
  category?: string
  price: number
  sample_type?: string
  turnaround_time?: string
  reference_range?: string
  status?: string
}

export const labTestService = {
  async getLabTests(): Promise<LabTestMasterItem[]> {
    try {
      const response = await api.get('/lab-tests')
      return response.data || []
    } catch (err) {
      console.warn('Error fetching lab tests master from API:', err)
      return []
    }
  },

  async createLabTest(data: Partial<LabTestMasterItem>): Promise<LabTestMasterItem> {
    const response = await api.post('/lab-tests', data)
    return response.data
  },

  /**
   * Helper to resolve the price for a test name using the Laboratory Test Master database items.
   * Matches exactly or flexibly by name (case-insensitive).
   */
  resolveTestPrice(testName: string, masterList: LabTestMasterItem[]): number {
    if (!testName || !masterList || masterList.length === 0) return 15.0

    const clean = testName.trim().toLowerCase()

    // 1. Exact match
    const exact = masterList.find(m => m.test_name.toLowerCase() === clean)
    if (exact && typeof exact.price === 'number') return exact.price

    // 2. Contains match (e.g. "CBC (Complete Blood Count)" -> "CBC", "Fasting Blood Sugar" -> "Blood Sugar")
    const found = masterList.find(m => {
      const mName = m.test_name.toLowerCase()
      return clean.includes(mName) || mName.includes(clean)
    })
    if (found && typeof found.price === 'number') return found.price

    // 3. Fallback standard default
    return 15.0
  }
}

export default labTestService
