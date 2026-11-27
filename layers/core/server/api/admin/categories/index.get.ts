import { isNotNull, sql } from 'drizzle-orm'
import type { AdminCategory } from '#shared/models'
import { challenges, pets } from '../../../db/schema'

// Categorie con quanti partecipanti e sfide le usano (una categoria usata non si cancella, si nasconde)
export default defineEventHandler(async (event): Promise<AdminCategory[]> => {
  await requireAdmin(event)
  const db = await useDb()
  const [list, petRows, challengeRows] = await Promise.all([
    getCategories(),
    db.select({ id: pets.species, n: sql<number>`count(*)::int` }).from(pets).groupBy(pets.species),
    db.select({ id: challenges.species, n: sql<number>`count(*)::int` }).from(challenges).where(isNotNull(challenges.species)).groupBy(challenges.species),
  ])
  const uses = new Map<string, number>()
  for (const r of [...petRows, ...challengeRows]) if (r.id) uses.set(r.id, (uses.get(r.id) ?? 0) + r.n)
  return list.map(c => ({ ...c, uses: uses.get(c.id) ?? 0 }))
})
