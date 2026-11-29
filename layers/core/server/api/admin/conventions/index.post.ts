import { conventionFieldsSchema } from '#shared/models'
import { conventions } from '../../../db/schema'

// Nuova convention
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const parsed = conventionFieldsSchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message ?? 'validation.check' })
  const db = await useDb()
  const [row] = await db.insert(conventions).values(parsed.data).onConflictDoNothing().returning({ id: conventions.id })
  if (!row) throw createError({ statusCode: 409, statusMessage: 'admin.conventions.v.slugTaken' })
  return { id: row.id }
})
