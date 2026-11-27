import { eq, sql } from 'drizzle-orm'
import { categoryFieldsSchema } from '#shared/models'
import { categories } from '../../../db/schema'

// Nuova categoria in fondo all'elenco. L'id (il valore salvato nei pet) nasce dall'indirizzo e poi non cambia più
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const parsed = categoryFieldsSchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message ?? 'Dati non validi' })
  const { slug, emoji, hidden, names } = parsed.data
  const db = await useDb()
  await assertSlugFree(slug)

  // Lo stesso id può essere stato di una categoria cancellata (con l'indirizzo cambiato): si aggiunge un numero
  let id = slug
  for (let n = 2; (await db.select({ id: categories.id }).from(categories).where(eq(categories.id, id))).length; n++) id = `${slug}-${n}`
  const [last] = await db.select({ max: sql<number>`coalesce(max(${categories.position}), -1)::int` }).from(categories)
  await db.insert(categories).values({ id, slug, emoji, hidden, names, position: (last?.max ?? -1) + 1 })
  invalidateCategories()
  return { id }
})
