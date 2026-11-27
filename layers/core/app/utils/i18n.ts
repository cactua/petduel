import { REJECT_REASONS, type AppNotification, type Category, type CategoryForm, type ChallengeTranslations } from '#shared/models'
import { challengeTheme } from '#shared/themes'

const i18n = () => useNuxtApp().$i18n

/** Testo tradotto se il messaggio è una chiave (errori delle API, validazioni), altrimenti com'è */
export function tr(msg: string, params?: Record<string, unknown>) {
  const { t, te } = i18n()
  return te(msg) ? t(msg, params ?? {}) : msg
}

// Categorie del sito, impostate dal plugin categories (e dopo una modifica admin). Sono le stesse per tutti i visitatori,
// quindi una sola copia va bene anche sul server; così speciesText funziona anche fuori dal setup
let known: readonly Category[] = []
export function setKnownCategories(list: readonly Category[]) {
  known = list
}
export const knownCategories = () => known

/**
 * Nome tradotto della categoria ("Gatto", "Gatti", "tra i gatti"); vuoto se il sito non ha categorie.
 * Prima il nome scritto dall'admin nella lingua scelta, poi i file di lingua, poi il nome italiano dell'admin.
 * Nel codice che gira fuori dal setup (computed per useHead, funzioni chiamate dopo un await) va passato il t di useI18n
 */
export function speciesText(species: string, form: CategoryForm, t?: (key: string) => string) {
  if (!species) return ''
  const app = tryUseNuxtApp()
  const translate = t ?? app?.$i18n.t ?? ((k: string) => k)
  const c = known.find(x => x.id === species)
  const saved = c?.names[app?.$i18n.locale.value ?? 'it']?.[form]
  if (saved) return saved
  const key = `species.${species}.${form}`
  const fallback = c?.names.it?.[form] ?? ''
  // te evita gli avvisi di vue-i18n per le chiavi mancanti (categorie nuove)
  if (app && !app.$i18n.te(key)) return fallback
  const out = translate(key)
  return out !== key ? out : fallback
}

/** Lingua del browser per Intl ("it-IT", "en-US"...) */
export const intlLocale = () => i18n().localeProperties.value.language ?? 'it-IT'

/**
 * Titolo e descrizione di una sfida nella lingua scelta: quelle dei moderatori hanno le traduzioni salvate,
 * quelle automatiche si traducono con i testi del sito. Senza traduzione resta l'italiano
 */
export function challengeText<T extends { slug: string, title: string, description?: string, translations?: ChallengeTranslations }>(c: T) {
  const { t, locale } = i18n()
  const saved = c.translations?.[locale.value]
  if (saved) return { title: saved.title, description: saved.description }
  const theme = challengeTheme(c)
  if (!theme) return { title: c.title, description: c.description ?? '' }
  return { title: t(`themes.${theme.slug}.title`), description: t(`themes.${theme.slug}.description`) }
}

/** Motivo di rifiuto di una foto: quelli della lista si traducono, quelli scritti a mano no */
export function rejectReason(reason: string) {
  const i = (REJECT_REASONS as readonly string[]).indexOf(reason)
  return i < 0 ? reason : i18n().t(`reasons.${i}`)
}

/** Consiglio gentile su come rimediare a un rifiuto (reasonTips.<n>); vuoto per i motivi scritti a mano */
export function reasonTip(reason: string) {
  const i = (REJECT_REASONS as readonly string[]).indexOf(reason)
  const { t, te } = i18n()
  return i >= 0 && te(`reasonTips.${i}`) ? t(`reasonTips.${i}`) : ''
}

/** Gli avvisi salvano chiave e parametri: si traducono qui. I vecchi avvisi hanno già il testo */
export function notificationText(n: AppNotification) {
  if (!n.params) return n.text
  const { t } = i18n()
  const p: Record<string, unknown> = { ...n.params }
  const savedTitle = p[`challenge_${i18n().locale.value}`]
  if (typeof savedTitle === 'string') p.challenge = savedTitle
  else if (typeof p.challengeSlug === 'string' && typeof p.challenge === 'string') p.challenge = challengeText({ slug: p.challengeSlug, title: p.challenge }).title
  // Dopo un rifiuto, un consiglio su come rimediare
  const tip = typeof p.reason === 'string' && p.reason ? reasonTip(p.reason) : ''
  if (typeof p.reason === 'string') p.reason = rejectReason(p.reason)
  if (typeof p.species === 'string') p.species = speciesText(p.species, 'many')
  // {n} numerico: il testo può avere singolare e plurale
  const text = typeof p.n === 'number' ? t(n.text, p, p.n) : t(n.text, p)
  return tip ? `${text}. ${tip}` : text
}
