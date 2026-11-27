import type { AdDeal, AdTargeting } from '#shared/models'

// Testi nella lingua dell'interfaccia (admin.audience.*); nomi di paesi e giorni li dà il browser
const t = (key: string, params?: Record<string, unknown>) => useNuxtApp().$i18n.t(key, params ?? {})

// Tutti i paesi (ISO 3166-1 alpha-2, più XK Kosovo che usano i proxy): i nomi li dà il browser
const CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ')
// I più probabili per un sito italiano, in cima all'elenco
export const NEAR_COUNTRIES = ['IT', 'SM', 'VA', 'CH', 'FR', 'AT', 'SI', 'DE', 'ES', 'GB', 'US']

const names = new Map<string, Intl.DisplayNames>()
export function countryName(code: string | null) {
  if (!code) return t('admin.audience.unknown')
  const lang = intlLocale()
  if (!names.has(lang)) names.set(lang, new Intl.DisplayNames(lang, { type: 'region' }))
  try {
    return names.get(lang)!.of(code) ?? code
  }
  catch {
    return code
  }
}
export const ALL_COUNTRIES = () => CODES.map(code => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, intlLocale()))

/** Bandiera dal codice paese (due lettere → due simboli regionali) */
export const flag = (code: string | null) =>
  code ? String.fromCodePoint(...[...code].map(c => 0x1F1A5 + c.charCodeAt(0))) : '🌐'

export const LANG_NAMES: Record<string, string> = { it: 'Italiano', en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch' }
/** Giorni della settimana abbreviati, da lunedì: l'1 gennaio 2024 era un lunedì */
export const dayNames = () => Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(intlLocale(), { weekday: 'short' }))

const euro = (cents: number) => (cents / 100).toLocaleString(intlLocale(), { style: 'currency', currency: 'EUR' })
export { euro as formatEuro }

/** Riassunto del pubblico in poche voci, per l'elenco e l'anteprima */
export function audienceSummary(tg: AdTargeting, deal?: AdDeal) {
  const out: string[] = []
  const where = [...tg.countries.map(c => `${flag(c)} ${countryName(c)}`), ...tg.places.map(p => `📍 ${p.label.split(',')[0]} (${p.km} km)`)]
  out.push(where.length ? where.join(', ') : `🌍 ${t('admin.audience.everywhere')}`)
  if (tg.languages.length) out.push(tg.languages.map(l => LANG_NAMES[l]).join(', '))
  if (tg.species.length) out.push(tg.species.map(s => `${knownCategories().find(c => c.id === s)?.emoji ?? ''} ${speciesText(s, 'many')}`.trim()).join(', '))
  if (tg.audience === 'users') out.push(t('admin.audience.usersOnly'))
  if (tg.audience === 'guests') out.push(t('admin.audience.guestsOnly'))
  if (tg.days.length && tg.days.length < 7) out.push([...tg.days].sort().map(d => dayNames()[d - 1]).join(' '))
  if (tg.hours) out.push(`${tg.hours.from}–${tg.hours.to}`)
  if (deal?.maxPerPersonDay) out.push(t('admin.audience.perPerson', { n: deal.maxPerPersonDay }))
  return out
}

export function priceSummary(deal: AdDeal) {
  if (deal.priceType === 'flat') return t('admin.audience.priceFlat', { price: euro(deal.priceCents) })
  if (deal.priceType === 'cpm') return t('admin.audience.priceCpm', { price: euro(deal.priceCents) })
  if (deal.priceType === 'cpc') return t('admin.audience.priceCpc', { price: euro(deal.priceCents) })
  return ''
}
