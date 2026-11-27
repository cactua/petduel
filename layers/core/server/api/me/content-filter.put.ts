import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { users } from '../../db/schema'
import { HAS_RATINGS, ratingSchema, ratingsUpTo } from '#shared/models'

// Filtro dei contenuti (siti con site.ratings): fin dove vuole vedere. Oltre il sicuro serve dichiarare
// di essere maggiorenne, una volta (si salva quando); mai oltre il massimo ammesso dal sito
const bodySchema = z.object({ level: ratingSchema, adult: z.boolean().optional() })

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  if (!HAS_RATINGS) throw createError({ statusCode: 404 })
  const { level, adult } = await readValidatedBody(event, bodySchema.parse)
  if (!ratingsUpTo(siteMaxRating(await getSiteSettings())).includes(level)) {
    throw createError({ statusCode: 400, statusMessage: 'errors.ratingNotAllowed' })
  }

  const db = await useDb()
  const [me] = await db.select({ adultConfirmedAt: users.adultConfirmedAt }).from(users).where(eq(users.id, user.id))
  const confirmed = me?.adultConfirmedAt ?? (adult ? new Date() : null)
  if (level !== 'safe' && !confirmed) throw createError({ statusCode: 400, statusMessage: 'errors.adultRequired' })

  await db.update(users).set({ contentFilter: level, adultConfirmedAt: confirmed }).where(eq(users.id, user.id))
  const session = await getUserSession(event)
  await setUserSession(event, { user: { ...session.user!, contentFilter: level, adult: !!confirmed } })
  return { level, adult: !!confirmed }
})
