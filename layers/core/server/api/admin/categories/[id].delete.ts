import { eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { categories, challenges, pets } from '../../../db/schema'

const paramsSchema = z.object({ id: z.string().min(1).max(60) })

// Si cancella solo una categoria che nessuno usa: altrimenti partecipanti e sfide resterebbero senza, meglio nasconderla
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  const db = await useDb()
  const [p] = await db.select({ n: sql<number>`count(*)::int` }).from(pets).where(eq(pets.species, id))
  const [c] = await db.select({ n: sql<number>`count(*)::int` }).from(challenges).where(eq(challenges.species, id))
  if ((p?.n ?? 0) + (c?.n ?? 0) > 0) throw createError({ statusCode: 409, statusMessage: 'La categoria è usata: nascondila invece di cancellarla' })
  const [row] = await db.delete(categories).where(eq(categories.id, id)).returning({ id: categories.id })
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Categoria non trovata' })
  invalidateCategories()
  return { ok: true }
})
