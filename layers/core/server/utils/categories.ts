import { asc, eq, sql } from 'drizzle-orm'
import site from '#site'
import { NO_SPECIES, type Category } from '#shared/models'
import { categories, settings } from '../db/schema'

// Categorie del sito, lette una volta e tenute in memoria: cambiano solo dal pannello admin, che svuota la copia.
// Con più server dietro lo stesso database un cambio arriva agli altri entro un minuto
const TTL = 60_000
let cache: { at: number, list: Promise<Category[]> } | undefined

export function getCategories(): Promise<Category[]> {
  if (!cache || Date.now() - cache.at > TTL) {
    const list = load().catch((e) => {
      cache = undefined
      throw e
    })
    cache = { at: Date.now(), list }
  }
  return cache.list
}

export function invalidateCategories() {
  cache = undefined
}

async function load(): Promise<Category[]> {
  const db = await useDb()
  const rows = await db.select().from(categories).orderBy(asc(categories.position), asc(categories.createdAt))
  return rows.map(r => ({ id: r.id, slug: r.slug, emoji: r.emoji, position: r.position, hidden: r.hidden, names: r.names }))
}

/** Le categorie che si possono scegliere adesso */
export async function visibleCategories() {
  return (await getCategories()).filter(c => !c.hidden)
}

/**
 * Controlla la categoria scelta per un contenuto. Se il sito non ha categorie vale solo "".
 * current: quella che il contenuto ha già, che resta valida anche se nel frattempo è stata nascosta
 */
export async function assertCategory(id: string, current?: string) {
  if (id === current) return
  const visible = await visibleCategories()
  if (!visible.length ? id === NO_SPECIES : visible.some(c => c.id === id)) return
  throw createError({ statusCode: 400, statusMessage: 'validation.species' })
}

/**
 * Al primo avvio la tabella si riempie con le categorie di site.config.ts. Un segno nelle impostazioni ricorda
 * che è già successo, così le categorie cancellate dall'admin non tornano
 */
export async function seedCategories(db: Db) {
  const [done] = await db.select({ key: settings.key }).from(settings).where(eq(settings.key, 'categories_seeded'))
  if (done) return
  if (site.categories.length) {
    await db.insert(categories)
      .values(site.categories.map((c, i) => ({ id: c.id, slug: c.slug, emoji: c.emoji, position: i })))
      .onConflictDoNothing()
  }
  await db.insert(settings).values({ key: 'categories_seeded', value: sql`now()::text` }).onConflictDoNothing()
}

/** Due categorie non possono avere lo stesso indirizzo di classifica */
export async function assertSlugFree(slug: string, exceptId?: string) {
  const taken = (await getCategories()).find(c => c.slug === slug && c.id !== exceptId)
  if (taken) throw createError({ statusCode: 409, statusMessage: 'Indirizzo già usato da un\'altra categoria' })
}
