import { asc, eq } from 'drizzle-orm'
import type { MyIdentities } from '#shared/models'
import { userIdentities, users } from '../../db/schema'

// Account esterni collegati, per la pagina Account
export default defineEventHandler(async (event): Promise<MyIdentities> => {
  const session = await requireUser(event)
  const db = await useDb()
  const [[user], linked] = await Promise.all([
    db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, session.id)),
    db.select({ provider: userIdentities.provider, handle: userIdentities.handle }).from(userIdentities)
      .where(eq(userIdentities.userId, session.id)).orderBy(asc(userIdentities.createdAt)),
  ])
  return { hasPassword: !!user && user.passwordHash !== '!', linked, available: socialProviders() }
})
