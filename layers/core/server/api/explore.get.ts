import { sql } from 'drizzle-orm'
import { EXPLORE_PAGE, HAS_ARTISTS, exploreQuerySchema, type ExploreItem, type ExplorePerson, type ExploreResult } from '#shared/models'

const TZ = 'Europe/Rome'
// "%" e "_" scritti da chi cerca valgono come lettere, non come jolly
const likeText = (q: string) => q.replace(/[\\%_]/g, m => `\\${m}`)

/**
 * Esplora: personaggi con almeno un'immagine approvata, in tre schede.
 * new: le immagini approvate più di recente; loved: i più votati della settimana (da lunedì, ora italiana);
 * following: di chi segui, come proprietario o come artista. Filtri per categoria e commissioni aperte,
 * ricerca per nome del personaggio o username. Mai chi è sospeso, né chi ti ha bloccato o hai bloccato
 */
export default defineEventHandler(async (event): Promise<ExploreResult> => {
  const query = exploreQuerySchema.parse(getQuery(event))
  const user = await optionalUser(event)
  if (query.tab === 'following' && !user) throw createError({ statusCode: 401, statusMessage: 'errors.loginRequired' })
  const db = await useDb()
  const q = query.q ? `%${likeText(query.q.toLowerCase())}%` : null

  const blocked = user
    ? sql`and not exists (select 1 from blocks b where (b.blocker_id = ${user.id} and b.blocked_id = p.owner_id) or (b.blocker_id = p.owner_id and b.blocked_id = ${user.id}))`
    : sql``
  const loved = query.tab === 'loved'
  const ratings = await viewerRatings(event)
  const { rows } = await db.execute<{ id: number, name: string, species: string, owner: string, image: string, credit: string | null, credit_url: string | null, hearts: number | null }>(sql`
    select p.id, p.name, p.species, u.username as owner, ph.image, ph.credit, ph.credit_url, ${loved ? sql`v.hearts` : sql`null`} as hearts
    from pets p
    join users u on u.id = p.owner_id and u.banned_at is null
    join lateral (
      select image, credit, credit_url, artist_id, created_at from photos
      where pet_id = p.id and status = 'approved' and ${ratingIn(sql`rating`, ratings)} order by created_at desc limit 1
    ) ph on true
    ${loved
      ? sql`join (
          select winner_id, count(*)::int as hearts from votes
          where created_at >= date_trunc('week', now() at time zone ${TZ}) at time zone ${TZ}
          group by winner_id
        ) v on v.winner_id = p.id`
      : sql``}
    where true ${blocked}
      ${query.category ? sql`and p.species = ${query.category}` : sql``}
      ${query.open && HAS_ARTISTS
        ? sql`and ((u.is_artist and u.commissions = 'open')
            or exists (select 1 from users a where a.id = ph.artist_id and a.is_artist and a.commissions = 'open'))`
        : sql``}
      ${query.tab === 'following' && user
        ? sql`and exists (select 1 from follows f where f.follower_id = ${user.id} and (f.followed_id = p.owner_id or f.followed_id = ph.artist_id))`
        : sql``}
      ${q ? sql`and (lower(p.name) like ${q} or u.username like ${q})` : sql``}
    order by ${loved ? sql`v.hearts desc,` : sql``} ph.created_at desc, p.id desc
    limit ${EXPLORE_PAGE + 1} offset ${query.offset}`)

  const items: ExploreItem[] = rows.slice(0, EXPLORE_PAGE).map(r => ({
    id: r.id,
    name: r.name,
    species: r.species,
    image: imageUrl(r.image),
    owner: r.owner,
    credit: photoCredit(r.credit, r.credit_url),
    ...(r.hearts !== null ? { hearts: r.hearts } : {}),
  }))

  // Persone il cui username contiene la ricerca (solo nella prima pagina): prima chi inizia così
  let people: ExplorePerson[] = []
  if (q && !query.offset) {
    const start = `${likeText(query.q!.toLowerCase())}%`
    const { rows: found } = await db.execute<{ id: number, username: string, is_artist: boolean, commissions: ExplorePerson['commissions'] }>(sql`
      select u.id, u.username, u.is_artist, u.commissions from users u
      where u.banned_at is null and u.username like ${q}
        ${user ? sql`and not exists (select 1 from blocks b where (b.blocker_id = ${user.id} and b.blocked_id = u.id) or (b.blocker_id = u.id and b.blocked_id = ${user.id}))` : sql``}
      order by (u.username like ${start}) desc, length(u.username), u.username
      limit 8`)
    const avatars = await publicAvatars(found.map(f => f.id))
    people = found.map(f => ({ username: f.username, avatar: avatars.get(f.id) ?? null, commissions: f.is_artist ? f.commissions : '' }))
  }

  return { items, people, more: rows.length > EXPLORE_PAGE }
})
