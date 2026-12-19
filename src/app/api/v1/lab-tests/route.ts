export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateNonNumericText, validateAmount } from '@/lib/validation'

const DEFAULT_MASTER_TESTS = [
  // 1. HEMATOLOGY
  { test_code: 'HEM-001', test_name: 'CBC (Full Blood Count)', category: 'Hematology', price: 10.0, sample_type: 'Whole Blood (EDTA)', turnaround_time: '1 Hour', reference_range: 'Standard Hematology' },
  { test_code: 'HEM-002', test_name: 'Hemoglobin (Hb)', category: 'Hematology', price: 4.0, sample_type: 'Whole Blood', turnaround_time: '20 Mins', reference_range: '12.0 - 16.0 g/dL' },
  { test_code: 'HEM-003', test_name: 'Hematocrit (HCT)', category: 'Hematology', price: 4.0, sample_type: 'Whole Blood', turnaround_time: '20 Mins', reference_range: '36 - 48%' },
  { test_code: 'HEM-004', test_name: 'RBC Count', category: 'Hematology', price: 4.0, sample_type: 'Whole Blood', turnaround_time: '30 Mins', reference_range: '4.2 - 5.8 mm³' },
  { test_code: 'HEM-005', test_name: 'WBC Count', category: 'Hematology', price: 4.0, sample_type: 'Whole Blood', turnaround_time: '30 Mins', reference_range: '4.0 - 11.0 mm³' },
  { test_code: 'HEM-006', test_name: 'Platelets', category: 'Hematology', price: 5.0, sample_type: 'Whole Blood', turnaround_time: '30 Mins', reference_range: '150 - 450 mm³' },
  { test_code: 'HEM-007', test_name: 'Differential Leukocyte Count (Formula)', category: 'Hematology', price: 6.0, sample_type: 'Whole Blood', turnaround_time: '45 Mins', reference_range: 'Neut 40-70%, Lymph 20-40%' },
  { test_code: 'HEM-008', test_name: 'ESR (VES)', category: 'Hematology', price: 5.0, sample_type: 'Whole Blood', turnaround_time: '1 Hour', reference_range: '0 - 20 mm/Hr' },
  { test_code: 'HEM-009', test_name: 'Malaria Blood Smear', category: 'Hematology', price: 5.0, sample_type: 'Blood Smear', turnaround_time: '30 Mins', reference_range: 'Negative' },
  { test_code: 'HEM-010', test_name: 'Blood Grouping', category: 'Hematology', price: 5.0, sample_type: 'Whole Blood', turnaround_time: '20 Mins', reference_range: 'ABO / Rh' },

  // 2. BIOCHEMISTRY
  { test_code: 'BIO-001', test_name: 'Glucose', category: 'Biochemistry', price: 5.0, sample_type: 'Serum / Plasma', turnaround_time: '30 Mins', reference_range: '75 - 115 mg/dL' },
  { test_code: 'BIO-002', test_name: 'B. Urea', category: 'Biochemistry', price: 6.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: '10 - 50 mg/dL' },
  { test_code: 'BIO-003', test_name: 'Creatinine', category: 'Biochemistry', price: 6.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: 'Up to 1.3 mg/dL' },
  { test_code: 'BIO-004', test_name: 'Uric Acid', category: 'Biochemistry', price: 6.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: '4 - 7 mg/dL' },
  { test_code: 'BIO-005', test_name: 'Bilirubin Direct', category: 'Biochemistry', price: 6.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: '0 - 0.25 mg/dL' },
  { test_code: 'BIO-006', test_name: 'Bilirubin Total', category: 'Biochemistry', price: 6.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: '0 - 1.1 mg/dL' },
  { test_code: 'BIO-007', test_name: 'Cholesterol Total', category: 'Biochemistry', price: 8.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: '150 - 260 mg/dL' },
  { test_code: 'BIO-008', test_name: 'Total Protein', category: 'Biochemistry', price: 6.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: '6 - 8 g/L' },
  { test_code: 'BIO-009', test_name: 'SGOT (AST)', category: 'Biochemistry', price: 7.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: '10 - 12 U/L' },
  { test_code: 'BIO-010', test_name: 'SGPT (ALT)', category: 'Biochemistry', price: 7.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: '0 - 12 U/L' },
  { test_code: 'BIO-011', test_name: 'Alkaline Phosphatase (ALP)', category: 'Biochemistry', price: 7.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: '30 - 120 U/L' },
  { test_code: 'BIO-012', test_name: 'Albumin', category: 'Biochemistry', price: 6.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: '3.5 - 5.0 g/dL' },
  { test_code: 'BIO-013', test_name: 'Sputum', category: 'Biochemistry', price: 8.0, sample_type: 'Sputum', turnaround_time: '2 Hours', reference_range: 'Negative' },

  // 3. SEROLOGY
  { test_code: 'SER-001', test_name: 'Typhoid O Titer', category: 'Serology', price: 5.0, sample_type: 'Serum', turnaround_time: '30 Mins', reference_range: 'Negative (< 1:40)' },
  { test_code: 'SER-002', test_name: 'Typhoid H Titer', category: 'Serology', price: 5.0, sample_type: 'Serum', turnaround_time: '30 Mins', reference_range: 'Negative (< 1:40)' },
  { test_code: 'SER-003', test_name: 'Paratyphoid A Titer', category: 'Serology', price: 5.0, sample_type: 'Serum', turnaround_time: '30 Mins', reference_range: 'Negative (< 1:40)' },
  { test_code: 'SER-004', test_name: 'Paratyphoid B Titer', category: 'Serology', price: 5.0, sample_type: 'Serum', turnaround_time: '30 Mins', reference_range: 'Negative (< 1:40)' },
  { test_code: 'SER-005', test_name: 'Brucella abortus', category: 'Serology', price: 6.0, sample_type: 'Serum', turnaround_time: '30 Mins', reference_range: 'Negative (< 1:40)' },
  { test_code: 'SER-006', test_name: 'Proteus', category: 'Serology', price: 6.0, sample_type: 'Serum', turnaround_time: '30 Mins', reference_range: 'Negative (< 1:40)' },
  { test_code: 'SER-007', test_name: 'VDRL Test', category: 'Serology', price: 6.0, sample_type: 'Serum', turnaround_time: '30 Mins', reference_range: 'Negative' },
  { test_code: 'SER-008', test_name: 'Antistreptolysin O (ASO)', category: 'Serology', price: 7.0, sample_type: 'Serum', turnaround_time: '45 Mins', reference_range: 'Negative (< 1:200)' },
  { test_code: 'SER-009', test_name: 'C-Reactive Protein (CRP)', category: 'Serology', price: 7.0, sample_type: 'Serum', turnaround_time: '30 Mins', reference_range: 'Negative' },
  { test_code: 'SER-010', test_name: 'Rheumatoid Factor (RF)', category: 'Serology', price: 7.0, sample_type: 'Serum', turnaround_time: '30 Mins', reference_range: 'Negative' },
  { test_code: 'SER-011', test_name: 'Toxoplasmosis', category: 'Serology', price: 8.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: 'Negative' },
  { test_code: 'SER-012', test_name: 'HIV', category: 'Serology', price: 8.0, sample_type: 'Serum', turnaround_time: '30 Mins', reference_range: 'Negative' },
  { test_code: 'SER-013', test_name: 'H. pylori', category: 'Serology', price: 8.0, sample_type: 'Serum / Stool', turnaround_time: '30 Mins', reference_range: 'Negative' },

  // 4. URINALYSIS
  { test_code: 'URI-001', test_name: 'Urinalysis (Full R/E)', category: 'Urinalysis', price: 6.0, sample_type: 'Clean Catch Urine', turnaround_time: '30 Mins', reference_range: 'Normal' },
  { test_code: 'URI-002', test_name: 'Urine for Pregnancy Test (UPT)', category: 'Urinalysis', price: 5.0, sample_type: 'Urine', turnaround_time: '15 Mins', reference_range: 'Negative' },
  { test_code: 'URI-003', test_name: 'Microscopical Examination', category: 'Urinalysis', price: 5.0, sample_type: 'Urine Sediment', turnaround_time: '30 Mins', reference_range: 'Normal' },

  // 5. STOOL EXAMINATION
  { test_code: 'STL-001', test_name: 'Stool Examination (Full)', category: 'Stool Examination', price: 6.0, sample_type: 'Fresh Stool', turnaround_time: '45 Mins', reference_range: 'No Ova / Parasites Seen' },
]

export async function GET() {
  try {
    let tests: any[] = []

    try {
      if ((prisma as any).labTestMaster?.findMany) {
        tests = await (prisma as any).labTestMaster.findMany({
          orderBy: { test_name: 'asc' }
        })
      } else {
        tests = await prisma.$queryRawUnsafe('SELECT * FROM lab_test_master ORDER BY test_name ASC')
      }
    } catch (dbErr) {
      tests = await prisma.$queryRawUnsafe('SELECT * FROM lab_test_master ORDER BY test_name ASC')
    }

    // Auto-ensure all tests from the modern hospital laboratory sheet exist in lab_test_master (without overwriting custom prices)
    const existingNames = new Set((tests || []).map((t: any) => String(t.test_name || '').trim().toLowerCase()))
    let seededAny = false
    for (const item of DEFAULT_MASTER_TESTS) {
      if (!existingNames.has(item.test_name.toLowerCase())) {
        try {
          await prisma.$queryRawUnsafe(
            `INSERT IGNORE INTO lab_test_master (test_code, test_name, category, price, sample_type, turnaround_time, reference_range, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'Active', NOW(), NOW())`,
            item.test_code,
            item.test_name,
            item.category,
            item.price,
            item.sample_type,
            item.turnaround_time,
            item.reference_range
          )
          seededAny = true
        } catch (seedErr) {
          console.warn('Seed test item error:', seedErr)
        }
      }
    }
    if (seededAny) {
      tests = await prisma.$queryRawUnsafe('SELECT * FROM lab_test_master ORDER BY test_name ASC')
    }

    return NextResponse.json(tests)
  } catch (err: any) {
    console.error('Fetch lab test master error:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch lab test master' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { test_name, name, price, category, sample_type, turnaround_time, reference_range, test_code } = body
    const nameRes = validateNonNumericText(test_name || name, 'Lab test name', 2, 150, true)
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }
    const priceRes = validateAmount(price, 'Lab test price', 0)
    if (!priceRes.valid) {
      return NextResponse.json({ detail: priceRes.error }, { status: 400 })
    }
    const tName = nameRes.value
    const tPrice = priceRes.value

    const tCode = test_code || `LAB-${Date.now().toString().slice(-4)}`

    await prisma.$queryRawUnsafe(
      `INSERT INTO lab_test_master (test_code, test_name, category, price, sample_type, turnaround_time, reference_range, status, created_at, updated_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Active', NOW(), NOW()) 
       ON DUPLICATE KEY UPDATE price = VALUES(price), category = VALUES(category), updated_at = NOW()`,
      tCode,
      tName,
      category || 'General',
      tPrice,
      sample_type || 'Blood',
      turnaround_time || '1 Hour',
      reference_range || 'Normal'
    )

    const result = (await prisma.$queryRawUnsafe(
      'SELECT * FROM lab_test_master WHERE test_name = ? LIMIT 1',
      tName
    )) as any[]
    const saved = result?.[0]

    return NextResponse.json(saved || { test_name: tName, price: tPrice }, { status: 201 })
  } catch (err: any) {
    console.error('Create lab test master error:', err)
    return NextResponse.json({ detail: err.message || 'Failed to create lab test' }, { status: 500 })
  }
}
