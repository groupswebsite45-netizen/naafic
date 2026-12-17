export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateQuantity } from '@/lib/validation'
import { calculatePrescriptionQuantity } from '@/lib/prescriptionUtils'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { 
      prescription_id, 
      patient_id, 
      pharmacist_name, 
      batch_id, 
      quantity: requestedQuantity,
      action,
      notes 
    } = body

    if (!prescription_id) {
      return NextResponse.json({ detail: 'Prescription ID is required.' }, { status: 400 })
    }
    const isZeroQtyAction = action === 'COMPLETE' || action === 'START'
    if (!isZeroQtyAction && requestedQuantity !== undefined && requestedQuantity !== null && String(requestedQuantity).trim() !== '') {
      const qRes = validateQuantity(requestedQuantity, 'Dispensed quantity')
      if (!qRes.valid) return NextResponse.json({ detail: qRes.error }, { status: 400 })
    }

    // 1. Fetch prescription (never include { id: undefined } inside Prisma OR)
    const numRxId = Number(prescription_id)
    const rxOr: any[] = [{ prescription_id: String(prescription_id) }]
    if (!isNaN(numRxId) && Number.isInteger(numRxId) && numRxId > 0) {
      rxOr.push({ id: numRxId })
    }
    const prescription = await prisma.prescription.findFirst({
      where: { OR: rxOr }
    })

    if (!prescription) {
      return NextResponse.json({ detail: '🚫 Prescription not found in hospital records.' }, { status: 404 })
    }

    if (patient_id && prescription.patient_id !== patient_id) {
      return NextResponse.json({ detail: '🚫 Prescription patient ID does not match hospital record.' }, { status: 400 })
    }

    // 2. Parse existing metadata & dispensing history
    let meta: any = {}
    try {
      if (prescription.notes && (prescription.notes.startsWith('{') || prescription.notes.startsWith('['))) {
        meta = JSON.parse(prescription.notes)
      }
    } catch (e) {
      meta = {}
    }

    const rawTotal = meta.total_quantity !== undefined ? Number(meta.total_quantity) : (prescription.quantity || 1)
    const clinicalTotal = calculatePrescriptionQuantity({
      dosage_form: prescription.dosage,
      dose: prescription.dosage,
      frequency: prescription.frequency,
      duration: prescription.duration,
      quantity: rawTotal > 1 ? rawTotal : null
    })
    const totalQty = Math.max(rawTotal, clinicalTotal)

    const existingHistory = Array.isArray(meta.dispensing_history) ? meta.dispensing_history : []
    const historyDispensedSum = existingHistory.reduce((sum: number, item: any) => sum + (Number(item.quantity) || 0), 0)
    const currentDispensed = Math.max(
      Number(prescription.dispensed_quantity) || 0,
      Number(meta.dispensed_quantity) || 0,
      historyDispensedSum
    )
    
    const currentRemaining = Math.max(0, totalQty - currentDispensed)

    // 3. Special action: Mark Medication Completed & Archive to Medical Record
    if (body.action === 'COMPLETE' || body.mark_completed === true) {
      const pharmacist = pharmacist_name || 'Staff Pharmacist'
      const dispenseDate = new Date()
      const updatedMetadata = {
        ...meta,
        total_quantity: totalQty,
        dispensed_quantity: currentDispensed || totalQty,
        remaining_quantity: 0,
        dispensing_history: existingHistory,
        completion_date: dispenseDate.toISOString(),
        completed_by: pharmacist
      }

      await prisma.$transaction(async (tx) => {
        await tx.prescription.update({
          where: { id: prescription.id },
          data: {
            dispense_status: 'COMPLETED',
            status: 'Medication Completed',
            dispensed_by: pharmacist,
            dispensed_at: dispenseDate,
            notes: JSON.stringify(updatedMetadata)
          }
        })

        const visitsSummary = existingHistory.map((v: any) => `Visit ${v.visit}: ${v.quantity} units on ${new Date(v.date).toLocaleDateString()}`).join('; ') || `Dispensed ${totalQty} units`

        await tx.medicalNote.create({
          data: {
            patient_id: prescription.patient_id,
            patient_name: prescription.patient_name,
            doctor_name: prescription.doctor_name,
            author_role: 'PHARMACIST',
            chief_complaint: 'Prescription Regimen Completed',
            diagnosis: `Medication Completed: ${prescription.medication}`,
            treatment_plan: `${prescription.medication} ${prescription.strength || ''} — Total ${totalQty} units prescribed and fully dispensed.`,
            clinical_notes: `[PHARMACY DISPENSING ARCHIVE] Prescription ${prescription.prescription_id || `RX-${prescription.id}`} completed on ${dispenseDate.toLocaleString()}. Regimen: ${prescription.dosage} for ${prescription.duration}. Dispensed history: ${visitsSummary}. Pharmacist: ${pharmacist}.`,
            priority: 'Normal'
          }
        })

        const patientRecord = await tx.patient.findUnique({
          where: { patient_id: prescription.patient_id }
        })

        if (patientRecord) {
          const completionLog = `\n[${dispenseDate.toLocaleDateString()}] Completed Medication: ${prescription.medication} (${totalQty} units) prescribed by ${prescription.doctor_name}. Dispensed by Pharmacist ${pharmacist}.`
          const updatedHistoryText = (patientRecord.medical_history || '') + completionLog

          await tx.patient.update({
            where: { patient_id: prescription.patient_id },
            data: { medical_history: updatedHistoryText }
          })
        }
      })

      return NextResponse.json({
        success: true,
        message: `✓ Prescription ${prescription.prescription_id || prescription.id} officially completed and archived into Patient Medical Record.`,
        data: {
          prescription_id: prescription.prescription_id || `RX-${prescription.id}`,
          status: 'Medication Completed',
          is_completed: true,
          remaining_quantity: 0
        }
      })
    }

    // 4. Special action: Start Medication Regimen
    if (body.action === 'START_MEDICATION') {
      const pharmacist = pharmacist_name || 'Staff Pharmacist'
      const startDate = body.start_date || new Date().toISOString().split('T')[0]
      const durMatch = (prescription.duration || '').match(/\d+/)
      const durationDays = durMatch ? parseInt(durMatch[0], 10) : 7
      const endDateObj = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000)
      const endDate = endDateObj.toISOString().split('T')[0]

      const updatedMetadata = {
        ...meta,
        total_quantity: totalQty,
        dispensed_quantity: currentDispensed,
        remaining_quantity: currentRemaining,
        dispensing_history: existingHistory,
        start_date: startDate,
        expected_completion_date: endDate,
        started_at: new Date().toISOString(),
        started_by: pharmacist
      }

      await prisma.prescription.update({
        where: { id: prescription.id },
        data: {
          dispense_status: 'ON_MEDICATION',
          status: 'On Medication',
          notes: JSON.stringify(updatedMetadata)
        }
      })

      return NextResponse.json({
        success: true,
        message: `✓ Medication regimen started for ${prescription.patient_name}. Regimen duration: ${durationDays} days.`,
        data: {
          prescription_id: prescription.prescription_id || `RX-${prescription.id}`,
          status: 'On Medication',
          start_date: startDate,
          expected_completion_date: endDate,
          remaining_quantity: currentRemaining,
          remaining_doses: currentRemaining
        }
      })
    }

    // 5. Workflow Validation
    const isApproved = (prescription.payment_status || '').toUpperCase() === 'PAID' || 
                       (prescription.payment_status || '').toUpperCase() === 'CREDIT' ||
                       (prescription.payment_status || '').toUpperCase() === 'DEBT' ||
                       prescription.reception_stamped || 
                       prescription.reception_verified || 
                       prescription.status === 'Active Medication' ||
                       prescription.status === 'On Medication' ||
                       prescription.status === 'Waiting to Start'

    if (!isApproved) {
      return NextResponse.json({ 
        detail: '🚫 DISPENSING BLOCKED: Payment for this prescription has not been approved yet. Please approve payment in the Payments queue before dispensing.',
        reception_verified: false 
      }, { status: 403 })
    }

    if (currentRemaining <= 0 || prescription.status === 'Medication Completed' || prescription.status === 'COMPLETED') {
      return NextResponse.json({ 
        detail: '🚫 This prescription has already been fully completed. No remaining medication to dispense.' 
      }, { status: 400 })
    }

    if (prescription.status === 'CANCELLED' || prescription.status === 'REJECTED') {
      return NextResponse.json({ detail: `🚫 DISPENSING BLOCKED: Prescription is ${prescription.status}.` }, { status: 400 })
    }

    // Quantity to dispense this visit
    const qtyToDispense = Number(requestedQuantity) > 0 ? Number(requestedQuantity) : currentRemaining

    if (qtyToDispense > currentRemaining) {
      return NextResponse.json({ 
        detail: `🚫 Cannot dispense ${qtyToDispense} units. Only ${currentRemaining} units remaining on this prescription.` 
      }, { status: 400 })
    }

    // 4. Find Medicine in Formulary
    const rawTargetName = (body.medicine_name || prescription.medication || '').trim()
    const cleanMedName = rawTargetName
      .replace(/\([^)]*\)/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\d+\s*(mg|g|ml|mcg|iu|%)\b/gi, '')
      .replace(/\b(capsule|capsules|tablet|tablets|syrup|suspension|injection|vial|vials|drop|drops|iv|oral)\b/gi, '')
      .trim()
    const firstWord = cleanMedName.split(/\s+/)[0] || rawTargetName

    let medicine = await prisma.medicine.findFirst({
      where: {
        OR: [
          { name: rawTargetName },
          { generic_name: rawTargetName },
          { name: { contains: rawTargetName } },
          { generic_name: { contains: rawTargetName } },
          { name: { contains: cleanMedName } },
          { generic_name: { contains: cleanMedName } },
          { name: { contains: firstWord } },
          { generic_name: { contains: firstWord } }
        ]
      }
    })

    // 5. Find Available FEFO Batch
    let selectedBatch: any = null
    const todayStr = new Date().toISOString().split('T')[0]

    if (batch_id) {
      const numBatchId = Number(batch_id)
      const batchOr: any[] = [
        { batch_id: String(batch_id) },
        { batch_number: String(batch_id) }
      ]
      if (!isNaN(numBatchId) && Number.isInteger(numBatchId) && numBatchId > 0) {
        batchOr.push({ id: numBatchId })
      }
      selectedBatch = await prisma.medicineBatch.findFirst({
        where: { OR: batchOr }
      })
    }

    // If batch was explicitly chosen but is out of stock / depleted, try to auto-fallback or return helpful error
    if (selectedBatch && selectedBatch.quantity < qtyToDispense) {
      const altBatches = await prisma.medicineBatch.findMany({
        where: {
          OR: [
            { medicine_name: { contains: cleanMedName } },
            { medicine_name: { contains: firstWord } },
            ...(medicine ? [{ medicine_name: medicine.name }, { medicine_id: medicine.id }] : [])
          ],
          quantity: { gte: qtyToDispense },
          expiry_date: { gt: todayStr },
          status: { not: 'Expired' }
        },
        orderBy: { expiry_date: 'asc' }
      })

      if (altBatches.length > 0) {
        selectedBatch = altBatches[0]
      } else if (selectedBatch.quantity <= 0) {
        return NextResponse.json({
          detail: `🚫 Selected batch '${selectedBatch.batch_number}' is out of stock (0 units). Please select an active batch or choose Auto Select.`
        }, { status: 400 })
      } else {
        return NextResponse.json({
          detail: `🚫 Insufficient stock in selected batch '${selectedBatch.batch_number}'. Available: ${selectedBatch.quantity} units, Requested: ${qtyToDispense} units.`
        }, { status: 400 })
      }
    }

    if (!selectedBatch) {
      const availableBatches = await prisma.medicineBatch.findMany({
        where: {
          OR: [
            { medicine_name: { contains: cleanMedName } },
            { medicine_name: { contains: firstWord } },
            ...(medicine ? [{ medicine_name: medicine.name }, { medicine_id: medicine.id }] : [
              { medicine_name: rawTargetName }
            ])
          ],
          quantity: { gt: 0 },
          expiry_date: { gt: todayStr },
          status: { not: 'Expired' }
        },
        orderBy: { expiry_date: 'asc' } // FEFO Order
      })
      selectedBatch = availableBatches[0] || null
    }

    // Fallback check on general medicine stock
    const totalAvailableStock = selectedBatch?.quantity ?? (medicine?.quantity || 0)

    if (totalAvailableStock <= 0) {
      return NextResponse.json({ 
        detail: `🚫 DISPENSING BLOCKED: '${prescription.medication}' is OUT OF STOCK in pharmacy inventory.` 
      }, { status: 400 })
    }

    if (totalAvailableStock < qtyToDispense) {
      return NextResponse.json({ 
        detail: `🚫 DISPENSING BLOCKED: Insufficient stock. Requested: ${qtyToDispense}, Available in stock: ${totalAvailableStock}.` 
      }, { status: 400 })
    }

    // Expiry check
    if (selectedBatch && selectedBatch.expiry_date <= todayStr) {
      return NextResponse.json({ 
        detail: `🚫 DISPENSING BLOCKED: Selected batch ${selectedBatch.batch_number} has EXPIRED (${selectedBatch.expiry_date}). Expired medicine cannot be dispensed.` 
      }, { status: 400 })
    }

    const batchNumberUsed = selectedBatch?.batch_number || medicine?.batch_no || `BATCH-${new Date().getFullYear()}-STD`
    const pharmacist = pharmacist_name || 'Staff Pharmacist'
    const dispenseId = `DSP-${Date.now().toString().slice(-6)}`
    const visitNumber = existingHistory.length + 1
    const dispenseDate = new Date()

    const newDispensedQty = currentDispensed + qtyToDispense
    const newRemainingQty = Math.max(0, totalQty - newDispensedQty)
    const isCompleted = newRemainingQty === 0
    const newStatus = isCompleted ? 'Medication Completed' : 'Active Medication'
    const newDispenseStatus = isCompleted ? 'COMPLETED' : 'PARTIALLY_DISPENSED'

    const newHistoryEvent = {
      visit: visitNumber,
      date: dispenseDate.toISOString(),
      quantity: qtyToDispense,
      pharmacist: pharmacist,
      batch_number: batchNumberUsed,
      payment_amount: Number(body.payment_amount || 0),
      remaining_quantity: newRemainingQty,
      remaining_balance: isApproved ? 0 : Math.max(0, Number((prescription.total_amount || 0) - (prescription.paid_amount || 0))),
      notes: notes || `Visit ${visitNumber}: Dispensed ${qtyToDispense} units`
    }

    const updatedHistory = [...existingHistory, newHistoryEvent]

    const updatedMetadata = {
      ...meta,
      total_quantity: totalQty,
      dispensed_quantity: newDispensedQty,
      remaining_quantity: newRemainingQty,
      dispensing_history: updatedHistory,
      last_dispensed_at: dispenseDate.toISOString(),
      last_dispensed_by: pharmacist,
      completion_date: isCompleted ? dispenseDate.toISOString() : null
    }

    // 6. Execute Transactional Database Updates
    const result = await prisma.$transaction(async (tx) => {
      // a. Deduct batch stock
      if (selectedBatch) {
        await tx.medicineBatch.update({
          where: { id: selectedBatch.id },
          data: {
            quantity: { decrement: qtyToDispense },
            status: selectedBatch.quantity - qtyToDispense <= 0 ? 'Depleted' : selectedBatch.status
          }
        })
      }

      // b. Deduct medicine master stock
      let previousStock = medicine?.quantity || totalAvailableStock
      let remainingStock = Math.max(0, previousStock - qtyToDispense)

      if (medicine) {
        await tx.medicine.update({
          where: { id: medicine.id },
          data: {
            quantity: { decrement: qtyToDispense },
            status: remainingStock <= 0 ? 'Out of Stock' : remainingStock <= medicine.min_threshold ? 'Low Stock' : 'In Stock'
          }
        })
      }

      // c. Create Dispensing Record
      const dispensingRecord = await tx.dispensingRecord.create({
        data: {
          dispense_id: dispenseId,
          prescription_id: prescription.prescription_id || `RX-${prescription.id}`,
          patient_id: prescription.patient_id,
          patient_name: prescription.patient_name,
          doctor_name: prescription.doctor_name,
          medicine_name: prescription.medication,
          dosage: prescription.dosage,
          batch_number: batchNumberUsed,
          quantity: qtyToDispense,
          pharmacist_name: pharmacist,
          reception_staff: prescription.reception_staff || pharmacist,
          dispensed_at: dispenseDate,
          status: isCompleted ? 'Completed' : 'Partial'
        }
      })

      // d. Create Inventory Transaction Log
      await tx.inventoryTransaction.create({
        data: {
          transaction_id: `TXN-${Date.now().toString().slice(-6)}-${visitNumber}`,
          medicine_name: prescription.medication,
          batch_number: batchNumberUsed,
          transaction_type: 'DISPENSE',
          quantity: qtyToDispense,
          previous_stock: previousStock,
          remaining_stock: remainingStock,
          reference_id: prescription.prescription_id || `RX-${prescription.id}`,
          user_name: pharmacist,
          notes: `Visit ${visitNumber}: Dispensed ${qtyToDispense} units for ${prescription.patient_name} (${prescription.patient_id}). Remaining: ${newRemainingQty}`
        }
      })

      // e. Update Prescription Status & History
      const updatedPrescription = await tx.prescription.update({
        where: { id: prescription.id },
        data: {
          dispense_status: newDispenseStatus,
          status: newStatus,
          dispensed_by: pharmacist,
          dispensed_at: dispenseDate,
          batch_number: batchNumberUsed,
          dispensed_quantity: newDispensedQty,
          notes: JSON.stringify(updatedMetadata)
        }
      })

      // Update child PrescriptionItem if item_id provided, or update all child items
      if (body.item_id) {
        await tx.prescriptionItem.update({
          where: { id: Number(body.item_id) },
          data: {
            dispense_status: 'DISPENSED',
            dispensed_at: dispenseDate,
            dispensed_by: pharmacist,
            batch_number: batchNumberUsed
          }
        }).catch(() => {})
      } else if (isCompleted) {
        await tx.prescriptionItem.updateMany({
          where: { prescription_id: prescription.id },
          data: {
            dispense_status: 'DISPENSED',
            dispensed_at: dispenseDate,
            dispensed_by: pharmacist,
            batch_number: batchNumberUsed
          }
        }).catch(() => {})
      }

      // f. Generate inventory alert if stock reached minimum level or depleted
      if (remainingStock <= 0) {
        await tx.pharmacyAlert.create({
          data: {
            alert_id: `ALT-${Date.now().toString().slice(-5)}`,
            alert_type: 'OUT_OF_STOCK',
            medicine_name: prescription.medication,
            batch_number: batchNumberUsed,
            message: `${prescription.medication} is now OUT OF STOCK (0 units remaining in pharmacy).`,
            severity: 'CRITICAL'
          }
        })
      } else if (medicine && remainingStock <= medicine.min_threshold) {
        await tx.pharmacyAlert.create({
          data: {
            alert_id: `ALT-${Date.now().toString().slice(-5)}`,
            alert_type: 'LOW_STOCK',
            medicine_name: prescription.medication,
            batch_number: batchNumberUsed,
            message: `${prescription.medication} stock is LOW (${remainingStock} units remaining. Min threshold: ${medicine.min_threshold}).`,
            severity: 'WARNING'
          }
        })
      }

      // g. Medical Record Integration: When medication becomes completed, automatically append into patient's permanent medical record
      if (isCompleted) {
        const visitsSummary = updatedHistory.map((v: any) => `Visit ${v.visit}: ${v.quantity} units on ${new Date(v.date).toLocaleDateString()}`).join('; ')

        await tx.medicalNote.create({
          data: {
            patient_id: prescription.patient_id,
            patient_name: prescription.patient_name,
            doctor_name: prescription.doctor_name,
            author_role: 'PHARMACIST',
            chief_complaint: 'Prescription Regimen Completed',
            diagnosis: `Medication Completed: ${prescription.medication}`,
            treatment_plan: `${prescription.medication} ${prescription.strength || ''} — Total ${totalQty} units prescribed and fully dispensed.`,
            clinical_notes: `[PHARMACY DISPENSING ARCHIVE] Prescription ${prescription.prescription_id || `RX-${prescription.id}`} fully completed on ${dispenseDate.toLocaleString()}. Regimen: ${prescription.dosage} for ${prescription.duration}. Dispensed in ${updatedHistory.length} visit(s): ${visitsSummary}. Dispensing Pharmacist: ${pharmacist}.`,
            priority: 'Normal'
          }
        })

        // Also update Patient table medical_history string if patient exists
        const patientRecord = await tx.patient.findUnique({
          where: { patient_id: prescription.patient_id }
        })

        if (patientRecord) {
          const completionLog = `\n[${dispenseDate.toLocaleDateString()}] Completed Medication: ${prescription.medication} (${totalQty} units) prescribed by ${prescription.doctor_name}. Dispensed by Pharmacist ${pharmacist}.`
          const updatedHistoryText = (patientRecord.medical_history || '') + completionLog

          await tx.patient.update({
            where: { patient_id: prescription.patient_id },
            data: { medical_history: updatedHistoryText }
          })
        }
      }

      return { dispensingRecord, updatedPrescription, remainingStock, newRemainingQty, isCompleted }
    })

    return NextResponse.json({
      success: true,
      message: isCompleted
        ? `✓ Dispensed final ${qtyToDispense} units. Medication Completed! Automatically appended to patient permanent medical record.`
        : `✓ Visit ${visitNumber}: Successfully dispensed ${qtyToDispense} units of ${prescription.medication}. Remaining: ${newRemainingQty} units.`,
      data: {
        ...result,
        total_quantity: totalQty,
        total_doses: totalQty,
        dispensed_quantity: newDispensedQty,
        doses_taken: newDispensedQty,
        remaining_quantity: newRemainingQty,
        remaining_doses: newRemainingQty,
        is_completed: isCompleted,
        status: newStatus,
        dispensing_history: updatedHistory
      }
    })

  } catch (err: any) {
    console.error('Dispense medicine error:', err)
    return NextResponse.json({ detail: err.message || 'Server error during dispensing.' }, { status: 500 })
  }
}
