import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { conventions } from '../../../db/schema'

const paramsSchema = z.object({ id: z.coerce.number().int().positive() })

// Cancella una convention: spariscono anche i "ci sarò" e i badge (la sfida collegata resta)
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  const db = await useDb()
  const [row] = await db.delete(conventions).where(eq(conventions.id, id)).returning({ id: conventions.id })
  if (!row) throw createError({ statusCode: 404, statusMessage: 'errors.conventionNotFound' })
  return { ok: true }
})
