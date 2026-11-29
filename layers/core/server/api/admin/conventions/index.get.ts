import { sql } from 'drizzle-orm'
import type { AdminConvention } from '#shared/models'

// Tutte le convention, anche quelle finite (dalla più recente), con quanti avevano detto "ci sarò"
export default defineEventHandler(async (event): Promise<AdminConvention[]> => {
  await requireAdmin(event)
  const db = await useDb()
  const { rows } = await db.execute<{ id: number, slug: string, name: string, city: string, starts_on: string, ends_on: string, url: string, challenge_id: number | null, attendees: number }>(sql`
    select c.id, c.slug, c.name, c.city, to_char(c.starts_on, 'YYYY-MM-DD') as starts_on, to_char(c.ends_on, 'YYYY-MM-DD') as ends_on,
      c.url, c.challenge_id, (select count(*)::int from convention_attendees a where a.convention_id = c.id) as attendees
    from conventions c order by c.starts_on desc, c.id desc`)
  return rows.map(r => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    city: r.city,
    startsOn: r.starts_on,
    endsOn: r.ends_on,
    url: r.url,
    challengeId: r.challenge_id,
    attendees: Number(r.attendees),
  }))
})
