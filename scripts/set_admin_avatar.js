const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

async function main() {
  await prisma.user.updateMany({
    where: { email: 'admin@hms.com' },
    data: { avatar_url: '/avatars/admin_avatar_1.jpg' }
  })
  console.log('Admin avatar successfully set to /avatars/admin_avatar_1.jpg')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
