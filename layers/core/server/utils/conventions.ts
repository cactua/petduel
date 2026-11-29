import { sql } from 'drizzle-orm'
import type { Convention, ConventionBadge } from '#shared/models'
import { publicAvatars } from './avatars'
import { useDb } from './db'

// Le date delle convention sono giorni di calendario: "oggi" è quello italiano, come per le sfide
const TZ = 'Europe/Rome'
// Facce mostrate su ogni card
const FACES = 5

/**
 * Convention non ancora finite, dalla più vicina, con quanti ci saranno e qualche faccia
 * (prima chi segui). Senza account going è sempre false. Chi è sospeso o bloccato non compare tra le facce
 */
export async function upcomingConventions(viewerId: number | null): Promise<Convention[]> {
  const db = await useDb()
  const { rows } = await db.execute<{
    id: number, slug: string, name: string, city: string, starts_on: string, ends_on: string, url: string,
    challenge_slug: string | null, challenge_title: string | null, attendees: number, going: boolean,
  }>(sql`
    select c.id, c.slug, c.name, c.city, to_char(c.starts_on, 'YYYY-MM-DD') as starts_on, to_char(c.ends_on, 'YYYY-MM-DD') as ends_on,
      c.url, ch.slug as challenge_slug, ch.title as challenge_title,
      (select count(*)::int from convention_attendees a join users u on u.id = a.user_id and u.banned_at is null where a.convention_id = c.id) as attendees,
      ${viewerId ? sql`exists (select 1 from convention_attendees a where a.convention_id = c.id and a.user_id = ${viewerId})` : sql`false`} as going
    from conventions c
    left join challenges ch on ch.id = c.challenge_id
    where c.ends_on >= (now() at time zone ${TZ})::date
    order by c.starts_on, c.id`)
  if (!rows.length) return []

  const ids = sql.join(rows.map(r => sql`${Number(r.id)}`), sql`, `)
  const { rows: faces } = await db.execute<{ convention_id: number, user_id: number, username: string }>(sql`
    select convention_id, user_id, username from (
      select a.convention_id, u.id as user_id, u.username,
        row_number() over (partition by a.convention_id order by
          ${viewerId ? sql`(exists (select 1 from follows f where f.follower_id = ${viewerId} and f.followed_id = u.id)) desc,` : sql``}
          a.created_at desc) as n
      from convention_attendees a join users u on u.id = a.user_id and u.banned_at is null
      where a.convention_id in (${ids})
        ${viewerId ? sql`and not exists (select 1 from blocks b where (b.blocker_id = ${viewerId} and b.blocked_id = u.id) or (b.blocker_id = u.id and b.blocked_id = ${viewerId}))` : sql``}
    ) x where n <= ${FACES}`)
  const avatars = await publicAvatars(faces.map(f => f.user_id))

  return rows.map(r => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    city: r.city,
    startsOn: r.starts_on,
    endsOn: r.ends_on,
    url: r.url,
    challenge: r.challenge_slug ? { slug: r.challenge_slug, title: r.challenge_title ?? '' } : null,
    attendees: Number(r.attendees),
    faces: faces.filter(f => f.convention_id === r.id).map(f => ({ username: f.username, avatar: avatars.get(f.user_id) ?? null })),
    going: !!r.going,
  }))
}

/** Convention non ancora finite a cui questa persona ha detto "ci sarò": i badge del suo profilo */
export async function conventionBadges(userId: number): Promise<ConventionBadge[]> {
  const db = await useDb()
  const { rows } = await db.execute<{ slug: string, name: string, starts_on: string }>(sql`
    select c.slug, c.name, to_char(c.starts_on, 'YYYY-MM-DD') as starts_on
    from convention_attendees a join conventions c on c.id = a.convention_id
    where a.user_id = ${userId} and c.ends_on >= (now() at time zone ${TZ})::date
    order by c.starts_on`)
  return rows.map(r => ({ slug: r.slug, name: r.name, startsOn: r.starts_on }))
}
