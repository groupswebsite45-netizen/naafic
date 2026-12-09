const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

async function runAudit() {
  console.log('=== 🧪 SECURITY NEGATIVE & VERIFICATION TEST SUITE ===\n')

  // TEST B: Typo Domain Test
  const rB = await fetch('http://localhost:3000/api/v1/auth/verify-email/send-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'test@gmail.cohjm' })
  })
  const dataB = await rB.json()
  console.log('TEST B (Typo Domain test@gmail.cohjm):', rB.status === 400 ? 'PASS' : 'FAIL', dataB)

  // TEST A & F & G: Create User Before Verification / Bypass Attempt
  const unverifiedEmail = 'thisaddressdoesnotexist123456@gmail.com'
  const rF = await fetch('http://localhost:3000/api/v1/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: unverifiedEmail,
      full_name: 'Fake User',
      verified: true, // Attempted frontend bypass
      role: 'Doctor'
    })
  })
  const dataF = await rF.json()
  console.log('TEST F & G (Create User / Bypass Before Link Click):', rF.status === 400 ? 'PASS' : 'FAIL', dataF)

  // TEST E: Modified / Tampered Token Click
  const rE = await fetch('http://localhost:3000/api/v1/auth/verify-email/confirm-link?token=tampered_token_12345&email=' + unverifiedEmail)
  const dataE = await rE.json()
  console.log('TEST E (Tampered Token Click):', rE.status === 400 ? 'PASS' : 'FAIL', dataE)

  // TEST C: Double Request / Token Invalidation
  const doubleEmail = 'double.request.test@gmail.com'
  await fetch('http://localhost:3000/api/v1/auth/verify-email/send-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: doubleEmail })
  })
  const rec1 = await prisma.emailVerification.findFirst({ where: { email: doubleEmail }, orderBy: { id: 'desc' } })

  // Request #2
  await fetch('http://localhost:3000/api/v1/auth/verify-email/send-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: doubleEmail })
  })
  const rec1After = await prisma.emailVerification.findUnique({ where: { id: rec1.id } })
  console.log('TEST C (Previous Token Invalidation):', rec1After.is_used === true ? 'PASS' : 'FAIL', 'Record #1 is_used:', rec1After.is_used)

  // Clean test records
  await prisma.emailVerification.deleteMany({ where: { email: doubleEmail } })
  await prisma.$disconnect()
}

runAudit()
