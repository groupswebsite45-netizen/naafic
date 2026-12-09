import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding Pharmacy Data & Business Workflow Records...')

  // 1. Seed Suppliers
  const suppliers = [
    {
      supplier_id: 'SUP-001',
      name: 'GSK East Africa & Horn Supply',
      contact_person: 'David Kimani',
      phone: '+252 61 700 1122',
      email: 'orders@gsk-horn.com',
      address: 'Industrial Area Block 4, Mogadishu, Somalia',
      status: 'Active'
    },
    {
      supplier_id: 'SUP-002',
      name: 'Sanofi Aventis Pharmaceuticals',
      contact_person: 'Fatima El-Sayed',
      phone: '+252 61 700 3344',
      email: 'supply@sanofi-me.com',
      address: 'Airport Road, Mogadishu, Somalia',
      status: 'Active'
    },
    {
      supplier_id: 'SUP-003',
      name: 'MedTech Pharma & Hospital Solutions',
      contact_person: 'Ahmed Abdi',
      phone: '+252 61 555 9988',
      email: 'sales@medtech-som.com',
      address: 'KM4 Business Center, Mogadishu, Somalia',
      status: 'Active'
    },
    {
      supplier_id: 'SUP-004',
      name: 'AstraZeneca Regional Depot',
      contact_person: 'Sarah Johnson',
      phone: '+252 61 888 4422',
      email: 'depot@astrazeneca-horn.com',
      address: 'Wadajir District, Mogadishu, Somalia',
      status: 'Active'
    }
  ]

  for (const s of suppliers) {
    await prisma.supplier.upsert({
      where: { supplier_id: s.supplier_id },
      update: s,
      create: s
    })
  }
  console.log(`✓ Seeded ${suppliers.length} Suppliers`)

  // 2. Seed Medicines
  const medicines = [
    {
      medicine_id: 'MED-001',
      name: 'Paracetamol',
      generic_name: 'Paracetamol / Acetaminophen',
      brand: 'Panadol Extra',
      strength: '500 mg',
      dosage_form: 'Tablet',
      category: 'Analgesics & Antipyretics',
      quantity: 350,
      min_threshold: 100,
      expiry_date: '2028-05-30',
      supplier: 'GSK East Africa & Horn Supply',
      purchase_price: 0.08,
      selling_price: 0.15,
      status: 'In Stock'
    },
    {
      medicine_id: 'MED-002',
      name: 'Amoxicillin + Clavulanic Acid',
      generic_name: 'Co-Amoxiclav',
      brand: 'Augmentin',
      strength: '625 mg',
      dosage_form: 'Tablet',
      category: 'Antibiotics',
      quantity: 140,
      min_threshold: 50,
      expiry_date: '2027-11-15',
      supplier: 'GSK East Africa & Horn Supply',
      purchase_price: 0.45,
      selling_price: 0.80,
      status: 'In Stock'
    },
    {
      medicine_id: 'MED-003',
      name: 'Ceftriaxone Sodium Injection',
      generic_name: 'Ceftriaxone',
      brand: 'Rocephin',
      strength: '1 g',
      dosage_form: 'Vial (IV/IM)',
      category: 'Emergency Injectables',
      quantity: 18,
      min_threshold: 30,
      expiry_date: '2026-09-15', // Expiring in ~21 days!
      supplier: 'MedTech Pharma & Hospital Solutions',
      purchase_price: 3.50,
      selling_price: 6.00,
      status: 'Low Stock'
    },
    {
      medicine_id: 'MED-004',
      name: 'Insulin Glargine Solostar',
      generic_name: 'Insulin Glargine (rDNA origin)',
      brand: 'Lantus SoloStar',
      strength: '100 IU/ml (3ml)',
      dosage_form: 'Prefilled Pen',
      category: 'Endocrinology & Diabetes',
      quantity: 0,
      min_threshold: 20,
      expiry_date: '2026-12-31',
      supplier: 'Sanofi Aventis Pharmaceuticals',
      purchase_price: 12.00,
      selling_price: 18.50,
      status: 'Out of Stock'
    },
    {
      medicine_id: 'MED-005',
      name: 'Omeprazole Delayed-Release',
      generic_name: 'Omeprazole',
      brand: 'Prilosec',
      strength: '20 mg',
      dosage_form: 'Capsule',
      category: 'Gastrointestinal',
      quantity: 280,
      min_threshold: 60,
      expiry_date: '2028-02-28',
      supplier: 'AstraZeneca Regional Depot',
      purchase_price: 0.12,
      selling_price: 0.25,
      status: 'In Stock'
    },
    {
      medicine_id: 'MED-006',
      name: 'Salbutamol HFA Inhaler',
      generic_name: 'Albuterol / Salbutamol',
      brand: 'Ventolin Inhaler',
      strength: '100 mcg (200 doses)',
      dosage_form: 'Inhaler',
      category: 'Respiratory',
      quantity: 14,
      min_threshold: 25,
      expiry_date: '2027-04-30',
      supplier: 'GSK East Africa & Horn Supply',
      purchase_price: 4.20,
      selling_price: 7.50,
      status: 'Low Stock'
    },
    {
      medicine_id: 'MED-007',
      name: 'Atorvastatin Calcium',
      generic_name: 'Atorvastatin',
      brand: 'Lipitor',
      strength: '20 mg',
      dosage_form: 'Tablet',
      category: 'Cardiovascular',
      quantity: 190,
      min_threshold: 50,
      expiry_date: '2027-09-30',
      supplier: 'MedTech Pharma & Hospital Solutions',
      purchase_price: 0.30,
      selling_price: 0.60,
      status: 'In Stock'
    },
    {
      medicine_id: 'MED-008',
      name: 'Metformin Hydrochloride',
      generic_name: 'Metformin',
      brand: 'Glucophage',
      strength: '500 mg',
      dosage_form: 'Tablet',
      category: 'Endocrinology & Diabetes',
      quantity: 420,
      min_threshold: 100,
      expiry_date: '2028-08-31',
      supplier: 'Sanofi Aventis Pharmaceuticals',
      purchase_price: 0.05,
      selling_price: 0.12,
      status: 'In Stock'
    },
    {
      medicine_id: 'MED-009',
      name: 'Doxycycline Hyclate (Expired Batch Demo)',
      generic_name: 'Doxycycline',
      brand: 'Vibramycin',
      strength: '100 mg',
      dosage_form: 'Capsule',
      category: 'Antibiotics',
      quantity: 40,
      min_threshold: 30,
      expiry_date: '2026-06-30', // Expired!
      supplier: 'MedTech Pharma & Hospital Solutions',
      purchase_price: 0.15,
      selling_price: 0.30,
      status: 'In Stock'
    }
  ]

  for (const m of medicines) {
    const existing = await prisma.medicine.findFirst({ where: { name: m.name } })
    if (existing) {
      await prisma.medicine.update({
        where: { id: existing.id },
        data: m
      })
    } else {
      await prisma.medicine.create({ data: m })
    }
  }
  console.log(`✓ Seeded ${medicines.length} Medicines`)

  // 3. Seed Batches (FEFO Tracking)
  const batches = [
    // Paracetamol batches
    {
      batch_id: 'BAT-PARA-01',
      medicine_name: 'Paracetamol',
      batch_number: 'PARA-2026-A1',
      quantity: 100,
      initial_quantity: 200,
      expiry_date: '2027-03-15',
      supplier: 'GSK East Africa & Horn Supply',
      purchase_price: 0.08,
      selling_price: 0.15,
      received_date: '2025-10-12',
      status: 'Active'
    },
    {
      batch_id: 'BAT-PARA-02',
      medicine_name: 'Paracetamol',
      batch_number: 'PARA-2026-B2',
      quantity: 250,
      initial_quantity: 300,
      expiry_date: '2028-05-30',
      supplier: 'GSK East Africa & Horn Supply',
      purchase_price: 0.08,
      selling_price: 0.15,
      received_date: '2026-03-01',
      status: 'Active'
    },
    // Amoxicillin batches
    {
      batch_id: 'BAT-AMOX-01',
      medicine_name: 'Amoxicillin + Clavulanic Acid',
      batch_number: 'AUG-2026-77',
      quantity: 140,
      initial_quantity: 200,
      expiry_date: '2027-11-15',
      supplier: 'GSK East Africa & Horn Supply',
      purchase_price: 0.45,
      selling_price: 0.80,
      received_date: '2026-01-15',
      status: 'Active'
    },
    // Ceftriaxone batch (Expiring in 21 days!)
    {
      batch_id: 'BAT-CEFT-01',
      medicine_name: 'Ceftriaxone Sodium Injection',
      batch_number: 'CEFT-2026-09',
      quantity: 18,
      initial_quantity: 100,
      expiry_date: '2026-09-15',
      supplier: 'MedTech Pharma & Hospital Solutions',
      purchase_price: 3.50,
      selling_price: 6.00,
      received_date: '2025-09-10',
      status: 'Active'
    },
    // Doxycycline (Expired Batch)
    {
      batch_id: 'BAT-DOXY-EXP',
      medicine_name: 'Doxycycline Hyclate (Expired Batch Demo)',
      batch_number: 'DOX-2025-EXP',
      quantity: 40,
      initial_quantity: 100,
      expiry_date: '2026-06-30',
      supplier: 'MedTech Pharma & Hospital Solutions',
      purchase_price: 0.15,
      selling_price: 0.30,
      received_date: '2025-06-01',
      status: 'Expired'
    }
  ]

  for (const b of batches) {
    await prisma.medicineBatch.upsert({
      where: { batch_id: b.batch_id },
      update: b,
      create: b
    })
  }
  console.log(`✓ Seeded ${batches.length} Medicine Batches (FEFO structure)`)

  // 4. Seed Prescriptions with Doctor -> Reception -> Pharmacy Workflow States
  const demoPrescriptions = [
    {
      prescription_id: 'RX-10021',
      patient_name: 'Ahmed Mohamed Jama',
      patient_id: 'PAT-2026-000101',
      visit_id: 'VST-2026-001',
      doctor_name: 'Dr. Ahmed Ali',
      medication: 'Paracetamol',
      strength: '500 mg',
      dosage: '1 tablet 3 times daily',
      frequency: 'TDS (Every 8 hours)',
      duration: '5 Days',
      quantity: 15,
      route: 'Oral',
      instructions: 'Take after meals with plenty of water. Do not exceed 8 tablets in 24 hours.',
      notes: 'Acute fever and headache relief following viral infection.',
      reception_verified: true,
      reception_stamped: true,
      reception_staff: 'Sarah Johnson (Front Desk)',
      reception_verified_at: new Date('2026-08-25T08:30:00Z'),
      payment_status: 'PAID_AT_RECEPTION',
      dispense_status: 'READY_TO_DISPENSE',
      status: 'SENT_TO_PHARMACY'
    },
    {
      prescription_id: 'RX-10022',
      patient_name: 'Faduma Warsame Hassan',
      patient_id: 'PAT-2026-000102',
      visit_id: 'VST-2026-002',
      doctor_name: 'Dr. Maryan Nur',
      medication: 'Amoxicillin + Clavulanic Acid',
      strength: '625 mg',
      dosage: '1 tablet twice daily',
      frequency: 'BD (Every 12 hours)',
      duration: '7 Days',
      quantity: 14,
      route: 'Oral',
      instructions: 'Complete full 7-day course. Take at start of meal.',
      notes: 'Bacterial upper respiratory tract infection.',
      reception_verified: true,
      reception_stamped: true,
      reception_staff: 'Sarah Johnson (Front Desk)',
      reception_verified_at: new Date('2026-08-25T09:15:00Z'),
      payment_status: 'PAID_AT_RECEPTION',
      dispense_status: 'READY_TO_DISPENSE',
      status: 'SENT_TO_PHARMACY'
    },
    {
      prescription_id: 'RX-10023',
      patient_name: 'Mustafa Hassan Abdi',
      patient_id: 'PAT-2026-000103',
      visit_id: 'VST-2026-003',
      doctor_name: 'Dr. Ahmed Ali',
      medication: 'Insulin Glargine Solostar',
      strength: '100 IU/ml (3ml)',
      dosage: '18 Units once daily at bedtime',
      frequency: 'Nightly',
      duration: '30 Days',
      quantity: 2,
      route: 'Subcutaneous',
      instructions: 'Rotate injection sites across abdomen. Keep refrigerated (2-8°C).',
      notes: 'Type 2 Diabetes glycemic optimization.',
      reception_verified: true,
      reception_stamped: true,
      reception_staff: 'Sarah Johnson (Front Desk)',
      reception_verified_at: new Date('2026-08-25T10:00:00Z'),
      payment_status: 'PAID_AT_RECEPTION',
      dispense_status: 'PENDING_STOCK',
      status: 'SENT_TO_PHARMACY' // Will trigger out-of-stock warning!
    },
    {
      prescription_id: 'RX-10024',
      patient_name: 'Khadija Osman Farah',
      patient_id: 'PAT-2026-000104',
      visit_id: 'VST-2026-004',
      doctor_name: 'Dr. Abdirashid Muse',
      medication: 'Omeprazole Delayed-Release',
      strength: '20 mg',
      dosage: '1 capsule daily in the morning',
      frequency: 'OD (Morning)',
      duration: '14 Days',
      quantity: 14,
      route: 'Oral',
      instructions: 'Take 30 minutes before breakfast on an empty stomach.',
      notes: 'GERD and gastric acid reflux.',
      reception_verified: false, // NOT VERIFIED BY RECEPTION!
      reception_stamped: false,  // NOT STAMPED!
      reception_staff: null,
      reception_verified_at: null,
      payment_status: 'PENDING_RECEPTION',
      dispense_status: 'BLOCKED',
      status: 'PENDING_RECEPTION' // Will trigger "DISPENSING BLOCKED" warning!
    },
    {
      prescription_id: 'RX-10020',
      patient_name: 'Ayan Mohamed Barre',
      patient_id: 'PAT-2026-000105',
      visit_id: 'VST-2026-005',
      doctor_name: 'Dr. Ahmed Ali',
      medication: 'Atorvastatin Calcium',
      strength: '20 mg',
      dosage: '1 tablet at bedtime',
      frequency: 'Nightly',
      duration: '30 Days',
      quantity: 30,
      route: 'Oral',
      instructions: 'Take with evening meal.',
      notes: 'Hyperlipidemia management.',
      reception_verified: true,
      reception_stamped: true,
      reception_staff: 'Sarah Johnson (Front Desk)',
      reception_verified_at: new Date('2026-08-24T14:20:00Z'),
      dispensed_by: 'Hassan Omar (Pharmacist)',
      dispensed_at: new Date('2026-08-24T14:35:00Z'),
      batch_number: 'LIP-2026-44',
      payment_status: 'PAID_AT_RECEPTION',
      dispense_status: 'DISPENSED',
      status: 'DISPENSED'
    }
  ]

  for (const rx of demoPrescriptions) {
    const existing = await prisma.prescription.findFirst({ where: { prescription_id: rx.prescription_id } })
    if (existing) {
      await prisma.prescription.update({
        where: { id: existing.id },
        data: rx
      })
    } else {
      await prisma.prescription.create({ data: rx })
    }
  }
  console.log(`✓ Seeded ${demoPrescriptions.length} Workflow Prescriptions`)

  // 5. Seed Dispensing Records
  const dispRecord = {
    dispense_id: 'DSP-2026-0001',
    prescription_id: 'RX-10020',
    patient_id: 'PAT-2026-000105',
    patient_name: 'Ayan Mohamed Barre',
    doctor_name: 'Dr. Ahmed Ali',
    medicine_name: 'Atorvastatin Calcium 20mg',
    dosage: '1 tablet at bedtime',
    batch_number: 'LIP-2026-44',
    quantity: 30,
    pharmacist_name: 'Hassan Omar',
    reception_staff: 'Sarah Johnson',
    dispensed_at: new Date('2026-08-24T14:35:00Z'),
    status: 'Completed'
  }

  await prisma.dispensingRecord.upsert({
    where: { dispense_id: dispRecord.dispense_id },
    update: dispRecord,
    create: dispRecord
  })
  console.log('✓ Seeded Dispensing Audit Record')

  // 6. Seed Alerts
  const alerts = [
    {
      alert_id: 'ALT-001',
      alert_type: 'OUT_OF_STOCK',
      medicine_name: 'Insulin Glargine Solostar',
      batch_number: 'SNF-00392',
      message: 'Insulin Glargine Solostar is completely out of stock (0 Units). Pending patient prescriptions waiting.',
      severity: 'CRITICAL',
      is_read: false
    },
    {
      alert_id: 'ALT-002',
      alert_type: 'LOW_STOCK',
      medicine_name: 'Salbutamol HFA Inhaler',
      batch_number: 'GSK-VENT-09',
      message: 'Salbutamol Inhaler has only 14 units remaining (Minimum reorder threshold: 25).',
      severity: 'WARNING',
      is_read: false
    },
    {
      alert_id: 'ALT-003',
      alert_type: 'EXPIRING_SOON',
      medicine_name: 'Ceftriaxone Sodium Injection',
      batch_number: 'CEFT-2026-09',
      message: 'Batch CEFT-2026-09 (18 vials) expires on 15 Sep 2026 (within 21 days). First-Expiry dispatch prioritized.',
      severity: 'WARNING',
      is_read: false
    },
    {
      alert_id: 'ALT-004',
      alert_type: 'EXPIRED',
      medicine_name: 'Doxycycline Hyclate',
      batch_number: 'DOX-2025-EXP',
      message: 'Batch DOX-2025-EXP has expired on 30 Jun 2026. Batch automatically locked from dispensing.',
      severity: 'CRITICAL',
      is_read: false
    }
  ]

  for (const a of alerts) {
    await prisma.pharmacyAlert.upsert({
      where: { alert_id: a.alert_id },
      update: a,
      create: a
    })
  }
  console.log(`✓ Seeded ${alerts.length} Pharmacy Alerts`)
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
