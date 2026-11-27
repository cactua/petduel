import { and, eq, inArray, ne, notInArray } from 'drizzle-orm'
import { z } from 'zod'
import { pets, users, votes, type Pet } from '../db/schema'
import { speciesFilterSchema, type Duel } from '#shared/models'

const querySchema = z.object({ species: speciesFilterSchema })

export default defineEventHandler(async (event): Promise<Duel> => {
  const { species } = await getValidatedQuery(event, querySchema.parse)
  const { voterId, recent, userId } = await getVoter(event)
  const db = await useDb()
  // Chi hai bloccato non compare nei tuoi duelli
  const blocked = userId ? await blockedBy(userId) : []
  const votedKeys = new Set((await db.select({ key: votes.pairKey }).from(votes).where(eq(votes.voterId, voterId))).map(v => v.key))

  // Le due immagini di un duello sono sempre dello stesso livello di maturità: se ne sceglie uno a caso
  // tra quelli che chi vota può vedere, e se lì non c'è una coppia nuova si prova con gli altri
  const levels = [...await viewerRatings(event)].sort(() => Math.random() - 0.5)
  let pair: [Pet, Pet] | null = null
  let level = levels[0]!
  for (const r of levels) {
    const candidates = await db.select().from(pets).where(and(
      species ? eq(pets.species, species) : undefined,
      userId ? ne(pets.ownerId, userId) : undefined, // i propri pet non si votano
      blocked.length ? notInArray(pets.ownerId, blocked) : undefined,
      hasDuelPhoto([r]),
    ))
    pair = pickPair(candidates, votedKeys, recent)
    level = r
    if (pair) break
  }
  if (!pair) return { pets: null, token: null, viewer: userId ?? null }

  const [a, b] = pair
  const [images, owners, avatars] = await Promise.all([
    randomApprovedImages([a.id, b.id], true, [level]),
    db.select({ id: users.id, username: users.username }).from(users).where(inArray(users.id, [a.ownerId, b.ownerId])),
    publicAvatars([a.ownerId, b.ownerId]),
  ])
  const owner = (id: number) => owners.find(o => o.id === id)?.username ?? ''
  const toPet = (p: typeof a) => {
    const { photoId, image, credit } = images.get(p.id)!
    return { ...toPublicPet(p, image, owner(p.ownerId), credit), photoId, ownerAvatar: avatars.get(p.ownerId) ?? null }
  }

  await rememberSeen(event, voterId, recent, [a.id, b.id])
  return {
    pets: [toPet(a), toPet(b)],
    token: issueDuelToken(voterId, [a.id, b.id]),
    viewer: userId ?? null,
  }
})
