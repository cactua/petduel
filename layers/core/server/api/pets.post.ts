import { photos, pets } from '../db/schema'
import { petFieldsSchema } from '#shared/models'

// Nuovo pet con la sua prima foto, che entra in coda di approvazione (nei limiti delle Impostazioni admin)
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await assertUploadsOpen(user)
  await assertCanCreatePet(user)
  await assertPendingQuota(user.id)

  const { fields, image, credit, inDuels, rating } = await readPhotoUpload(event)
  const parsed = petFieldsSchema.safeParse(fields)
  if (!parsed.success) {
    await removeImage(image)
    throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message ?? 'validation.check' })
  }
  // Il nome fa parte dell'indirizzo della pagina (/u/<utente>/<nome>): due partecipanti dello stesso utente non lo condividono
  try {
    await assertCategory(parsed.data.species)
    await assertPetNameFree(user.id, parsed.data.name)
  }
  catch (e) {
    await removeImage(image)
    throw e
  }

  const db = await useDb()
  const pet = await db.transaction(async (tx) => {
    const [row] = await tx.insert(pets).values({ ...parsed.data, ownerId: user.id }).returning({ id: pets.id })
    await tx.insert(photos).values({ petId: row!.id, image, ...credit, inDuels, rating })
    return row!
  })
  return { petId: pet.id }
})
