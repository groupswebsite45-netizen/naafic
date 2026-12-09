import prisma from '@/lib/prisma'
import { normalizeSomaliPhone, extractSomaliSubscriberDigits } from '@/lib/somaliPhone'

export interface PhoneDuplicateResult {
  isDuplicate: boolean
  entityType?: 'Patient' | 'Staff User' | 'Supplier'
  name?: string
  id?: string | number
  message?: string
}

function getPhoneVariants(rawPhone: string): string[] {
  const normalized = normalizeSomaliPhone(rawPhone)
  const subscriberDigits = extractSomaliSubscriberDigits(rawPhone)
  const variants = new Set<string>()

  if (rawPhone && rawPhone.trim()) variants.add(rawPhone.trim())
  if (normalized) variants.add(normalized)

  if (subscriberDigits && subscriberDigits.length === 9) {
    const p1 = subscriberDigits.slice(0, 2)
    const p2 = subscriberDigits.slice(2, 5)
    const p3 = subscriberDigits.slice(5)
    variants.add(`+252 ${p1} ${p2} ${p3}`)
    variants.add(`+252 ${p1} ${p2}${p3}`)
    variants.add(`0${p1} ${p2} ${p3}`)
    variants.add(`${p1} ${p2} ${p3}`)
    variants.add(`0${subscriberDigits}`)
    variants.add(subscriberDigits)
  }

  return Array.from(variants)
}

/**
 * Searches across all database tables (Patients, Users, Suppliers)
 * to ensure that a phone number is globally unique.
 * 
 * @param rawPhone - Phone number to verify
 * @param exclude - Optional entity to exclude when performing updates
 */
export async function checkGlobalPhoneUniqueness(
  rawPhone: string,
  exclude?: {
    entityType: 'patient' | 'user' | 'supplier'
    id: number | string
  }
): Promise<PhoneDuplicateResult> {
  const phoneVariants = getPhoneVariants(rawPhone)
  if (phoneVariants.length === 0) {
    return { isDuplicate: false }
  }

  // 1. Check in Patient table
  const patientWhere: any = {
    phone: { in: phoneVariants }
  }
  if (exclude && exclude.entityType === 'patient') {
    if (typeof exclude.id === 'number') {
      patientWhere.id = { not: exclude.id }
    } else {
      patientWhere.patient_id = { not: String(exclude.id) }
    }
  }

  let existingPatient = await prisma.patient.findFirst({
    where: patientWhere,
    select: { id: true, patient_id: true, full_name: true }
  })

  // Fallback: check by subscriber digits ending if not found directly
  const subscriberDigits = extractSomaliSubscriberDigits(rawPhone)
  if (!existingPatient && subscriberDigits && subscriberDigits.length >= 7) {
    const candidates = await prisma.patient.findMany({
      where: {
        AND: [
          exclude && exclude.entityType === 'patient'
            ? (typeof exclude.id === 'number' ? { id: { not: exclude.id } } : { patient_id: { not: String(exclude.id) } })
            : {},
          { phone: { contains: subscriberDigits.slice(-6) } }
        ]
      },
      select: { id: true, patient_id: true, full_name: true, phone: true },
      take: 5
    })
    for (const cand of candidates) {
      const cDigits = extractSomaliSubscriberDigits(cand.phone)
      if (cDigits && cDigits === subscriberDigits) {
        existingPatient = cand
        break
      }
    }
  }

  if (existingPatient) {
    return {
      isDuplicate: true,
      entityType: 'Patient',
      name: existingPatient.full_name,
      id: existingPatient.patient_id,
      message: 'This phone number is already registered.'
    }
  }

  // 2. Check in User table (Staff, Doctors, Admins, Receptionists, Pharmacists, Lab Techs)
  const userWhere: any = {
    phone: { in: phoneVariants }
  }
  if (exclude && exclude.entityType === 'user') {
    userWhere.id = { not: Number(exclude.id) }
  }

  const existingUser = await prisma.user.findFirst({
    where: userWhere,
    select: { id: true, email: true, full_name: true, role: true }
  })

  if (existingUser) {
    return {
      isDuplicate: true,
      entityType: 'Staff User',
      name: `${existingUser.full_name} (${existingUser.role})`,
      id: existingUser.id,
      message: 'This phone number is already registered.'
    }
  }

  // 3. Check in Supplier table
  const supplierWhere: any = {
    phone: { in: phoneVariants }
  }
  if (exclude && exclude.entityType === 'supplier') {
    if (typeof exclude.id === 'number') {
      supplierWhere.id = { not: exclude.id }
    } else {
      supplierWhere.supplier_id = { not: String(exclude.id) }
    }
  }

  const existingSupplier = await prisma.supplier.findFirst({
    where: supplierWhere,
    select: { id: true, supplier_id: true, name: true }
  })

  if (existingSupplier) {
    return {
      isDuplicate: true,
      entityType: 'Supplier',
      name: existingSupplier.name,
      id: existingSupplier.supplier_id,
      message: 'This phone number is already registered.'
    }
  }

  return { isDuplicate: false }
}
