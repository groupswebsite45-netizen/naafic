const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function cleanDatabase() {
  console.log('========================================================================');
  console.log('CLEANING ALL DATABASE TABLES (PRESERVING ADMIN USERS)');
  console.log('========================================================================\n');

  try {
    // 1. Get all table names from information_schema
    const tables = await prisma.$queryRawUnsafe(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = DATABASE()
    `);

    console.log(`Found ${tables.length} tables in database.\n`);

    // Disable foreign key checks for clean truncation
    await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0;');

    for (const t of tables) {
      const tableName = t.TABLE_NAME || t.table_name;
      
      // Ignore Prisma migration table
      if (tableName === '_prisma_migrations') {
        console.log(`- Skipping migration metadata: ${tableName}`);
        continue;
      }

      if (tableName === 'users') {
        // Keep ONLY ADMIN and SUPER_ADMIN users
        const deletedUsers = await prisma.$executeRawUnsafe(`
          DELETE FROM users 
          WHERE role NOT IN ('ADMIN', 'SUPER_ADMIN') AND is_superuser = 0;
        `);
        console.log(`✓ Cleaned non-admin users from 'users' table (Preserved Admin accounts).`);
      } else {
        await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${tableName}\`;`);
        console.log(`✓ Truncated table: \`${tableName}\``);
      }
    }

    // Re-enable foreign key checks
    await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1;');

    // Verify Remaining Admins
    const admins = await prisma.user.findMany({
      select: { id: true, email: true, full_name: true, role: true, is_superuser: true }
    });

    console.log('\n--- Preserved Admin Users in Database ---');
    console.table(admins);

    console.log('\n========================================================================');
    console.log('✅ ALL TABLES CLEANED & EMPTY. DATABASE READY WITH ADMINS PRESERVED.');
    console.log('========================================================================\n');
  } catch (error) {
    console.error('Database clean error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

cleanDatabase();
