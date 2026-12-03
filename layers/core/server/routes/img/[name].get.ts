import { eq } from 'drizzle-orm'
import { photos, pets } from '../../db/schema'
import { parseImageName } from '#shared/images'

const CONTENT_TYPES = { webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml' } as const

// Foto approvate: pubbliche e in cache. In attesa: solo proprietario e moderatori.
// Oltre alla foto di base servono le varianti ritagliate (<id>-<ritaglio><larghezza>.<formato>).
export default defineEventHandler(async (event) => {
  const name = getRouterParam(event, 'name') ?? ''
  const parsed = parseImageName(name)
  if (!parsed) throw createError({ statusCode: 404 })

  const db = await useDb()
  const [photo] = await db.select({ status: photos.status, rating: photos.rating, ownerId: pets.ownerId })
    .from(photos).innerJoin(pets, eq(pets.id, photos.petId))
    .where(eq(photos.image, parsed.image))
  if (!photo || photo.status === 'rejected') throw createError({ statusCode: 404 })

  const isPublic = photo.status === 'approved'
  // Proprietario e moderatori vedono tutto; gli altri solo le approvate dei livelli ammessi dal loro filtro,
  // anche se hanno il link diretto (un'immagine esplicita condivisa in chat non si apre a chi non l'ha scelto)
  const isOwnerOrAdmin = async () => {
    const user = await optionalUser(event)
    return !!user && (user.id === photo.ownerId || await isAdmin(user.id))
  }
  const allowed = canSeePublicImage(photo, photo.rating === 'safe' ? SAFE_ONLY : await viewerRatings(event))
  if (!allowed && !await isOwnerOrAdmin()) throw createError({ statusCode: 404 })

  const v = parsed.variant
  const data = v
    ? await ensureVariant(parsed.image, v.variant, v.width, v.format)
    : await useStorage('uploads').getItemRaw(parsed.image)
  if (!data) throw createError({ statusCode: 404 })

  const ext = v ? v.format : parsed.image.split('.').pop() as keyof typeof CONTENT_TYPES
  setResponseHeaders(event, {
    'content-type': CONTENT_TYPES[ext],
    // Il nome di un file non cambia mai contenuto: le approvate possono restare in cache a lungo
    // Le immagini non sicure non restano nelle cache condivise (proxy, CDN): solo in quella di chi le ha viste
    'cache-control': !isPublic ? 'private, no-store' : photo.rating === 'safe' ? 'public, max-age=604800' : 'private, max-age=604800',
    'content-security-policy': 'default-src \'none\'; style-src \'unsafe-inline\'; sandbox',
  })
  return data
})
