import { entryIdUrl, type ChallengeTranslations } from '#shared/models'

// Parti del riepilogo del lunedì (idea 9) senza database: quando parte e cosa dice. Il giro è in recap.ts

const TZ = 'Europe/Rome'
const RECAP_HOUR = 9

/** È ora del riepilogo: lunedì dalle 9 in poi, o un giorno dopo (il server era spento), ora italiana */
export function recapDue(at: Date): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(at)
  const day = parts.find(p => p.type === 'weekday')?.value
  const hour = Number(parts.find(p => p.type === 'hour')?.value)
  return day !== 'Mon' || hour >= RECAP_HOUR
}

export interface RecapData {
  hearts: { n: number, name: string, petId: number } | null
  challenge: { slug: string, title: string, translations: ChallengeTranslations | null } | null
}

/**
 * Testo (chiave notif.* e parametri) e link del riepilogo; null se non c'è niente da dire
 * (nessun cuore e nessuna sfida in corso): meglio niente che un messaggio vuoto
 */
export function recapMessage(d: RecapData): { text: string, params: Record<string, string | number>, link: string } | null {
  const challenge = d.challenge
    ? {
        challenge: d.challenge.title,
        challengeSlug: d.challenge.slug,
        ...Object.fromEntries(Object.entries(d.challenge.translations ?? {}).flatMap(([lang, x]) => (x ? [[`challenge_${lang}`, x.title]] : []))),
      }
    : null
  if (d.hearts && challenge) {
    return { text: 'notif.recapBoth', params: { n: d.hearts.n, name: d.hearts.name, ...challenge }, link: entryIdUrl(d.hearts.petId) }
  }
  if (d.hearts) return { text: 'notif.recapHearts', params: { n: d.hearts.n, name: d.hearts.name }, link: entryIdUrl(d.hearts.petId) }
  if (challenge) return { text: 'notif.recapChallenge', params: challenge, link: `/challenges/${challenge.challengeSlug}` }
  return null
}
