import { PrismaClient, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10)
  return bcrypt.hash(password, salt)
}

async function main() {
  console.log('Seeding initial HMS data into MySQL database...')

  // 1. Seed Users
  const adminEmail = 'admin@hms.com'
  const adminExists = await prisma.user.findUnique({ where: { email: adminEmail } })
  if (!adminExists) {
    console.log(`Seeding initial Admin user: ${adminEmail}`)
    await prisma.user.create({
      data: {
        email: adminEmail,
        hashed_password: await hashPassword('adminpassword'),
        full_name: 'System Administrator',
        role: UserRole.ADMIN,
        is_superuser: true,
        is_active: true,
        department: 'Administration',
        phone: '+252 61 555 0100',
        status: 'Active'
      }
    })
  }

  const receptionEmail = 'reception@hms.com'
  const receptionExists = await prisma.user.findUnique({ where: { email: receptionEmail } })
  if (!receptionExists) {
    console.log(`Seeding initial Receptionist user: ${receptionEmail}`)
    await prisma.user.create({
      data: {
        email: receptionEmail,
        hashed_password: await hashPassword('receptionpassword'),
        full_name: 'Sarah Johnson',
        role: UserRole.RECEPTIONIST,
        department: 'Front Desk',
        phone: '+252 61 555 0200',
        status: 'Active',
        is_active: true,
        is_superuser: false
      }
    })
  }

  const doctorEmail = 'doctor@hms.com'
  const doctorExists = await prisma.user.findUnique({ where: { email: doctorEmail } })
  if (!doctorExists) {
    console.log(`Seeding initial Doctor user: ${doctorEmail}`)
    await prisma.user.create({
      data: {
        email: doctorEmail,
        hashed_password: await hashPassword('doctorpassword'),
        full_name: 'Dr. Ahmed Ali',
        role: UserRole.DOCTOR,
        department: 'Cardiology',
        phone: '+252 61 555 0300',
        status: 'Active',
        is_active: true,
        is_superuser: false
      }
    })
  }

  const labEmail = 'lab@hms.com'
  const labExists = await prisma.user.findUnique({ where: { email: labEmail } })
  if (!labExists) {
    console.log(`Seeding initial Lab Technician user: ${labEmail}`)
    await prisma.user.create({
      data: {
        email: labEmail,
        hashed_password: await hashPassword('labpassword'),
        full_name: 'Liban Ali',
        role: UserRole.LAB_TECHNICIAN,
        department: 'Laboratory',
        phone: '+252 61 555 0400',
        status: 'Active',
        is_active: true,
        is_superuser: false
      }
    })
  }

  const pharmacyEmail = 'pharmacy@hms.com'
  const pharmacyExists = await prisma.user.findUnique({ where: { email: pharmacyEmail } })
  if (!pharmacyExists) {
    console.log(`Seeding initial Pharmacist user: ${pharmacyEmail}`)
    await prisma.user.create({
      data: {
        email: pharmacyEmail,
        hashed_password: await hashPassword('pharmacypassword'),
        full_name: 'Fatima Warsame',
        role: UserRole.PHARMACIST,
        department: 'Pharmacy',
        phone: '+252 61 555 0500',
        status: 'Active',
        is_active: true,
        is_superuser: false
      }
    })
  }

  const xrayEmail = 'xray@hms.com'
  const xrayExists = await prisma.user.findUnique({ where: { email: xrayEmail } })
  if (!xrayExists) {
    console.log(`Seeding initial Radiologist user: ${xrayEmail}`)
    await prisma.user.create({
      data: {
        email: xrayEmail,
        hashed_password: await hashPassword('xraypassword'),
        full_name: 'Dr. Jama Hassan',
        role: UserRole.RADIOLOGIST,
        department: 'Radiology & X-Ray',
        phone: '+252 61 555 0600',
        status: 'Active',
        is_active: true,
        is_superuser: false
      }
    })
  }

  const nurseEmail = 'nurse@hms.com'
  const nurseExists = await prisma.user.findUnique({ where: { email: nurseEmail } })
  if (!nurseExists) {
    console.log(`Seeding initial Nurse user: ${nurseEmail}`)
    await prisma.user.create({
      data: {
        email: nurseEmail,
        hashed_password: await hashPassword('nursepassword'),
        full_name: 'Ayan Mohamud (RN)',
        role: UserRole.NURSE,
        department: 'Inpatient & Triage Ward',
        phone: '+252 61 555 0700',
        status: 'Active',
        is_active: true,
        is_superuser: false
      }
    })
  }

  // 2. Patients & Clinical Data: kept clean for fresh hospital start
  console.log('Skipping dummy patients & clinical records for clean hospital start.')

  // 10. Seed Wards, Rooms & Beds
  const wardCount = await prisma.ward.count()
  if (wardCount === 0) {
    console.log('Seeding initial Wards, Rooms & Beds...')
    const wardConfigs = [
      {
        name: 'Medical Ward',
        code: 'MED-W',
        department: 'Internal Medicine',
        description: 'General inpatient care for acute and chronic internal medical conditions.',
        prefix: 'M',
        rooms: [
          { roomNo: 'Room 101', roomName: 'Cardio & Respiratory Care', type: 'General Medical', beds: 4 },
          { roomNo: 'Room 102', roomName: 'Gastroenterology & Renal', type: 'General Medical', beds: 4 },
          { roomNo: 'Room 103', roomName: 'Stepdown Observation', type: 'Semi-Private', beds: 2 }
        ]
      },
      {
        name: 'Surgical Ward',
        code: 'SURG-W',
        department: 'General Surgery',
        description: 'Post-operative monitoring, wound recovery, and surgical inpatient management.',
        prefix: 'S',
        rooms: [
          { roomNo: 'Room 201', roomName: 'Post-Op Recovery Room', type: 'Post-Surgery', beds: 4 },
          { roomNo: 'Room 202', roomName: 'Surgical Step-Down', type: 'Post-Surgery', beds: 3 },
          { roomNo: 'Room 203', roomName: 'Orthopedic Recovery', type: 'Specialized', beds: 3 }
        ]
      },
      {
        name: 'Intensive Care Unit (ICU)',
        code: 'ICU-W',
        department: 'Critical Care',
        description: 'Advanced 24/7 hemodynamic monitoring, mechanical ventilation, and critical care.',
        prefix: 'ICU',
        rooms: [
          { roomNo: 'ICU-Bay 1', roomName: 'Critical Cardiac & Neuro', type: 'ICU', beds: 2 },
          { roomNo: 'ICU-Bay 2', roomName: 'Trauma & Sepsis Pod', type: 'ICU', beds: 2 }
        ]
      },
      {
        name: 'Pediatric Ward',
        code: 'PED-W',
        department: 'Pediatrics',
        description: 'Child-friendly inpatient facilities with dedicated guardian rooming.',
        prefix: 'PED',
        rooms: [
          { roomNo: 'Room 301', roomName: 'Pediatric General Care', type: 'Pediatric', beds: 4 },
          { roomNo: 'Room 302', roomName: 'Infant Observation Unit', type: 'Pediatric', beds: 3 }
        ]
      },
      {
        name: 'Maternity Ward',
        code: 'MAT-W',
        department: 'Obstetrics & Gynecology',
        description: 'Antepartum monitoring, post-natal recovery, and mother-baby bonding rooms.',
        prefix: 'MAT',
        rooms: [
          { roomNo: 'Room 401', roomName: 'Postnatal Rooming-In', type: 'Maternity', beds: 4 },
          { roomNo: 'Room 402', roomName: 'High-Risk Antepartum', type: 'Maternity', beds: 3 }
        ]
      },
      {
        name: 'Emergency Ward',
        code: 'ER-W',
        department: 'Emergency & Trauma',
        description: 'Rapid admission and stabilization unit for high-acuity emergency arrivals.',
        prefix: 'ER',
        rooms: [
          { roomNo: 'ER-Hold 1', roomName: 'Trauma Holding Unit', type: 'Emergency', beds: 3 },
          { roomNo: 'ER-Hold 2', roomName: 'Observation Bay', type: 'Emergency', beds: 3 }
        ]
      }
    ]

    for (const w of wardConfigs) {
      const createdWard = await prisma.ward.create({
        data: {
          ward_code: w.code,
          ward_name: w.name,
          description: w.description,
          department: w.department,
          status: 'ACTIVE'
        }
      })

      let bedCounter = 1
      for (const r of w.rooms) {
        const createdRoom = await prisma.room.create({
          data: {
            room_no: r.roomNo,
            room_name: r.roomName,
            room_type: r.type,
            ward_id: createdWard.id,
            ward_name: w.name,
            status: 'AVAILABLE'
          }
        })

        for (let b = 1; b <= r.beds; b++) {
          const bedNo = `${w.prefix}-${bedCounter < 10 ? '00' + bedCounter : '0' + bedCounter}`
          const isOccupied = w.name === 'Medical Ward' && bedNo === 'M-002'
          const isMaint = w.name === 'Medical Ward' && bedNo === 'M-004'

          await prisma.wardBed.upsert({
            where: { ward_name_bed_no: { ward_name: w.name, bed_no: bedNo } },
            update: {
              ward_name: w.name,
              room_id: createdRoom.id,
              room_no: r.roomNo,
              bed_type: r.type,
              status: 'AVAILABLE',
              patient_id: null,
              patient_name: null,
              admission_id: null,
              admission_date: null,
              doctor_name: null
            },
            create: {
              bed_no: bedNo,
              ward_name: w.name,
              room_id: createdRoom.id,
              room_no: r.roomNo,
              bed_type: r.type,
              status: 'AVAILABLE',
              patient_id: null,
              patient_name: null,
              admission_id: null,
              admission_date: null,
              doctor_name: null
            }
          })
          bedCounter++
        }
      }
    }
  }

  // 11. Inpatient Admissions: skipped for clean start
  console.log('Skipping dummy inpatient admissions for clean hospital start.')

  // 12. Seed Inventory Categories
  const categoryCount = await prisma.inventoryCategory.count()
  if (categoryCount === 0) {
    console.log('Seeding initial Inventory Categories...')
    await prisma.inventoryCategory.createMany({
      data: [
        { name: 'Medicines', description: 'All pharmaceutical drugs, antibiotics, IV infusions', color: '#0091EA' },
        { name: 'Surgical Supplies', description: 'Surgical sutures, blades, drapes, and tools', color: '#7C3AED' },
        { name: 'Laboratory Supplies', description: 'Analyzer reagents, collection tubes, slides', color: '#059669' },
        { name: 'Medical Equipment', description: 'Diagnostic, patient monitors, infusion pumps', color: '#D97706' },
        { name: 'PPE', description: 'Masks, gloves, isolation gowns, face shields', color: '#DC2626' },
        { name: 'Cleaning Supplies', description: 'Hospital grade sanitizers, biocides, detergents', color: '#4B5563' }
      ]
    })
  }

  // 13. Seed Inventory Suppliers
  const supplierCount = await prisma.inventorySupplier.count()
  if (supplierCount === 0) {
    console.log('Seeding initial Inventory Suppliers...')
    await prisma.inventorySupplier.createMany({
      data: [
        { name: 'MedPharma Ltd', company: 'MedPharma East Africa Co.', phone: '+252 61 555 1234', email: 'orders@medpharma.so', address: 'Mogadishu Port Road, Mogadishu', contact_person: 'Ahmed Nur', status: 'Active', notes: 'Primary pharmaceutical supplier with cold chain logistics' },
        { name: 'Apex Medical Corp', company: 'Apex Healthcare Distribution', phone: '+252 61 888 5678', email: 'sales@apexmedical.so', address: 'KM4 Junction, Wadajir, Mogadishu', contact_person: 'Fatima Hassan', status: 'Active', notes: 'Distributor of surgical supplies, PPE and sterile sutures' },
        { name: 'BioLab Diagnostic', company: 'BioLab Equipment & Reagents', phone: '+252 61 222 9012', email: 'contact@biolab.so', address: 'Hodan District, Mogadishu', contact_person: 'Dr. Khalid Omar', status: 'Active', notes: 'Sysmex and Roche authorized reagent importer' },
        { name: 'SomaTech Med Supply', company: 'SomaTech Biomedicals', phone: '+252 61 777 3456', email: 'info@somatechmed.so', address: 'Airport Road, Mogadishu', contact_person: 'Maryan Ali', status: 'Active', notes: 'ICU monitors, syringe drivers, hospital hardware' }
      ]
    })
  }

  // 14. Seed Inventory Items
  const itemCount = await prisma.inventoryItem.count()
  if (itemCount === 0) {
    console.log('Seeding initial Inventory Items...')
    await prisma.inventoryItem.createMany({
      data: [
        { item_code: 'MED-001', name: 'Amoxicillin + Clavulanic Acid 625mg', generic_name: 'Co-Amoxiclav', brand: 'Augmentin', category_name: 'Medicines', item_type: 'Medicine', description: 'Broad-spectrum antibiotic', unit: 'Boxes', quantity: 120, min_stock: 30, reorder_level: 40, purchase_price: 14.50, selling_price: 22.00, supplier_name: 'MedPharma Ltd', batch_number: 'AUG2026-01', expiry_date: '2027-11-15', location: 'Shelf A-12', status: 'In Stock' },
        { item_code: 'MED-002', name: 'Paracetamol IV Infusion 1000mg/100ml', generic_name: 'Acetaminophen', brand: 'Perfalgan', category_name: 'Medicines', item_type: 'Medicine', description: 'Analgesic and antipyretic IV', unit: 'Bottles', quantity: 85, min_stock: 25, reorder_level: 35, purchase_price: 3.20, selling_price: 6.50, supplier_name: 'MedPharma Ltd', batch_number: 'PCT2026-05', expiry_date: '2027-08-01', location: 'Shelf A-03', status: 'In Stock' },
        { item_code: 'MED-003', name: 'Ceftriaxone 1g Injection Vial', generic_name: 'Ceftriaxone Sodium', brand: 'Rocephin', category_name: 'Medicines', item_type: 'Medicine', description: 'Third-gen cephalosporin', unit: 'Vials', quantity: 8, min_stock: 20, reorder_level: 25, purchase_price: 4.80, selling_price: 9.00, supplier_name: 'MedPharma Ltd', batch_number: 'CFT2026-09', expiry_date: '2026-10-15', location: 'Shelf A-08', status: 'Low Stock' },
        { item_code: 'MED-004', name: 'Normal Saline 0.9% 500ml IV', generic_name: 'Sodium Chloride 0.9%', brand: 'Baxter', category_name: 'Medicines', item_type: 'Medicine', description: 'Isotonic IV fluid', unit: 'Bottles', quantity: 250, min_stock: 50, reorder_level: 80, purchase_price: 1.10, selling_price: 3.00, supplier_name: 'Apex Medical Corp', batch_number: 'NS2026-11', expiry_date: '2028-02-01', location: 'Storage Bay 1', status: 'In Stock' },
        { item_code: 'SUR-001', name: 'Sterile Surgical Latex Gloves (Size 7.5)', generic_name: 'Latex Surgical Gloves', brand: 'Ansell Gammex', category_name: 'Surgical Supplies', item_type: 'Surgical Supply', description: 'Powder-free surgical gloves', unit: 'Boxes', quantity: 45, min_stock: 15, reorder_level: 20, purchase_price: 22.00, selling_price: 32.00, supplier_name: 'Apex Medical Corp', batch_number: 'GLV2026-03', expiry_date: '2028-05-10', location: 'Depot Row 3', status: 'In Stock' },
        { item_code: 'SUR-002', name: 'Vicryl 2-0 Absorbable Suture (36s)', generic_name: 'Polyglactin 910', brand: 'Ethicon', category_name: 'Surgical Supplies', item_type: 'Surgical Supply', description: 'Braided synthetic absorbable suture', unit: 'Boxes', quantity: 18, min_stock: 8, reorder_level: 12, purchase_price: 65.00, selling_price: 95.00, supplier_name: 'Apex Medical Corp', batch_number: 'VIC2026-77', expiry_date: '2028-08-15', location: 'Depot Row 4', status: 'In Stock' },
        { item_code: 'LAB-001', name: 'Hematology CBC Reagent Pack', generic_name: 'Sysmex CBC Diluent', brand: 'Sysmex', category_name: 'Laboratory Supplies', item_type: 'Lab Supply', description: 'Three-part hematology reagent', unit: 'Kits', quantity: 6, min_stock: 2, reorder_level: 4, purchase_price: 240.00, selling_price: 350.00, supplier_name: 'BioLab Diagnostic', batch_number: 'SYS2026-08', expiry_date: '2027-04-20', location: 'Lab Depot L-1', status: 'In Stock' },
        { item_code: 'EQP-001', name: 'Multi-Parameter Patient Monitor 12"', generic_name: 'Patient Vital Monitor', brand: 'Mindray ePM 12M', category_name: 'Medical Equipment', item_type: 'Equipment', description: 'ECG, SpO2, NIBP, Temp monitoring', unit: 'Units', quantity: 12, min_stock: 3, reorder_level: 5, purchase_price: 1850.00, selling_price: 2400.00, supplier_name: 'SomaTech Med Supply', batch_number: 'MND2026-001', expiry_date: null, location: 'Equipment Depot E-01', status: 'In Stock' },
        { item_code: 'PPE-001', name: 'N95 Particulate Respirator 3M (20s)', generic_name: 'N95 Surgical Mask', brand: '3M 1860', category_name: 'PPE', item_type: 'PPE', description: 'NIOSH certified healthcare respirator', unit: 'Boxes', quantity: 50, min_stock: 15, reorder_level: 25, purchase_price: 24.00, selling_price: 36.00, supplier_name: 'Apex Medical Corp', batch_number: '3M2026-90', expiry_date: '2029-01-01', location: 'PPE Section', status: 'In Stock' }
      ]
    })
  }

  // 15. Seed Purchase Orders with Credit / Debt
  const poCount = await prisma.inventoryPurchaseOrder.count()
  if (poCount === 0) {
    console.log('Seeding initial Purchase Orders & Supplier Credit...')
    const po1 = await prisma.inventoryPurchaseOrder.create({
      data: {
        po_number: 'PO-2026-101',
        invoice_no: 'INV-MED-8841',
        supplier_name: 'MedPharma Ltd',
        order_date: '2026-08-15',
        expected_delivery: '2026-08-25',
        received_date: '2026-08-24',
        total_amount: 1850.00,
        amount_paid: 1850.00,
        debt_balance: 0.00,
        payment_method: 'Bank Wire',
        payment_status: 'PAID',
        status: 'Received',
        created_by: 'Dr. Jama (Admin)',
        notes: 'Full shipment delivered and inspected.',
        items: {
          create: [
            { item_name: 'Amoxicillin + Clavulanic Acid 625mg', category: 'Medicines', quantity_ordered: 100, quantity_received: 100, quantity: 100, unit: 'Boxes', unit_price: 14.50, selling_price: 22.00, total: 1450.00, batch_number: 'AUG2026-01', expiry_date: '2027-11-15', status: 'Received' },
            { item_name: 'Paracetamol IV Infusion 1000mg', category: 'Medicines', quantity_ordered: 125, quantity_received: 125, quantity: 125, unit: 'Bottles', unit_price: 3.20, selling_price: 6.50, total: 400.00, batch_number: 'PCT2026-05', expiry_date: '2027-08-01', status: 'Received' }
          ]
        }
      }
    })

    const po2 = await prisma.inventoryPurchaseOrder.create({
      data: {
        po_number: 'PO-2026-102',
        invoice_no: 'INV-APEX-9912',
        supplier_name: 'Apex Medical Corp',
        order_date: '2026-08-28',
        expected_delivery: '2026-09-10',
        total_amount: 3450.00,
        amount_paid: 1000.00,
        debt_balance: 2450.00,
        payment_method: 'Credit',
        payment_status: 'PARTIALLY PAID',
        due_date: '2026-09-30',
        status: 'Ordered',
        created_by: 'Admin Jama / Procurement',
        notes: 'Purchased on 30-day supplier credit terms. $1,000 paid as advance.',
        items: {
          create: [
            { item_name: 'Sterile Surgical Latex Gloves', category: 'Surgical Supplies', quantity_ordered: 100, quantity_received: 0, quantity: 100, unit: 'Boxes', unit_price: 22.00, total: 2200.00, status: 'Pending' },
            { item_name: 'Vicryl 2-0 Sutures', category: 'Surgical Supplies', quantity_ordered: 15, quantity_received: 0, quantity: 15, unit: 'Boxes', unit_price: 65.00, total: 975.00, status: 'Pending' },
            { item_name: 'Disposable Scalpels #11', category: 'Surgical Supplies', quantity_ordered: 15, quantity_received: 0, quantity: 15, unit: 'Boxes', unit_price: 18.50, total: 275.00, status: 'Pending' }
          ]
        }
      }
    })

    // Seed initial supplier payment
    await prisma.supplierPayment.create({
      data: {
        payment_no: 'SPAY-2026-001',
        po_id: po2.id,
        supplier_name: 'Apex Medical Corp',
        amount: 1000.00,
        payment_method: 'Bank Transfer',
        payment_date: '2026-08-28',
        reference_no: 'WIRE-99214',
        paid_by: 'Finance Officer',
        notes: 'Advance deposit on PO-2026-102'
      }
    })
  }

  // 16. Seed Pharmacy Stock Requests
  const reqCount = await prisma.pharmacyStockRequest.count()
  if (reqCount === 0) {
    console.log('Seeding initial Pharmacy Stock Requests...')
    await prisma.pharmacyStockRequest.createMany({
      data: [
        { request_no: 'REQ-PHARM-101', item_name: 'Amoxicillin + Clavulanic Acid 625mg', category: 'Medicine', quantity_requested: 20, quantity_approved: 20, unit: 'Boxes', urgency: 'High', status: 'PENDING', requested_by: 'Fatima Warsame (Chief Pharmacist)', reason: 'High outpatient prescription volume demand', notes: 'Pharmacy stock at 5 boxes' },
        { request_no: 'REQ-PHARM-102', item_name: 'Ceftriaxone 1g Injection Vial', category: 'Medicine', quantity_requested: 15, quantity_approved: 10, unit: 'Vials', urgency: 'Urgent', status: 'APPROVED', requested_by: 'Fatima Warsame', approved_by: 'Dr. Jama (Admin)', reason: 'Emergency & Inpatient Ward IV antibiotic surge', notes: 'Approved for 10 vials' }
      ]
    })
  }

  // 17. Seed Essential Pharmacy Formulary & FEFO Batches (prevents empty Pharmacy on fresh deploys)
  const medCount = await prisma.medicine.count()
  if (medCount === 0) {
    console.log('Seeding essential Pharmacy formulary medicines & batches...')
    const formulary = [
      { code: 'MED-1001', name: 'Amoxicillin', generic: 'Amoxicillin Trihydrate', brand: 'Amoxil', strength: '500mg', form: 'Capsule', cat: 'Antibiotics', qty: 200, min: 30, buy: 0.15, sell: 0.50, exp: '2028-06-30', batch: 'BAT-AMX-2026', sup: 'Somali Pharma Distributors' },
      { code: 'MED-1002', name: 'Paracetamol', generic: 'Acetaminophen', brand: 'Panadol', strength: '500mg', form: 'Tablet', cat: 'Analgesics', qty: 400, min: 50, buy: 0.05, sell: 0.25, exp: '2028-09-30', batch: 'BAT-PCM-2026', sup: 'Somali Pharma Distributors' },
      { code: 'MED-1003', name: 'Azithromycin', generic: 'Azithromycin Dihydrate', brand: 'Zithromax', strength: '500mg', form: 'Tablet', cat: 'Antibiotics', qty: 150, min: 25, buy: 0.40, sell: 1.20, exp: '2028-08-31', batch: 'BAT-AZM-2026', sup: 'Horn Medical Supplies' },
      { code: 'MED-1004', name: 'Omeprazole', generic: 'Omeprazole Magnesium', brand: 'Losec', strength: '20mg', form: 'Capsule', cat: 'Gastrointestinal', qty: 200, min: 30, buy: 0.12, sell: 0.45, exp: '2028-10-31', batch: 'BAT-OMP-2026', sup: 'Horn Medical Supplies' },
      { code: 'MED-1005', name: 'Ibuprofen', generic: 'Ibuprofen', brand: 'Brufen', strength: '400mg', form: 'Tablet', cat: 'Analgesics', qty: 250, min: 40, buy: 0.08, sell: 0.30, exp: '2028-07-31', batch: 'BAT-IBU-2026', sup: 'Somali Pharma Distributors' },
      { code: 'MED-1006', name: 'Ciprofloxacin', generic: 'Ciprofloxacin HCl', brand: 'Cipro', strength: '500mg', form: 'Tablet', cat: 'Antibiotics', qty: 160, min: 25, buy: 0.25, sell: 0.75, exp: '2028-05-31', batch: 'BAT-CIP-2026', sup: 'East Africa MedTech' },
      { code: 'MED-1007', name: 'Salbutamol', generic: 'Salbutamol Sulfate', brand: 'Ventolin', strength: '100mcg', form: 'Inhaler', cat: 'Respiratory', qty: 60, min: 15, buy: 2.50, sell: 6.00, exp: '2028-11-30', batch: 'BAT-SLB-2026', sup: 'East Africa MedTech' },
      { code: 'MED-1008', name: 'Cetirizine', generic: 'Cetirizine HCl', brand: 'Zyrtec', strength: '10mg', form: 'Tablet', cat: 'Antihistamines', qty: 220, min: 30, buy: 0.06, sell: 0.25, exp: '2028-12-31', batch: 'BAT-CTZ-2026', sup: 'Somali Pharma Distributors' },
      { code: 'MED-1009', name: 'Metformin', generic: 'Metformin HCl', brand: 'Glucophage', strength: '500mg', form: 'Tablet', cat: 'Antidiabetics', qty: 180, min: 30, buy: 0.10, sell: 0.35, exp: '2028-08-15', batch: 'BAT-MTF-2026', sup: 'Horn Medical Supplies' },
      { code: 'MED-1010', name: 'Artemether Lumefantrine', generic: 'Artemether/Lumefantrine', brand: 'Coartem', strength: '20/120mg', form: 'Tablet', cat: 'Antimalarials', qty: 120, min: 20, buy: 0.80, sell: 2.50, exp: '2028-04-30', batch: 'BAT-ART-2026', sup: 'Horn Medical Supplies' }
    ]
    for (const m of formulary) {
      const normKey = `${m.name.toLowerCase()}|${m.generic.toLowerCase()}|${m.strength.toLowerCase()}|${m.form.toLowerCase()}`
      const created = await prisma.medicine.create({
        data: {
          medicine_id: m.code,
          normalized_key: normKey,
          name: m.name,
          generic_name: m.generic,
          brand: m.brand,
          strength: m.strength,
          dosage_form: m.form,
          category: m.cat,
          quantity: m.qty,
          min_threshold: m.min,
          purchase_price: m.buy,
          selling_price: m.sell,
          expiry_date: m.exp,
          batch_no: m.batch,
          supplier: m.sup,
          status: 'In Stock'
        }
      })
      await prisma.medicineBatch.create({
        data: {
          batch_id: m.batch,
          medicine_id: created.id,
          medicine_name: created.name,
          batch_number: m.batch,
          expiry_date: m.exp,
          received_date: new Date().toISOString().split('T')[0],
          quantity: m.qty,
          initial_quantity: m.qty,
          purchase_price: m.buy,
          selling_price: m.sell,
          supplier: m.sup,
          status: 'Active'
        }
      })
    }
  }

  console.log('All HMS tables seeded successfully into MySQL database!')
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
