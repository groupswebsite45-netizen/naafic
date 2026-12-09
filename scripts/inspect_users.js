const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    select: { id: true, email: true, full_name: true, role: true, is_active: true }
  });
  console.table(users);
}

main().catch(console.error).finally(() => prisma.$disconnect());
