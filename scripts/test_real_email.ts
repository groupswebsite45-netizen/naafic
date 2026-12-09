import prisma from '../src/lib/prisma'

async function sendRealEmailTest() {
  console.log('=== RESEND REAL GMAIL DELIVERY TEST ===\n')
  const email = 'alimire8x14@gmail.com'

  // Ensure user exists in db
  let user = await prisma.user.findFirst({ where: { email } })
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        full_name: 'M-Ali Mire',
        hashed_password: 'temporaryHash123',
        role: 'ADMIN',
        status: 'Active',
        is_active: true
      }
    })
  }

  console.log(`Target verified recipient: ${email}`)
  const res = await fetch('http://localhost:3001/api/v1/auth/forgot-password/send-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  })

  const data = await res.json()
  console.log('Response:', data)
}

sendRealEmailTest()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
