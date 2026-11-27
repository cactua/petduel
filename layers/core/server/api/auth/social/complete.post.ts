import { eq } from 'drizzle-orm'
import { socialSignupSchema } from '#shared/models'
import { userIdentities, users } from '../../../db/schema'

// Iscrizione con un account esterno appena verificato: nome utente, regole ed età come l'iscrizione con email.
// Niente email né password: si possono aggiungere dopo dalla pagina Account
export default defineEventHandler(async (event) => {
  const pending = await pendingSocial(event)
  if (!pending) throw createError({ statusCode: 400, statusMessage: 'errors.socialExpired' })
  const parsed = socialSignupSchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message ?? 'validation.check' })
  const { username } = parsed.data

  const settings = await getSiteSettings()
  if (!settings.signupsOpen) throw createError({ statusCode: 403, statusMessage: 'errors.signupsClosed' })
  if (isReservedUsername(username)) throw createError({ statusCode: 400, statusMessage: 'errors.usernameUnavailable' })
  const db = await useDb()
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.username, username))
  if (taken) throw createError({ statusCode: 409, statusMessage: 'errors.usernameTaken' })
  if (await hitLimit(`signup:network:${networkOf(event)}`, 86_400_000) > settings.maxSignupsPerNetwork) {
    throw createError({ statusCode: 429, statusMessage: 'errors.tooManySignups' })
  }

  // "!" come password: nessuna password vale finché non se ne sceglie una
  const user = await db.transaction(async (tx) => {
    const [row] = await tx.insert(users).values({ email: null, username, passwordHash: '!', rulesAcceptedAt: new Date() })
      .onConflictDoNothing().returning()
    if (!row) return null
    const [identity] = await tx.insert(userIdentities)
      .values({ userId: row.id, provider: pending.provider, subject: pending.subject, handle: pending.handle })
      .onConflictDoNothing().returning({ id: userIdentities.id })
    // Nel frattempo lo stesso account esterno si è iscritto da un'altra parte: niente doppioni
    if (!identity) tx.rollback()
    return row
  }).catch(() => null)
  if (!user) throw createError({ statusCode: 409, statusMessage: 'errors.usernameTaken' })

  const back = safeRedirect((await getUserSession(event)).secure?.socialRedirect)
  await startSession(event, user)
  return { username: user.username, to: back }
})
