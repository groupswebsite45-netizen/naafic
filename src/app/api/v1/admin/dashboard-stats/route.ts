import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getPaymentSourceBalances } from '@/lib/paymentSourceService'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole } from '@/lib/userIsolation'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(req: Request) {
  try {
    const actor = await getCurrentUser(req)
    if (!actor) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    if (!isAdminRole(actor)) {
      return NextResponse.json({ detail: 'Forbidden: Admin access required' }, { status: 403 })
    }
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
    const sevenDaysAgo = new Date(today)
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6)

    const db = prisma as any

    const [
      patientCount,
      appointmentCount,
      userCount,
      doctorCount,
      labCount,
      queueCount,
      todayQueueCount,
      todayAppointmentsCount,
      paymentAggregate,
      todayPaymentAggregate,
      monthPaymentAggregate,
      recentPatients,
      recentAppointments,
      recentPayments,
      recentAdmissions,
      recentLabRequests,
      weeklyVisitsRaw,
      allAppointmentsRaw,
      allPatientsRaw,
      allAdmissionsRaw,
      receptionCount,
      prescriptionsCount,
      radiologyCount,
      admissionsCount
    ] = await Promise.all([
      db.patient.count().catch(() => 0),
      db.appointment.count().catch(() => 0),
      db.user.count().catch(() => 0),
      db.user.count({
        where: {
          OR: [
            { role: 'DOCTOR' },
            { department: { contains: 'Doctor' } }
          ]
        }
      }).catch(() => 0),
      db.labRequest.count().catch(() => 0),
      db.queueVisit.count().catch(() => 0),
      db.queueVisit.count({
        where: { created_at: { gte: today } }
      }).catch(() => 0),
      db.appointment.count({
        where: { created_at: { gte: today } }
      }).catch(() => 0),
      db.payment.aggregate({
        _sum: { amount: true },
        where: {
          NOT: { is_void: true },
          OR: [{ service_type: null }, { service_type: { not: 'PHARMACY_DEBT' } }],
          status: { in: ['Paid', 'PAID', 'Completed', 'COMPLETED', 'Partial', 'Partially Paid'] },
          amount: { gt: 0 }
        }
      }).catch(() => ({ _sum: { amount: 0 } })),
      db.payment.aggregate({
        _sum: { amount: true },
        where: {
          NOT: { is_void: true },
          OR: [{ service_type: null }, { service_type: { not: 'PHARMACY_DEBT' } }],
          created_at: { gte: today },
          status: { in: ['Paid', 'PAID', 'Completed', 'COMPLETED', 'Partial', 'Partially Paid'] },
          amount: { gt: 0 }
        }
      }).catch(() => ({ _sum: { amount: 0 } })),
      db.payment.aggregate({
        _sum: { amount: true },
        where: {
          NOT: { is_void: true },
          OR: [{ service_type: null }, { service_type: { not: 'PHARMACY_DEBT' } }],
          created_at: { gte: monthStart },
          status: { in: ['Paid', 'PAID', 'Completed', 'COMPLETED', 'Partial', 'Partially Paid'] },
          amount: { gt: 0 }
        }
      }).catch(() => ({ _sum: { amount: 0 } })),
      db.patient.findMany({
        take: 6,
        orderBy: { id: 'desc' },
        select: {
          id: true,
          patient_id: true,
          full_name: true,
          phone: true,
          gender: true,
          created_at: true
        }
      }).catch(() => []),
      db.appointment.findMany({
        take: 6,
        orderBy: { id: 'desc' },
        select: {
          id: true,
          patient_name: true,
          doctor_name: true,
          department: true,
          appointment_time: true,
          status: true,
          created_at: true
        }
      }).catch(() => []),
      db.payment.findMany({
        take: 6,
        orderBy: { id: 'desc' },
        select: {
          id: true,
          invoice_no: true,
          patient_name: true,
          amount: true,
          payment_method: true,
          status: true,
          created_at: true
        }
      }).catch(() => []),
      db.admission.findMany({
        take: 6,
        orderBy: { id: 'desc' },
        select: {
          id: true,
          patient_name: true,
          ward_name: true,
          bed_no: true,
          status: true,
          created_at: true
        }
      }).catch(() => []),
      db.labRequest.findMany({
        take: 6,
        orderBy: { id: 'desc' },
        select: {
          id: true,
          test_names: true,
          patient_name: true,
          status: true,
          created_at: true
        }
      }).catch(() => []),
      db.queueVisit.findMany({
        select: { created_at: true }
      }).catch(() => []),
      db.appointment.findMany({
        select: { created_at: true }
      }).catch(() => []),
      db.patient.findMany({
        select: { created_at: true }
      }).catch(() => []),
      db.admission.findMany({
        select: { created_at: true }
      }).catch(() => []),
      db.queueVisit.count({
        where: { department: { contains: 'Reception' } }
      }).catch(() => 0),
      db.prescription.count().catch(() => 0),
      db.radiologyRequest.count().catch(() => 0),
      db.admission.count({
        where: { status: 'ADMITTED' }
      }).catch(() => 0)
    ])

    // Query expenses safely with fallbacks
    let expenseAggregate = { _sum: { amount: 0 } }
    let todayExpenseAggregate = { _sum: { amount: 0 } }
    let monthExpenseAggregate = { _sum: { amount: 0 } }
    let staffSalaryAggregate = { _sum: { amount: 0 } }
    let monthStaffSalaryAggregate = { _sum: { amount: 0 } }
    let recentExpenses: any[] = []

    try {
      if (db.expense) {
        const [eAll, eToday, eMonth, eSal, eSalMonth, eRecent] = await Promise.all([
          db.expense.aggregate({
            _sum: { amount: true },
            where: { is_void: false, payment_status: 'Paid' }
          }).catch(() => ({ _sum: { amount: 0 } })),
          db.expense.aggregate({
            _sum: { amount: true },
            where: { is_void: false, payment_status: 'Paid', expense_date: { gte: today } }
          }).catch(() => ({ _sum: { amount: 0 } })),
          db.expense.aggregate({
            _sum: { amount: true },
            where: { is_void: false, payment_status: 'Paid', expense_date: { gte: monthStart } }
          }).catch(() => ({ _sum: { amount: 0 } })),
          db.expense.aggregate({
            _sum: { amount: true },
            where: { is_void: false, payment_status: 'Paid', category: 'Staff Salaries' }
          }).catch(() => ({ _sum: { amount: 0 } })),
          db.expense.aggregate({
            _sum: { amount: true },
            where: { is_void: false, payment_status: 'Paid', category: 'Staff Salaries', expense_date: { gte: monthStart } }
          }).catch(() => ({ _sum: { amount: 0 } })),
          db.expense.findMany({
            take: 6,
            where: { is_void: false },
            orderBy: { id: 'desc' },
            select: {
              id: true,
              expense_no: true,
              title: true,
              category: true,
              paid_to: true,
              amount: true,
              payment_method: true,
              payment_status: true,
              expense_date: true,
              created_at: true
            }
          }).catch(() => [])
        ])
        expenseAggregate = eAll
        todayExpenseAggregate = eToday
        monthExpenseAggregate = eMonth
        staffSalaryAggregate = eSal
        monthStaffSalaryAggregate = eSalMonth
        recentExpenses = eRecent
      }
    } catch (e) {
      console.warn('Expense aggregation warning in dashboard-stats:', e)
    }

    // Calculate real weekly day-by-day distribution across all patient encounters
    const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const dayCounts: Record<string, number> = { Sun: 0, Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0 }

    const allEncounters = [...weeklyVisitsRaw, ...allAppointmentsRaw, ...allPatientsRaw, ...allAdmissionsRaw]

    allEncounters.forEach(v => {
      if (v?.created_at) {
        const d = new Date(v.created_at)
        if (!isNaN(d.getTime())) {
          const dayName = daysOfWeek[d.getDay()]
          if (dayCounts[dayName] !== undefined) {
            dayCounts[dayName]++
          }
        }
      }
    })

    const maxDayCount = Math.max(...Object.values(dayCounts), 1)
    const weeklyVisits = daysOfWeek.map(day => {
      const visits = dayCounts[day]
      const rawPct = Math.round((visits / maxDayCount) * 100)
      return {
        day,
        visits,
        percentage: visits > 0 ? Math.max(rawPct, 15) : 0
      }
    })

    // Calculate real department distribution
    const totalDeptEvents = (queueCount || 0) + (doctorCount || 0) + (labCount || 0) + (prescriptionsCount || 0) + (radiologyCount || 0) + (admissionsCount || 0) || 1
    const departmentVisits = [
      {
        name: 'Reception',
        count: receptionCount || queueCount || 0,
        percent: Math.round(((receptionCount || queueCount || 0) / totalDeptEvents) * 100) || 0,
        colorClass: 'bg-[#00BCD4]',
        navKey: 'reception'
      },
      {
        name: 'Doctor Consultations',
        count: queueCount || 0,
        percent: Math.round(((queueCount || 0) / totalDeptEvents) * 100) || 0,
        colorClass: 'bg-[#7C3AED]',
        navKey: 'doctors'
      },
      {
        name: 'Laboratory Tests',
        count: labCount || 0,
        percent: Math.round(((labCount || 0) / totalDeptEvents) * 100) || 0,
        colorClass: 'bg-[#FF9800]',
        navKey: 'laboratory'
      },
      {
        name: 'Pharmacy Prescriptions',
        count: prescriptionsCount || 0,
        percent: Math.round(((prescriptionsCount || 0) / totalDeptEvents) * 100) || 0,
        colorClass: 'bg-[#4CAF50]',
        navKey: 'pharmacy'
      },
      {
        name: 'X-Ray / Radiology',
        count: radiologyCount || 0,
        percent: Math.round(((radiologyCount || 0) / totalDeptEvents) * 100) || 0,
        colorClass: 'bg-[#2196F3]',
        navKey: 'radiology'
      }
    ]

    const totalRevenue = Number(paymentAggregate._sum.amount) || 0
    const todayRevenue = Number(todayPaymentAggregate._sum.amount) || 0
    const monthRevenue = Number(monthPaymentAggregate._sum.amount) || 0
    const totalExpenses = Number(expenseAggregate._sum.amount) || 0
    const todayExpenses = Number(todayExpenseAggregate._sum.amount) || 0
    const monthExpenses = Number(monthExpenseAggregate._sum.amount) || 0
    const totalStaffSalaries = Number(staffSalaryAggregate._sum.amount) || 0
    const monthStaffSalaries = Number(monthStaffSalaryAggregate._sum.amount) || 0
    const netProfit = totalRevenue - totalExpenses
    const todayNetProfit = todayRevenue - todayExpenses
    const monthNetProfit = monthRevenue - monthExpenses
    const profitMargin = monthRevenue > 0
      ? Math.round(((monthRevenue - monthExpenses) / monthRevenue) * 1000) / 10
      : (monthExpenses > 0 ? -100 : 0)

    const sourceBalances = await getPaymentSourceBalances().catch(() => null)
    const totalLiquidityVal: number = sourceBalances
      ? Number(Object.values(sourceBalances).reduce((acc: number, s: any) => acc + (Number(s.balance) || 0), 0))
      : 0

    // Query Master Ledger unpaid diagnostics and payments
    const [unpaidLabItems, unpaidRadItems, pendingPaymentsAgg] = await Promise.all([
      prisma.labRequest.findMany({
        where: {
          payment_status: { notIn: ['PAID', 'Paid'] },
          status: { not: 'CANCELLED' }
        },
        select: { id: true, total_fee: true }
      }),
      prisma.radiologyRequest.findMany({
        where: {
          payment_status: { notIn: ['PAID', 'Paid'] },
          status: { not: 'CANCELLED' }
        },
        select: { id: true, total_fee: true }
      }),
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          is_void: false,
          status: { in: ['Pending', 'Unpaid', 'Partially Paid'] },
          amount: { gt: 0 }
        }
      })
    ])

    const unpaidLabTotal = unpaidLabItems.reduce((acc, curr) => acc + (Number(curr.total_fee) || 0), 0)
    const unpaidRadTotal = unpaidRadItems.reduce((acc, curr) => acc + (Number(curr.total_fee) || 0), 0)
    const pendingPaymentsTotal = Number(pendingPaymentsAgg._sum.amount) || 0
    const masterLedgerUnpaidTotal = Math.round((unpaidLabTotal + unpaidRadTotal + pendingPaymentsTotal) * 100) / 100
    const masterLedgerUnpaidCount = unpaidLabItems.length + unpaidRadItems.length

    // Build unified chronologically sorted live activities list
    const combinedActivities = [
      ...recentPatients.map(p => ({
        id: `reg-${p.id}`,
        type: 'Patient Registration',
        icon: '👤',
        title: 'New Patient Registered',
        patient_name: p.full_name || 'Patient',
        details: `Patient ID: ${p.patient_id || `NH-${String(p.id).padStart(4, '0')}`}`,
        status: 'Active',
        statusClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        date: p.created_at || new Date()
      })),
      ...recentAppointments.map(a => ({
        id: `apt-${a.id}`,
        type: 'Appointment',
        icon: '📅',
        title: 'Doctor Appointment',
        patient_name: a.patient_name || 'Patient',
        details: `${a.doctor_name || 'Assigned Doctor'} (${a.department || 'General'})`,
        status: a.status || 'Scheduled',
        statusClass: (a.status === 'Completed' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-sky-50 text-sky-800 border-sky-200'),
        date: a.created_at || new Date()
      })),
      ...recentPayments.map(pay => ({
        id: `pay-${pay.id}`,
        type: 'Financial Settlement',
        icon: '💳',
        title: `Payment Receipt #${pay.invoice_no || pay.id}`,
        patient_name: pay.patient_name || 'Patient',
        details: `$${Number(pay.amount).toFixed(2)} via ${pay.payment_method || 'Cash'}`,
        status: pay.status || 'Paid',
        statusClass: 'bg-teal-50 text-teal-800 border-teal-200',
        date: pay.created_at || new Date()
      })),
      ...recentExpenses.map(exp => ({
        id: `exp-${exp.id}`,
        type: 'Expense Disbursement',
        icon: '💸',
        title: `Expense: ${exp.title}`,
        patient_name: exp.paid_to || 'Payee',
        details: `$${Number(exp.amount).toFixed(2)} (${exp.category})`,
        status: exp.payment_status || 'Paid',
        statusClass: 'bg-rose-50 text-rose-800 border-rose-200',
        date: exp.created_at || exp.expense_date || new Date()
      })),
      ...recentAdmissions.map(adm => ({
        id: `adm-${adm.id}`,
        type: 'Inpatient Admission',
        icon: '🛏️',
        title: 'Bed Allotted / Ward Admission',
        patient_name: adm.patient_name || 'Inpatient',
        details: `${adm.ward_name || 'General Ward'} / Bed ${adm.bed_no || '1'}`,
        status: adm.status || 'Admitted',
        statusClass: 'bg-purple-50 text-purple-800 border-purple-200',
        date: adm.created_at || new Date()
      })),
      ...recentLabRequests.map(lab => ({
        id: `lab-${lab.id}`,
        type: 'Laboratory Test',
        icon: '🧪',
        title: `Lab Request: ${lab.test_names || 'Diagnostic Panel'}`,
        patient_name: lab.patient_name || 'Patient',
        details: 'Clinical Laboratory Desk',
        status: lab.status || 'Pending',
        statusClass: 'bg-amber-50 text-amber-800 border-amber-200',
        date: lab.created_at || new Date()
      }))
    ]

    const recentActivities = combinedActivities
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 8)
      .map(item => ({
        ...item,
        timeFormatted: new Date(item.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        dateFormatted: new Date(item.date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
      }))

    return NextResponse.json({
      success: true,
      stats: {
        patientsCount: patientCount,
        appointmentsCount: appointmentCount,
        todayAppointmentsCount,
        totalUsersCount: userCount,
        activeDoctorsCount: doctorCount,
        labTestsCount: labCount,
        visitsCount: queueCount,
        todayVisitsCount: todayQueueCount,
        revenueTotal: Math.round(totalRevenue * 100) / 100,
        todayRevenue: Math.round(todayRevenue * 100) / 100,
        monthRevenue: Math.round(monthRevenue * 100) / 100,
        expensesTotal: Math.round(totalExpenses * 100) / 100,
        todayExpenses: Math.round(todayExpenses * 100) / 100,
        monthExpenses: Math.round(monthExpenses * 100) / 100,
        staffSalaries: Math.round(totalStaffSalaries * 100) / 100,
        monthStaffSalaries: Math.round(monthStaffSalaries * 100) / 100,
        netProfit: Math.round(netProfit * 100) / 100,
        todayNetProfit: Math.round(todayNetProfit * 100) / 100,
        monthNetProfit: Math.round(monthNetProfit * 100) / 100,
        profitMargin,
        totalLiquidity: Math.round(totalLiquidityVal * 100) / 100,
        activeAdmissions: admissionsCount,
        unpaidTotal: masterLedgerUnpaidTotal,
        unpaidCount: masterLedgerUnpaidCount,
        labUnpaidTotal: unpaidLabTotal,
        radUnpaidTotal: unpaidRadTotal
      },
      weeklyVisits,
      departmentVisits,
      recentActivities,
      recentRegistrations: recentPatients.map(p => ({
        id: p.patient_id || `NH-${String(p.id).padStart(4, '0')}`,
        name: p.full_name || 'Patient',
        phone: p.phone || '+252 61 555 0000',
        registeredAt: p.created_at ? new Date(p.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today',
        gender: p.gender || 'Male'
      })),
      recentAppointments: recentAppointments.map(a => ({
        id: String(a.id),
        patient: a.patient_name || 'Patient',
        doctor: a.doctor_name || 'Assigned Doctor',
        department: a.department || 'General Medicine',
        time: a.appointment_time || '09:00 AM',
        status: a.status || 'Scheduled'
      }))
    })
  } catch (error: any) {
    console.error('Error fetching admin dashboard stats:', error)
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}

