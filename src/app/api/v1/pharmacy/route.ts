export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { calculatePrescriptionQuantity, calculateRealisticRemainingDays, findMatchingInventoryMedicine } from '@/lib/prescriptionUtils'

function parseDurationDays(durationStr: string | null | undefined): number {
  if (!durationStr) return 7
  const match = durationStr.match(/(\d+)/)
  if (match) {
    const num = parseInt(match[1], 10)
    if (durationStr.toLowerCase().includes('month')) return num * 30
    if (durationStr.toLowerCase().includes('week')) return num * 7
    return num
  }
  return 7
}

function calculateExpectedCompletionDate(startDateStr: string | null | undefined, durationStr: string | null | undefined): string {
  const start = startDateStr ? new Date(startDateStr) : new Date()
  const days = parseDurationDays(durationStr)
  const completion = new Date(start.getTime() + days * 24 * 60 * 60 * 1000)
  return completion.toISOString().split('T')[0]
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')
    const receptionVerified = searchParams.get('reception_verified')
    const search = searchParams.get('search')

    const where: any = {}

    if (status && status !== 'ALL') {
      if (status === 'ACTIVE_MEDICATION' || status === 'Active Medication') {
        where.OR = [
          { status: 'Active Medication' },
          { status: 'ACTIVE_MEDICATION' },
          { status: 'READY_TO_DISPENSE' },
          { status: 'PARTIALLY_DISPENSED' },
          {
            payment_status: 'Paid',
            status: { not: 'Medication Completed' }
          }
        ]
      } else if (status === 'COMPLETED' || status === 'Medication Completed') {
        where.OR = [
          { status: 'Medication Completed' },
          { status: 'COMPLETED' },
          { status: 'DISPENSED' }
        ]
      } else {
        where.status = status
      }
    }

    if (receptionVerified === 'true') {
      where.reception_verified = true
      where.reception_stamped = true
    } else if (receptionVerified === 'false') {
      where.reception_verified = false
    }

    if (search) {
      where.OR = [
        { patient_name: { contains: search } },
        { patient_id: { contains: search } },
        { prescription_id: { contains: search } },
        { medication: { contains: search } },
        { doctor_name: { contains: search } }
      ]
    }

    const rawPrescriptions = await prisma.prescription.findMany({
      where,
      include: {
        items: true
      },
      orderBy: { id: 'desc' }
    })

    const inventoryMeds = await prisma.medicine.findMany()

    const patientIds = Array.from(new Set(rawPrescriptions.map(p => p.patient_id).filter(Boolean))) as string[]
    let patientMap = new Map<string, any>()
    if (patientIds.length > 0) {
      try {
        const patients = await prisma.patient.findMany({
          where: { patient_id: { in: patientIds } },
          select: { patient_id: true, gender: true, age: true, phone: true }
        })
        patientMap = new Map(patients.map(p => [p.patient_id, p]))
      } catch (pErr) {
        console.warn('Could not batch query patients for prescriptions:', pErr)
      }
    }

    const enriched = rawPrescriptions.map(rx => {
      let meta: any = {}
      try {
        if (rx.notes && (rx.notes.startsWith('{') || rx.notes.startsWith('['))) {
          meta = JSON.parse(rx.notes)
        }
      } catch (e) {
        meta = {}
      }

      const patientInfo = patientMap.get(rx.patient_id)
      const patientGender = patientInfo?.gender || meta.gender || meta.patient_gender || 'Male'
      const patientAge = patientInfo?.age || meta.age || meta.patient_age || '32'
      const patientPhone = patientInfo?.phone || meta.phone || meta.patient_phone || 'N/A'

      const rawItems = (rx.items && rx.items.length > 0) ? rx.items : (rx.medication ? [{
        id: rx.id,
        prescription_id: rx.id,
        medicine_name: rx.medication,
        strength: rx.strength || null,
        dosage_form: 'Tablet',
        quantity: rx.quantity || 1,
        dose: rx.dosage,
        frequency: rx.frequency || null,
        duration: rx.duration || '7 Days',
        route: rx.route || 'Oral',
        instructions: rx.instructions || null,
        unit_price: 0,
        total_price: 0,
        dispense_status: rx.dispense_status || 'PENDING'
      }] : [])

      const itemsList: any[] = rawItems.map((it: any) => {
        const medName = (it.medicine_name || it.medicine || it.name || '').trim()
        const matched = findMatchingInventoryMedicine(medName, inventoryMeds, {
          strength: it.strength,
          dosage_form: it.dosage_form
        })
        const invStock = matched ? Number(matched.quantity) : 0
        const invPrice = matched ? Number(matched.selling_price) : 0
        const qty = Number(it.quantity) || 1
        const isShortage = qty > invStock
        const shortage = Math.max(0, qty - invStock)

        // Honor locked unit_price if valid; otherwise resolve strictly from inventory selling_price
        const uPrice = (Number(it.unit_price) && Number(it.unit_price) > 0 && Number(it.unit_price) !== 5.0)
          ? Number(it.unit_price)
          : (invPrice > 0 ? invPrice : 0.50)
        const tPrice = Number((qty * uPrice).toFixed(2))

        const itemDispensed = Number(it.dispensed_quantity) || 0
        const itemRemaining = Math.max(0, qty - itemDispensed)

        return {
          ...it,
          medicine_name: medName,
          strength: it.strength || matched?.strength || null,
          dosage_form: it.dosage_form || matched?.dosage_form || 'Tablet',
          quantity: qty,
          dispensed_quantity: itemDispensed,
          remaining_quantity: itemRemaining,
          unit_price: uPrice,
          total_price: tPrice,
          available_stock: invStock,
          is_shortage: isShortage,
          shortage_units: shortage,
          stock_status: isShortage ? `Shortage: ${shortage} units (Only ${invStock} available)` : `In Stock (${invStock} available)`
        }
      })

      const rawTotal: number = meta.total_quantity !== undefined 
        ? Number(meta.total_quantity) 
        : (rx.quantity && Number(rx.quantity) > 0 ? Number(rx.quantity) : (itemsList.length > 0 ? itemsList.reduce((sum: number, it: any) => sum + (Number(it.quantity) || 1), 0) : 1))
      
      const totalQty: number = rawTotal > 0 ? rawTotal : 1

      const dispensingHistory: any[] = Array.isArray(meta.dispensing_history) ? meta.dispensing_history : []
      const historyDispensedSum = dispensingHistory.reduce((sum: number, item: any) => sum + (Number(item.quantity) || 0), 0)
      
      let dispensedQty: number = Math.max(
        Number(rx.dispensed_quantity) || 0,
        Number(meta.dispensed_quantity) || 0,
        historyDispensedSum
      )

      // Database status checks
      const dbStatus = (rx.status || '').trim()
      const dbStatusUpper = dbStatus.toUpperCase()
      const dbDispenseUpper = (rx.dispense_status || '').toUpperCase()
      const dbPaymentUpper = (rx.payment_status || '').toUpperCase()

      const isDbCompleted = dbStatusUpper === 'COMPLETED' || dbStatusUpper === 'MEDICATION COMPLETED' || dbDispenseUpper === 'COMPLETED'
      const isDbDispensed = dbStatusUpper === 'DISPENSED' || dbDispenseUpper === 'DISPENSED' || isDbCompleted
      const isDbPartial = dbStatusUpper === 'PARTIALLY DISPENSED' || dbStatusUpper === 'PARTIAL' || dbDispenseUpper === 'PARTIALLY_DISPENSED' || dbDispenseUpper === 'PARTIAL'
      const isPaidAtReception = dbPaymentUpper.includes('PAID') || rx.reception_verified || rx.reception_stamped

      if (isDbCompleted || isDbDispensed) {
        dispensedQty = Math.max(dispensedQty, totalQty)
      }
      
      const remainingQty: number = (isDbCompleted || isDbDispensed) ? 0 : Math.max(0, totalQty - dispensedQty)

      const startDate = meta.start_date || (meta.started_at ? new Date(meta.started_at).toISOString().split('T')[0] : null)
      const expectedCompletionDate = meta.expected_completion_date || (startDate ? calculateExpectedCompletionDate(startDate, rx.duration) : null)

      // Calculate remaining days
      let remainingDays = 0
      if (remainingQty <= 0) {
        remainingDays = 0
      } else if (expectedCompletionDate) {
        const today = new Date().toISOString().split('T')[0]
        const todayTime = new Date(today).getTime()
        const endTime = new Date(expectedCompletionDate).getTime()
        const diffDays = Math.ceil((endTime - todayTime) / (1000 * 60 * 60 * 24))
        remainingDays = Math.max(0, diffDays)
      } else {
        remainingDays = calculateRealisticRemainingDays({
          remainingUnits: remainingQty,
          totalUnits: totalQty,
          prescribedDuration: rx.duration || (itemsList[0]?.duration),
          frequency: rx.frequency || (itemsList[0]?.frequency),
          dose: rx.dosage || (itemsList[0]?.dose)
        })
      }

      const progressPercent = (isDbCompleted || isDbDispensed) ? 100 : (totalQty > 0 ? Math.min(100, Math.round((dispensedQty / totalQty) * 100)) : 0)

      const itemsCalculatedSum = itemsList.length > 0
        ? Number(itemsList.reduce((s, it) => s + (Number(it.total_price) || 0), 0).toFixed(2))
        : 0

      // Prioritize automatic pharmacy inventory calculated total if items exist; otherwise fallback to prescription total
      const computedTotalAmount = itemsCalculatedSum > 0
        ? itemsCalculatedSum
        : (rx.total_amount && rx.total_amount > 0 ? Number(rx.total_amount) : 0)

      const currentPaid = isPaidAtReception 
        ? Math.max(computedTotalAmount, Number(rx.paid_amount || 0))
        : Number(rx.paid_amount !== undefined ? rx.paid_amount : (meta.paid_amount || 0))
      const remainingBalance = Math.max(0, Number((computedTotalAmount - currentPaid).toFixed(2)))
      const isFullyPaid = isPaidAtReception || (remainingBalance <= 0 && computedTotalAmount > 0) || (currentPaid >= computedTotalAmount && computedTotalAmount > 0)
      const isPartiallyPaid = !isFullyPaid && (currentPaid > 0 && remainingBalance > 0)
      const isAllDispensed = isDbCompleted || isDbDispensed || (totalQty > 0 && dispensedQty >= totalQty && remainingQty === 0)
      const isPartiallyDispensed = !isAllDispensed && (isDbPartial || (dispensedQty > 0 && remainingQty > 0))

      const finalPaidAmount = currentPaid
      const finalRemainingBalance = remainingBalance

      // Calculate dispensed & remaining amounts
      const calculatedDispensedAmount = isAllDispensed ? computedTotalAmount : (itemsList.length > 0
        ? Number(itemsList.reduce((s, it) => s + ((Number(it.dispensed_quantity) || 0) * (Number(it.unit_price) || 0)), 0).toFixed(2))
        : Number((dispensedQty * (computedTotalAmount / (totalQty || 1))).toFixed(2)))
      const calculatedRemainingAmount = isAllDispensed ? 0 : (itemsList.length > 0
        ? Number(itemsList.reduce((s, it) => s + ((Number(it.remaining_quantity) || 0) * (Number(it.unit_price) || 0)), 0).toFixed(2))
        : Number((remainingQty * (computedTotalAmount / (totalQty || 1))).toFixed(2)))

      let computedStatus = dbStatus || 'Pending Payment'
      let computedPaymentStatus = isFullyPaid ? 'Paid' : (isPartiallyPaid ? 'Partially Paid' : (rx.payment_status || 'Pending Payment'))
      let computedDispenseStatus = rx.dispense_status || 'Pending Dispensing'
      let trackingStatus = 'Awaiting Payment'

      // Dispense Status & Overall Status
      if (isAllDispensed) {
        computedStatus = isDbCompleted ? 'Completed' : (dbStatusUpper === 'DISPENSED' ? 'Dispensed' : 'Completed')
        computedDispenseStatus = isDbCompleted ? 'Completed' : 'Fully Dispensed'
        trackingStatus = 'Completed'
        computedPaymentStatus = isFullyPaid ? 'Paid' : (rx.payment_status || 'Paid')
      } else if (isPartiallyDispensed) {
        computedStatus = 'Partially Dispensed'
        computedDispenseStatus = 'Partially Dispensed'
        trackingStatus = isFullyPaid ? 'Partially Dispensed (Paid)' : (isPartiallyPaid ? 'Partially Dispensed (Partially Paid)' : 'Partially Dispensed')
      } else {
        computedDispenseStatus = 'Pending Dispensing'
        if (isFullyPaid) {
          computedStatus = rx.status === 'On Medication' || rx.dispense_status === 'ON_MEDICATION' 
            ? 'On Medication' 
            : (rx.status === 'SENT_TO_PHARMACY' ? 'SENT_TO_PHARMACY' : 'Active Medication')
          trackingStatus = 'Ready to Dispense'
        } else if (isPartiallyPaid) {
          computedStatus = 'Partially Paid'
          trackingStatus = 'Awaiting Remaining Payment'
        } else {
          computedStatus = dbStatus || 'Pending Payment'
          trackingStatus = 'Awaiting Payment'
        }
      }

      return {
        ...rx,
        items: itemsList,
        total_amount: computedTotalAmount,
        paid_amount: finalPaidAmount,
        remaining_balance: finalRemainingBalance,
        has_stock_shortage: itemsList.some((it: any) => it.is_shortage),
        patient_gender: patientGender,
        patient_age: patientAge,
        patient_phone: patientPhone,
        total_quantity: totalQty,
        quantity: totalQty,
        total_doses: totalQty,
        dispensed_quantity: dispensedQty,
        doses_taken: dispensedQty,
        remaining_quantity: remainingQty,
        remaining_doses: remainingQty,
        dispensed_amount: calculatedDispensedAmount,
        remaining_amount: calculatedRemainingAmount,
        dispensing_percentage: progressPercent,
        unit_price: itemsList[0]?.unit_price || (totalQty > 0 ? Number((computedTotalAmount / totalQty).toFixed(2)) : 0.50),
        start_date: startDate,
        end_date: expectedCompletionDate,
        expected_completion_date: expectedCompletionDate,
        remaining_days: remainingDays,
        progress_percent: progressPercent,
        medication_progress: `${dispensedQty}/${totalQty} Doses (${progressPercent}%)`,
        tracking_status: trackingStatus,
        dispensing_history: dispensingHistory,
        completion_date: meta.completion_date || null,
        status: computedStatus,
        dispense_status: computedDispenseStatus,
        payment_status: computedPaymentStatus
      }
    })

    return NextResponse.json(enriched)
  } catch (err: any) {
    console.error('List pharmacy prescriptions error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { 
      patient_name, 
      patientName, 
      patient_id, 
      patientId, 
      doctor_name, 
      doctorName, 
      medication, 
      strength,
      dosage, 
      frequency,
      duration, 
      quantity,
      route,
      instructions,
      notes,
      items
    } = body

    const pName = (patient_name || patientName || '').trim()
    const pId = (patient_id || patientId || '').trim()

    if (!pName || !pId) {
      return NextResponse.json({ detail: 'Patient name and ID are required.' }, { status: 400 })
    }

    const nextId = await prisma.prescription.count() + 10025
    const presIdStr = `RX-${nextId}`
    const startDate = new Date().toISOString().split('T')[0]
    const expectedEnd = calculateExpectedCompletionDate(startDate, duration || '7 Days')

    if (Array.isArray(items) && items.length > 0) {
      const validItems = items.filter(it => (it.medicine_name || it.medicine || it.name || '').trim())
      const totalQty = validItems.reduce((sum, it) => sum + (Number(it.quantity) || 1), 0)
      const totalFee = validItems.reduce((sum, it) => sum + ((Number(it.quantity) || 1) * (Number(it.unit_price) || 5.0)), 0)
      const medSummary = validItems.length === 1 
        ? (validItems[0].medicine_name || validItems[0].medicine || validItems[0].name)
        : `${validItems.length} Medicines`

      const initialMetadata = {
        total_quantity: totalQty,
        dispensed_quantity: 0,
        remaining_quantity: totalQty,
        start_date: startDate,
        expected_completion_date: expectedEnd,
        dispensing_history: [],
        instructions: instructions || null,
        raw_notes: notes || null
      }

      const created = await prisma.prescription.create({
        data: {
          prescription_id: presIdStr,
          patient_name: pName,
          patient_id: pId,
          doctor_name: doctor_name || doctorName || 'Attending Doctor',
          medication: medSummary,
          strength: validItems[0]?.strength || null,
          dosage: validItems[0]?.dose || validItems[0]?.dosage || 'As directed',
          frequency: validItems[0]?.frequency || null,
          duration: validItems[0]?.duration || duration || '7 Days',
          quantity: totalQty,
          total_amount: totalFee,
          route: validItems[0]?.route || 'Oral',
          instructions: instructions || null,
          notes: JSON.stringify(initialMetadata),
          reception_verified: false,
          reception_stamped: false,
          status: 'PENDING_RECEPTION',
          payment_status: 'PENDING_RECEPTION',
          dispense_status: 'PENDING',
          items: {
            create: validItems.map(it => {
              const q = Number(it.quantity) || 1
              const up = Number(it.unit_price) || 5.0
              return {
                medicine_name: (it.medicine_name || it.medicine || it.name || 'Medicine').trim(),
                strength: it.strength || null,
                dosage_form: it.dosage_form || it.type || 'Tablet',
                quantity: q,
                dose: it.dose || it.dosage || null,
                frequency: it.frequency || null,
                duration: it.duration || duration || '7 Days',
                route: it.route || 'Oral',
                instructions: it.instructions || it.notes || null,
                unit_price: up,
                total_price: it.total_price !== undefined ? Number(it.total_price) : q * up,
                dispense_status: 'PENDING'
              }
            })
          }
        },
        include: {
          items: true
        }
      })

      return NextResponse.json({
        ...created,
        ...initialMetadata
      }, { status: 201 })
    }

    const med = (medication || '').trim()
    if (!med) {
      return NextResponse.json({ detail: 'Medication is required.' }, { status: 400 })
    }

    const dose = (dosage || '1 tab daily').trim()
    const prescribedQty = Number(quantity) || 1

    const initialMetadata = {
      total_quantity: prescribedQty,
      dispensed_quantity: 0,
      remaining_quantity: prescribedQty,
      start_date: startDate,
      expected_completion_date: expectedEnd,
      dispensing_history: [],
      instructions: instructions || null,
      raw_notes: notes || null
    }

    const created = await prisma.prescription.create({
      data: {
        prescription_id: presIdStr,
        patient_name: pName,
        patient_id: pId,
        doctor_name: doctor_name || doctorName || 'Attending Doctor',
        medication: med,
        strength: strength || null,
        dosage: dose,
        frequency: frequency || null,
        duration: duration || '7 Days',
        quantity: prescribedQty,
        route: route || 'Oral',
        instructions: instructions || null,
        notes: JSON.stringify(initialMetadata),
        reception_verified: false,
        reception_stamped: false,
        status: 'PENDING_RECEPTION',
        payment_status: 'PENDING_RECEPTION',
        dispense_status: 'PENDING',
        items: {
          create: [{
            medicine_name: med,
            strength: strength || null,
            dosage_form: 'Tablet',
            quantity: prescribedQty,
            dose: dose,
            frequency: frequency || null,
            duration: duration || '7 Days',
            route: route || 'Oral',
            instructions: instructions || null,
            unit_price: 5.0,
            total_price: prescribedQty * 5.0,
            dispense_status: 'PENDING'
          }]
        }
      },
      include: {
        items: true
      }
    })

    const fee = prescribedQty * 5.0
    await createPendingPharmacyPayment(created, fee, [{
      medicine_name: med,
      strength: strength || null,
      dosage_form: 'Tablet',
      quantity: prescribedQty,
      dose: dose,
      frequency: frequency || null,
      duration: duration || '7 Days',
      unit_price: 5.0,
      total_price: fee,
      dispense_status: 'PENDING'
    }])

    return NextResponse.json({
      ...created,
      ...initialMetadata
    }, { status: 201 })
  } catch (err: any) {
    console.error('Create prescription error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

async function createPendingPharmacyPayment(prescription: any, fee: number, processedItems: any[]) {
  try {
    const existing = await prisma.payment.findFirst({
      where: {
        department: 'Pharmacy',
        service_type: 'PRESCRIPTION_BILLING',
        related_id: String(prescription.id)
      }
    })
    if (existing) return existing

    const invoiceNo = `INV-RX-${Date.now().toString().slice(-6)}`

    const paymentMeta = {
      prescription_id: prescription.prescription_id,
      prescription_ids: [prescription.id],
      customer_type: 'PRESCRIPTION_PATIENT',
      payment_status: 'Pending',
      amount_paid: 0,
      paid_amount: 0,
      outstanding_balance: fee,
      remaining_balance: fee,
      total_amount: fee,
      payment_date: null,
      approved_by: null,
      invoice_no: invoiceNo,
      items: processedItems
    }

    return await prisma.payment.create({
      data: {
        patient_name: prescription.patient_name,
        patient_id: prescription.patient_id,
        doctor_name: prescription.doctor_name,
        visit_id: prescription.visit_id || null,
        department: 'Pharmacy',
        invoice_no: invoiceNo,
        service_type: 'PRESCRIPTION_BILLING',
        related_id: String(prescription.id),
        services_summary: (prescription.medication || 'Prescription Medication').slice(0, 490),
        items_json: JSON.stringify(paymentMeta),
        amount: fee,
        subtotal: 0.0,
        discount: 0.0,
        tax: 0.0,
        payment_method: 'Pending',
        status: 'Pending',
        receipt_no: null,
        reference_no: null,
        received_by_name: null,
        received_by_id: null,
        received_by_role: null
      }
    })
  } catch (paymentErr) {
    console.error('Failed to create pending pharmacy payment:', paymentErr)
    return null
  }
}

