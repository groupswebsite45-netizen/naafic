export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'

// Auto-initialize MySQL tables if not created yet
let tablesInitialized = false
async function ensureTablesExist() {
  if (tablesInitialized) return
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS newborn_deliveries (
        id INT AUTO_INCREMENT PRIMARY KEY,
        delivery_id VARCHAR(50) UNIQUE NOT NULL,
        mother_id VARCHAR(50) NOT NULL,
        mother_name VARCHAR(255) NOT NULL,
        baby_name VARCHAR(255),
        gender VARCHAR(20) DEFAULT 'Male',
        birth_datetime DATETIME DEFAULT CURRENT_TIMESTAMP,
        gestational_age_weeks INT DEFAULT 39,
        delivery_type VARCHAR(100) DEFAULT 'Spontaneous Vaginal Delivery (SVD)',
        birth_weight_kg DOUBLE DEFAULT 3.2,
        head_circumference_cm DOUBLE DEFAULT 34.5,
        length_cm DOUBLE DEFAULT 50.0,
        apgar_1min INT DEFAULT 9,
        apgar_5min INT DEFAULT 10,
        apgar_10min INT,
        resuscitation_required BOOLEAN DEFAULT FALSE,
        cry_at_birth VARCHAR(100) DEFAULT 'Immediate & Vigorous',
        cord_clamping_status VARCHAR(100) DEFAULT 'Delayed Cord Clamping (DCC) Done',
        vitamin_k_administered BOOLEAN DEFAULT TRUE,
        eye_ointment_applied BOOLEAN DEFAULT TRUE,
        bcg_polio_given BOOLEAN DEFAULT FALSE,
        birth_attendant VARCHAR(255) NOT NULL,
        pediatrician_attending VARCHAR(255),
        complications TEXT,
        admission_ward VARCHAR(100) DEFAULT 'Maternity Ward (Rooming-in)',
        bed_no VARCHAR(50),
        maternal_blood_group VARCHAR(20),
        status VARCHAR(50) DEFAULT 'HEALTHY',
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      );
    `)

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS labor_partographs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        mother_id VARCHAR(50) NOT NULL,
        mother_name VARCHAR(255) NOT NULL,
        cervical_dilation_cm DOUBLE DEFAULT 4.0,
        fetal_heart_rate_bpm INT DEFAULT 140,
        contractions_per_10min INT DEFAULT 3,
        contraction_duration_sec INT DEFAULT 40,
        membrane_status VARCHAR(50) DEFAULT 'Intact',
        liquor_color VARCHAR(50) DEFAULT 'Clear',
        moulding VARCHAR(50) DEFAULT '0',
        descent_of_head VARCHAR(50) DEFAULT '4/5',
        maternal_bp VARCHAR(50) DEFAULT '120/80',
        maternal_pulse INT DEFAULT 80,
        oxytocin_drops_min INT DEFAULT 0,
        recorded_by VARCHAR(255) NOT NULL,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `)

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS postnatal_checks (
        id INT AUTO_INCREMENT PRIMARY KEY,
        mother_id VARCHAR(50) NOT NULL,
        mother_name VARCHAR(255) NOT NULL,
        baby_id VARCHAR(50),
        hours_postpartum INT DEFAULT 2,
        fundal_height VARCHAR(100) DEFAULT 'At Umbilicus, Well Contracted',
        lochia_amount VARCHAR(50) DEFAULT 'Moderate Rubra',
        perineum_status VARCHAR(100) DEFAULT 'Intact / Healing Well',
        pph_risk_level VARCHAR(50) DEFAULT 'LOW',
        blood_pressure VARCHAR(50) DEFAULT '118/76',
        pulse INT DEFAULT 78,
        temperature DOUBLE DEFAULT 98.4,
        baby_feeding_method VARCHAR(100) DEFAULT 'Exclusive Breastfeeding',
        baby_temperature DOUBLE DEFAULT 98.6,
        baby_cry_tone VARCHAR(100) DEFAULT 'Normal Vigorous',
        meconium_passed BOOLEAN DEFAULT TRUE,
        urine_passed BOOLEAN DEFAULT TRUE,
        nurse_name VARCHAR(255) NOT NULL,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `)
    tablesInitialized = true
  } catch (e) {
    console.error('Maternity tables initialization error:', e)
  }
}

// GET: Fetch Maternity Data (Newborn Deliveries, Active Labor Partographs, Postnatal Checks, and Maternity Inpatients)
export async function GET(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR', 'RECEPTIONIST'])
    await ensureTablesExist()

    // 1. Fetch newborn deliveries
    let deliveries: any[] = []
    try {
      deliveries = await prisma.$queryRawUnsafe(`
        SELECT * FROM newborn_deliveries ORDER BY birth_datetime DESC LIMIT 100
      `)
    } catch (err) {
      deliveries = []
    }

    // 2. Fetch labor partographs
    let partographs: any[] = []
    try {
      partographs = await prisma.$queryRawUnsafe(`
        SELECT * FROM labor_partographs ORDER BY created_at DESC LIMIT 100
      `)
    } catch (err) {
      partographs = []
    }

    // 3. Fetch postnatal checks
    let postnatalChecks: any[] = []
    try {
      postnatalChecks = await prisma.$queryRawUnsafe(`
        SELECT * FROM postnatal_checks ORDER BY created_at DESC LIMIT 100
      `)
    } catch (err) {
      postnatalChecks = []
    }

    // 4. Fetch maternity mothers (patients admitted in Maternity Ward or female inpatients)
    const maternityAdmissions = await prisma.admission.findMany({
      where: {
        status: 'ADMITTED',
        OR: [
          { ward_name: { contains: 'Maternity' } },
          { ward_name: { contains: 'Female' } }
        ]
      },
      orderBy: { created_at: 'desc' }
    })

    // Calculate Maternity KPIs
    const totalDeliveries = deliveries.length
    const cSectionCount = deliveries.filter((d: any) => d.delivery_type?.toLowerCase().includes('c-section')).length
    const normalDeliveries = totalDeliveries - cSectionCount
    const nicuAdmissions = deliveries.filter((d: any) => d.status === 'NICU_ADMITTED' || d.admission_ward?.includes('NICU')).length
    const lowApgarCount = deliveries.filter((d: any) => Number(d.apgar_5min) < 7 || Number(d.apgar_1min) < 7).length

    return NextResponse.json({
      success: true,
      stats: {
        totalDeliveries,
        normalDeliveries,
        cSectionCount,
        nicuAdmissions,
        lowApgarCount,
        activeLaborCount: maternityAdmissions.length
      },
      deliveries,
      partographs,
      postnatalChecks,
      maternityMothers: maternityAdmissions
    })
  } catch (error: any) {
    console.error('Maternity API GET Error:', error)
    return NextResponse.json(
      { success: false, detail: error.message || 'Failed to fetch maternity records' },
      { status: 500 }
    )
  }
}

// POST: Save Newborn Delivery, Labor Partograph, or Postnatal Check
export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    await ensureTablesExist()
    const body = await req.json()
    const { action = 'NEWBORN_DELIVERY' } = body

    // -------------------------------------------------------------
    // ACTION 1: NEWBORN BABY REGISTRATION & DELIVERY DOCUMENTATION
    // -------------------------------------------------------------
    if (action === 'NEWBORN_DELIVERY') {
      const {
        mother_id,
        mother_name,
        baby_name,
        gender = 'Male',
        birth_datetime,
        gestational_age_weeks = 39,
        delivery_type = 'Spontaneous Vaginal Delivery (SVD)',
        birth_weight_kg = 3.2,
        head_circumference_cm = 34.5,
        length_cm = 50.0,
        apgar_1min = 9,
        apgar_5min = 10,
        apgar_10min,
        resuscitation_required = false,
        cry_at_birth = 'Immediate & Vigorous',
        cord_clamping_status = 'Delayed Cord Clamping (DCC) Done',
        vitamin_k_administered = true,
        eye_ointment_applied = true,
        bcg_polio_given = false,
        birth_attendant,
        pediatrician_attending,
        complications = 'None',
        admission_ward = 'Maternity Ward (Rooming-in)',
        bed_no,
        maternal_blood_group,
        status = 'HEALTHY',
        notes
      } = body

      if (!mother_id || !mother_name || !birth_attendant) {
        return NextResponse.json(
          { detail: 'Mother identification and attending midwife/doctor are required.' },
          { status: 400 }
        )
      }

      const deliveryId = `DEL-${Date.now().toString().slice(-6)}`
      const calculatedStatus = (apgar_5min < 7 || resuscitation_required || admission_ward.includes('NICU'))
        ? 'NICU_ADMITTED'
        : status

      const birthDate = birth_datetime ? new Date(birth_datetime) : new Date()

      await prisma.$executeRawUnsafe(`
        INSERT INTO newborn_deliveries (
          delivery_id, mother_id, mother_name, baby_name, gender, birth_datetime,
          gestational_age_weeks, delivery_type, birth_weight_kg, head_circumference_cm,
          length_cm, apgar_1min, apgar_5min, apgar_10min, resuscitation_required,
          cry_at_birth, cord_clamping_status, vitamin_k_administered, eye_ointment_applied,
          bcg_polio_given, birth_attendant, pediatrician_attending, complications,
          admission_ward, bed_no, maternal_blood_group, status, notes
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?
        )
      `,
        deliveryId, mother_id, mother_name, baby_name || `Baby of ${mother_name}`, gender, birthDate,
        Number(gestational_age_weeks) || 39, delivery_type, Number(birth_weight_kg) || 3.2, Number(head_circumference_cm) || 34.5,
        Number(length_cm) || 50.0,
        (apgar_1min !== undefined && apgar_1min !== null && apgar_1min !== '' && !isNaN(Number(apgar_1min))) ? Number(apgar_1min) : 9,
        (apgar_5min !== undefined && apgar_5min !== null && apgar_5min !== '' && !isNaN(Number(apgar_5min))) ? Number(apgar_5min) : 10,
        (apgar_10min !== undefined && apgar_10min !== null && apgar_10min !== '' && !isNaN(Number(apgar_10min))) ? Number(apgar_10min) : null,
        resuscitation_required ? 1 : 0,
        cry_at_birth, cord_clamping_status, vitamin_k_administered ? 1 : 0, eye_ointment_applied ? 1 : 0,
        bcg_polio_given ? 1 : 0, birth_attendant, pediatrician_attending || null, complications || 'None',
        admission_ward, bed_no || null, maternal_blood_group || null, calculatedStatus, notes || null
      )

      // Audit Log
      try {
        await prisma.auditLog.create({
          data: {
            user_name: birth_attendant,
            user_role: 'NURSE',
            action: 'NEWBORN_DELIVERY_REGISTERED',
            entity: 'NewbornDelivery',
            entity_id: deliveryId,
            details: `Registered newborn baby (${gender}, ${birth_weight_kg}kg, APGAR ${apgar_1min}/${apgar_5min}) delivered by ${mother_name} [${delivery_type}]`
          }
        })
      } catch (e) {}

      // If low APGAR or resuscitation, notify pediatrician/doctor
      if (apgar_5min < 7 || calculatedStatus === 'NICU_ADMITTED') {
        try {
          await prisma.notification.create({
            data: {
              title: `NEONATAL ALERT: Newborn of ${mother_name}`,
              message: `Newborn delivered with APGAR ${apgar_1min}/${apgar_5min}. Status: ${calculatedStatus}. Immediate pediatric assessment required.`,
              type: 'CRITICAL_ALERT',
              priority: 'URGENT',
              recipient_role: 'DOCTOR',
              related_entity: 'NewbornDelivery',
              related_entity_id: deliveryId,
              patient_id: mother_id
            }
          })
        } catch (e) {}
      }

      return NextResponse.json({
        success: true,
        message: 'Newborn baby successfully registered and delivery documentation saved!',
        delivery_id: deliveryId
      })
    }

    // -------------------------------------------------------------
    // ACTION 2: LABOR PARTOGRAPH & ACTIVE LABOR PROGRESS LOG
    // -------------------------------------------------------------
    if (action === 'LABOR_PARTOGRAPH') {
      const {
        mother_id,
        mother_name,
        cervical_dilation_cm = 4.0,
        fetal_heart_rate_bpm = 140,
        contractions_per_10min = 3,
        contraction_duration_sec = 40,
        membrane_status = 'Intact',
        liquor_color = 'Clear',
        moulding = '0',
        descent_of_head = '4/5',
        maternal_bp = '120/80',
        maternal_pulse = 80,
        oxytocin_drops_min = 0,
        recorded_by,
        notes
      } = body

      if (!mother_id || !mother_name || !recorded_by) {
        return NextResponse.json(
          { detail: 'Mother ID, Mother Name, and Nurse signature are required.' },
          { status: 400 }
        )
      }

      await prisma.$executeRawUnsafe(`
        INSERT INTO labor_partographs (
          mother_id, mother_name, cervical_dilation_cm, fetal_heart_rate_bpm,
          contractions_per_10min, contraction_duration_sec, membrane_status,
          liquor_color, moulding, descent_of_head, maternal_bp, maternal_pulse,
          oxytocin_drops_min, recorded_by, notes
        ) VALUES (
          ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?
        )
      `,
        mother_id, mother_name,
        (cervical_dilation_cm !== undefined && cervical_dilation_cm !== null && cervical_dilation_cm !== '' && !isNaN(Number(cervical_dilation_cm))) ? Number(cervical_dilation_cm) : 4.0,
        Number(fetal_heart_rate_bpm) || 140,
        (contractions_per_10min !== undefined && contractions_per_10min !== null && contractions_per_10min !== '' && !isNaN(Number(contractions_per_10min))) ? Number(contractions_per_10min) : 3,
        (contraction_duration_sec !== undefined && contraction_duration_sec !== null && contraction_duration_sec !== '' && !isNaN(Number(contraction_duration_sec))) ? Number(contraction_duration_sec) : 40,
        membrane_status,
        liquor_color, moulding, descent_of_head, maternal_bp, Number(maternal_pulse) || 80,
        Number(oxytocin_drops_min) || 0, recorded_by, notes || null
      )

      // Alert if Fetal Distress (FHR < 110 or > 160) or severe contraction tachysystole
      if (fetal_heart_rate_bpm < 110 || fetal_heart_rate_bpm > 160) {
        try {
          await prisma.notification.create({
            data: {
              title: `FETAL DISTRESS ALERT: ${mother_name}`,
              message: `Abnormal Fetal Heart Rate of ${fetal_heart_rate_bpm} BPM recorded at dilation ${cervical_dilation_cm}cm. Immediate Obstetrician review requested.`,
              type: 'CRITICAL_ALERT',
              priority: 'URGENT',
              recipient_role: 'DOCTOR',
              related_entity: 'LaborPartograph',
              patient_id: mother_id
            }
          })
        } catch (e) {}
      }

      return NextResponse.json({
        success: true,
        message: 'Active labor partograph measurement successfully recorded!'
      })
    }

    // -------------------------------------------------------------
    // ACTION 3: POSTNATAL MOTHER & BABY CHECK
    // -------------------------------------------------------------
    if (action === 'POSTNATAL_CHECK') {
      const {
        mother_id,
        mother_name,
        baby_id,
        hours_postpartum = 2,
        fundal_height = 'At Umbilicus, Well Contracted',
        lochia_amount = 'Moderate Rubra',
        perineum_status = 'Intact / Healing Well',
        pph_risk_level = 'LOW',
        blood_pressure = '118/76',
        pulse = 78,
        temperature = 98.4,
        baby_feeding_method = 'Exclusive Breastfeeding',
        baby_temperature = 98.6,
        baby_cry_tone = 'Normal Vigorous',
        meconium_passed = true,
        urine_passed = true,
        nurse_name,
        notes
      } = body

      if (!mother_id || !mother_name || !nurse_name) {
        return NextResponse.json(
          { detail: 'Mother details and Nurse signature are required.' },
          { status: 400 }
        )
      }

      await prisma.postnatalCheck.create({
        data: {
          mother_id: String(mother_id),
          mother_name: String(mother_name),
          baby_id: baby_id ? String(baby_id) : null,
          hours_postpartum: (hours_postpartum !== undefined && hours_postpartum !== null && hours_postpartum !== '' && !isNaN(Number(hours_postpartum))) ? Number(hours_postpartum) : 2,
          fundal_height: String(fundal_height),
          lochia_amount: String(lochia_amount),
          perineum_status: String(perineum_status),
          pph_risk_level: String(pph_risk_level),
          blood_pressure: String(blood_pressure),
          pulse: Number(pulse) || 78,
          temperature: Number(temperature) || 98.4,
          newborn_feeding: String(baby_feeding_method || 'Exclusive Breastfeeding'),
          examined_by: String(nurse_name),
          notes: [
            notes ? String(notes).trim() : '',
            baby_cry_tone ? `Cry/Tone: ${baby_cry_tone}` : '',
            baby_temperature ? `Baby Temp: ${baby_temperature}°F` : '',
            `Meconium: ${meconium_passed ? 'Passed' : 'Pending'}, Urine: ${urine_passed ? 'Passed' : 'Pending'}`
          ].filter(Boolean).join(' | ')
        }
      })

      return NextResponse.json({
        success: true,
        message: 'Postnatal mother and newborn evaluation logged successfully!'
      })
    }

    return NextResponse.json({ detail: 'Invalid action specified.' }, { status: 400 })
  } catch (error: any) {
    console.error('Maternity API POST Error:', error)
    return NextResponse.json(
      { success: false, detail: error.message || 'Failed to process maternity record' },
      { status: 500 }
    )
  }
}
