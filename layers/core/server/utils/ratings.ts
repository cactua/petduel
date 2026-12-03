import { sql, type SQL } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { HAS_RATINGS, lowerRating, ratingsUpTo, type Rating, type SiteSettings } from '#shared/models'

// Livelli di maturità delle immagini (siti con site.ratings). Ogni elenco pubblico di immagini filtra
// per i livelli di chi guarda; anteprime dei link, avvisi e immagini del profilo restano sempre sul sicuro

export const SAFE_ONLY: Rating[] = ['safe']

/** Il livello più alto ammesso dal sito: sempre 'safe' sui siti senza site.ratings */
export function siteMaxRating(s: SiteSettings): Rating {
  return HAS_RATINGS ? s.maxRating : 'safe'
}

/**
 * I livelli che chi fa la richiesta può vedere: il più basso tra il massimo del sito e il suo filtro
 * (che vale 'safe' finché non conferma di essere maggiorenne). Senza accesso solo 'safe'.
 * Calcolato una volta per richiesta
 */
export async function viewerRatings(event: H3Event): Promise<Rating[]> {
  if (!HAS_RATINGS) return SAFE_ONLY
  if (event.context.viewerRatings) return event.context.viewerRatings as Rating[]
  const user = await optionalUser(event)
  const max = siteMaxRating(await getSiteSettings())
  const list = ratingsUpTo(user ? lowerRating(user.contentFilter ?? 'safe', max) : 'safe')
  event.context.viewerRatings = list
  return list
}

/**
 * Un'immagine si apre a chi non ne è proprietario né moderatore solo se è approvata e di un livello che chi guarda
 * ha scelto di vedere: vale anche per il link diretto /img/…, non solo per gli elenchi
 */
export function canSeePublicImage(photo: { status: string, rating: Rating }, ratings: Rating[]) {
  return photo.status === 'approved' && (photo.rating === 'safe' || ratings.includes(photo.rating))
}

/**
 * Condizione sul livello di una foto per le query scritte a mano: `ratingIn(sql\`ph.rating\`, list)`.
 * Con il solo 'safe' resta una condizione sempre presente: un'immagine ricaricata come allusiva sparisce subito
 */
export function ratingIn(column: SQL, list: Rating[]): SQL {
  return sql`${column} in (${sql.join(list.map(r => sql`${r}`), sql`, `)})`
}

// Al posto della copertina di un pet di cui chi guarda non vede nessuna immagine (classifiche e sfide, dove la posizione resta)
export const HIDDEN_IMAGE = '/hidden-image.svg'
