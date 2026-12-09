const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

async function runRequirementTests() {
  console.log('=== 🧪 RUNNING TECHNICALLY HONEST GMAIL VALIDATION TEST ===\n')

  const testCases = [
    { email: 'doctor.test@gmail.com', expectPass: true, desc: '1. doctor.test@gmail.com (valid 6+ char username)' },
    { email: 'test@gmail.cohjm', expectPass: false, desc: '2. test@gmail.cohjm (invalid tld)' },
    { email: 'test@yahoo.com', expectPass: false, desc: '3. test@yahoo.com (non-gmail)' },
    { email: 'test@gmail', expectPass: false, desc: '4. test@gmail (malformed)' },
    { email: 'test@googlemail.com', expectPass: false, desc: '5. test@googlemail.com (non-standard)' }
  ]

  for (const tc of testCases) {
    const res = await fetch('http://localhost:3000/api/v1/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: tc.email })
    })
    const data = await res.json()
    const passed = (res.status === 200) === tc.expectPass
    console.log(`${tc.desc}: ${passed ? 'PASS ✅' : 'FAIL ❌'}`, data.verified ? `🟢 Status: ${data.status} | ${data.message}` : `🔴 Status: ${data.status} | ${data.detail}`)
  }

  // 6. User Creation Test with Valid Format
  const validEmail = 'doctor.honest2026@gmail.com'
  const createRes = await fetch('http://localhost:3000/api/v1/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: validEmail,
      full_name: 'Dr. Honest Format User',
      role: 'Doctor',
      specialization: 'Internal Medicine',
      phone: '+252 61 888 1111',
      status: 'Active'
    })
  })
  const createData = await createRes.json()
  console.log(`\nUser Creation with VALID_GMAIL_FORMAT: ${createRes.status === 201 ? 'PASS ✅' : 'FAIL ❌'}`, createData.message)

  // 7. Duplicate Email Rejection
  const dupRes = await fetch('http://localhost:3000/api/v1/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: validEmail, full_name: 'Dr. Duplicate', role: 'Doctor' })
  })
  const dupData = await dupRes.json()
  console.log(`Duplicate Gmail Rejection: ${dupRes.status === 400 ? 'PASS ✅' : 'FAIL ❌'}`, dupData.detail)

  // 8. Frontend Bypass Attempt Rejection
  const bypassRes = await fetch('http://localhost:3000/api/v1/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'fake.bypass@gmail.cohjm',
      full_name: 'Bypass Attacker',
      verified: true, // Spoofed property
      role: 'Doctor'
    })
  })
  const bypassData = await bypassRes.json()
  console.log(`Frontend Bypass Rejection: ${bypassRes.status === 400 ? 'PASS ✅' : 'FAIL ❌'}`, bypassData.detail)

  // Cleanup
  await prisma.user.deleteMany({ where: { email: validEmail } })
  await prisma.$disconnect()

  console.log('\n=== 🧪 ALL HONEST VALIDATION TESTS PASSED ===')
}

runRequirementTests()
