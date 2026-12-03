import { and, asc, desc, eq, inArray, sql, type SQL } from 'drizzle-orm'
import { HAS_SONA, type PetGallery, type Rating } from '#shared/models'
import { petBadges } from '#shared/badges'
import { photos, pets, users, type Pet } from '../db/schema'
import { imageUrl, photoCredit, useDb } from './db'
import { loadTrophies } from './challenges'
import { loadAdoptions } from './shelters'
import { SAFE_ONLY, ratingIn } from './ratings'
import { ownerActive } from './visibility'

const TZ = 'Europe/Rome'

// Solo i pet con almeno una foto approvata (e il proprietario non sospeso) sono visibili al pubblico
export const hasApprovedPhoto = sql`exists (select 1 from ${photos} where ${photos.petId} = ${pets.id} and ${photos.status} = 'approved') and ${ownerActive}`
// Negli elenchi: almeno una foto approvata che chi guarda può vedere (livelli di maturità)
export const hasVisiblePhoto = (ratings: Rating[]) =>
  sql`exists (select 1 from ${photos} where ${photos.petId} = ${pets.id} and ${photos.status} = 'approved' and ${ratingIn(sql`${photos.rating}`, ratings)}) and ${ownerActive}`
// Nei duelli: almeno una foto approvata, spuntata per i duelli dal proprietario, di questi livelli
export const hasDuelPhoto = (ratings: Rating[]) =>
  sql`exists (select 1 from ${photos} where ${photos.petId} = ${pets.id} and ${photos.status} = 'approved' and ${photos.inDuels} and ${ratingIn(sql`${photos.rating}`, ratings)}) and ${ownerActive}`

// In classifiche e sfide entrano tutti, tranne i pet che un rifugio ha scelto di tenere fuori e quelli dei sospesi
export const inRankings = sql`not ${pets.hideFromRankings} and ${ownerActive}`
// Pet davanti in classifica di sempre: più cuori, o gli stessi cuori e un Elo (nascosto) più alto
export const aheadOf = (pet: { wins: number, elo: number }) =>
  sql`(${pets.wins} > ${pet.wins} or (${pets.wins} = ${pet.wins} and ${pets.elo} > ${pet.elo}))`

// Foto approvata e sicura più recente: copertina delle anteprime dei link (le vede chiunque)
export const coverImage = sql<string>`(select ${photos.image} from ${photos} where ${photos.petId} = ${pets.id} and ${photos.status} = 'approved' and ${photos.rating} = 'safe' order by ${photos.createdAt} desc limit 1)`

// Nei duelli ogni volta una foto approvata a caso tra quelle spuntate per i duelli
export async function randomApprovedImages(petIds: number[], duelsOnly = false, ratings: Rating[] = SAFE_ONLY) {
  const db = await useDb()
  const rows = await db.execute<{ id: number, pet_id: number, image: string, credit: string | null, credit_url: string | null }>(sql`
    select distinct on (pet_id) id, pet_id, image, credit, credit_url from ${photos}
    where ${inArray(photos.petId, petIds)} and status = 'approved' and ${ratingIn(sql`rating`, ratings)} ${duelsOnly ? sql`and in_duels` : sql``}
    order by pet_id, random()`)
  return new Map(rows.rows.map(r => [r.pet_id, { photoId: r.id, image: r.image, credit: photoCredit(r.credit, r.credit_url) }]))
}

/**
 * Pet con gallery. `includePrivate`: anche foto in attesa o rifiutate, di ogni livello (solo per il proprietario).
 * Agli altri solo le approvate dei livelli `ratings`; le approvate di altri livelli si contano in hiddenPhotos.
 * `keepHidden`: tiene anche i pet di cui chi guarda non vede nessuna immagine (la pagina del singolo pet)
 */
export async function loadGalleries(where: SQL | undefined, includePrivate: boolean, ratings: Rating[] = SAFE_ONLY, keepHidden = false): Promise<PetGallery[]> {
  const db = await useDb()
  const petRows = await db.select().from(pets)
    .where(includePrivate ? where : and(where, keepHidden ? hasApprovedPhoto : hasVisiblePhoto(ratings)))
    .orderBy(asc(pets.createdAt))
  if (!petRows.length) return []

  const petIds = petRows.map(p => p.id)
  const ownerIds = [...new Set(petRows.map(p => p.ownerId))]
  const [photoRows, owners, trophies, adoptions, badgeStats] = await Promise.all([
    db.select().from(photos)
      .where(and(inArray(photos.petId, petIds), includePrivate ? undefined : eq(photos.status, 'approved')))
      .orderBy(desc(photos.createdAt)),
    db.select({ id: users.id, username: users.username }).from(users).where(inArray(users.id, ownerIds)),
    loadTrophies(petIds),
    loadAdoptions(petIds),
    loadBadgeStats(petIds),
  ])
  const ownerName = new Map(owners.map(o => [o.id, o.username]))
  const visible = (ph: typeof photoRows[number]) => includePrivate || ratings.includes(ph.rating)

  return petRows.map(pet => ({
    ...publicStats(pet),
    // I cuori solo a chi guarda i propri pet: agli altri non arriva nemmeno il numero
    ...(includePrivate ? { wins: pet.wins } : {}),
    owner: ownerName.get(pet.ownerId) ?? '',
    trophies: trophies.get(pet.id) ?? [],
    badges: petBadges({
      hearts: pet.wins,
      approvedPhotos: photoRows.filter(ph => ph.petId === pet.id && ph.status === 'approved').length,
      challenges: badgeStats.get(pet.id)?.challenges ?? 0,
      weeksFirst: badgeStats.get(pet.id)?.weeksFirst ?? 0,
      adopted: pet.adoption === 'adopted',
    }),
    adoptionInfo: adoptions.get(pet.id) ?? null,
    ...(HAS_SONA ? { sona: pet.sona ?? null } : {}),
    hiddenPhotos: photoRows.filter(ph => ph.petId === pet.id && !visible(ph)).length,
    photos: photoRows.filter(ph => ph.petId === pet.id && visible(ph)).map(ph => ({
      id: ph.id,
      // Il file di una foto rifiutata viene cancellato: resta solo il motivo
      image: ph.status === 'rejected' ? '' : imageUrl(ph.image),
      status: ph.status,
      inDuels: ph.inDuels,
      rating: ph.rating,
      rejectReason: ph.rejectReason,
      credit: photoCredit(ph.credit, ph.creditUrl),
      createdAt: ph.createdAt.toISOString(),
    })),
  }))
}

/**
 * Per i traguardi: sfide a cui ha partecipato e settimane concluse al primo posto della sua specie
 * (stesso ordine della classifica settimanale: cuori ricevuti, a pari cuori l'Elo nascosto)
 */
async function loadBadgeStats(petIds: number[]) {
  const db = await useDb()
  const ids = sql.join(petIds.map(id => sql`${id}`), sql`, `)
  const { rows } = await db.execute<{ pet_id: number, challenges: number, weeks_first: number }>(sql`
    with weekly as (
      select date_trunc('week', v.created_at at time zone ${TZ}) as week, p.species, v.winner_id as pet_id, p.elo, count(*) as n
      from votes v join pets p on p.id = v.winner_id
      where v.delta > 0 and not p.hide_from_rankings
        and v.created_at < date_trunc('week', now() at time zone ${TZ}) at time zone ${TZ}
        and p.species in (select species from pets where id in (${ids}))
      group by 1, 2, 3, 4
    ),
    firsts as (
      select pet_id, count(*)::int as weeks_first from (
        select pet_id, row_number() over (partition by week, species order by n desc, elo desc, pet_id) as r from weekly
      ) w where r = 1 group by pet_id
    ),
    entries as (
      select pet_id, count(*)::int as challenges from challenge_entries where pet_id in (${ids}) group by pet_id
    )
    select p.id as pet_id, coalesce(e.challenges, 0) as challenges, coalesce(f.weeks_first, 0) as weeks_first
    from pets p left join entries e on e.pet_id = p.id left join firsts f on f.pet_id = p.id
    where p.id in (${ids})`)
  return new Map(rows.map(r => [r.pet_id, { challenges: r.challenges, weeksFirst: r.weeks_first }]))
}

function publicStats(pet: Pet) {
  return {
    id: pet.id,
    name: pet.name,
    species: pet.species,
    breed: pet.breed,
    city: pet.city,
    adoption: pet.adoption,
  }
}
