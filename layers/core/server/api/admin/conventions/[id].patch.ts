import { and, eq, ne } from 'drizzle-orm'
import { z } from 'zod'
import { conventionFieldsSchema } from '#shared/models'
import { conventions } from '../../../db/schema'

const paramsSchema = z.object({ id: z.coerce.number().int().positive() })

// Modifica di una convention (anche l'indirizzo: i "ci sarò" seguono l'id, non lo slug)
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  const parsed = conventionFieldsSchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message ?? 'validation.check' })
  const db = await useDb()
  const [taken] = await db.select({ id: conventions.id }).from(conventions).where(and(eq(conventions.slug, parsed.data.slug), ne(conventions.id, id)))
  if (taken) throw createError({ statusCode: 409, statusMessage: 'admin.conventions.v.slugTaken' })
  const [row] = await db.update(conventions).set(parsed.data).where(eq(conventions.id, id)).returning({ id: conventions.id })
  if (!row) throw createError({ statusCode: 404, statusMessage: 'errors.conventionNotFound' })
  return { id }
})
