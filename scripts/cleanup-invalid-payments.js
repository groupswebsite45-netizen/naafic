/**
 * cleanup-invalid-payments.js
 *
 * Nadiifinta payments-ka:
 * 1. Tirtir payments-ka aan lahayn patient_id (NULL/empty)
 * 2. Tirtir payments-ka patient_id-koodu database-ka ku jirin (dadka aan diwangasnayn)
 * 3. Tirtir duplicate payments-ka isku patient_id, isku amount, isku xili ah (± 5 daqiiqo)
 * 4. Soo bandhig liiska payments-ka nadiif ah
 */

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  console.log('=== HOSPITAL PAYMENT CLEANUP SCRIPT ===\n');

  // ---------------------------------------------------
  // TALLAABADA 1: Fiiri dhammaan payments-ka jira
  // ---------------------------------------------------
  const allPayments = await prisma.$queryRaw`
    SELECT id, patient_name, patient_id, amount, status, created_at
    FROM payments
    ORDER BY created_at DESC
  `;

  console.log(`📊 Wadarta payments-ka database-ka: ${allPayments.length}`);

  // ---------------------------------------------------
  // TALLAABADA 2: Hel dhammaan patient_id-yada saxda ah
  // ---------------------------------------------------
  const validPatients = await prisma.$queryRaw`
    SELECT patient_id, full_name FROM patients
  `;

  const validPatientIds = new Set(validPatients.map(p => p.patient_id));
  console.log(`👥 Dadka diwangasgan (valid patients): ${validPatients.length}`);
  console.log('   Patient IDs saxda ah:', [...validPatientIds].join(', '));

  // ---------------------------------------------------
  // TALLAABADA 3: Caddi payments aan saxnayn
  // ---------------------------------------------------
  const nullPatientIds = allPayments.filter(p => !p.patient_id || p.patient_id.trim() === '');
  const invalidPatientIds = allPayments.filter(
    p => p.patient_id && p.patient_id.trim() !== '' && !validPatientIds.has(p.patient_id.trim())
  );
  const validPayments = allPayments.filter(
    p => p.patient_id && validPatientIds.has(p.patient_id.trim())
  );

  console.log(`\n❌ Payments aan lahayn patient_id: ${nullPatientIds.length}`);
  if (nullPatientIds.length > 0) {
    nullPatientIds.forEach(p =>
      console.log(`   ID=${p.id} | Patient: "${p.patient_name}" | Amount: ${p.amount} | ${p.created_at}`)
    );
  }

  console.log(`\n⚠️  Payments dadka aan diwangasnayn: ${invalidPatientIds.length}`);
  if (invalidPatientIds.length > 0) {
    invalidPatientIds.forEach(p =>
      console.log(`   ID=${p.id} | Patient: "${p.patient_name}" | patient_id="${p.patient_id}" | Amount: ${p.amount}`)
    );
  }

  // ---------------------------------------------------
  // TALLAABADA 4: Hel duplicate payments (isku patient_id + isku amount ± 5 daqiiqo)
  // ---------------------------------------------------
  const duplicatesToDelete = [];
  const seenKeys = new Map();

  // Kala-sooc wakhtiga si aanu u ilaalinno kan hore (ugu da'da weyn)
  const sortedValidPayments = [...validPayments].sort(
    (a, b) => new Date(a.created_at) - new Date(b.created_at)
  );

  for (const payment of sortedValidPayments) {
    const pid = payment.patient_id?.trim();
    const amt = payment.amount;
    const createdAt = new Date(payment.created_at);

    // Hubi haddii ay jirto payment la mid ah (isku patient, isku amount, ±5 daqiiqo)
    let isDuplicate = false;
    if (seenKeys.has(pid)) {
      const existingEntries = seenKeys.get(pid);
      for (const existing of existingEntries) {
        const timeDiff = Math.abs(createdAt - existing.time) / 1000 / 60; // daqiiqo
        if (existing.amount === amt && timeDiff <= 5) {
          isDuplicate = true;
          console.log(
            `\n🔁 DUPLICATE: ID=${payment.id} waa duplicate of ID=${existing.id}` +
            ` | Patient="${payment.patient_name}" | Amount=${amt} | TimeDiff=${timeDiff.toFixed(2)}min`
          );
          duplicatesToDelete.push(payment.id);
          break;
        }
      }
    }

    if (!isDuplicate) {
      if (!seenKeys.has(pid)) seenKeys.set(pid, []);
      seenKeys.get(pid).push({ id: payment.id, amount: amt, time: createdAt });
    }
  }

  console.log(`\n🔁 Duplicate payments la ogaaday: ${duplicatesToDelete.length}`);

  // ---------------------------------------------------
  // TALLAABADA 5: TIRTIR (hakad haddii aadan doonin)
  // ---------------------------------------------------
  const idsToDelete = [
    ...nullPatientIds.map(p => p.id),
    ...invalidPatientIds.map(p => p.id),
    ...duplicatesToDelete,
  ];

  if (idsToDelete.length === 0) {
    console.log('\n✅ Payments waa nadiif! Waxba tirtireyno ma jiro.');
    return;
  }

  console.log(`\n🗑️  IDs la tirtirayo: [${idsToDelete.join(', ')}]`);
  console.log('\nHakad 3 second ah kahor tirtirka...');
  await new Promise(r => setTimeout(r, 3000));

  // Tirtir PaymentAllocations-ka hore (foreign key)
  const allocationsDeleted = await prisma.$executeRaw`
    DELETE FROM payment_allocations WHERE payment_id IN (${idsToDelete.join(',')})
  `;
  console.log(`   PaymentAllocations tirtirmay: ${allocationsDeleted}`);

  // Tirtir Payments-ka
  const deleted = await prisma.payment.deleteMany({
    where: { id: { in: idsToDelete } },
  });

  console.log(`\n✅ Payments la tirtirmay: ${deleted.count}`);

  // ---------------------------------------------------
  // TALLAABADA 6: Soo bandhig payments-ka nadiif ah
  // ---------------------------------------------------
  const remaining = await prisma.$queryRaw`
    SELECT p.id, p.patient_name, p.patient_id, p.amount, p.status, p.service_type, p.created_at
    FROM payments p
    ORDER BY p.created_at DESC
  `;

  console.log(`\n📋 Payments-ka hadda jira (${remaining.length}):`);
  console.log('─'.repeat(80));
  remaining.forEach(p => {
    console.log(
      `ID=${p.id} | ${p.patient_name} (${p.patient_id}) | $${p.amount} | ${p.status} | ${p.service_type || '-'} | ${new Date(p.created_at).toLocaleString()}`
    );
  });
  console.log('─'.repeat(80));
}

main()
  .catch(err => {
    console.error('❌ Script error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
