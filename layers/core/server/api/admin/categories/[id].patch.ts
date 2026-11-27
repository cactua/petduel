import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { categoryFieldsSchema } from '#shared/models'
import { categories } from '../../../db/schema'

const paramsSchema = z.object({ id: z.string().min(1).max(60) })

// Cambia indirizzo, emoji, nomi o visibilità. L'id resta, così i partecipanti non perdono la categoria;
// il vecchio indirizzo della classifica smette di funzionare
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  const parsed = categoryFieldsSchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message ?? 'Dati non validi' })
  await assertSlugFree(parsed.data.slug, id)
  const db = await useDb()
  const [row] = await db.update(categories).set(parsed.data).where(eq(categories.id, id)).returning({ id: categories.id })
  if (!row) throw createError({ statusCode: 404, statusMessage: 'errors.categoryNotFound' })
  invalidateCategories()
  return { ok: true }
})
