import { count, eq, sql } from 'drizzle-orm'
import { pets } from '../../db/schema'

// Quante volte hai votato in tutto (duelli e sfide), anche senza account (stesso votante dei voti):
// è il numero accanto al cuore nella testata, che così non riparte da zero cambiando pagina.
// Legge la sessione senza scriverla: parte insieme al primo duello, e se creasse anche lei un votante
// anonimo i due cookie si sovrascriverebbero e il primo voto non varrebbe più.
// entries: quanti partecipanti ha caricato chi ha un account (null senza), per invitarlo a caricare il primo
export default defineEventHandler(async (event): Promise<{ count: number, entries: number | null }> => {
  const session = await getUserSession(event)
  const user = session.user ? await loadSessionUser(session.user) : null
  const voterId = user ? `u:${user.id}` : session.voterId
  if (!voterId) return { count: 0, entries: null }
  const db = await useDb()
  const { rows } = await db.execute<{ n: number | string }>(sql`
    select (select count(*) from votes where voter_id = ${voterId})
         + (select count(*) from challenge_votes where voter_id = ${voterId}) as n`)
  const [mine] = user ? await db.select({ n: count() }).from(pets).where(eq(pets.ownerId, user.id)) : []
  return { count: Number(rows[0]?.n ?? 0), entries: mine ? mine.n : null }
})
