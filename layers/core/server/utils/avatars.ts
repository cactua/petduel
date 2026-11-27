import { and, eq, inArray } from 'drizzle-orm'
import { photos, users } from '../db/schema'

/**
 * Avatar pubblici di alcuni utenti (id utente → id dell'avatar), per mostrarli accanto ai loro pet.
 * Come sul profilo: si vede solo se l'immagine di partenza è approvata e sicura (qui nessuno è il proprietario).
 */
export async function publicAvatars(userIds: number[]): Promise<Map<number, string>> {
  if (!userIds.length) return new Map()
  const db = await useDb()
  const rows = await db.select({ id: users.id, avatar: users.avatarImage }).from(users)
    .innerJoin(photos, eq(photos.id, users.avatarPhotoId))
    .where(and(inArray(users.id, [...new Set(userIds)]), eq(photos.status, 'approved'), eq(photos.rating, 'safe')))
  return new Map(rows.flatMap(r => r.avatar ? [[r.id, r.avatar] as const] : []))
}
