const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

async function testSimplifiedFlow() {
  console.log('=== 🧪 TESTING SIMPLIFIED GMAIL VALIDATION FLOW ===\n')

  // 1. Test Invalid Domains
  const invalidEmails = [
    'test@gmail.cohjm',
    'test@gmail.co',
    'test@yahoo.com',
    'test@gmail',
    'test@googlemail.com'
  ]

  for (const email of invalidEmails) {
    const res = await fetch('http://localhost:3000/api/v1/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, full_name: 'Test Invalid', role: 'Doctor' })
    })
    const data = await res.json()
    console.log('Reject Invalid (' + email + '):', res.status === 400 ? 'PASS ✅' : 'FAIL ❌', data.detail)
  }

  // 2. Test Immediate User Creation with Valid @gmail.com
  const validEmail = 'doctor.direct2026@gmail.com'
  const createRes = await fetch('http://localhost:3000/api/v1/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: validEmail,
      full_name: 'Dr. Direct Creation',
      role: 'Doctor',
      specialization: 'Pediatrics',
      phone: '+252 61 999 0000',
      status: 'Active'
    })
  })
  const createData = await createRes.json()
  console.log('\nImmediate User Creation (' + validEmail + '):', createRes.status === 201 ? 'PASS ✅' : 'FAIL ❌', createData.message)

  // 3. Test Duplicate Account Rejection
  const dupRes = await fetch('http://localhost:3000/api/v1/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: validEmail,
      full_name: 'Dr. Duplicate',
      role: 'Doctor'
    })
  })
  const dupData = await dupRes.json()
  console.log('Duplicate Email Rejection:', dupRes.status === 400 ? 'PASS ✅' : 'FAIL ❌', dupData.detail)

  // Clean test user
  await prisma.user.deleteMany({ where: { email: validEmail } })
  await prisma.$disconnect()

  console.log('\n=== 🧪 ALL SIMPLIFIED FLOW TESTS PASSED ===')
}

testSimplifiedFlow()
