const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function normalizeMedicineIdentity(name, genericName, strength, dosageForm) {
  const normName = (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const normGeneric = (genericName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const normStrength = (strength || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/(\d+)\s*(mg|g|mcg|ml|iu|iu\/ml|%)/gi, '$1$2');
  const normForm = (dosageForm || 'tablet').trim().toLowerCase().replace(/\s+/g, ' ');

  return {
    normName,
    normGeneric,
    normStrength,
    normForm,
    normalizedKey: `${normName}|${normGeneric}|${normStrength}|${normForm}`
  };
}

const MEDICINES_30 = [
  {
    medicine_id: 'MED-001',
    barcode: '890100000001',
    name: 'Paracetamol 500mg',
    generic_name: 'Paracetamol / Acetaminophen',
    brand: 'Panadol Extra',
    strength: '500 mg',
    dosage_form: 'Tablet',
    category: 'Analgesics & Antipyretics',
    quantity: 350,
    min_threshold: 50,
    expiry_date: '2028-05-30',
    supplier: 'GSK East Africa & Horn Supply',
    purchase_price: 0.08,
    selling_price: 0.15,
    batch_number: 'BAT-2026-PARA01'
  },
  {
    medicine_id: 'MED-002',
    barcode: '890100000002',
    name: 'Ibuprofen 400mg',
    generic_name: 'Ibuprofen',
    brand: 'Brufen',
    strength: '400 mg',
    dosage_form: 'Tablet',
    category: 'Analgesics & Antipyretics',
    quantity: 250,
    min_threshold: 40,
    expiry_date: '2028-04-15',
    supplier: 'GSK East Africa & Horn Supply',
    purchase_price: 0.10,
    selling_price: 0.20,
    batch_number: 'BAT-2026-IBU01'
  },
  {
    medicine_id: 'MED-003',
    barcode: '890100000003',
    name: 'Diclofenac Sodium 50mg',
    generic_name: 'Diclofenac Sodium',
    brand: 'Voltaren',
    strength: '50 mg',
    dosage_form: 'Tablet',
    category: 'Analgesics & Antipyretics',
    quantity: 200,
    min_threshold: 30,
    expiry_date: '2028-01-20',
    supplier: 'Sanofi Aventis Pharmaceuticals',
    purchase_price: 0.15,
    selling_price: 0.30,
    batch_number: 'BAT-2026-DIC01'
  },
  {
    medicine_id: 'MED-004',
    barcode: '890100000004',
    name: 'Tramadol Hydrochloride 50mg',
    generic_name: 'Tramadol HCl',
    brand: 'Ultram',
    strength: '50 mg',
    dosage_form: 'Capsule',
    category: 'Analgesics & Antipyretics',
    quantity: 120,
    min_threshold: 20,
    expiry_date: '2027-12-31',
    supplier: 'MedPharma Ltd',
    purchase_price: 0.35,
    selling_price: 0.70,
    batch_number: 'BAT-2026-TRA01'
  },
  {
    medicine_id: 'MED-005',
    barcode: '890100000005',
    name: 'Amoxicillin + Clavulanic Acid 625mg',
    generic_name: 'Co-Amoxiclav',
    brand: 'Augmentin',
    strength: '625 mg',
    dosage_form: 'Tablet',
    category: 'Antibiotics',
    quantity: 180,
    min_threshold: 40,
    expiry_date: '2027-11-15',
    supplier: 'GSK East Africa & Horn Supply',
    purchase_price: 0.45,
    selling_price: 0.85,
    batch_number: 'BAT-2026-AMX01'
  },
  {
    medicine_id: 'MED-006',
    barcode: '890100000006',
    name: 'Ceftriaxone Sodium 1g Injection',
    generic_name: 'Ceftriaxone Sodium',
    brand: 'Rocephin',
    strength: '1 g',
    dosage_form: 'Vial (IV/IM)',
    category: 'Antibiotics',
    quantity: 80,
    min_threshold: 25,
    expiry_date: '2027-10-10',
    supplier: 'MedPharma Ltd',
    purchase_price: 3.50,
    selling_price: 6.50,
    batch_number: 'BAT-2026-CEF01'
  },
  {
    medicine_id: 'MED-007',
    barcode: '890100000007',
    name: 'Ciprofloxacin 500mg',
    generic_name: 'Ciprofloxacin HCl',
    brand: 'Cipro',
    strength: '500 mg',
    dosage_form: 'Tablet',
    category: 'Antibiotics',
    quantity: 150,
    min_threshold: 30,
    expiry_date: '2028-03-31',
    supplier: 'MedPharma Ltd',
    purchase_price: 0.25,
    selling_price: 0.50,
    batch_number: 'BAT-2026-CIP01'
  },
  {
    medicine_id: 'MED-008',
    barcode: '890100000008',
    name: 'Azithromycin 500mg',
    generic_name: 'Azithromycin',
    brand: 'Zithromax',
    strength: '500 mg',
    dosage_form: 'Tablet',
    category: 'Antibiotics',
    quantity: 100,
    min_threshold: 25,
    expiry_date: '2027-09-30',
    supplier: 'GSK East Africa & Horn Supply',
    purchase_price: 0.60,
    selling_price: 1.20,
    batch_number: 'BAT-2026-AZI01'
  },
  {
    medicine_id: 'MED-009',
    barcode: '890100000009',
    name: 'Metronidazole 400mg',
    generic_name: 'Metronidazole',
    brand: 'Flagyl',
    strength: '400 mg',
    dosage_form: 'Tablet',
    category: 'Antibiotics',
    quantity: 220,
    min_threshold: 40,
    expiry_date: '2028-06-30',
    supplier: 'Sanofi Aventis Pharmaceuticals',
    purchase_price: 0.10,
    selling_price: 0.22,
    batch_number: 'BAT-2026-MET01'
  },
  {
    medicine_id: 'MED-010',
    barcode: '890100000010',
    name: 'Doxycycline Hyclate 100mg',
    generic_name: 'Doxycycline',
    brand: 'Vibramycin',
    strength: '100 mg',
    dosage_form: 'Capsule',
    category: 'Antibiotics',
    quantity: 160,
    min_threshold: 30,
    expiry_date: '2028-02-28',
    supplier: 'MedPharma Ltd',
    purchase_price: 0.18,
    selling_price: 0.35,
    batch_number: 'BAT-2026-DOX01'
  },
  {
    medicine_id: 'MED-011',
    barcode: '890100000011',
    name: 'Amlodipine Besylate 5mg',
    generic_name: 'Amlodipine',
    brand: 'Norvasc',
    strength: '5 mg',
    dosage_form: 'Tablet',
    category: 'Cardiovascular',
    quantity: 200,
    min_threshold: 40,
    expiry_date: '2028-07-31',
    supplier: 'Sanofi Aventis Pharmaceuticals',
    purchase_price: 0.12,
    selling_price: 0.25,
    batch_number: 'BAT-2026-AML01'
  },
  {
    medicine_id: 'MED-012',
    barcode: '890100000012',
    name: 'Lisinopril 10mg',
    generic_name: 'Lisinopril',
    brand: 'Zestril',
    strength: '10 mg',
    dosage_form: 'Tablet',
    category: 'Cardiovascular',
    quantity: 180,
    min_threshold: 35,
    expiry_date: '2028-05-15',
    supplier: 'GSK East Africa & Horn Supply',
    purchase_price: 0.15,
    selling_price: 0.30,
    batch_number: 'BAT-2026-LIS01'
  },
  {
    medicine_id: 'MED-013',
    barcode: '890100000013',
    name: 'Losartan Potassium 50mg',
    generic_name: 'Losartan',
    brand: 'Cozaar',
    strength: '50 mg',
    dosage_form: 'Tablet',
    category: 'Cardiovascular',
    quantity: 190,
    min_threshold: 35,
    expiry_date: '2028-03-20',
    supplier: 'MedPharma Ltd',
    purchase_price: 0.20,
    selling_price: 0.40,
    batch_number: 'BAT-2026-LOS01'
  },
  {
    medicine_id: 'MED-014',
    barcode: '890100000014',
    name: 'Atorvastatin Calcium 20mg',
    generic_name: 'Atorvastatin',
    brand: 'Lipitor',
    strength: '20 mg',
    dosage_form: 'Tablet',
    category: 'Cardiovascular',
    quantity: 220,
    min_threshold: 45,
    expiry_date: '2027-12-15',
    supplier: 'Sanofi Aventis Pharmaceuticals',
    purchase_price: 0.30,
    selling_price: 0.60,
    batch_number: 'BAT-2026-ATO01'
  },
  {
    medicine_id: 'MED-015',
    barcode: '890100000015',
    name: 'Furosemide 40mg',
    generic_name: 'Furosemide',
    brand: 'Lasix',
    strength: '40 mg',
    dosage_form: 'Tablet',
    category: 'Cardiovascular',
    quantity: 150,
    min_threshold: 30,
    expiry_date: '2028-04-30',
    supplier: 'Sanofi Aventis Pharmaceuticals',
    purchase_price: 0.08,
    selling_price: 0.18,
    batch_number: 'BAT-2026-FUR01'
  },
  {
    medicine_id: 'MED-016',
    barcode: '890100000016',
    name: 'Omeprazole 20mg',
    generic_name: 'Omeprazole',
    brand: 'Prilosec',
    strength: '20 mg',
    dosage_form: 'Capsule',
    category: 'Gastrointestinal',
    quantity: 300,
    min_threshold: 60,
    expiry_date: '2028-08-31',
    supplier: 'GSK East Africa & Horn Supply',
    purchase_price: 0.12,
    selling_price: 0.25,
    batch_number: 'BAT-2026-OME01'
  },
  {
    medicine_id: 'MED-017',
    barcode: '890100000017',
    name: 'Pantoprazole Sodium 40mg Injection',
    generic_name: 'Pantoprazole Sodium',
    brand: 'Protonix IV',
    strength: '40 mg',
    dosage_form: 'Vial (IV/IM)',
    category: 'Gastrointestinal',
    quantity: 90,
    min_threshold: 20,
    expiry_date: '2027-10-31',
    supplier: 'MedPharma Ltd',
    purchase_price: 2.20,
    selling_price: 4.50,
    batch_number: 'BAT-2026-PAN01'
  },
  {
    medicine_id: 'MED-018',
    barcode: '890100000018',
    name: 'Metoclopramide HCl 10mg',
    generic_name: 'Metoclopramide',
    brand: 'Reglan',
    strength: '10 mg',
    dosage_form: 'Tablet',
    category: 'Gastrointestinal',
    quantity: 140,
    min_threshold: 30,
    expiry_date: '2028-01-15',
    supplier: 'Sanofi Aventis Pharmaceuticals',
    purchase_price: 0.06,
    selling_price: 0.15,
    batch_number: 'BAT-2026-MTC01'
  },
  {
    medicine_id: 'MED-019',
    barcode: '890100000019',
    name: 'Ondansetron HCl 4mg',
    generic_name: 'Ondansetron',
    brand: 'Zofran',
    strength: '4 mg',
    dosage_form: 'Tablet',
    category: 'Gastrointestinal',
    quantity: 110,
    min_threshold: 25,
    expiry_date: '2027-11-30',
    supplier: 'GSK East Africa & Horn Supply',
    purchase_price: 0.40,
    selling_price: 0.85,
    batch_number: 'BAT-2026-OND01'
  },
  {
    medicine_id: 'MED-020',
    barcode: '890100000020',
    name: 'Salbutamol HFA Inhaler 100mcg',
    generic_name: 'Salbutamol / Albuterol',
    brand: 'Ventolin Inhaler',
    strength: '100 mcg',
    dosage_form: 'Inhaler',
    category: 'Respiratory',
    quantity: 85,
    min_threshold: 20,
    expiry_date: '2027-12-31',
    supplier: 'GSK East Africa & Horn Supply',
    purchase_price: 4.20,
    selling_price: 7.50,
    batch_number: 'BAT-2026-SAL01'
  },
  {
    medicine_id: 'MED-021',
    barcode: '890100000021',
    name: 'Budesonide + Formoterol Inhaler',
    generic_name: 'Budesonide / Formoterol',
    brand: 'Symbicort',
    strength: '160/4.5 mcg',
    dosage_form: 'Inhaler',
    category: 'Respiratory',
    quantity: 60,
    min_threshold: 15,
    expiry_date: '2027-09-15',
    supplier: 'AstraZeneca Regional Depot',
    purchase_price: 18.00,
    selling_price: 28.00,
    batch_number: 'BAT-2026-BUD01'
  },
  {
    medicine_id: 'MED-022',
    barcode: '890100000022',
    name: 'Cetirizine Hydrochloride 10mg',
    generic_name: 'Cetirizine',
    brand: 'Zyrtec',
    strength: '10 mg',
    dosage_form: 'Tablet',
    category: 'Antihistamines & Allergy',
    quantity: 250,
    min_threshold: 40,
    expiry_date: '2028-06-15',
    supplier: 'GSK East Africa & Horn Supply',
    purchase_price: 0.08,
    selling_price: 0.18,
    batch_number: 'BAT-2026-CET01'
  },
  {
    medicine_id: 'MED-023',
    barcode: '890100000023',
    name: 'Metformin Hydrochloride 500mg',
    generic_name: 'Metformin',
    brand: 'Glucophage',
    strength: '500 mg',
    dosage_form: 'Tablet',
    category: 'Endocrinology & Diabetes',
    quantity: 400,
    min_threshold: 80,
    expiry_date: '2028-09-30',
    supplier: 'Sanofi Aventis Pharmaceuticals',
    purchase_price: 0.05,
    selling_price: 0.12,
    batch_number: 'BAT-2026-MET02'
  },
  {
    medicine_id: 'MED-024',
    barcode: '890100000024',
    name: 'Glibenclamide 5mg',
    generic_name: 'Glibenclamide',
    brand: 'Daonil',
    strength: '5 mg',
    dosage_form: 'Tablet',
    category: 'Endocrinology & Diabetes',
    quantity: 150,
    min_threshold: 30,
    expiry_date: '2028-03-31',
    supplier: 'Sanofi Aventis Pharmaceuticals',
    purchase_price: 0.06,
    selling_price: 0.15,
    batch_number: 'BAT-2026-GLI01'
  },
  {
    medicine_id: 'MED-025',
    barcode: '890100000025',
    name: 'Human Insulin Regular 100 IU/ml',
    generic_name: 'Soluble Insulin (rDNA)',
    brand: 'Actrapid',
    strength: '100 IU/ml',
    dosage_form: 'Vial (IV/IM)',
    category: 'Endocrinology & Diabetes',
    quantity: 50,
    min_threshold: 15,
    expiry_date: '2027-08-31',
    supplier: 'Sanofi Aventis Pharmaceuticals',
    purchase_price: 7.50,
    selling_price: 12.00,
    batch_number: 'BAT-2026-INS01'
  },
  {
    medicine_id: 'MED-026',
    barcode: '890100000026',
    name: 'Insulin Glargine Solostar',
    generic_name: 'Insulin Glargine (rDNA origin)',
    brand: 'Lantus SoloStar',
    strength: '100 IU/ml (3ml)',
    dosage_form: 'Prefilled Pen',
    category: 'Endocrinology & Diabetes',
    quantity: 40,
    min_threshold: 10,
    expiry_date: '2027-07-31',
    supplier: 'Sanofi Aventis Pharmaceuticals',
    purchase_price: 12.50,
    selling_price: 19.00,
    batch_number: 'BAT-2026-LAN01'
  },
  {
    medicine_id: 'MED-027',
    barcode: '890100000027',
    name: 'Normal Saline 0.9% 500ml',
    generic_name: 'Sodium Chloride 0.9%',
    brand: 'Baxter',
    strength: '0.9% w/v',
    dosage_form: 'IV Infusion Bottle',
    category: 'IV Fluids & Electrolytes',
    quantity: 200,
    min_threshold: 50,
    expiry_date: '2028-12-31',
    supplier: 'MedPharma Ltd',
    purchase_price: 1.10,
    selling_price: 2.80,
    batch_number: 'BAT-2026-SAL02'
  },
  {
    medicine_id: 'MED-028',
    barcode: '890100000028',
    name: 'Dextrose 5% Water 500ml',
    generic_name: 'Dextrose Monohydrate 5%',
    brand: 'Baxter D5W',
    strength: '5% w/v',
    dosage_form: 'IV Infusion Bottle',
    category: 'IV Fluids & Electrolytes',
    quantity: 150,
    min_threshold: 40,
    expiry_date: '2028-11-30',
    supplier: 'MedPharma Ltd',
    purchase_price: 1.25,
    selling_price: 3.00,
    batch_number: 'BAT-2026-DEX01'
  },
  {
    medicine_id: 'MED-029',
    barcode: '890100000029',
    name: 'Hydrocortisone Sodium 100mg',
    generic_name: 'Hydrocortisone Sodium Succinate',
    brand: 'Solu-Cortef',
    strength: '100 mg',
    dosage_form: 'Vial (IV/IM)',
    category: 'Emergency & Critical Care',
    quantity: 75,
    min_threshold: 20,
    expiry_date: '2027-10-15',
    supplier: 'MedPharma Ltd',
    purchase_price: 2.80,
    selling_price: 5.50,
    batch_number: 'BAT-2026-HYD01'
  },
  {
    medicine_id: 'MED-030',
    barcode: '890100000030',
    name: 'Epinephrine / Adrenaline 1mg/ml',
    generic_name: 'Epinephrine (as Bitartrate)',
    brand: 'Adrenalin',
    strength: '1 mg/ml',
    dosage_form: 'Ampoule',
    category: 'Emergency & Critical Care',
    quantity: 60,
    min_threshold: 20,
    expiry_date: '2027-06-30',
    supplier: 'Sanofi Aventis Pharmaceuticals',
    purchase_price: 1.50,
    selling_price: 3.50,
    batch_number: 'BAT-2026-EPI01'
  }
];

async function main() {
  console.log('========================================================================');
  console.log('RESETTING DATABASE PATIENTS & REGISTERING 30 ESSENTIAL MEDICINES');
  console.log('========================================================================\n');

  // Disable FK checks
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0;');

  const tablesToTruncate = [
    'patients',
    'vital_signs',
    'appointments',
    'queue_visits',
    'prescriptions',
    'prescription_items',
    'lab_requests',
    'radiology_requests',
    'medical_notes',
    'payments',
    'payment_allocations',
    'invoices',
    'invoice_items',
    'finance_transactions',
    'admissions',
    'bed_transfers',
    'nursing_assessments',
    'nursing_notes',
    'medication_administrations',
    'iv_monitorings',
    'fluid_balances',
    'nursing_tasks',
    'nursing_handovers',
    'wound_cares',
    'patient_educations',
    'nursing_discharges',
    'incident_reports',
    'labor_partographs',
    'postnatal_checks',
    'newborn_deliveries',
    'dispensing_records',
    'pharmacy_alerts',
    'inventory_transactions',
    'pharmacy_stock_requests',
    'inventory_stock_in',
    'inventory_stock_out',
    'inventory_stock_adjustments',
    'inventory_purchase_order_items',
    'inventory_purchase_orders',
    'supplier_payments',
    'chat_messages',
    'call_logs',
    'notifications',
    'audit_logs',
    'medicines',
    'medicine_batches',
    'inventory_items'
  ];

  for (const table of tablesToTruncate) {
    try {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${table}\`;`);
      console.log(`✓ Truncated table: \`${table}\``);
    } catch (err) {
      console.warn(`! Warning on \`${table}\`:`, err.message);
    }
  }

  // Reset beds
  await prisma.$executeRawUnsafe(`
    UPDATE ward_beds SET 
      status = 'AVAILABLE',
      patient_id = NULL,
      patient_name = NULL,
      admission_id = NULL,
      admission_date = NULL,
      doctor_name = NULL;
  `);
  console.log('✓ Reset all hospital ward beds to AVAILABLE');

  // Re-enable FK checks
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1;');

  // Ensure standard suppliers exist
  const standardSuppliers = [
    { supplier_id: 'SUP-001', name: 'GSK East Africa & Horn Supply', contact_person: 'David Kimani', phone: '+252 61 700 1122', email: 'orders@gsk-horn.com', address: 'Industrial Area, Mogadishu' },
    { supplier_id: 'SUP-002', name: 'Sanofi Aventis Pharmaceuticals', contact_person: 'Fatima El-Sayed', phone: '+252 61 700 3344', email: 'supply@sanofi-me.com', address: 'Airport Road, Mogadishu' },
    { supplier_id: 'SUP-003', name: 'MedPharma Ltd', contact_person: 'Ahmed Nur', phone: '+252 61 555 1234', email: 'orders@medpharma.so', address: 'Mogadishu Port Road, Mogadishu' },
    { supplier_id: 'SUP-004', name: 'AstraZeneca Regional Depot', contact_person: 'Sarah Johnson', phone: '+252 61 888 4422', email: 'depot@astrazeneca-horn.com', address: 'Wadajir, Mogadishu' }
  ];

  for (const s of standardSuppliers) {
    await prisma.supplier.upsert({
      where: { supplier_id: s.supplier_id },
      update: { name: s.name, contact_person: s.contact_person, phone: s.phone, email: s.email, address: s.address, status: 'Active' },
      create: { supplier_id: s.supplier_id, name: s.name, contact_person: s.contact_person, phone: s.phone, email: s.email, address: s.address, status: 'Active' }
    });
  }

  // Ensure inventory category exists
  let medCat = await prisma.inventoryCategory.findFirst({ where: { name: 'Medicines' } });
  if (!medCat) {
    medCat = await prisma.inventoryCategory.create({
      data: { name: 'Medicines', description: 'All pharmaceutical drugs, antibiotics, IV infusions', color: '#0091EA' }
    });
  }

  console.log(`\nRegistering exactly ${MEDICINES_30.length} essential medicines...`);

  for (let i = 0; i < MEDICINES_30.length; i++) {
    const med = MEDICINES_30[i];
    const { normalizedKey } = normalizeMedicineIdentity(med.name, med.generic_name, med.strength, med.dosage_form);

    // 1. Create in Pharmacy medicines table
    const createdMedicine = await prisma.medicine.create({
      data: {
        medicine_id: med.medicine_id,
        normalized_key: normalizedKey,
        barcode: med.barcode,
        name: med.name,
        generic_name: med.generic_name,
        brand: med.brand,
        strength: med.strength,
        dosage_form: med.dosage_form,
        category: med.category,
        batch_no: med.batch_number,
        quantity: med.quantity,
        min_threshold: med.min_threshold,
        expiry_date: med.expiry_date,
        supplier: med.supplier,
        purchase_price: med.purchase_price,
        selling_price: med.selling_price,
        status: 'In Stock'
      }
    });

    // 2. Create in Pharmacy medicine_batches table
    await prisma.medicineBatch.create({
      data: {
        batch_id: `BAT-${med.medicine_id.replace('MED-', '')}`,
        medicine_id: createdMedicine.id,
        medicine_name: med.name,
        batch_number: med.batch_number,
        quantity: med.quantity,
        initial_quantity: med.quantity,
        expiry_date: med.expiry_date,
        supplier: med.supplier,
        purchase_price: med.purchase_price,
        selling_price: med.selling_price,
        received_date: '2026-09-01',
        status: 'Active',
        notes: 'Initial pharmacy stock intake'
      }
    });

    // 3. Create synced item in inventory_items
    await prisma.inventoryItem.create({
      data: {
        item_code: med.medicine_id,
        name: med.name,
        generic_name: med.generic_name,
        brand: med.brand,
        category_id: medCat.id,
        category_name: 'Medicines',
        item_type: 'Medicine',
        description: `${med.brand || med.name} (${med.generic_name}) - ${med.strength} ${med.dosage_form}`,
        unit: med.dosage_form === 'Inhaler' ? 'Units' : med.dosage_form.includes('Vial') ? 'Vials' : med.dosage_form.includes('Bottle') ? 'Bottles' : 'Boxes',
        quantity: med.quantity,
        min_stock: med.min_threshold,
        reorder_level: med.min_threshold + 10,
        purchase_price: med.purchase_price,
        selling_price: med.selling_price,
        supplier_name: med.supplier,
        batch_number: med.batch_number,
        expiry_date: med.expiry_date,
        location: 'Pharmacy Dispensary Shelf A',
        status: 'In Stock'
      }
    });

    console.log(`[${i + 1}/30] Registered: ${med.medicine_id} - ${med.name} (${med.category})`);
  }

  console.log('\n========================================================================');
  console.log('✅ DATABASE RESET COMPLETE: 0 PATIENTS, 30 MEDICINES REGISTERED');
  console.log('========================================================================\n');
}

main()
  .catch((e) => {
    console.error('Execution error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
