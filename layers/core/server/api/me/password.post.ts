import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { users } from '../../db/schema'
import { passwordSchema } from '#shared/models'

// current manca per chi non ha ancora una password (iscritto con un account esterno)
const bodySchema = z.object({ current: z.string().max(200).default(''), password: passwordSchema })

// Cambia la password, dopo aver confermato quella attuale (o la sceglie per la prima volta). Gli altri dispositivi vengono disconnessi
export default defineEventHandler(async (event) => {
  const session = await requireUser(event)
  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message ?? 'validation.check' })
  const { current, password } = parsed.data

  const db = await useDb()
  const [user] = await db.select().from(users).where(eq(users.id, session.id))
  if (!user) throw createError({ statusCode: 404, statusMessage: 'errors.userNotFound' })
  if (user.passwordHash !== '!') await confirmPassword(user, current)
  if (password.toLowerCase().includes(user.username) || password.toLowerCase() === user.email?.toLowerCase()) {
    throw createError({ statusCode: 400, statusMessage: 'errors.passwordContainsName' })
  }

  await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, user.id))
  await revokeOtherSessions(event, user.id)
  return { ok: true }
})
