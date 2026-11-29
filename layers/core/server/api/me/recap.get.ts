import { eq } from 'drizzle-orm'
import type { RecapPrefs } from '#shared/models'
import { users } from '../../db/schema'

// Riepilogo del lunedì: com'è impostato, e se c'è un'email confermata a cui mandarlo
export default defineEventHandler(async (event): Promise<RecapPrefs> => {
  const user = await requireUser(event)
  const db = await useDb()
  const [me] = await db.select({ notify: users.recapNotify, email: users.recapEmail, address: users.email, verified: users.emailVerifiedAt })
    .from(users).where(eq(users.id, user.id))
  return { notify: !!me?.notify, email: !!me?.email, canEmail: !!(me?.address && me.verified) }
})
