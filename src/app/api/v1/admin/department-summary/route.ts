export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import prisma from '@/lib/prisma'

// GET /api/v1/admin/department-summary
// Returns aggregated live summary stats for all 6 hospital departments.
// Only COUNT/SUM/aggregate queries — no full row fetches.
export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req)
  } catch (err: any) {
    if (err instanceof Response) {
      const body = await err.text()
      return new NextResponse(body, { status: err.status, headers: { 'Content-Type': 'application/json' } })
    }
    return NextResponse.json({ detail: 'Unauthorized' }, { status: 401 })
  }

  try {
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    // Date strings for VARCHAR date fields
    const todayStr = today.toISOString().split('T')[0] // "YYYY-MM-DD"
    const in30Days = new Date()
    in30Days.setDate(in30Days.getDate() + 30)
    const in30DaysStr = in30Days.toISOString().split('T')[0]

    const [
      // ── Reception ──────────────────────────────────────────────────────────
      totalRegistrations,
      todayRegistrations,
      waitingPatients,
      assignedToDoctor,
      waitingLab,
      waitingRadiology,
      waitingPayment,
      completedToday,
      cancelledToday,

      // ── Doctor ─────────────────────────────────────────────────────────────
      doctorsAvailable,
      inConsultation,
      completedConsultations,
      prescriptionsToday,
      labRequestsToday,
      radiologyRequestsToday,

      // ── Laboratory ─────────────────────────────────────────────────────────
      labPending,
      labCollected,
      labInProgress,
      labCompleted,
      labCritical,
      labRejected,

      // ── Radiology ──────────────────────────────────────────────────────────
      radPending,
      radCompleted,
      radXray,
      radUltrasound,
      radCT,
      radMRI,
      radWaitingInterpretation,

      // ── Pharmacy (count queries) ────────────────────────────────────────────
      totalPrescriptions,
      pendingPayments,
      readyToDispense,
      outOfStock,
      expiringMedicines,
      expiredMedicines,

      // ── Nursing ────────────────────────────────────────────────────────────
      activePatients,
      admissionsToday,
      dischargesToday,
      underObservation,
      medicationTasksToday,
      availableBeds,
      occupiedBeds,

      // ── Pharmacy Revenue/Financials (aggregate queries) ───────────────────
      todayRevenueData,
      totalRevenueData,
      outstandingDebtData,

    ] = await Promise.all([

      // ── Reception ──────────────────────────────────────────────────────────
      prisma.patient.count(),
      prisma.patient.count({ where: { created_at: { gte: today } } }),
      prisma.queueVisit.count({
        where: { status: { in: ['Waiting', 'WAITING', 'In Queue', 'IN_QUEUE'] } }
      }),
      prisma.queueVisit.count({
        where: { status: { in: ['In Consultation', 'IN_CONSULTATION', 'Consulting', 'CONSULTING', 'Assigned', 'ASSIGNED'] } }
      }),
      prisma.queueVisit.count({
        where: { status: { in: ['Waiting Lab', 'WAITING_LAB', 'Lab', 'LAB'] } }
      }),
      prisma.queueVisit.count({
        where: { status: { in: ['Waiting Radiology', 'WAITING_RADIOLOGY', 'Radiology', 'RADIOLOGY', 'X-Ray', 'XRAY'] } }
      }),
      prisma.queueVisit.count({
        where: { status: { in: ['Waiting Payment', 'WAITING_PAYMENT', 'Payment', 'PAYMENT'] } }
      }),
      prisma.queueVisit.count({
        where: {
          status: { in: ['Completed', 'COMPLETED', 'Done', 'DONE'] },
          created_at: { gte: today }
        }
      }),
      prisma.queueVisit.count({
        where: {
          status: { in: ['Cancelled', 'CANCELLED', 'Canceled', 'CANCELED'] },
          created_at: { gte: today }
        }
      }),

      // ── Doctor ─────────────────────────────────────────────────────────────
      prisma.user.count({ where: { role: 'DOCTOR', is_active: true } }),
      prisma.queueVisit.count({
        where: { status: { in: ['In Consultation', 'IN_CONSULTATION', 'Consulting', 'CONSULTING'] } }
      }),
      prisma.medicalNote.count({ where: { created_at: { gte: today } } }),
      prisma.prescription.count({ where: { created_at: { gte: today } } }),
      prisma.labRequest.count({ where: { created_at: { gte: today } } }),
      prisma.radiologyRequest.count({ where: { created_at: { gte: today } } }),

      // ── Laboratory ─────────────────────────────────────────────────────────
      prisma.labRequest.count({
        where: { status: { in: ['Pending', 'PENDING', 'Ordered', 'ORDERED'] } }
      }),
      prisma.labRequest.count({
        where: { status: { in: ['Sample Collected', 'SAMPLE_COLLECTED', 'Collected', 'COLLECTED'] } }
      }),
      prisma.labRequest.count({
        where: { status: { in: ['In Progress', 'IN_PROGRESS', 'Testing', 'TESTING', 'Processing', 'PROCESSING'] } }
      }),
      prisma.labRequest.count({
        where: { status: { in: ['Completed', 'COMPLETED', 'Done', 'DONE', 'Reported', 'REPORTED'] } }
      }),
      prisma.labRequest.count({ where: { is_critical: true } }),
      prisma.labRequest.count({
        where: { status: { in: ['Rejected', 'REJECTED', 'Cancelled', 'CANCELLED'] } }
      }),

      // ── Radiology ──────────────────────────────────────────────────────────
      prisma.radiologyRequest.count({
        where: { status: { in: ['Pending', 'PENDING', 'Ordered', 'ORDERED'] } }
      }),
      prisma.radiologyRequest.count({
        where: { status: { in: ['Completed', 'COMPLETED', 'Reported', 'REPORTED', 'Done', 'DONE'] } }
      }),
      prisma.radiologyRequest.count({ where: { scan_type: { contains: 'X-Ray' } } }),
      prisma.radiologyRequest.count({ where: { scan_type: { contains: 'Ultrasound' } } }),
      prisma.radiologyRequest.count({ where: { scan_type: { contains: 'CT' } } }),
      prisma.radiologyRequest.count({ where: { scan_type: { contains: 'MRI' } } }),
      prisma.radiologyRequest.count({
        where: {
          status: {
            in: ['Awaiting Interpretation', 'AWAITING_INTERPRETATION', 'Under Review', 'UNDER_REVIEW', 'Awaiting Report', 'AWAITING_REPORT']
          }
        }
      }),

      // ── Pharmacy count queries ──────────────────────────────────────────────
      prisma.prescription.count(),
      prisma.prescription.count({
        where: { payment_status: { in: ['Pending Payment', 'PENDING', 'Pending', 'PARTIAL', 'Partial', 'Partially Paid'] } }
      }),
      prisma.prescription.count({
        where: {
          payment_status: { in: ['Paid', 'PAID', 'FULLY_PAID'] },
          dispense_status: { in: ['PENDING', 'Pending', 'PARTIAL', 'Partial'] }
        }
      }),
      prisma.medicine.count({ where: { quantity: 0 } }),
      // Expiring within 30 days (not yet expired, with positive stock)
      prisma.medicineBatch.count({
        where: {
          expiry_date: { gte: todayStr, lte: in30DaysStr },
          quantity: { gt: 0 },
          status: { notIn: ['Expired', 'EXPIRED'] }
        }
      }),
      // Already expired
      prisma.medicineBatch.count({ where: { expiry_date: { lt: todayStr } } }),

      // ── Nursing ────────────────────────────────────────────────────────────
      prisma.admission.count({ where: { status: 'ADMITTED' } }),
      prisma.admission.count({ where: { created_at: { gte: today } } }),
      prisma.admission.count({
        where: { status: 'DISCHARGED', updated_at: { gte: today } }
      }),
      prisma.admission.count({
        where: { status: { in: ['OBSERVATION', 'Observation', 'Under Observation', 'UNDER_OBSERVATION'] } }
      }),
      prisma.medicationAdministration.count({ where: { created_at: { gte: today } } }),
      prisma.wardBed.count({ where: { status: 'AVAILABLE' } }),
      prisma.wardBed.count({ where: { status: 'OCCUPIED' } }),

      // ── Revenue aggregates (exclude void & PHARMACY_DEBT to prevent double counting) ──
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          created_at: { gte: today },
          is_void: false,
          status: { in: ['Paid', 'PAID', 'Completed', 'COMPLETED'] },
          service_type: { not: 'PHARMACY_DEBT' },
          OR: [
            { service_type: { in: ['Pharmacy', 'PHARMACY', 'Medicine', 'Prescription', 'Pharmacy POS', 'PHARMACY_POS'] } },
            { department: { contains: 'Pharmacy' } },
          ]
        }
      }),
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          is_void: false,
          status: { in: ['Paid', 'PAID', 'Completed', 'COMPLETED'] },
          service_type: { not: 'PHARMACY_DEBT' },
          OR: [
            { service_type: { in: ['Pharmacy', 'PHARMACY', 'Medicine', 'Prescription', 'Pharmacy POS', 'PHARMACY_POS'] } },
            { department: { contains: 'Pharmacy' } },
          ]
        }
      }),
      // Outstanding debt = unpaid prescription balances
      prisma.prescription.aggregate({
        _sum: { total_amount: true, paid_amount: true },
        where: {
          payment_status: { in: ['Pending Payment', 'PENDING', 'Pending', 'PARTIAL', 'Partial', 'Partially Paid'] }
        }
      }),
    ])

    // Low stock: medicines with quantity > 0 but <= min_threshold (raw query needed for column comparison)
    const lowStockRows = await prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*) as count FROM medicines WHERE quantity > 0 AND quantity <= min_threshold
    `
    const lowStock = Number(lowStockRows[0]?.count ?? 0)

    // Inventory value: sum(quantity * selling_price) for in-stock medicines
    const inventoryRows = await prisma.$queryRaw<{ total: number }[]>`
      SELECT COALESCE(SUM(quantity * selling_price), 0) as total FROM medicines WHERE quantity > 0
    `
    const inventoryValue = Number(inventoryRows[0]?.total ?? 0)

    // Revenue calculations
    const todayRevenue = todayRevenueData._sum.amount ?? 0
    const totalRevenue = totalRevenueData._sum.amount ?? 0
    const totalOwed = outstandingDebtData._sum.total_amount ?? 0
    const totalPaidSoFar = outstandingDebtData._sum.paid_amount ?? 0
    const outstandingDebt = Math.max(0, totalOwed - totalPaidSoFar)

    return NextResponse.json({
      reception: {
        totalRegistrations,
        todayRegistrations,
        waitingPatients,
        assignedToDoctor,
        waitingLab,
        waitingRadiology,
        waitingPayment,
        completedToday,
        cancelledToday,
      },
      doctor: {
        doctorsAvailable,
        patientsWaiting: waitingPatients,
        inConsultation,
        completedConsultations,
        prescriptions: prescriptionsToday,
        labRequests: labRequestsToday,
        radiologyRequests: radiologyRequestsToday,
      },
      laboratory: {
        pendingTests: labPending,
        collectedSamples: labCollected,
        inProgress: labInProgress,
        completedResults: labCompleted,
        criticalResults: labCritical,
        rejectedSamples: labRejected,
      },
      radiology: {
        pendingScans: radPending,
        completedReports: radCompleted,
        xray: radXray,
        ultrasound: radUltrasound,
        ct: radCT,
        mri: radMRI,
        waitingInterpretation: radWaitingInterpretation,
      },
      pharmacy: {
        todayRevenue: Math.round(todayRevenue * 100) / 100,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        pendingPayments,
        outstandingDebt: Math.round(outstandingDebt * 100) / 100,
        totalPrescriptions,
        readyToDispense,
        lowStock,
        outOfStock,
        expiringMedicines,
        expiredMedicines,
        inventoryValue: Math.round(inventoryValue * 100) / 100,
      },
      nursing: {
        activePatients,
        admissionsToday,
        dischargesToday,
        underObservation,
        medicationTasksToday,
        completedTasksToday: medicationTasksToday,
        availableBeds,
        occupiedBeds,
      },
      fetchedAt: new Date().toISOString(),
    })
  } catch (error: any) {
    console.error('[department-summary] Error:', error?.message || error)
    return NextResponse.json({ error: 'Failed to fetch department summary' }, { status: 500 })
  }
}
