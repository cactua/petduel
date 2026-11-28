import { count, eq, sql } from 'drizzle-orm'
import { cleanOffset, localDay, streakDays } from '#shared/streak'
import type { VoteCount } from '#shared/models'
import { pets } from '../../db/schema'

// Quante volte hai votato in tutto (duelli e sfide), anche senza account (stesso votante dei voti):
// è il numero accanto al cuore nella testata, che così non riparte da zero cambiando pagina.
// Legge la sessione senza scriverla: parte insieme al primo duello, e se creasse anche lei un votante
// anonimo i due cookie si sovrascriverebbero e il primo voto non varrebbe più.
// entries: quanti partecipanti ha caricato chi ha un account (null senza), per invitarlo a caricare il primo.
// today e streak: voti di oggi e giorni di fila, contati nel fuso del dispositivo (?tz = getTimezoneOffset())
export default defineEventHandler(async (event): Promise<VoteCount> => {
  const session = await getUserSession(event)
  const user = session.user ? await loadSessionUser(session.user) : null
  const voterId = user ? `u:${user.id}` : session.voterId
  if (!voterId) return { count: 0, entries: null, today: 0, streak: 0 }
  const offset = cleanOffset(getQuery(event).tz)
  const db = await useDb()
  // Voti per giorno locale: una riga per giorno, la loro somma è il totale
  const { rows } = await db.execute<{ day: string, n: number | string }>(sql`
    select to_char((created_at at time zone 'UTC') - ${offset} * interval '1 minute', 'YYYY-MM-DD') as day, count(*) as n
    from (
      select created_at from votes where voter_id = ${voterId}
      union all
      select created_at from challenge_votes where voter_id = ${voterId}
    ) v
    group by 1`)
  const today = localDay(new Date(), offset)
  const total = rows.reduce((sum, r) => sum + Number(r.n), 0)
  const [mine] = user ? await db.select({ n: count() }).from(pets).where(eq(pets.ownerId, user.id)) : []
  return {
    count: total,
    entries: mine ? mine.n : null,
    today: Number(rows.find(r => r.day === today)?.n ?? 0),
    streak: streakDays(rows.map(r => r.day), today),
  }
})
