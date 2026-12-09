const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const counts = {
    users: await prisma.user.count(),
    patients: await prisma.patient.count(),
    appointments: await prisma.appointment.count(),
    queue_visits: await prisma.queueVisit.count(),
    vitals: await prisma.vitalSigns.count(),
    notes: await prisma.medicalNote.count(),
    labs: await prisma.labRequest.count(),
    radiology: await prisma.radiologyRequest.count(),
    prescriptions: await prisma.prescription.count(),
    medicines: await prisma.medicine.count(),
    payments: await prisma.payment.count(),
    wards: await prisma.ward.count(),
    beds: await prisma.wardBed.count(),
    admissions: await prisma.admission.count(),
    inventory_items: await prisma.inventoryItem.count(),
    chat_messages: await prisma.chatMessage.count()
  };
  console.log('=== REAL DATABASE RECORD COUNTS ===');
  console.table(counts);
}

main().catch(console.error).finally(() => prisma.$disconnect());
