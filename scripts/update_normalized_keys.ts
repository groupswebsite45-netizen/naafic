import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

function normalizeMedicineIdentity(
  name: string,
  genericName?: string | null,
  strength?: string | null,
  dosageForm?: string | null
) {
  const normName = (name || '').trim().toLowerCase().replace(/\s+/g, ' ')
  const normGeneric = (genericName || '').trim().toLowerCase().replace(/\s+/g, ' ')
  const normStrength = (strength || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/(\d+)\s*(mg|g|mcg|ml|iu|iu\/ml|%)/gi, '$1$2')
  const normForm = (dosageForm || 'tablet').trim().toLowerCase().replace(/\s+/g, ' ')

  return {
    normalizedKey: `${normName}|${normGeneric}|${normStrength}|${normForm}`
  }
}

async function main() {
  console.log('Populating normalized_key on existing medicines...')
  const meds = await prisma.medicine.findMany()

  for (const m of meds) {
    const { normalizedKey } = normalizeMedicineIdentity(m.name, m.generic_name, m.strength, m.dosage_form)
    await prisma.medicine.update({
      where: { id: m.id },
      data: { normalized_key: normalizedKey }
    })
    console.log(`✓ Updated ${m.name} (${m.strength}) -> normalized_key: ${normalizedKey}`)
  }
  console.log('All medicines normalized successfully.')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
