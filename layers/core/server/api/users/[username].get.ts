import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { blocks, follows, pets, photos, users, votes } from '../../db/schema'
import { HAS_ARTISTS, HAS_CONVENTIONS, usernameSchema, type Profile, type ProfileMedia } from '#shared/models'
import type { Crop } from '#shared/images'

const paramsSchema = z.object({ username: usernameSchema })

// Profilo pubblico: solo username e pet, mai l'email
export default defineEventHandler(async (event): Promise<Profile> => {
  const parsed = paramsSchema.safeParse(getRouterParams(event))
  if (!parsed.success) throw createError({ statusCode: 404, statusMessage: 'errors.userNotFound' })

  const db = await useDb()
  const [profile] = await db.select({ id: users.id, username: users.username, createdAt: users.createdAt, isArtist: users.isArtist, artistLinks: users.artistLinks, commissions: users.commissions, commissionsUrl: users.commissionsUrl, bio: users.bio, pronouns: users.pronouns, avatarPhotoId: users.avatarPhotoId, avatarImage: users.avatarImage, avatarCrop: users.avatarCrop, bannerPhotoId: users.bannerPhotoId, bannerImage: users.bannerImage, bannerCrop: users.bannerCrop, bannedAt: users.bannedAt })
    .from(users).where(eq(users.username, parsed.data.username))
  if (!profile) throw createError({ statusCode: 404, statusMessage: 'errors.userNotFound' })

  const user = await optionalUser(event)
  // Un profilo sospeso sparisce per tutti tranne che per i moderatori
  if (profile.bannedAt && !(user && await isAdmin(user.id))) throw createError({ statusCode: 404, statusMessage: 'errors.userNotFound' })
  const isMe = user?.id === profile.id
  const ratings = await viewerRatings(event)
  const chosen = [profile.avatarPhotoId, profile.bannerPhotoId].filter((id): id is number => id !== null)
  const [shelter, [voted], galleries, manage, artworks, [blocked], [following], [followers], images] = await Promise.all([
    shelterOfUser(profile.id),
    db.select({ n: count() }).from(votes).where(eq(votes.voterId, `u:${profile.id}`)),
    loadGalleries(eq(pets.ownerId, profile.id), isMe, ratings),
    isMe ? shelterManage(profile.id) : null,
    HAS_ARTISTS
      ? db.select({ photoId: photos.id, petId: pets.id, name: pets.name, owner: users.username, image: photos.image }).from(photos)
          .innerJoin(pets, eq(pets.id, photos.petId)).innerJoin(users, eq(users.id, pets.ownerId))
          .where(and(eq(photos.artistId, profile.id), eq(photos.status, 'approved'), inArray(photos.rating, ratings), isNull(users.bannedAt)))
          .orderBy(desc(photos.createdAt)).limit(60)
      : [],
    user && !isMe
      ? db.select({ id: blocks.blockedId }).from(blocks).where(and(eq(blocks.blockerId, user.id), eq(blocks.blockedId, profile.id)))
      : [],
    user && !isMe
      ? db.select({ id: follows.followedId }).from(follows).where(and(eq(follows.followerId, user.id), eq(follows.followedId, profile.id)))
      : [],
    // Il numero di chi ti segue lo vedi solo tu: niente gara a chi ne ha di più
    isMe ? db.select({ n: count() }).from(follows).where(eq(follows.followedId, profile.id)) : [],
    // Stato delle immagini di partenza di avatar e banner
    chosen.length ? db.select({ id: photos.id, status: photos.status, rating: photos.rating }).from(photos).where(inArray(photos.id, chosen)) : [],
  ])
  // Si vedono solo con l'immagine di partenza approvata; finché è in revisione solo il proprietario
  const media = (photoId: number | null, id: string | null, crop: Crop | null): ProfileMedia | null => {
    const image = images.find(i => i.id === photoId)
    const status = image?.status
    // Un'immagine segnata come non sicura dopo averla scelta smette di valere come avatar o banner
    if (image && image.rating !== 'safe') return null
    if (!photoId || !id || !crop || !status || status === 'rejected' || (status === 'pending' && !isMe)) return null
    return { id, photoId, crop, pending: status === 'pending' }
  }
  return {
    username: profile.username,
    memberSince: profile.createdAt.toISOString(),
    isMe,
    shelter: shelter?.status === 'approved' ? (await toPublicShelters([shelter]))[0]! : null,
    votes: voted?.n ?? 0,
    pets: galleries,
    manage,
    artist: HAS_ARTISTS && profile.isArtist ? { links: profile.artistLinks, commissions: profile.commissions, commissionsUrl: profile.commissionsUrl } : null,
    artworks: artworks.map(a => ({ ...a, image: imageUrl(a.image) })),
    conventions: HAS_CONVENTIONS ? await conventionBadges(profile.id) : [],
    blocked: !!blocked,
    following: !!following,
    followers: followers?.n ?? null,
    bio: profile.bio,
    pronouns: profile.pronouns,
    avatar: media(profile.avatarPhotoId, profile.avatarImage, profile.avatarCrop),
    banner: media(profile.bannerPhotoId, profile.bannerImage, profile.bannerCrop),
  }
})
