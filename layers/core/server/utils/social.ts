import type { H3Event } from 'h3'
import { and, eq } from 'drizzle-orm'
import { usernameSchema, type SocialProvider } from '#shared/models'
import { userIdentities, users } from '../db/schema'

/** Account esterno appena verificato dal suo servizio */
export interface SocialProfile {
  provider: SocialProvider
  /** Id che non cambia (id Discord, DID Bluesky, id Telegram) */
  subject: string
  /** Nome da mostrare: "@nome" su Discord e Telegram, l'handle su Bluesky */
  handle: string
}

const RESERVED = new Set(['admin', 'administrator', 'moderatore', 'moderazione', 'petduel', 'support', 'staff', 'root'])
/** Nomi utente che nessuno può prendere (iscrizione con email o con un account esterno) */
export const isReservedUsername = (username: string) => RESERVED.has(username)

// Quanto resta valido l'account esterno in attesa della scelta del nome utente
const PENDING_MS = 15 * 60 * 1000

/** Nome utente proposto a partire dal nome sul servizio: solo lettere minuscole, cifre e "_" */
export function suggestUsername(handle: string) {
  const base = handle.toLowerCase().split('.')[0]!.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20)
  return usernameSchema.safeParse(base).success ? base : ''
}

/** Indirizzo interno sicuro dove tornare (mai un altro sito) */
export function safeRedirect(value: unknown) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\') ? value : '/'
}

/** Prima di mandare al servizio esterno: ricorda dove tornare */
export async function rememberSocialRedirect(event: H3Event) {
  const to = safeRedirect(getQuery(event).redirect)
  await setUserSession(event, { secure: { socialRedirect: to } })
}

/**
 * Dopo la verifica del servizio esterno, dice dove mandare chi entra:
 * - account già collegato: si entra (se l'account non è sospeso)
 * - già collegato al sito con un altro account: si collega a quello (dalla pagina Account)
 * - nuovo: si sceglie il nome utente e si accettano le regole (/social/signup)
 */
export async function finishSocialLogin(event: H3Event, profile: SocialProfile): Promise<string> {
  const db = await useDb()
  const session = await getUserSession(event)
  const back = safeRedirect(session.secure?.socialRedirect)
  const [linked] = await db.select({ user: users }).from(userIdentities)
    .innerJoin(users, eq(users.id, userIdentities.userId))
    .where(and(eq(userIdentities.provider, profile.provider), eq(userIdentities.subject, profile.subject)))

  const current = session.user ? await loadSessionUser(session.user) : null
  if (current) {
    if (linked && linked.user.id !== current.id) return `/account?social=taken&provider=${profile.provider}#connections`
    if (!linked) {
      // Un solo account per servizio: chi ne collega un altro sostituisce il precedente
      await db.delete(userIdentities).where(and(eq(userIdentities.userId, current.id), eq(userIdentities.provider, profile.provider)))
      await db.insert(userIdentities).values({ userId: current.id, ...profile })
    }
    return '/account?social=linked#connections'
  }

  if (linked) {
    if (linked.user.bannedAt) return '/login?social=banned'
    // Il nome mostrato può cambiare sul servizio: si tiene aggiornato
    if (profile.handle) await db.update(userIdentities).set({ handle: profile.handle }).where(and(eq(userIdentities.provider, profile.provider), eq(userIdentities.subject, profile.subject)))
    await startSession(event, linked.user)
    return back
  }

  await setUserSession(event, {
    secure: { pendingSocial: { ...profile, suggested: suggestUsername(profile.handle), at: Date.now() }, socialRedirect: back },
  })
  return '/social/signup'
}

/** L'account esterno in attesa, se non è scaduto */
export async function pendingSocial(event: H3Event) {
  const session = await getUserSession(event)
  const p = session.secure?.pendingSocial
  return p && Date.now() - p.at < PENDING_MS ? p : null
}

/** Servizi configurati in .env: gli altri pulsanti non si mostrano */
export function socialProviders(): SocialProvider[] {
  const config = useRuntimeConfig()
  const out: SocialProvider[] = []
  if (config.oauth.discord.clientId && config.oauth.discord.clientSecret) out.push('discord')
  if (config.blueskyLogin) out.push('bluesky')
  if (config.telegramBotToken) out.push('telegram')
  return out
}

/** Un errore del servizio esterno o un rifiuto: si torna al login con un messaggio */
export function socialError(event: H3Event, provider: SocialProvider, error?: unknown) {
  if (error) console.warn(`[accesso ${provider}]`, error instanceof Error ? error.message : error)
  return sendRedirect(event, `/login?social=failed&provider=${provider}`)
}
