import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { SOCIAL_PROVIDERS } from '#shared/models'
import { userIdentities, users } from '../../../db/schema'

const paramsSchema = z.object({ provider: z.enum(SOCIAL_PROVIDERS) })

// Scollega un account esterno. Non si può togliere l'ultimo modo per entrare: senza password ne serve almeno un altro
export default defineEventHandler(async (event) => {
  const session = await requireUser(event)
  const { provider } = await getValidatedRouterParams(event, paramsSchema.parse)
  const db = await useDb()
  const [user] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, session.id))
  const linked = await db.select({ provider: userIdentities.provider }).from(userIdentities).where(eq(userIdentities.userId, session.id))
  if (user?.passwordHash === '!' && linked.filter(l => l.provider !== provider).length === 0) {
    throw createError({ statusCode: 400, statusMessage: 'errors.lastLogin' })
  }
  await db.delete(userIdentities).where(and(eq(userIdentities.userId, session.id), eq(userIdentities.provider, provider)))
  return { ok: true }
})
