const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('--- SEEDING & HARMONIZING WARDS, ROOMS & BEDS DATA ---');

  // 1. Ensure all standard Hospital Wards exist in Ward table
  const wardsToEnsure = [
    { name: 'General Male Ward', code: 'GMW-01', dept: 'Inpatient', desc: 'Adult Male General Medical & Surgical Ward' },
    { name: 'General Female Ward', code: 'GFW-01', dept: 'Inpatient', desc: 'Adult Female General Medical & Surgical Ward' },
    { name: 'Medical Ward', code: 'MED-01', dept: 'Internal Medicine', desc: 'Internal Medicine and Comprehensive Clinical Care' },
    { name: 'Surgical Ward', code: 'SURG-01', dept: 'Surgery', desc: 'Post-Operative Recovery and Surgical Inpatient Unit' },
    { name: 'Maternity Ward', code: 'MAT-01', dept: 'Obstetrics & Gynecology', desc: 'Maternity, Labor & Postnatal Neonatal Care' },
    { name: 'Pediatric Ward', code: 'PED-01', dept: 'Pediatrics', desc: 'Pediatric and Infant Inpatient Unit' },
    { name: 'ICU / Critical Care', code: 'ICU-01', dept: 'Intensive Care', desc: 'Intensive Care and Advanced Life Support Unit' },
    { name: 'VIP & Executive Ward', code: 'VIP-01', dept: 'Executive Care', desc: 'Private Deluxe VIP Inpatient Suites' }
  ];

  for (const w of wardsToEnsure) {
    const existing = await prisma.ward.findFirst({
      where: {
        OR: [
          { ward_name: w.name },
          { ward_code: w.code }
        ]
      }
    });
    if (!existing) {
      await prisma.ward.create({
        data: {
          ward_name: w.name,
          ward_code: w.code,
          department: w.dept,
          description: w.desc,
          status: 'ACTIVE'
        }
      });
      console.log(`+ Created Ward: ${w.name} (${w.code})`);
    } else {
      console.log(`✓ Ward already exists: ${existing.ward_name}`);
    }
  }

  // 2. Ensure each ward has standard rooms and link to Ward
  const allDbWards = await prisma.ward.findMany();
  const wardIdMap = new Map(allDbWards.map(w => [w.ward_name, w.id]));

  const roomsToEnsure = [
    // General Male Ward
    { ward_name: 'General Male Ward', room_no: 'Room 1', room_name: 'General Male Ward Room 1', room_type: 'General Medical', capacity: 8, daily_rate: 25.0 },
    { ward_name: 'General Male Ward', room_no: 'Room 102', room_name: 'Male Semi-Private Room 102', room_type: 'Semi-Private', capacity: 2, daily_rate: 50.0 },
    // General Female Ward
    { ward_name: 'General Female Ward', room_no: 'Room 1', room_name: 'General Female Ward Room 1', room_type: 'General Medical', capacity: 8, daily_rate: 25.0 },
    { ward_name: 'General Female Ward', room_no: '001', room_name: 'Female Inpatient Room 001', room_type: 'General Medical', capacity: 4, daily_rate: 25.0 },
    { ward_name: 'General Female Ward', room_no: 'Room 202', room_name: 'Female Semi-Private Room 202', room_type: 'Semi-Private', capacity: 2, daily_rate: 50.0 },
    // Medical Ward
    { ward_name: 'Medical Ward', room_no: 'Room 1', room_name: 'Medical Ward Main Room 1', room_type: 'General Medical', capacity: 6, daily_rate: 35.0 },
    { ward_name: 'Medical Ward', room_no: '22', room_name: 'Medical Observation Room 22', room_type: 'General Medical', capacity: 4, daily_rate: 35.0 },
    { ward_name: 'Medical Ward', room_no: 'VIP Room 101', room_name: 'Medical VIP Room 101', room_type: 'VIP Deluxe', capacity: 3, daily_rate: 85.0 },
    // Surgical Ward
    { ward_name: 'Surgical Ward', room_no: 'Room 1', room_name: 'Surgical Recovery Room 1', room_type: 'Post-Op Recovery', capacity: 6, daily_rate: 45.0 },
    { ward_name: 'Surgical Ward', room_no: 'Room 502', room_name: 'Surgical High Dependency Room 502', room_type: 'Semi-Private', capacity: 2, daily_rate: 65.0 },
    // Maternity Ward
    { ward_name: 'Maternity Ward', room_no: 'Room 1', room_name: 'Maternity Postnatal Room 1', room_type: 'Obstetric Care', capacity: 4, daily_rate: 35.0 },
    { ward_name: 'Maternity Ward', room_no: 'Delivery Suite 1', room_name: 'Labor & Delivery Suite 1', room_type: 'Private Suite', capacity: 2, daily_rate: 50.0 },
    // Pediatric Ward
    { ward_name: 'Pediatric Ward', room_no: 'Room 1', room_name: 'Pediatric General Room 1', room_type: 'Pediatric Medical', capacity: 4, daily_rate: 30.0 },
    { ward_name: 'Pediatric Ward', room_no: 'Room 402', room_name: 'Pediatric Care Room 402', room_type: 'Pediatric Medical', capacity: 2, daily_rate: 35.0 },
    // ICU / Critical Care
    { ward_name: 'ICU / Critical Care', room_no: 'Room 1', room_name: 'ICU Critical Monitoring Pod 1', room_type: 'ICU Intensive', capacity: 4, daily_rate: 120.0 },
    // VIP & Executive Ward
    { ward_name: 'VIP & Executive Ward', room_no: 'VIP Suite 01', room_name: 'Presidential VIP Suite 01', room_type: 'VIP Deluxe', capacity: 1, daily_rate: 85.0 },
    { ward_name: 'VIP & Executive Ward', room_no: 'VIP Suite 02', room_name: 'Executive VIP Suite 02', room_type: 'VIP Deluxe', capacity: 1, daily_rate: 85.0 }
  ];

  for (const r of roomsToEnsure) {
    const existingRoom = await prisma.room.findFirst({
      where: { ward_name: r.ward_name, room_no: r.room_no }
    });
    const wardId = wardIdMap.get(r.ward_name) || null;

    if (!existingRoom) {
      await prisma.room.create({
        data: {
          ward_name: r.ward_name,
          room_no: r.room_no,
          room_name: r.room_name,
          room_type: r.room_type,
          capacity: r.capacity,
          daily_rate: r.daily_rate,
          ward_id: wardId,
          status: 'AVAILABLE'
        }
      });
      console.log(`+ Created Room: ${r.ward_name} -> ${r.room_no}`);
    } else {
      await prisma.room.update({
        where: { id: existingRoom.id },
        data: {
          ward_id: wardId,
          room_name: existingRoom.room_name || r.room_name,
          daily_rate: existingRoom.daily_rate || r.daily_rate
        }
      });
    }
  }

  // 3. Create Available Beds for Rooms that currently have 0 beds (such as Room 001 in General Female Ward!)
  const bedsToEnsure = [
    // General Female Ward -> Room 001 (USER's SCREENSHOT!)
    { ward_name: 'General Female Ward', room_no: '001', bed_no: 'GF-001A', bed_type: 'Standard', daily_rate: 25.0 },
    { ward_name: 'General Female Ward', room_no: '001', bed_no: 'GF-001B', bed_type: 'Standard', daily_rate: 25.0 },
    { ward_name: 'General Female Ward', room_no: '001', bed_no: 'GF-001C', bed_type: 'Standard', daily_rate: 25.0 },
    { ward_name: 'General Female Ward', room_no: '001', bed_no: 'GF-001D', bed_type: 'Standard', daily_rate: 25.0 },
    // General Female Ward -> Room 202
    { ward_name: 'General Female Ward', room_no: 'Room 202', bed_no: 'GF-202A', bed_type: 'Semi-Private Bed', daily_rate: 50.0 },
    { ward_name: 'General Female Ward', room_no: 'Room 202', bed_no: 'GF-202B', bed_type: 'Semi-Private Bed', daily_rate: 50.0 },
    // General Male Ward -> Room 102
    { ward_name: 'General Male Ward', room_no: 'Room 102', bed_no: 'GM-102A', bed_type: 'Semi-Private Bed', daily_rate: 50.0 },
    { ward_name: 'General Male Ward', room_no: 'Room 102', bed_no: 'GM-102B', bed_type: 'Semi-Private Bed', daily_rate: 50.0 },
    // Medical Ward -> Room 22
    { ward_name: 'Medical Ward', room_no: '22', bed_no: 'MED-22A', bed_type: 'Standard Bed', daily_rate: 35.0 },
    { ward_name: 'Medical Ward', room_no: '22', bed_no: 'MED-22B', bed_type: 'Standard Bed', daily_rate: 35.0 },
    { ward_name: 'Medical Ward', room_no: '22', bed_no: 'MED-22C', bed_type: 'Standard Bed', daily_rate: 35.0 },
    { ward_name: 'Medical Ward', room_no: '22', bed_no: 'MED-22D', bed_type: 'Standard Bed', daily_rate: 35.0 },
    // Surgical Ward -> Room 502
    { ward_name: 'Surgical Ward', room_no: 'Room 502', bed_no: 'SURG-502A', bed_type: 'Post-Op Bed', daily_rate: 65.0 },
    { ward_name: 'Surgical Ward', room_no: 'Room 502', bed_no: 'SURG-502B', bed_type: 'Post-Op Bed', daily_rate: 65.0 },
    // Maternity Ward -> Delivery Suite 1
    { ward_name: 'Maternity Ward', room_no: 'Delivery Suite 1', bed_no: 'DEL-01', bed_type: 'Labor & Delivery Bed', daily_rate: 50.0 },
    { ward_name: 'Maternity Ward', room_no: 'Delivery Suite 1', bed_no: 'DEL-02', bed_type: 'Labor & Delivery Bed', daily_rate: 50.0 },
    // Pediatric Ward -> Room 402
    { ward_name: 'Pediatric Ward', room_no: 'Room 402', bed_no: 'PED-402A', bed_type: 'Pediatric Crib', daily_rate: 35.0 },
    { ward_name: 'Pediatric Ward', room_no: 'Room 402', bed_no: 'PED-402B', bed_type: 'Pediatric Crib', daily_rate: 35.0 },
    // ICU / Critical Care -> Room 1
    { ward_name: 'ICU / Critical Care', room_no: 'Room 1', bed_no: 'ICU-02', bed_type: 'ICU Ventilator Bed', daily_rate: 120.0 },
    { ward_name: 'ICU / Critical Care', room_no: 'Room 1', bed_no: 'ICU-03', bed_type: 'ICU Monitoring Bed', daily_rate: 120.0 },
    { ward_name: 'ICU / Critical Care', room_no: 'Room 1', bed_no: 'ICU-04', bed_type: 'ICU Monitoring Bed', daily_rate: 120.0 },
    // VIP & Executive Ward -> VIP Suite 01 & 02
    { ward_name: 'VIP & Executive Ward', room_no: 'VIP Suite 01', bed_no: 'VIP-01', bed_type: 'VIP Motorized Bed', daily_rate: 85.0 },
    { ward_name: 'VIP & Executive Ward', room_no: 'VIP Suite 02', bed_no: 'VIP-02', bed_type: 'VIP Motorized Bed', daily_rate: 85.0 }
  ];

  for (const b of bedsToEnsure) {
    const existingBed = await prisma.wardBed.findFirst({
      where: { ward_name: b.ward_name, bed_no: b.bed_no }
    });

    const targetRoom = await prisma.room.findFirst({
      where: { ward_name: b.ward_name, room_no: b.room_no }
    });

    if (!existingBed) {
      await prisma.wardBed.create({
        data: {
          ward_name: b.ward_name,
          room_no: b.room_no,
          room_id: targetRoom?.id || null,
          bed_no: b.bed_no,
          bed_type: b.bed_type,
          daily_rate: b.daily_rate,
          status: 'AVAILABLE'
        }
      });
      console.log(`+ Created Bed: ${b.ward_name} [${b.room_no}] -> ${b.bed_no} (AVAILABLE)`);
    } else {
      if (!existingBed.room_id && targetRoom) {
        await prisma.wardBed.update({
          where: { id: existingBed.id },
          data: { room_id: targetRoom.id, room_no: b.room_no }
        });
      }
    }
  }

  // 4. Link all existing beds to their corresponding room records
  const allCurrentRooms = await prisma.room.findMany();
  for (const r of allCurrentRooms) {
    const updated = await prisma.wardBed.updateMany({
      where: {
        ward_name: r.ward_name,
        room_no: r.room_no,
        room_id: null
      },
      data: {
        room_id: r.id
      }
    });
    if (updated.count > 0) {
      console.log(`✓ Linked ${updated.count} beds to room ${r.ward_name} -> ${r.room_no} (id: ${r.id})`);
    }
  }

  // Remove empty dummy test rooms if any with 0 beds that have names like 'c'
  const dummyRooms = await prisma.room.findMany({
    where: {
      room_no: 'c',
      beds: { none: {} }
    }
  });
  for (const dr of dummyRooms) {
    await prisma.room.delete({ where: { id: dr.id } });
    console.log(`- Removed dummy test room: ${dr.room_no}`);
  }

  console.log('--- WARD DATA HARMONIZATION COMPLETED SUCCESSFULLY ---');
}

main()
  .catch(err => {
    console.error('Migration error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
