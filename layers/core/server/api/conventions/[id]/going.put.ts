import { and, eq, gte, sql } from 'drizzle-orm'
import { z } from 'zod'
import { HAS_CONVENTIONS } from '#shared/models'
import { conventionAttendees, conventions } from '../../../db/schema'

const paramsSchema = z.object({ id: z.coerce.number().int().positive() })
const bodySchema = z.object({ going: z.boolean() })

// "Ci sarò" (o non più) a una convention non ancora finita: il badge compare sul profilo
export default defineEventHandler(async (event) => {
  if (!HAS_CONVENTIONS) throw createError({ statusCode: 404 })
  const user = await requireUser(event)
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  const { going } = await readValidatedBody(event, bodySchema.parse)
  const db = await useDb()
  const [c] = await db.select({ id: conventions.id }).from(conventions)
    .where(and(eq(conventions.id, id), gte(conventions.endsOn, sql`(now() at time zone 'Europe/Rome')::date`)))
  if (!c) throw createError({ statusCode: 404, statusMessage: 'errors.conventionNotFound' })
  if (going) await db.insert(conventionAttendees).values({ conventionId: id, userId: user.id }).onConflictDoNothing()
  else await db.delete(conventionAttendees).where(and(eq(conventionAttendees.conventionId, id), eq(conventionAttendees.userId, user.id)))
  return { going }
})
