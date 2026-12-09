export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateNonNumericText, validateAmount } from '@/lib/validation'

const DEFAULT_MASTER_TESTS = [
  { test_code: 'LAB-001', test_name: 'CBC', category: 'Hematology', price: 10.0, sample_type: 'Whole Blood (EDTA)', turnaround_time: '1 Hour', reference_range: 'Standard Hematology' },
  { test_code: 'LAB-002', test_name: 'Blood Sugar', category: 'Biochemistry', price: 5.0, sample_type: 'Serum / Plasma', turnaround_time: '30 Mins', reference_range: '70 - 110 mg/dL' },
  { test_code: 'LAB-003', test_name: 'Malaria', category: 'Parasitology', price: 8.0, sample_type: 'Whole Blood', turnaround_time: '45 Mins', reference_range: 'Negative' },
  { test_code: 'LAB-004', test_name: 'HIV', category: 'Serology', price: 12.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: 'Non-Reactive' },
  { test_code: 'LAB-005', test_name: 'Urine Analysis', category: 'Clinical Pathology', price: 7.0, sample_type: 'Clean Catch Urine', turnaround_time: '30 Mins', reference_range: 'Normal' },
  { test_code: 'LAB-006', test_name: 'Lipid Profile', category: 'Biochemistry', price: 25.0, sample_type: 'Fasting Serum', turnaround_time: '2 Hours', reference_range: 'Standard Lipid' },
  { test_code: 'LAB-007', test_name: 'Liver Function Test (LFT)', category: 'Biochemistry', price: 30.0, sample_type: 'Serum', turnaround_time: '2 Hours', reference_range: 'Standard Hepatic' },
  { test_code: 'LAB-008', test_name: 'Renal Function Test (KFT)', category: 'Biochemistry', price: 28.0, sample_type: 'Serum', turnaround_time: '2 Hours', reference_range: 'Standard Renal' },
  { test_code: 'LAB-009', test_name: 'Stool Analysis', category: 'Parasitology', price: 8.0, sample_type: 'Fresh Stool', turnaround_time: '45 Mins', reference_range: 'Normal' },
  { test_code: 'LAB-010', test_name: 'Widal Test (Typhoid)', category: 'Serology', price: 10.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: '< 1:80 Titre' },
  { test_code: 'LAB-011', test_name: 'Electrolytes (Na/K/Cl)', category: 'Biochemistry', price: 20.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: 'Standard Electrolytes' },
  { test_code: 'LAB-012', test_name: 'Thyroid Panel (TSH)', category: 'Endocrinology', price: 22.0, sample_type: 'Serum', turnaround_time: '3 Hours', reference_range: '0.4 - 4.0 mIU/L' },
  { test_code: 'LAB-013', test_name: 'Pregnancy Test (HCG)', category: 'Serology', price: 6.0, sample_type: 'Urine / Serum', turnaround_time: '20 Mins', reference_range: 'Negative' },
  { test_code: 'LAB-014', test_name: 'Hemoglobin (Hb)', category: 'Hematology', price: 5.0, sample_type: 'Whole Blood', turnaround_time: '20 Mins', reference_range: '12 - 16 g/dL' },
  { test_code: 'LAB-015', test_name: 'Blood Grouping & Rh', category: 'Immunohematology', price: 6.0, sample_type: 'Whole Blood', turnaround_time: '20 Mins', reference_range: 'ABO / Rh Type' },
  { test_code: 'LAB-016', test_name: 'Hepatitis B (HBsAg)', category: 'Serology', price: 12.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: 'Negative' },
  { test_code: 'LAB-017', test_name: 'Hepatitis C (HCV)', category: 'Serology', price: 12.0, sample_type: 'Serum', turnaround_time: '1 Hour', reference_range: 'Negative' },
  { test_code: 'LAB-018', test_name: 'COVID-19 Rapid Antigen', category: 'Microbiology', price: 15.0, sample_type: 'Nasopharyngeal Swab', turnaround_time: '20 Mins', reference_range: 'Negative' }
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

    // Auto-seed if table is empty
    if (!tests || tests.length === 0) {
      for (const item of DEFAULT_MASTER_TESTS) {
        try {
          await prisma.$queryRawUnsafe(
            `INSERT INTO lab_test_master (test_code, test_name, category, price, sample_type, turnaround_time, reference_range, status, created_at, updated_at) 
             VALUES (?, ?, ?, ?, ?, ?, ?, 'Active', NOW(), NOW()) 
             ON DUPLICATE KEY UPDATE price = VALUES(price)`,
            item.test_code,
            item.test_name,
            item.category,
            item.price,
            item.sample_type,
            item.turnaround_time,
            item.reference_range
          )
        } catch (seedErr) {
          console.warn('Seed test item error:', seedErr)
        }
      }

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
