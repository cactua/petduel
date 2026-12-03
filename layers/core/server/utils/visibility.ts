import { sql, type SQL } from 'drizzle-orm'
import { pets } from '../db/schema'

// I pet di un account sospeso spariscono da tutto ciò che è pubblico (duelli, classifiche, sfide, pagine).
// Per le query scritte a mano con l'alias "p": ownerActiveSql(sql`p.owner_id`)
export const ownerActiveSql = (ownerId: SQL) => sql`not exists (select 1 from users bu where bu.id = ${ownerId} and bu.banned_at is not null)`
export const ownerActive = ownerActiveSql(sql`${pets.ownerId}`)
