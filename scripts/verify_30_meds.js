const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const meds = await prisma.medicine.findMany({
    select: {
      medicine_id: true,
      name: true,
      generic_name: true,
      dosage_form: true,
      category: true,
      quantity: true,
      selling_price: true
    },
    orderBy: { id: 'asc' }
  });
  console.table(meds);
}

main().catch(console.error).finally(() => prisma.$disconnect());
