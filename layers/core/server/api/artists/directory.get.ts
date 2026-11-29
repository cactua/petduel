import { sql } from 'drizzle-orm'
import { ARTISTS_PAGE, HAS_ARTISTS, artistsQuerySchema, type ArtistCard, type ArtistDirectory } from '#shared/models'

// "%" e "_" scritti da chi cerca valgono come lettere, non come jolly
const likeText = (q: string) => q.replace(/[\\%_]/g, m => `\\${m}`)

/**
 * Elenco degli artisti (idea 7): chi si è segnato come artista, con commissioni, bio e gli ultimi tre disegni.
 * Un disegno è suo se chi l'ha caricato lo indica come artista, oppure se l'ha caricato lui senza indicare
 * un altro autore. Prima chi ha le commissioni aperte, poi chi ha pubblicato da poco.
 * Filtri: commissioni aperte, categoria disegnata, ricerca per username. Mai chi è sospeso o bloccato
 */
export default defineEventHandler(async (event): Promise<ArtistDirectory> => {
  if (!HAS_ARTISTS) throw createError({ statusCode: 404 })
  const query = artistsQuerySchema.parse(getQuery(event))
  const user = await optionalUser(event)
  const ratings = await viewerRatings(event)
  const db = await useDb()
  const q = query.q ? `%${likeText(query.q.toLowerCase().replace(/^@/, ''))}%` : null

  const { rows } = await db.execute<{
    id: number, username: string, bio: string, commissions: ArtistCard['commissions'], commissions_url: string,
    works: number, images: string[] | null,
  }>(sql`
    with works as (
      select coalesce(ph.artist_id, case when ph.credit is null then p.owner_id end) as artist_id,
        ph.image, ph.created_at, p.species
      from photos ph join pets p on p.id = ph.pet_id
      where ph.status = 'approved' and ${ratingIn(sql`ph.rating`, ratings)}
    )
    select u.id, u.username, u.bio, u.commissions, u.commissions_url,
      (select count(*)::int from works w where w.artist_id = u.id) as works,
      (select json_agg(x.image) from (select image from works w where w.artist_id = u.id order by w.created_at desc limit 3) x) as images
    from users u
    where u.is_artist and u.banned_at is null
      ${user ? sql`and not exists (select 1 from blocks b where (b.blocker_id = ${user.id} and b.blocked_id = u.id) or (b.blocker_id = u.id and b.blocked_id = ${user.id}))` : sql``}
      ${query.open ? sql`and u.commissions = 'open'` : sql``}
      ${query.category ? sql`and exists (select 1 from works w where w.artist_id = u.id and w.species = ${query.category})` : sql``}
      ${q ? sql`and u.username like ${q}` : sql``}
    order by (u.commissions = 'open') desc,
      (select max(w.created_at) from works w where w.artist_id = u.id) desc nulls last, u.id
    limit ${ARTISTS_PAGE + 1} offset ${query.offset}`)

  const page = rows.slice(0, ARTISTS_PAGE)
  const avatars = await publicAvatars(page.map(r => r.id))
  return {
    artists: page.map(r => ({
      username: r.username,
      avatar: avatars.get(r.id) ?? null,
      bio: r.bio,
      commissions: r.commissions,
      // Il link per chiedere una commissione serve solo quando sono aperte
      commissionsUrl: r.commissions === 'open' ? r.commissions_url : '',
      works: Number(r.works),
      images: (r.images ?? []).map(imageUrl),
    })),
    more: rows.length > ARTISTS_PAGE,
  }
})
