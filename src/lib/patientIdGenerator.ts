/**
 * Generates the next clean, strictly sequential Patient ID ("1", "2", "3", ...).
 * Immune to:
 * - MySQL auto-increment gaps after deleted/rolled-back rows
 * - Legacy timestamp or CUST-xxxxxx-xxx IDs (ignores non-sequential IDs >= 7 digits)
 * - Collisions (verifies against all existing patient_id values inside the transaction)
 */
export async function generateNextSequentialPatientId(tx: any): Promise<string> {
  const existing: Array<{ patient_id: string | null }> = await tx.patient.findMany({
    select: { patient_id: true },
  })

  const usedSet = new Set<string>()
  let maxSeq = 0

  for (const row of existing) {
    const raw = String(row.patient_id || '').trim()
    if (!raw) continue
    usedSet.add(raw)
    // Only consider clean sequential numeric IDs (1 to 999,999), ignoring giant timestamps/CUST codes
    if (/^\d{1,6}$/.test(raw)) {
      const n = parseInt(raw, 10)
      if (!isNaN(n) && n > maxSeq) {
        maxSeq = n
      }
    }
  }

  let candidate = maxSeq + 1
  while (usedSet.has(String(candidate))) {
    candidate++
  }
  return String(candidate)
}
