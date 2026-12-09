import { PrismaClient, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function hashPassword(pw: string): Promise<string> {
  const salt = await bcrypt.genSalt(10)
  return bcrypt.hash(pw, salt)
}

async function main() {
  const defaultUsers = [
    {
      email: 'admin@hms.com',
      password: 'adminpassword',
      full_name: 'System Administrator',
      role: UserRole.ADMIN,
      department: 'Administration',
      phone: '+252 61 555 0100',
    },
    {
      email: 'doctor@hms.com',
      password: 'doctorpassword',
      full_name: 'Dr. Ahmed Ali',
      role: UserRole.DOCTOR,
      department: 'General Medicine',
      phone: '+252 61 555 0300',
    },
    {
      email: 'reception@hms.com',
      password: 'receptionpassword',
      full_name: 'Sarah Johnson',
      role: UserRole.RECEPTIONIST,
      department: 'Front Desk',
      phone: '+252 61 555 0200',
    },
    {
      email: 'lab@hms.com',
      password: 'labpassword',
      full_name: 'Amina Warsame',
      role: UserRole.LAB_TECHNICIAN,
      department: 'Laboratory',
      phone: '+252 61 555 0400',
    },
    {
      email: 'pharmacy@hms.com',
      password: 'pharmacypassword',
      full_name: 'Hassan Omar',
      role: UserRole.PHARMACIST,
      department: 'Pharmacy',
      phone: '+252 61 555 0500',
    },
    {
      email: 'xray@hms.com',
      password: 'xraypassword',
      full_name: 'Mohamed Jama',
      role: UserRole.RADIOLOGIST,
      department: 'Radiology',
      phone: '+252 61 555 0600',
    },
    {
      email: 'nurse@hms.com',
      password: 'nursepassword',
      full_name: 'Ayan Hassan (RN)',
      role: UserRole.NURSE,
      department: 'Inpatient Nursing',
      phone: '+252 61 555 0800',
    },
    {
      email: 'supervisor@hms.com',
      password: 'supervisorpassword',
      full_name: 'Matron Fadumo Barre',
      role: UserRole.NURSE,
      department: 'Nursing Administration',
      phone: '+252 61 555 0801',
    },
    {
      email: 'nurse.halima@hms.com',
      password: 'nursepassword',
      full_name: 'Halima Warsame (RN)',
      role: UserRole.NURSE,
      department: 'ICU Nursing',
      phone: '+252 61 555 0802',
    }
  ]

  for (const u of defaultUsers) {
    const hashed = await hashPassword(u.password)
    await prisma.user.upsert({
      where: { email: u.email },
      update: {
        hashed_password: hashed,
        full_name: u.full_name,
        role: u.role,
        department: u.department,
        phone: u.phone,
        status: 'Active',
        is_active: true
      },
      create: {
        email: u.email,
        hashed_password: hashed,
        full_name: u.full_name,
        role: u.role,
        department: u.department,
        phone: u.phone,
        status: 'Active',
        is_active: true,
        is_superuser: u.role === UserRole.ADMIN
      }
    })
    console.log(`✓ Synchronized account: ${u.email} -> password: "${u.password}"`)
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
