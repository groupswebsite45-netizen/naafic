import prisma from '@/lib/prisma'

export interface InpatientClearanceItem {
  id: string | number
  label: string
  category: 'BED' | 'MEDICATION' | 'LAB' | 'RADIOLOGY' | 'OTHER'
  total: number
  paid: number
  remaining: number
  status: string
}

export interface InpatientClearanceSummary {
  admission_id: string
  patient_id: string
  patient_name: string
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
  items: InpatientClearanceItem[]
}

export function computeAdmissionStayDays(admission: {
  created_at?: Date | string | null
  admission_date?: string | null
  discharge_date?: string | null
  status?: string | null
}): number {
  const start = admission.created_at
    ? new Date(admission.created_at)
    : admission.admission_date
    ? new Date(admission.admission_date)
    : new Date()
  const validStart = isNaN(start.getTime()) ? new Date() : start

  let end = new Date()
  if ((admission.status || '').toUpperCase() === 'DISCHARGED' && admission.discharge_date) {
    const parsedEnd = new Date(admission.discharge_date)
    if (!isNaN(parsedEnd.getTime())) end = parsedEnd
  }

  const diffMs = Math.max(0, end.getTime() - validStart.getTime())
  return Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)))
}

/**
 * Computes full hospital-wide financial clearance for an admitted inpatient:
 * 1. Inpatient Bed Charges (days_stayed × daily_rate - paid bed payments)
 * 2. Prescribed Medications / Pharmacy Prescriptions (unpaid or partially paid)
 * 3. Laboratory Orders (unpaid)
 * 4. Radiology Scans (unpaid)
 * 5. Other Pending/Partial Patient Payments or Pharmacy Credit Debts (deduplicated)
 */
export async function computeInpatientClearance(admission: any): Promise<InpatientClearanceSummary> {
  const patientId = String(admission.patient_id || '').trim()
  const admissionId = String(admission.admission_id || admission.id || '').trim()

  const daysStayed = computeAdmissionStayDays(admission)
  const dailyRate = Math.max(0, Number(admission.daily_rate ?? 25))
  const isPendingBed = (admission.status || '').toUpperCase() === 'PENDING_BED_ASSIGNMENT'
  const bedTotal = isPendingBed ? 0 : Number((daysStayed * dailyRate).toFixed(2))

  const bedOr: any[] = [{ related_id: admissionId }]
  if (admission.invoice_no) bedOr.push({ invoice_no: admission.invoice_no })

  const [bedPayments, prescriptions, labOrders, radOrders, patientPayments] = await Promise.all([
    prisma.payment.findMany({
      where: {
        OR: bedOr,
        NOT: { is_void: true }
      }
    }),
    patientId
      ? prisma.prescription.findMany({
          where: {
            patient_id: patientId,
            status: { notIn: ['Cancelled', 'CANCELLED', 'VOID'] }
          },
          include: { items: true }
        })
      : Promise.resolve([]),
    patientId
      ? prisma.labRequest.findMany({
          where: {
            patient_id: patientId,
            status: { notIn: ['Cancelled', 'CANCELLED'] }
          }
        })
      : Promise.resolve([]),
    patientId
      ? prisma.radiologyRequest.findMany({
          where: {
            patient_id: patientId,
            status: { notIn: ['Cancelled', 'CANCELLED'] }
          }
        })
      : Promise.resolve([]),
    patientId
      ? prisma.payment.findMany({
          where: {
            patient_id: patientId,
            NOT: { is_void: true },
            status: { in: ['Pending', 'Partially Paid', 'Unpaid', 'PENDING', 'PARTIAL'] }
          }
        })
      : Promise.resolve([])
  ])

  const items: InpatientClearanceItem[] = []
  const blockingReasons: string[] = []

  // 1. Bed Accommodation Charges
  const bedPaid = Number(
    bedPayments
      .filter((p) => {
        const st = (p.status || '').toLowerCase()
        return (st === 'paid' || st === 'completed') && Number(p.amount || 0) > 0
      })
      .reduce((sum, p) => sum + Number(p.amount || 0), 0)
      .toFixed(2)
  )
  const bedRemaining = Number(Math.max(0, bedTotal - bedPaid).toFixed(2))
  if (bedRemaining > 0) {
    items.push({
      id: admissionId,
      label: `Bed Accommodation (${admission.ward_name} • ${admission.bed_no}, ${daysStayed}d × $${dailyRate.toFixed(2)})`,
      category: 'BED',
      total: bedTotal,
      paid: bedPaid,
      remaining: bedRemaining,
      status: bedPaid > 0 ? 'PARTIALLY_PAID' : 'UNPAID'
    })
    blockingReasons.push(`Bed Accommodation: $${bedRemaining.toFixed(2)} remaining`)
  }

  // 2. Unpaid / Partially Paid Prescriptions (Medications)
  let medicationRemaining = 0
  let unpaidMedCount = 0
  const rxIdStrings = new Set<string>()
  for (const rx of prescriptions) {
    rxIdStrings.add(String(rx.id))
    if (rx.prescription_id) rxIdStrings.add(String(rx.prescription_id))

    const rxTotal = Number(
      rx.total_amount && Number(rx.total_amount) > 0
        ? Number(rx.total_amount)
        : (rx.items || []).reduce((s, it) => s + Number(it.total_price || (Number(it.quantity || 1) * Number(it.unit_price || 0))), 0)
    )
    const paySt = (rx.payment_status || '').trim().toUpperCase()
    const dispSt = (rx.dispense_status || '').trim().toUpperCase()
    const rxSt = (rx.status || '').trim().toUpperCase()
    const isExternalRx = paySt === 'EXTERNAL PHARMACY' || dispSt === 'EXTERNAL_PHARMACY' || rxSt.includes('EXTERNAL')
    const isExplicitlyPaid = paySt === 'PAID' || paySt === 'COMPLETED' || isExternalRx
    const isPartiallyPaid = !isExternalRx && paySt.includes('PARTIAL')
    const isVerified = Boolean(rx.reception_verified || rx.reception_stamped)
    const rxPaid = Number(rx.paid_amount || 0)

    let rem = 0
    if (isExternalRx) {
      rem = 0
    } else if (isPartiallyPaid) {
      rem = Math.max(0, Number((rxTotal - rxPaid).toFixed(2)))
    } else if (isExplicitlyPaid || isVerified) {
      rem = rxPaid > 0 && rxPaid < rxTotal ? Math.max(0, Number((rxTotal - rxPaid).toFixed(2))) : 0
    } else {
      rem = Math.max(0, Number((rxTotal - rxPaid).toFixed(2)))
    }

    if (rem > 0) {
      medicationRemaining = Number((medicationRemaining + rem).toFixed(2))
      unpaidMedCount += 1
      items.push({
        id: rx.prescription_id || rx.id,
        label: `Medication (${rx.prescription_id || `RX-${rx.id}`}): ${rx.medication || 'Prescribed Medicines'}`,
        category: 'MEDICATION',
        total: Number(rxTotal.toFixed(2)),
        paid: Number(rxPaid.toFixed(2)),
        remaining: rem,
        status: rxPaid > 0 ? 'PARTIALLY_PAID' : 'UNPAID'
      })
    }
  }
  if (medicationRemaining > 0) {
    blockingReasons.push(`Medications (${unpaidMedCount} Rx): $${medicationRemaining.toFixed(2)} unpaid`)
  }

  // 3. Unpaid Laboratory Orders
  let labRemaining = 0
  let unpaidLabCount = 0
  let uncalcLab = 0
  for (const lab of labOrders) {
    const paySt = (lab.payment_status || '').trim().toUpperCase()
    if (paySt === 'PAID' || paySt === 'COMPLETED') continue
    const fee = Math.max(0, Number(lab.total_fee || 0))
    unpaidLabCount += 1
    if (fee > 0) {
      labRemaining = Number((labRemaining + fee).toFixed(2))
    } else {
      uncalcLab += 1
    }
    items.push({
      id: lab.request_id || lab.id,
      label: `Laboratory: ${lab.test_names || 'Lab Test'}`,
      category: 'LAB',
      total: fee,
      paid: 0,
      remaining: fee,
      status: fee > 0 ? 'UNPAID' : 'PENDING_PRICING'
    })
  }
  if (unpaidLabCount > 0) {
    blockingReasons.push(
      labRemaining > 0
        ? `Laboratory (${unpaidLabCount} order${unpaidLabCount === 1 ? '' : 's'}): $${labRemaining.toFixed(2)} unpaid`
        : `Laboratory (${unpaidLabCount} unpaid order${unpaidLabCount === 1 ? '' : 's'} awaiting billing)`
    )
  }

  // 4. Unpaid Radiology Orders
  let radRemaining = 0
  let unpaidRadCount = 0
  let uncalcRad = 0
  for (const rad of radOrders) {
    const paySt = (rad.payment_status || '').trim().toUpperCase()
    if (paySt === 'PAID' || paySt === 'COMPLETED') continue
    const fee = Math.max(0, Number(rad.total_fee || 0))
    unpaidRadCount += 1
    if (fee > 0) {
      radRemaining = Number((radRemaining + fee).toFixed(2))
    } else {
      uncalcRad += 1
    }
    items.push({
      id: rad.request_id || rad.id,
      label: `Radiology: ${rad.scan_type || 'Imaging Scan'}`,
      category: 'RADIOLOGY',
      total: fee,
      paid: 0,
      remaining: fee,
      status: fee > 0 ? 'UNPAID' : 'PENDING_PRICING'
    })
  }
  if (unpaidRadCount > 0) {
    blockingReasons.push(
      radRemaining > 0
        ? `Radiology (${unpaidRadCount} scan${unpaidRadCount === 1 ? '' : 's'}): $${radRemaining.toFixed(2)} unpaid`
        : `Radiology (${unpaidRadCount} unpaid scan${unpaidRadCount === 1 ? '' : 's'} awaiting billing)`
    )
  }

  // 5. Other Pending / Partially Paid Payments or Pharmacy Credit Debts (deduplicated against #1-#4)
  let otherRemaining = 0
  let unpaidOtherCount = 0
  for (const p of patientPayments) {
    const dept = (p.department || '').toLowerCase()
    const svc = (p.service_type || '').toLowerCase()
    const rel = String(p.related_id || '').trim()
    const inv = String(p.invoice_no || '').trim()

    // Skip rows already accounted for in #1 (Bed Charges)
    if (rel === admissionId || (admission.invoice_no && inv === admission.invoice_no) || svc.includes('inpatient bed')) {
      continue
    }
    // Skip rows already accounted for in #2 (Prescription Billing)
    if (svc === 'prescription_billing' || (dept.includes('pharm') && rel && rxIdStrings.has(rel))) {
      continue
    }
    // Skip Lab / Radiology rows already counted in #3 / #4
    if (dept.includes('lab') || dept.includes('radio') || inv.includes('LAB') || inv.includes('RAD')) {
      continue
    }

    let rem = Number(p.amount || 0)
    let paid = 0
    if ((p.status || '').toLowerCase().includes('partial')) {
      try {
        const meta = p.items_json ? JSON.parse(p.items_json) : {}
        if (meta.remaining_balance !== undefined) rem = Number(meta.remaining_balance)
        else if (meta.outstanding_balance !== undefined) rem = Number(meta.outstanding_balance)
        else rem = Math.max(0, Number(p.amount || 0) - Number(p.subtotal || 0))
        paid = Math.max(0, Number(p.amount || 0) - rem)
      } catch {
        rem = Math.max(0, Number(p.amount || 0) - Number(p.subtotal || 0))
        paid = Number(p.subtotal || 0)
      }
    }

    rem = Number(Math.max(0, rem).toFixed(2))
    if (rem > 0) {
      otherRemaining = Number((otherRemaining + rem).toFixed(2))
      unpaidOtherCount += 1
      items.push({
        id: p.invoice_no || p.id,
        label: `${p.department || 'Hospital'} (${p.invoice_no || `#${p.id}`}): ${p.services_summary || 'Unpaid Service'}`,
        category: 'OTHER',
        total: Number(p.amount || rem),
        paid: Number(paid.toFixed(2)),
        remaining: rem,
        status: paid > 0 ? 'PARTIALLY_PAID' : 'UNPAID'
      })
    }
  }
  if (otherRemaining > 0) {
    blockingReasons.push(`Other Unpaid Bills (${unpaidOtherCount}): $${otherRemaining.toFixed(2)} unpaid`)
  }

  const totalOutstanding = Number(
    (bedRemaining + medicationRemaining + labRemaining + radRemaining + otherRemaining).toFixed(2)
  )
  const hasUncalculatedOrders = uncalcLab > 0 || uncalcRad > 0
  const canDischarge = totalOutstanding <= 0 && !hasUncalculatedOrders

  return {
    admission_id: admissionId,
    patient_id: patientId,
    patient_name: admission.patient_name || patientId,
    can_discharge: canDischarge,
    total_outstanding: totalOutstanding,
    bed_total: bedTotal,
    bed_paid: bedPaid,
    bed_remaining: bedRemaining,
    medication_remaining: medicationRemaining,
    lab_remaining: labRemaining,
    radiology_remaining: radRemaining,
    other_remaining: otherRemaining,
    unpaid_medications_count: unpaidMedCount,
    unpaid_lab_count: unpaidLabCount,
    unpaid_radiology_count: unpaidRadCount,
    unpaid_other_count: unpaidOtherCount,
    has_uncalculated_orders: hasUncalculatedOrders,
    blocking_reasons: blockingReasons,
    items
  }
}
