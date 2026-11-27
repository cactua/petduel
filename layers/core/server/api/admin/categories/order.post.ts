import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { categories } from '../../../db/schema'

const bodySchema = z.object({ ids: z.array(z.string().min(1).max(60)).min(1).max(200) })

// Nuovo ordine delle categorie (come compaiono nei filtri e nel caricamento)
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'errors.invalidData' })
  const db = await useDb()
  await db.transaction(async (tx) => {
    for (const [i, id] of parsed.data.ids.entries()) await tx.update(categories).set({ position: i }).where(eq(categories.id, id))
  })
  invalidateCategories()
  return { ok: true }
})
