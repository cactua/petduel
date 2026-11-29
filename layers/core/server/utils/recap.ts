import { sql } from 'drizzle-orm'
import type { ChallengeTranslations } from '#shared/models'
import { ensureChallenges } from './challenges'
import { useDb } from './db'
import { sendSiteMail } from './mail'
import { notify } from './notifications'
import { notificationPushText } from './pushText'
import { recapDue, recapMessage } from './recapText'

// Riepilogo del lunedì (idea 9): solo a chi l'ha acceso nell'account, come avviso, come email o entrambi.
// Una volta a settimana, dal lunedì alle 9 (ora italiana); se il server era spento parte appena torna, entro la settimana

const TZ = 'Europe/Rome'

/** Manda i riepiloghi della settimana a chi li ha accesi e non li ha ancora ricevuti. Restituisce quanti */
export async function sendWeeklyRecaps(now = new Date()) {
  if (!recapDue(now)) return 0
  const db = await useDb()
  const { rows: [w] } = await db.execute<{ week: string }>(sql`
    select to_char(date_trunc('week', now() at time zone ${TZ}), 'YYYY-MM-DD') as week`)
  const week = w!.week
  const { rows: people } = await db.execute<{ id: number }>(sql`
    select id from users
    where (recap_notify or recap_email) and banned_at is null and recap_sent_week is distinct from ${week}`)
  if (!people.length) return 0

  // La sfida della settimana appena cominciata (il calendario automatico la crea se manca)
  await ensureChallenges()
  const { rows: [current] } = await db.execute<{ slug: string, title: string, translations: ChallengeTranslations | null }>(sql`
    select slug, title, translations from challenges where starts_at <= now() and ends_at > now() order by starts_at desc limit 1`)
  const origin = useRuntimeConfig().siteUrl.replace(/\/+$/, '')

  let sent = 0
  for (const { id } of people) {
    // Si prende il turno prima di mandare: con due giri sovrapposti il riepilogo parte una volta sola
    const { rows: [me] } = await db.execute<{ username: string, email: string | null, verified: boolean, notify_on: boolean, email_on: boolean, locale: string }>(sql`
      update users set recap_sent_week = ${week}
      where id = ${id} and recap_sent_week is distinct from ${week}
      returning username, email, email_verified_at is not null as verified, recap_notify as notify_on, recap_email as email_on, recap_locale as locale`)
    if (!me) continue

    // Cuori della settimana appena finita, come nell'avviso settimanale
    const { rows: [best] } = await db.execute<{ total: number, id: number, name: string }>(sql`
      with week as (select date_trunc('week', now() at time zone ${TZ}) as this_week),
      hearts as (
        select p.id, p.name, count(*)::int as n
        from votes v join pets p on p.id = v.winner_id
        where p.owner_id = ${id} and v.delta > 0
          and v.created_at >= ((select this_week from week) - interval '1 week') at time zone ${TZ}
          and v.created_at < (select this_week from week) at time zone ${TZ}
        group by p.id
      )
      select (select sum(n)::int from hearts) as total, id, name from hearts order by n desc, id limit 1`)

    const message = recapMessage({
      hearts: best?.total ? { n: best.total, name: best.name, petId: best.id } : null,
      challenge: current ?? null,
    })
    if (!message) continue
    if (me.notify_on) await notify(id, `recap:${week}`, { emoji: '📬', ...message })
    if (me.email_on && me.email && me.verified) {
      await sendSiteMail(me.email, {
        kind: 'recap',
        locale: me.locale,
        username: me.username,
        link: origin ? `${origin}${message.link}` : undefined,
        message: notificationPushText({ text: message.text, params: JSON.stringify(message.params) }, me.locale),
      }, origin || null)
    }
    sent++
  }
  return sent
}
