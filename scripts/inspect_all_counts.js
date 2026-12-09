const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const tableNames = await prisma.$queryRawUnsafe(`
    SELECT TABLE_NAME as tableName
    FROM information_schema.tables
    WHERE table_schema = DATABASE()
    ORDER BY TABLE_NAME
  `);

  const results = [];
  for (const { tableName } of tableNames) {
    if (tableName === '_prisma_migrations') continue;
    try {
      const [{ count }] = await prisma.$queryRawUnsafe(`SELECT COUNT(*) as count FROM \`${tableName}\``);
      results.push({ table: tableName, count: Number(count) });
    } catch (e) {
      results.push({ table: tableName, error: e.message });
    }
  }
  console.table(results.filter(r => r.count > 0 || r.error));
}

main().catch(console.error).finally(() => prisma.$disconnect());
