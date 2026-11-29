import { eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import type { RecapPrefs } from '#shared/models'
import { users } from '../../db/schema'

const bodySchema = z.object({ notify: z.boolean(), email: z.boolean(), locale: z.string().max(10).optional() })

// Accende o spegne il riepilogo del lunedì (avviso e/o email). La lingua è quella in cui si sta usando il sito.
// Chi lo accende a metà settimana riceve il primo lunedì prossimo, non subito
export default defineEventHandler(async (event): Promise<RecapPrefs> => {
  const user = await requireUser(event)
  const { notify, email, locale } = await readValidatedBody(event, bodySchema.parse)
  const db = await useDb()
  const [me] = await db.select({ address: users.email, verified: users.emailVerifiedAt, notify: users.recapNotify, email: users.recapEmail })
    .from(users).where(eq(users.id, user.id))
  const canEmail = !!(me?.address && me.verified)
  if (email && !canEmail) throw createError({ statusCode: 400, statusMessage: 'errors.recapNeedsEmail' })
  const wasOff = !me?.notify && !me?.email
  await db.update(users).set({
    recapNotify: notify,
    recapEmail: email,
    recapLocale: mailLocale(locale),
    ...(wasOff && (notify || email)
      ? { recapSentWeek: sql`to_char(date_trunc('week', now() at time zone 'Europe/Rome'), 'YYYY-MM-DD')` }
      : {}),
  }).where(eq(users.id, user.id))
  return { notify, email, canEmail }
})
