import { count, eq, inArray, sql } from 'drizzle-orm'
import { VOTE_STATS_MIN, type VoteOutcome } from '#shared/models'
import { pets, votes } from '../db/schema'

export default defineEventHandler(async (event): Promise<VoteOutcome> => {
  const { voterId, winnerId, loserId, weight } = await readVote(event, 'main')

  const db = await useDb()
  const delta = await db.transaction(async (tx) => {
    const rows = await tx.select({ id: pets.id, elo: pets.elo }).from(pets).where(inArray(pets.id, [winnerId, loserId]))
    const winner = rows.find(r => r.id === winnerId)
    const loser = rows.find(r => r.id === loserId)
    if (!winner || !loser) throw createError({ statusCode: 404, statusMessage: 'errors.petNotFound' })

    // Il delta resta nel voto: serve alle classifiche di settimana e mese
    const d = eloDelta(winner.elo, loser.elo) * weight
    const inserted = await tx.insert(votes)
      .values({ voterId, pairKey: pairKey(winnerId, loserId), winnerId, loserId, delta: d })
      .onConflictDoNothing()
      .returning({ id: votes.id })
    if (!inserted.length) return null
    // Oltre il tetto anonimo il voto resta registrato ma non tocca né Elo né vittorie
    if (!weight) return 0

    await tx.update(pets).set({ elo: sql`${pets.elo} + ${d}`, wins: sql`${pets.wins} + 1` }).where(eq(pets.id, winnerId))
    await tx.update(pets).set({ elo: sql`${pets.elo} - ${d}`, losses: sql`${pets.losses} + 1` }).where(eq(pets.id, loserId))
    return d
  })

  if (delta === null) throw createError({ statusCode: 409, statusMessage: 'errors.alreadyVoted' })

  // La ricompensa del voto: quanti hanno scelto come te in questa stessa coppia; se la coppia ha ancora
  // pochi voti, quanti duelli vince il preferito. Sotto VOTE_STATS_MIN voti il numero direbbe poco: niente
  const [[pair], [winner]] = await Promise.all([
    db.select({ total: count(), same: sql<number>`count(*) filter (where ${votes.winnerId} = ${winnerId})::int` })
      .from(votes).where(eq(votes.pairKey, pairKey(winnerId, loserId))),
    db.select({ wins: pets.wins, losses: pets.losses }).from(pets).where(eq(pets.id, winnerId)),
  ])
  const percent = (a: number, b: number) => Math.round((a / b) * 100)
  const played = (winner?.wins ?? 0) + (winner?.losses ?? 0)
  return {
    delta: Math.round(delta),
    agree: pair && pair.total >= VOTE_STATS_MIN ? percent(pair.same, pair.total) : null,
    winRate: played >= VOTE_STATS_MIN ? percent(winner!.wins, played) : null,
  }
})
