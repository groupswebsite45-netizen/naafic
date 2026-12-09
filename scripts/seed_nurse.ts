import { PrismaClient, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function hashPassword(pw: string): Promise<string> {
  const salt = await bcrypt.genSalt(10)
  return bcrypt.hash(pw, salt)
}

async function main() {
  console.log('--- Seeding Comprehensive Nursing Module Data ---')

  // 1. Create/Update Nurse Users
  const nursePasswordHash = await hashPassword('nursepassword')
  const supervisorPasswordHash = await hashPassword('supervisorpassword')

  const nurseUsers = [
    {
      email: 'nurse@hms.com',
      hashed_password: nursePasswordHash,
      full_name: 'Ayan Hassan (RN)',
      role: UserRole.NURSE,
      department: 'Inpatient Nursing',
      phone: '+252 61 555 0800',
      status: 'Active',
      is_active: true
    },
    {
      email: 'supervisor@hms.com',
      hashed_password: supervisorPasswordHash,
      full_name: 'Matron Fadumo Barre',
      role: UserRole.NURSE,
      department: 'Nursing Administration',
      phone: '+252 61 555 0801',
      status: 'Active',
      is_active: true,
      is_superuser: false
    },
    {
      email: 'nurse.halima@hms.com',
      hashed_password: nursePasswordHash,
      full_name: 'Halima Warsame (RN)',
      role: UserRole.NURSE,
      department: 'ICU Nursing',
      phone: '+252 61 555 0802',
      status: 'Active',
      is_active: true
    }
  ]

  for (const u of nurseUsers) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: u,
      create: u
    })
    console.log(`✓ Synchronized Nurse Account: ${u.email} (${u.full_name})`)
  }

  // 2. Ensure Wards and Beds Exist
  const wardsConfig = [
    { ward: 'General Female Ward', count: 8, prefix: 'GF' },
    { ward: 'General Male Ward', count: 8, prefix: 'GM' },
    { ward: 'ICU / Critical Care', count: 4, prefix: 'ICU' },
    { ward: 'Maternity Ward', count: 6, prefix: 'MAT' },
    { ward: 'Pediatric Ward', count: 6, prefix: 'PED' }
  ]

  for (const w of wardsConfig) {
    for (let i = 1; i <= w.count; i++) {
      const bedNo = `${w.prefix}-${String(i).padStart(2, '0')}`
      await prisma.wardBed.upsert({
        where: { ward_name_bed_no: { ward_name: w.ward, bed_no: bedNo } },
        update: { ward_name: w.ward, bed_type: w.prefix === 'ICU' ? 'ICU Bed' : 'Standard' },
        create: {
          bed_no: bedNo,
          ward_name: w.ward,
          bed_type: w.prefix === 'ICU' ? 'ICU Bed' : 'Standard',
          status: 'AVAILABLE'
        }
      })
    }
  }
  console.log('✓ Synchronized Ward Beds structure')

  // 3. Seed Realistic Inpatient Admissions
  const admittedPatients = [
    {
      patient_id: 'P-101',
      full_name: 'Muna Ibrahim Shire',
      age: 29,
      gender: 'Female',
      blood_group: 'A+',
      allergies: 'Penicillin (Severe Rash)',
      ward_name: 'General Female Ward',
      bed_no: 'GF-01',
      attending_doctor: 'Dr. Ahmed Ali',
      admission_date: '24 Aug 2026',
      admission_reason: 'Severe Post-operative Abdominal Pain & Pneumonia',
      diagnosis: 'Right Lower Lobe Pneumonia with Post-Op Recovery',
      treatment_plan: 'IV Ceftriaxone, IV Normal Saline, Nebulization BD, Continuous SpO2 Monitoring',
      vitals: {
        bp: '145/95',
        temperature: '102.4',
        pulse: '118',
        spo2: '88', // CRITICAL
        resp_rate: '26',
        weight: '62',
        height: '165',
        blood_sugar: '135',
        pain_score: 8,
        consciousness: 'Alert & Oriented x3',
        status: 'CRITICAL',
        notes: 'Patient experiencing severe shortness of breath and fever. Oxygen mask started at 4L/min.'
      }
    },
    {
      patient_id: 'P-102',
      full_name: 'Mohamed Abdullahi Nur',
      age: 58,
      gender: 'Male',
      blood_group: 'O+',
      allergies: 'NKDA',
      ward_name: 'General Male Ward',
      bed_no: 'GM-01',
      attending_doctor: 'Dr. Ahmed Ali',
      admission_date: '25 Aug 2026',
      admission_reason: 'Hypertensive Crisis with Diabetic Foot Ulcer',
      diagnosis: 'Essential Hypertension & Grade 2 Diabetic Foot Infection',
      treatment_plan: 'IV Ciprofloxacin, Sliding scale insulin, daily sterile wound debridement',
      vitals: {
        bp: '175/105',
        temperature: '99.4',
        pulse: '88',
        spo2: '96',
        resp_rate: '18',
        weight: '78',
        height: '172',
        blood_sugar: '240',
        pain_score: 5,
        consciousness: 'Alert',
        status: 'ABNORMAL',
        notes: 'Blood pressure and glucose remain elevated. Regular wound care scheduled.'
      }
    },
    {
      patient_id: 'P-103',
      full_name: 'Khadija Osman Farah',
      age: 26,
      gender: 'Female',
      blood_group: 'B+',
      allergies: 'Sulfa Drugs',
      ward_name: 'Maternity Ward',
      bed_no: 'MAT-01',
      attending_doctor: 'Dr. Marian Jama',
      admission_date: '26 Aug 2026',
      admission_reason: 'Post-Cesarean Section Monitoring (Day 1)',
      diagnosis: 'Post C-Section Delivery / Healthy Newborn',
      treatment_plan: 'IV Fluids, IV Paracetamol, Surgical site dressing inspection, Breastfeeding support',
      vitals: {
        bp: '118/76',
        temperature: '98.6',
        pulse: '74',
        spo2: '99',
        resp_rate: '16',
        weight: '68',
        height: '160',
        blood_sugar: '98',
        pain_score: 3,
        consciousness: 'Alert & Happy',
        status: 'NORMAL',
        notes: 'Mother and baby resting comfortably. Surgical dressing intact and dry.'
      }
    },
    {
      patient_id: 'P-104',
      full_name: 'Ali Yusuf Guled',
      age: 72,
      gender: 'Male',
      blood_group: 'AB+',
      allergies: 'Aspirin',
      ward_name: 'ICU / Critical Care',
      bed_no: 'ICU-01',
      attending_doctor: 'Dr. Hassan Warsame',
      admission_date: '23 Aug 2026',
      admission_reason: 'Acute Exacerbation of COPD with Respiratory Distress',
      diagnosis: 'Severe COPD Exacerbation / Respiratory Acidosis',
      treatment_plan: 'Non-invasive BiPAP ventilation, IV Hydrocortisone, Continuous Vitals monitoring',
      vitals: {
        bp: '138/88',
        temperature: '99.8',
        pulse: '98',
        spo2: '91',
        resp_rate: '24',
        weight: '65',
        height: '168',
        blood_sugar: '142',
        pain_score: 4,
        consciousness: 'Lethargic but responsive',
        status: 'ABNORMAL',
        notes: 'On BiPAP support. Frequent suctioning and airway monitoring required.'
      }
    },
    {
      patient_id: 'P-105',
      full_name: 'Sahra Abdi Hassan',
      age: 34,
      gender: 'Female',
      blood_group: 'O+',
      allergies: 'NKDA',
      ward_name: 'General Female Ward',
      bed_no: 'GF-02',
      attending_doctor: 'Dr. Ahmed Ali',
      admission_date: '26 Aug 2026',
      admission_reason: 'Elective Laparoscopic Cholecystectomy Recovery',
      diagnosis: 'Post-Cholecystectomy / Stable recovery',
      treatment_plan: 'Oral analgesics, early ambulation, clear liquid diet',
      vitals: {
        bp: '122/78',
        temperature: '98.4',
        pulse: '72',
        spo2: '98',
        resp_rate: '14',
        weight: '59',
        height: '162',
        blood_sugar: '105',
        pain_score: 2,
        consciousness: 'Alert',
        status: 'NORMAL',
        notes: 'Tolerating fluids well. Ambulated with assistance in ward corridor.'
      }
    }
  ]

  for (const p of admittedPatients) {
    // Upsert Patient
    await prisma.patient.upsert({
      where: { patient_id: p.patient_id },
      update: {
        full_name: p.full_name,
        age: p.age,
        gender: p.gender,
        blood_group: p.blood_group,
        allergies: p.allergies,
        patient_type: 'INPATIENT',
        assigned_doctor: p.attending_doctor
      },
      create: {
        patient_id: p.patient_id,
        full_name: p.full_name,
        age: p.age,
        gender: p.gender,
        blood_group: p.blood_group,
        allergies: p.allergies,
        patient_type: 'INPATIENT',
        assigned_doctor: p.attending_doctor
      }
    })

    // Upsert Admission
    const admId = `ADM-2026-${p.patient_id}`
    await prisma.admission.upsert({
      where: { admission_id: admId },
      update: {
        patient_id: p.patient_id,
        patient_name: p.full_name,
        ward_name: p.ward_name,
        bed_no: p.bed_no,
        attending_doctor: p.attending_doctor,
        admission_date: p.admission_date,
        admission_reason: p.admission_reason,
        diagnosis: p.diagnosis,
        treatment_plan: p.treatment_plan,
        status: 'ADMITTED'
      },
      create: {
        admission_id: admId,
        patient_id: p.patient_id,
        patient_name: p.full_name,
        ward_name: p.ward_name,
        bed_no: p.bed_no,
        attending_doctor: p.attending_doctor,
        admission_date: p.admission_date,
        admission_reason: p.admission_reason,
        diagnosis: p.diagnosis,
        treatment_plan: p.treatment_plan,
        status: 'ADMITTED'
      }
    })

    // Update Bed
    await prisma.wardBed.updateMany({
      where: { ward_name: p.ward_name, bed_no: p.bed_no },
      data: {
        status: 'OCCUPIED',
        patient_id: p.patient_id,
        patient_name: p.full_name,
        admission_id: admId,
        admission_date: p.admission_date,
        doctor_name: p.attending_doctor
      }
    })

    // Seed Vital Signs
    await prisma.vitalSigns.create({
      data: {
        patient_id: p.patient_id,
        admission_id: admId,
        recorded_by: 'Ayan Hassan (RN)',
        bp: p.vitals.bp,
        temperature: p.vitals.temperature,
        pulse: p.vitals.pulse,
        spo2: p.vitals.spo2,
        resp_rate: p.vitals.resp_rate,
        weight: p.vitals.weight,
        height: p.vitals.height,
        blood_sugar: p.vitals.blood_sugar,
        pain_score: p.vitals.pain_score,
        consciousness: p.vitals.consciousness,
        status: p.vitals.status,
        notes: p.vitals.notes
      }
    })

    // Seed Initial Nursing Assessment
    await prisma.nursingAssessment.create({
      data: {
        patient_id: p.patient_id,
        admission_id: admId,
        nurse_name: 'Ayan Hassan (RN)',
        assessment_type: 'INITIAL',
        general_condition: p.vitals.status === 'CRITICAL' ? 'Poor' : (p.vitals.status === 'ABNORMAL' ? 'Fair' : 'Good'),
        consciousness: p.vitals.consciousness,
        pain_level: p.vitals.pain_score,
        mobility: p.patient_id === 'P-104' ? 'Bedridden' : 'Assisted',
        nutrition: 'Normal Inpatient Diet',
        hydration: 'Adequate with IV fluids',
        respiratory: p.patient_id === 'P-101' ? 'Tachypneic with wheezing' : 'Normal',
        cardiovascular: 'Regular pulses, S1/S2 present',
        neurological: 'Alert and oriented',
        skin_condition: p.patient_id === 'P-102' ? 'Ulcer at right heel' : 'Warm and intact',
        elimination: 'Normal',
        allergies: p.allergies,
        fall_risk: p.age > 65 ? 'HIGH' : 'MEDIUM',
        infection_risk: p.patient_id === 'P-102' ? 'HIGH' : 'LOW',
        notes: `Patient admitted to ${p.ward_name} Bed ${p.bed_no}. Care plan formulated.`
      }
    })

    // Seed Nursing Note
    await prisma.nursingNote.create({
      data: {
        patient_id: p.patient_id,
        admission_id: admId,
        nurse_name: 'Ayan Hassan (RN)',
        note_type: 'PROGRESS',
        patient_condition: p.vitals.status === 'CRITICAL' ? 'Critical' : 'Stable',
        complaints: p.vitals.notes,
        observations: `Patient in bed, vital signs evaluated. Oxygen administered if indicated.`,
        interventions: `Vitals recorded, IV monitored, medication administered according to MAR schedule.`,
        response_to_treatment: 'Patient resting under observation.',
        doctor_communicated: p.vitals.status === 'CRITICAL',
        notes: `Routine ward round completed. Monitoring according to schedule.`
      }
    })

    console.log(`✓ Seeded Admitted Patient: ${p.patient_id} - ${p.full_name} in ${p.ward_name} (${p.bed_no})`)
  }

  // 4. Seed Prescriptions and MAR Records
  const prescriptionsData = [
    {
      patient_id: 'P-101',
      patient_name: 'Muna Ibrahim Shire',
      doctor_name: 'Dr. Ahmed Ali',
      medication: 'Ceftriaxone 1g IV',
      dosage: '1g',
      route: 'IV',
      frequency: 'BD (Every 12 hours)',
      duration: '5 Days',
      dispense_status: 'DISPENSED',
      status: 'Dispensed'
    },
    {
      patient_id: 'P-101',
      patient_name: 'Muna Ibrahim Shire',
      doctor_name: 'Dr. Ahmed Ali',
      medication: 'Paracetamol 1000mg IV Infusion',
      dosage: '1000mg',
      route: 'IV',
      frequency: 'TDS (Every 8 hours)',
      duration: '3 Days',
      dispense_status: 'DISPENSED',
      status: 'Dispensed'
    },
    {
      patient_id: 'P-102',
      patient_name: 'Mohamed Abdullahi Nur',
      doctor_name: 'Dr. Ahmed Ali',
      medication: 'Amlodipine 10mg Tab',
      dosage: '10mg',
      route: 'Oral',
      frequency: 'OD (Once Daily Morning)',
      duration: '30 Days',
      dispense_status: 'DISPENSED',
      status: 'Dispensed'
    },
    {
      patient_id: 'P-102',
      patient_name: 'Mohamed Abdullahi Nur',
      doctor_name: 'Dr. Ahmed Ali',
      medication: 'Insulin Regular (Humulin R) 100 IU/ml',
      dosage: '12 Units',
      route: 'Subcutaneous',
      frequency: 'TDS Before Meals',
      duration: '7 Days',
      dispense_status: 'DISPENSED',
      status: 'Dispensed'
    },
    {
      patient_id: 'P-103',
      patient_name: 'Khadija Osman Farah',
      doctor_name: 'Dr. Marian Jama',
      medication: 'Cefuroxime 500mg Tab',
      dosage: '500mg',
      route: 'Oral',
      frequency: 'BD (Twice Daily)',
      duration: '5 Days',
      dispense_status: 'DISPENSED',
      status: 'Dispensed'
    }
  ]

  for (const rx of prescriptionsData) {
    const createdRx = await prisma.prescription.create({
      data: rx
    })

    // Seed MAR execution
    await prisma.medicationAdministration.create({
      data: {
        patient_id: rx.patient_id,
        prescription_id: String(createdRx.id),
        medicine_name: rx.medication,
        dosage: rx.dosage,
        route: rx.route,
        frequency: rx.frequency,
        scheduled_time: '08:00 AM',
        administered_time: '08:15 AM',
        nurse_name: 'Ayan Hassan (RN)',
        status: 'GIVEN',
        five_rights_verified: true,
        notes: 'Administered without adverse effects.'
      }
    })
  }
  console.log('✓ Seeded Prescriptions & Medication Administration Records (MAR)')

  // 5. Seed IV Fluid Monitoring
  await prisma.ivMonitoring.create({
    data: {
      patient_id: 'P-101',
      admission_id: 'ADM-2026-P-101',
      fluid_name: 'Normal Saline 0.9%',
      fluid_type: 'Crystalloid',
      volume_ml: 1000,
      rate_ml_hr: 125,
      start_time: '06:00 AM',
      expected_completion: '02:00 PM',
      iv_site: 'Right Forearm (18G cannula)',
      site_condition: 'Clean, no erythema, patent infusion',
      nurse_name: 'Ayan Hassan (RN)',
      status: 'RUNNING',
      notes: 'Infusing well via IV pump.'
    }
  })

  await prisma.ivMonitoring.create({
    data: {
      patient_id: 'P-103',
      admission_id: 'ADM-2026-P-103',
      fluid_name: "Ringer's Lactate",
      fluid_type: 'Crystalloid',
      volume_ml: 1000,
      rate_ml_hr: 100,
      start_time: '04:00 AM',
      expected_completion: '02:00 PM',
      actual_completion: '01:45 PM',
      iv_site: 'Left Dorsal Hand (20G cannula)',
      site_condition: 'Intact, flushed and sealed with heplock',
      nurse_name: 'Ayan Hassan (RN)',
      status: 'COMPLETED',
      notes: '1000ml infused in full. Patient transitioned to oral fluids.'
    }
  })
  console.log('✓ Seeded IV Monitoring records')

  // 6. Seed Fluid Balance (Intake & Output)
  await prisma.fluidBalance.create({
    data: {
      patient_id: 'P-101',
      admission_id: 'ADM-2026-P-101',
      record_date: '27 Aug 2026',
      record_time: '08:00 AM',
      nurse_name: 'Ayan Hassan (RN)',
      oral_in: 250,
      iv_in: 500,
      blood_in: 0,
      other_in: 0,
      total_intake: 750,
      urine_out: 400,
      vomit_out: 0,
      drain_out: 50,
      stool_out: 0,
      other_out: 0,
      total_output: 450,
      fluid_balance: 300,
      notes: 'Positive fluid balance +300ml. Adequate urine output.'
    }
  })

  // 7. Seed Nursing Care Tasks Checklist
  const tasksData = [
    {
      patient_id: 'P-101',
      patient_name: 'Muna Ibrahim Shire',
      ward_name: 'General Female Ward',
      bed_no: 'GF-01',
      task_type: 'Vitals Check',
      title: 'Q2H SpO2 & Respiratory Monitoring',
      description: 'Check pulse oximetry and temperature every 2 hours due to desaturation.',
      priority: 'CRITICAL',
      due_date: '27 Aug 2026',
      due_time: '10:00 AM',
      assigned_nurse_name: 'Ayan Hassan (RN)',
      status: 'PENDING'
    },
    {
      patient_id: 'P-102',
      patient_name: 'Mohamed Abdullahi Nur',
      ward_name: 'General Male Ward',
      bed_no: 'GM-01',
      task_type: 'Wound Care',
      title: 'Right Heel Diabetic Ulcer Dressing',
      description: 'Cleanse with saline, apply hydrogel dressing and sterile bandage.',
      priority: 'HIGH',
      due_date: '27 Aug 2026',
      due_time: '11:00 AM',
      assigned_nurse_name: 'Ayan Hassan (RN)',
      status: 'PENDING'
    },
    {
      patient_id: 'P-102',
      patient_name: 'Mohamed Abdullahi Nur',
      ward_name: 'General Male Ward',
      bed_no: 'GM-01',
      task_type: 'Blood Sugar',
      title: 'Pre-lunch Random Blood Glucose Check',
      description: 'Check capillary blood glucose and notify doctor if >200 mg/dL.',
      priority: 'HIGH',
      due_date: '27 Aug 2026',
      due_time: '12:00 PM',
      assigned_nurse_name: 'Ayan Hassan (RN)',
      status: 'PENDING'
    },
    {
      patient_id: 'P-103',
      patient_name: 'Khadija Osman Farah',
      ward_name: 'Maternity Ward',
      bed_no: 'MAT-01',
      task_type: 'Patient Education',
      title: 'Newborn Care & Exclusive Breastfeeding Guide',
      description: 'Provide nursing demonstration on newborn latching and cord hygiene.',
      priority: 'NORMAL',
      due_date: '27 Aug 2026',
      due_time: '02:00 PM',
      assigned_nurse_name: 'Ayan Hassan (RN)',
      status: 'PENDING'
    },
    {
      patient_id: 'P-105',
      patient_name: 'Sahra Abdi Hassan',
      ward_name: 'General Female Ward',
      bed_no: 'GF-02',
      task_type: 'Discharge',
      title: 'Post-Cholecystectomy Discharge Checklist',
      description: 'Review home pain meds, wound care leaflet, and clinic return date.',
      priority: 'NORMAL',
      due_date: '27 Aug 2026',
      due_time: '03:00 PM',
      assigned_nurse_name: 'Ayan Hassan (RN)',
      status: 'PENDING'
    }
  ]

  for (const t of tasksData) {
    await prisma.nursingTask.create({
      data: t
    })
  }
  console.log('✓ Seeded Nursing Tasks Checklist')

  // 8. Seed Shift Handover
  await prisma.nursingHandover.create({
    data: {
      ward_name: 'General Female Ward',
      shift: 'MORNING',
      from_nurse_name: 'Halima Warsame (Night Shift RN)',
      to_nurse_name: 'Ayan Hassan (Morning Shift RN)',
      handover_date: '27 Aug 2026',
      handover_time: '07:30 AM',
      patient_summary_json: JSON.stringify([
        { bed: 'GF-01', patient: 'Muna Ibrahim', issue: 'Pneumonia desaturation to 88%. Oxygen started.' },
        { bed: 'GF-02', patient: 'Sahra Abdi', issue: 'Post-op Day 1. Stable, mobilizing.' }
      ]),
      critical_notes: 'Bed GF-01 Muna Ibrahim is critical. Dr. Ahmed Ali notified of fever and low SpO2.',
      pending_tasks_notes: 'Administer Ceftriaxone 1g at 08:00 AM for Bed GF-01.',
      acknowledged: true,
      acknowledged_at: new Date()
    }
  })
  console.log('✓ Seeded Shift Handover')

  // 9. Seed Active Shift for Ayan Hassan
  const nurseAyan = await prisma.user.findUnique({ where: { email: 'nurse@hms.com' } })
  if (nurseAyan) {
    await prisma.nurseShift.create({
      data: {
        nurse_id: nurseAyan.id,
        nurse_name: nurseAyan.full_name,
        ward_name: 'General Female Ward',
        shift: 'Morning',
        start_time: new Date(),
        status: 'ACTIVE',
        notes: 'Morning shift on duty. Assigned to General Female Ward.'
      }
    })
  }

  // 10. Seed Sample Incident Report
  await prisma.incidentReport.create({
    data: {
      patient_id: 'P-102',
      patient_name: 'Mohamed Abdullahi Nur',
      admission_id: 'ADM-2026-P-102',
      incident_type: 'Near Miss - Medication Dosage',
      incident_date: '26 Aug 2026',
      incident_time: '09:15 PM',
      location: 'General Male Ward Bed GM-01',
      description: 'Pharmacy sent 100mg vial instead of 50mg. Discrepancy caught by nurse during 5 Rights verification check prior to administration.',
      immediate_action: 'Medication held, pharmacy contacted, correct 50mg dose retrieved and administered safely.',
      nurse_name: 'Ayan Hassan (RN)',
      supervisor_notified: true,
      supervisor_name: 'Matron Fadumo Barre',
      status: 'REPORTED'
    }
  })
  console.log('✓ Seeded Incident Report')

  console.log('\n=== Nursing Module Seed Completed Successfully! ===')
  console.log('Default Nurse Login:')
  console.log('  Email: nurse@hms.com')
  console.log('  Password: nursepassword\n')
  console.log('Nurse Supervisor Login:')
  console.log('  Email: supervisor@hms.com')
  console.log('  Password: supervisorpassword\n')
}

main()
  .catch(e => {
    console.error('Error seeding nurse data:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
