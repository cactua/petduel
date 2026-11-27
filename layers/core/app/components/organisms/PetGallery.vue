<script setup lang="ts">
import { HAS_ARTISTS, HAS_BREED_CITY, HAS_RATINGS, HAS_SONA, petFieldsSchema, type PetGallery, type Rating } from '#shared/models'
import { HEART_TIERS } from '#shared/badges'
const { ids: speciesIds } = useCategories()

const props = defineProps<{ pet: PetGallery, editable?: boolean, linkTitle?: boolean, hero?: boolean }>()
const { user } = useUserSession()
const emit = defineEmits<{ changed: [], deleted: [] }>()

// Copertina: l'ultima foto pubblica (o, per il proprietario, l'ultima che ha caricato)
const cover = computed(() =>
  (props.pet.photos.find(p => p.status === 'approved') ?? props.pet.photos.find(p => p.image))?.image ?? '')

// Visore a tutto schermo: si sfogliano le foto che hanno un'immagine (al proprietario anche quelle in attesa)
const { t } = useI18n()
// Limite di immagini per voce (Impostazioni admin): piena, al posto di "Aggiungi" si dice perché
const limits = useSiteLimits()
const full = computed(() => !!props.editable && limits.photosFull(props.pet))
const viewerPhotos = computed(() => props.pet.photos.filter(p => p.image).map(p => ({
  image: p.image!, alt: t('pet.photoOf', { name: props.pet.name }), credit: p.credit,
  id: !props.editable && p.status === 'approved' ? p.id : undefined,
})))
const viewing = ref<number | null>(null)
const openPhoto = (image: string) => (viewing.value = Math.max(0, viewerPhotos.value.findIndex(p => p.image === image)))

// Nelle liste una riga di riquadri (due su mobile): le prime foto, poi "Mostra tutte" e "Aggiungi foto"
const tiles = computed(() => 8 - (props.editable ? 1 : 0))
const expanded = ref(false)
const shownPhotos = computed(() => {
  // Nella pagina del personaggio la copertina è già in grande: nella striscia non si ripete
  const all = props.hero ? props.pet.photos.filter(p => !p.image || p.image !== cover.value) : props.pet.photos
  return props.hero || expanded.value || all.length <= tiles.value ? all : all.slice(0, tiles.value - 1)
})
const hiddenCount = computed(() => props.hero ? 0 : props.pet.photos.length - shownPhotos.value.length)
// I comandi del proprietario (duelli, modifica, elimina) compaiono solo dopo "Gestisci"
// Modalità Gestisci: la pagina la condivide con la scheda del personaggio (v-model:managing)
const managing = defineModel<boolean>('managing', { default: false })
// Popover dei cuori: stessa logica dei badge, con una chiave che nessun badge usa
const HEARTS = '__hearts'
const adoption = computed(() => props.pet.adoptionInfo?.status ?? null)

const error = ref('')
const confirming = ref<number | null>(null)

// Quali immagini usare nei duelli: si cambia subito qui, e si torna indietro se il server non accetta
const duelOverride = reactive<Record<number, boolean>>({})
const isInDuels = (p: { id: number, inDuels: boolean }) => duelOverride[p.id] ?? p.inDuels
const togglingDuel = ref<number | null>(null)
async function setInDuels(photoId: number, value: boolean) {
  error.value = ''
  duelOverride[photoId] = value
  togglingDuel.value = photoId
  try {
    await $fetch(`/api/photos/${photoId}`, { method: 'PATCH', body: { inDuels: value } })
  }
  catch (e) {
    duelOverride[photoId] = !value
    error.value = errorMessage(e)
  }
  finally {
    togglingDuel.value = null
  }
}
// Livello di maturità di un'immagine già caricata: alzarlo vale subito, abbassarlo su un'approvata la rimanda in revisione
const ratingOverride = reactive<Record<number, Rating>>({})
const ratingOf = (p: { id: number, rating: Rating }) => ratingOverride[p.id] ?? p.rating
const savingRating = ref<number | null>(null)
async function setRating(photoId: number, value: Rating) {
  error.value = ''
  savingRating.value = photoId
  try {
    const res = await $fetch<{ status: string }>(`/api/photos/${photoId}`, { method: 'PATCH', body: { rating: value } })
    ratingOverride[photoId] = value
    if (res.status === 'pending') emit('changed')
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    savingRating.value = null
  }
}
// Artista di un'immagine già caricata (solo sui siti che lo chiedono): stessi campi del caricamento
const creditEditing = ref<number | null>(null)
const creditForm = reactive({ credit: '', creditUrl: '', artist: '' })
const creditSaving = ref(false)
function editCredit(photo: { id: number, credit: { text: string, url: string | null } | null }) {
  const c = photo.credit
  const registered = !!c?.url?.startsWith('/u/')
  Object.assign(creditForm, { artist: registered ? c!.text.replace(/^@/, '') : '', credit: registered ? '' : c?.text ?? '', creditUrl: registered ? '' : c?.url ?? '' })
  creditEditing.value = photo.id
  error.value = ''
}
async function saveCredit() {
  if (creditEditing.value === null) return
  creditSaving.value = true
  error.value = ''
  try {
    await $fetch(`/api/photos/${creditEditing.value}`, { method: 'PATCH', body: { credit: { ...creditForm } } })
    creditEditing.value = null
    emit('changed')
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    creditSaving.value = false
  }
}

// Riepilogo: quante immagini girano nei duelli (le rifiutate non contano)
const usable = computed(() => props.pet.photos.filter(p => p.status !== 'rejected'))
const duelCount = computed(() => usable.value.filter(isInDuels).length)
const noDuelPhoto = computed(() => usable.value.length > 0 && !props.pet.photos.some(p => p.status === 'approved' && isInDuels(p)))

async function remove(photoId: number) {
  if (confirming.value !== photoId) {
    confirming.value = photoId
    return
  }
  try {
    await $fetch(`/api/photos/${photoId}`, { method: 'DELETE' })
    emit('changed')
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  confirming.value = null
}

// Correzione dei dati e cancellazione del pet (solo il proprietario)
const editing = ref(false)
const form = reactive({ name: '', species: props.pet.species, breed: '', city: '' })
const saving = ref(false)
function startEdit() {
  Object.assign(form, { name: props.pet.name, species: props.pet.species, breed: props.pet.breed, city: props.pet.city })
  error.value = ''
  editing.value = true
}
async function save() {
  error.value = ''
  const check = petFieldsSchema.safeParse(form)
  if (!check.success) {
    error.value = tr(check.error.issues[0]?.message ?? 'validation.check')
    return
  }
  saving.value = true
  try {
    await $fetch(`/api/pets/${props.pet.id}`, { method: 'PATCH', body: check.data })
    editing.value = false
    emit('changed')
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    saving.value = false
  }
}

const confirmingPet = ref(false)
async function removePet() {
  if (!confirmingPet.value) {
    confirmingPet.value = true
    return
  }
  saving.value = true
  try {
    await $fetch(`/api/pets/${props.pet.id}`, { method: 'DELETE' })
    emit('deleted')
  }
  catch (e) {
    error.value = errorMessage(e)
    confirmingPet.value = false
  }
  finally {
    saving.value = false
  }
}

// Prossima fascia di cuori da raggiungere (la vede solo il proprietario)
// Traguardo aperto: un tocco ne mostra la spiegazione in un fumetto (il title non basta sui telefoni)
const openBadge = ref<string | null>(null)
const nextTier = computed(() => HEART_TIERS.find(t => (props.pet.wins ?? 0) < t.min))
</script>

<template>
  <article class="pet-gallery" :class="{ 'pet-gallery--hero': hero }">
    <div class="pet-gallery__head">
      <figure v-if="cover" class="pet-gallery__cover"><PetEars :species="pet.species" /><component :is="hero ? 'button' : 'span'" :type="hero ? 'button' : undefined" class="pet-gallery__zoom" :class="{ 'pet-gallery__zoom--static': !hero }" :aria-label="hero ? $t('pet.openGallery') : undefined" @click="hero && openPhoto(cover)"><picture><source v-for="s in photoSources(cover, 's', hero ? '(min-width: 760px) 340px, 92vw' : '68px', hero ? 'v' : undefined)" :key="`${s.media}${s.type}`" v-bind="s"><img :src="cover" :alt="hero ? $t('pet.photoOf', { name: pet.name }) : ''" class="pet-gallery__cover-img"></picture></component></figure>
      <div class="pet-gallery__info">
        <div class="pet-gallery__title">
          <component :is="hero ? 'h1' : 'h2'" class="pet-gallery__name">
            <NuxtLink v-if="linkTitle" :to="entryUrl(pet)" class="pet-gallery__name-link">{{ pet.name }}</NuxtLink>
            <template v-else>{{ pet.name }}</template>
          </component>
          <NuxtLink v-if="adoption && !hero" :to="entryUrl(pet)" class="pet-gallery__adopt" :class="`pet-gallery__adopt--${adoption}`">{{ $t(`adoption.status.${adoption}`) }}</NuxtLink>
          <button
            v-if="editable" type="button" class="pet-gallery__manage" :class="{ 'is-active': managing }" :aria-pressed="managing"
            @click="managing = !managing; confirmingPet = false; confirming = null"
          >
            {{ managing ? $t('gallery.done') : $t('gallery.manage') }}
          </button>
        </div>
        <p class="pet-gallery__sub">{{ [pet.breed || speciesText(pet.species, 'one'), pet.city, hero ? `@${pet.owner}` : ''].filter(Boolean).join(' · ') }}</p>
        <slot name="actions" />
        <!-- Una riga sola di etichette: cuori (solo il proprietario, col prossimo traguardo al tocco), badge e trofei -->
        <ul v-if="editable || pet.badges.length || pet.trophies.length" class="pet-gallery__badges" :aria-label="$t('badges.title')">
          <li v-if="editable">
            <AppPopover v-if="nextTier" :open="openBadge === HEARTS" @update:open="(v: boolean) => openBadge = v ? HEARTS : (openBadge === HEARTS ? null : openBadge)">
              <template #trigger="{ toggle, attrs }">
                <button type="button" class="pet-gallery__badge pet-gallery__badge--hearts" :class="{ 'is-active': openBadge === HEARTS }" v-bind="attrs" @click="toggle">
                  <span aria-hidden="true">♥</span> {{ pet.wins ?? 0 }} {{ $t('pet.hearts') }}
                </button>
              </template>
              {{ $t('badges.next', { emoji: nextTier.emoji, name: $t(`badges.${nextTier.key}.name`), n: nextTier.min - (pet.wins ?? 0) }, nextTier.min - (pet.wins ?? 0)) }}
            </AppPopover>
            <span v-else class="pet-gallery__badge pet-gallery__badge--hearts"><span aria-hidden="true">♥</span> {{ pet.wins ?? 0 }} {{ $t('pet.hearts') }}</span>
          </li>
          <li v-for="b in pet.badges" :key="b.key">
            <AppPopover :open="openBadge === b.key" @update:open="(v: boolean) => openBadge = v ? b.key : (openBadge === b.key ? null : openBadge)">
              <template #trigger="{ toggle, attrs }">
                <button type="button" class="pet-gallery__badge" :class="{ 'is-active': openBadge === b.key }" v-bind="attrs" @click="toggle">
                  <span aria-hidden="true">{{ b.emoji }}</span> {{ $t(`badges.${b.key}.name`) }}<template v-if="b.times && b.times > 1"> ×{{ b.times }}</template>
                </button>
              </template>
              {{ $t(`badges.${b.key}.desc`) }}
            </AppPopover>
          </li>
          <li v-for="trophy in pet.trophies" :key="trophy.slug">
            <NuxtLink :to="`/challenges/${trophy.slug}`" class="pet-gallery__trophy"><PetRosette :place="1" class="pet-gallery__rosette" />{{ trophy.emoji }} {{ challengeText(trophy).title }}</NuxtLink>
          </li>
        </ul>
      </div>
    </div>

    <!-- Gestione: una riga per immagine con stato, scelta per i duelli ed eliminazione -->
    <div v-if="editable && managing" class="pet-gallery__manager">
      <p class="pet-gallery__summary" role="status">
        {{ $t('gallery.duelCount', { done: duelCount, total: usable.length }, usable.length) }}
      </p>
      <p v-if="noDuelPhoto" class="pet-gallery__warn">{{ $t('gallery.noDuelPhoto', { name: pet.name }) }}</p>
      <ul class="pet-gallery__rows">
        <li v-for="photo in pet.photos" :key="photo.id" class="pet-gallery__row" :class="{ 'is-off': photo.image && !isInDuels(photo) }">
          <button v-if="photo.image" type="button" class="pet-gallery__row-thumb" :aria-label="$t('pet.zoomPhoto')" @click="openPhoto(photo.image)">
            <picture><source v-for="s in photoSources(photo.image, 's', '64px')" :key="`${s.media}${s.type}`" v-bind="s"><img :src="photo.image" alt="" loading="lazy" class="pet-gallery__row-img"></picture>
          </button>
          <span v-else class="pet-gallery__row-thumb pet-gallery__row-thumb--gone" aria-hidden="true">✕</span>
          <div class="pet-gallery__row-info">
            <span class="pet-gallery__row-status" :class="`pet-gallery__row-status--${photo.status}`">{{ $t(`pet.photoStatus.${photo.status}`) }}</span>
            <small v-if="photo.rejectReason" class="pet-gallery__row-note">{{ rejectReason(photo.rejectReason) }}</small>
            <label v-if="photo.status !== 'rejected'" class="pet-gallery__row-duel">
              <input
                type="checkbox" class="pet-gallery__row-box" :checked="isInDuels(photo)" :disabled="togglingDuel === photo.id"
                @change="setInDuels(photo.id, ($event.target as HTMLInputElement).checked)"
              >
              {{ $t('gallery.inDuels') }}
            </label>
            <RatingPicker
              v-if="HAS_RATINGS && photo.status !== 'rejected'" compact :model-value="ratingOf(photo)" :max="limits.maxRating.value"
              :disabled="savingRating === photo.id" @update:model-value="(r: Rating) => setRating(photo.id, r)"
            />
            <!-- Artista: si può aggiungere o correggere anche dopo il caricamento -->
            <button
              v-if="HAS_ARTISTS && photo.status !== 'rejected' && creditEditing !== photo.id" type="button" class="pet-gallery__row-artist"
              @click="editCredit(photo)"
            >
              <span>🎨 {{ photo.credit ? photo.credit.text : $t('gallery.noArtist') }}</span>
              <span class="pet-gallery__row-artist-edit">{{ photo.credit ? $t('gallery.editArtist') : $t('gallery.addArtist') }}</span>
            </button>
          </div>
          <button type="button" class="pet-gallery__row-remove" :class="{ 'is-confirming': confirming === photo.id }" @click="remove(photo.id)">
            {{ confirming === photo.id ? $t('common.confirm') : $t('common.delete') }}
          </button>
          <form v-if="creditEditing === photo.id" class="pet-gallery__row-credit" novalidate @submit.prevent="saveCredit">
            <CreditFields v-model="creditForm" />
            <div class="pet-gallery__tools">
              <button type="button" class="btn btn--ghost btn--sm" @click="creditEditing = null">{{ $t('common.cancel') }}</button>
              <button type="submit" class="btn btn--primary btn--sm" :disabled="creditSaving">{{ $t('common.save') }}</button>
            </div>
          </form>
        </li>
      </ul>
      <p class="pet-gallery__hint">{{ $t('gallery.inDuelsHint') }}</p>
      <p v-if="full" class="pet-gallery__full">{{ $t('limits.photosFull', { name: pet.name, max: limits.maxPhotos.value }) }}</p>
      <NuxtLink v-else :to="`/upload?pet=${pet.id}`" class="btn btn--ghost btn--sm pet-gallery__add-link">+ {{ $t('pet.addPhoto') }}</NuxtLink>
    </div>

    <div v-else class="pet-gallery__grid">
      <figure v-for="photo in shownPhotos" :key="photo.id" class="pet-gallery__photo" :class="`pet-gallery__photo--${photo.status}`">
        <button v-if="photo.image" type="button" class="pet-gallery__zoom" :aria-label="$t('pet.zoomPhoto')" @click="openPhoto(photo.image)">
          <picture><source v-for="s in photoSources(photo.image, 'v', '(min-width: 760px) 170px, 31vw')" :key="`${s.media}${s.type}`" v-bind="s"><img :src="photo.image" :alt="$t('pet.photoOf', { name: pet.name })" loading="lazy" class="pet-gallery__photo-img"></picture>
        </button>
        <div v-else class="pet-gallery__gone">
          {{ photo.rejectReason ? rejectReason(photo.rejectReason) : '' }}
          <small v-if="photo.rejectReason && reasonTip(photo.rejectReason)" class="pet-gallery__tip">{{ reasonTip(photo.rejectReason) }}</small>
        </div>
        <CreditLink
          v-if="photo.credit && !editable" class="pet-gallery__credit" :url="photo.credit.url"
        >{{ $t('photo.credit', { text: photo.credit.text }) }}</CreditLink>
        <!-- Al proprietario: stato della revisione, oppure che l'immagine resta fuori dai duelli -->
        <figcaption v-if="editable && (photo.status !== 'approved' || !isInDuels(photo))" class="pet-gallery__caption">
          <span class="pet-gallery__status">{{ photo.status !== 'approved' ? $t(`pet.photoStatus.${photo.status}`) : $t('gallery.profileOnly') }}</span>
          <!-- Un'immagine rifiutata non serve più a niente: si toglie da qui (due tocchi, il secondo conferma) -->
          <button
            v-if="photo.status === 'rejected'" type="button" class="pet-gallery__dismiss" :class="{ 'is-confirming': confirming === photo.id }"
            @click="remove(photo.id)"
          >
            {{ confirming === photo.id ? $t('common.confirm') : $t('common.delete') }}
          </button>
        </figcaption>
      </figure>
      <button v-if="hiddenCount > 0" type="button" class="pet-gallery__tile pet-gallery__tile--more" @click="expanded = true">
        <b>+{{ hiddenCount }}</b>{{ $t('gallery.showAll', { n: pet.photos.length }) }}
      </button>
      <!-- Immagini che chi guarda non vede per il suo filtro dei contenuti: solo quante sono, e dove si cambia -->
      <NuxtLink v-if="pet.hiddenPhotos && !editable" :to="user ? '/account#content' : '/login'" class="pet-gallery__tile pet-gallery__tile--hidden">
        <b>{{ pet.hiddenPhotos }}</b>{{ $t('rating.hiddenTile', { n: pet.hiddenPhotos }, pet.hiddenPhotos) }}
        <small>{{ user ? $t('rating.hiddenChange') : $t('rating.hiddenLogin') }}</small>
      </NuxtLink>
      <p v-if="full" class="pet-gallery__tile pet-gallery__tile--full">{{ $t('limits.photosFull', { name: pet.name, max: limits.maxPhotos.value }) }}</p>
      <NuxtLink v-else-if="editable" :to="`/upload?pet=${pet.id}`" class="pet-gallery__tile pet-gallery__tile--add">+ {{ $t('pet.addPhoto') }}</NuxtLink>
    </div>
    <button v-if="expanded && !hero && pet.photos.length > tiles" type="button" class="pet-gallery__less" @click="expanded = false">{{ $t('gallery.showLess') }}</button>

    <form v-if="editable && managing && editing" class="pet-gallery__edit" novalidate @submit.prevent="save">
      <div class="pet-gallery__fields">
        <label class="pet-gallery__field">{{ $t('pet.name') }}<input v-model="form.name" required maxlength="40" class="input"></label>
        <label v-if="speciesIds.length" class="pet-gallery__field">{{ $t('pet.species') }}
          <select v-model="form.species" class="input">
            <option v-for="s in speciesIds" :key="s" :value="s">{{ speciesText(s, 'one') }}</option>
          </select>
        </label>
        <template v-if="HAS_BREED_CITY">
          <label class="pet-gallery__field">{{ $t('pet.breed') }}<input v-model="form.breed" maxlength="40" class="input"></label>
          <label class="pet-gallery__field">{{ $t('pet.city') }}<input v-model="form.city" maxlength="40" class="input"></label>
        </template>
      </div>
      <div class="pet-gallery__tools">
        <button type="button" class="btn btn--ghost btn--sm" @click="editing = false">{{ $t('common.cancel') }}</button>
        <button type="submit" class="btn btn--primary btn--sm" :disabled="saving">{{ $t('common.save') }}</button>
      </div>
    </form>
    <div v-else-if="editable && managing" class="pet-gallery__tools">
      <!-- Con la scheda del personaggio nome e categoria si cambiano lì: qui resta solo l'eliminazione -->
      <button v-if="!HAS_SONA" type="button" class="btn btn--ghost btn--sm" @click="startEdit">{{ $t('pet.editData') }}</button>
      <button type="button" class="btn btn--danger btn--sm" :disabled="saving" @click="removePet">
        {{ confirmingPet ? $t('pet.confirmDelete', { name: pet.name }) : $t('pet.delete') }}
      </button>
      <button v-if="confirmingPet" type="button" class="btn btn--ghost btn--sm" @click="confirmingPet = false">{{ $t('common.cancel') }}</button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <!-- Pagina del personaggio: scheda, complimenti… (accanto alla foto su computer, in fondo sul telefono) -->
    <div v-if="hero && $slots.aside" class="pet-gallery__aside">
      <slot name="aside" />
    </div>
    <PhotoViewer v-model="viewing" :photos="viewerPhotos" />
  </article>
</template>

<style lang="scss" scoped>
$scrim: rgba(30, 15, 5, .7);

// Organismo: scheda del pet con copertina, distintivi, trofei e galleria di foto
.pet-gallery {
  @include card($space-6, $radius-xl);
  @include stack($space-6);

  &__head { display: flex; gap: $space-6; align-items: center; }

  &__title { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; width: 100%; }

  &__adopt {
    font-size: 12px;
    font-weight: 900;
    text-decoration: none;
    @include pill(4px, 10px);
    background: var(--mint);
    color: #fff;
    letter-spacing: .02em;

    &--fostered { background: var(--sun); color: var(--sun-ink); }

    &--adopted { background: var(--heart-soft); color: var(--ink); }
  }

  &__manage {
    margin-left: auto;
    border: 2px solid var(--line);
    background: var(--bg);
    color: var(--ink);
    @include pill(5px, 12px);
    font-weight: 800;
    font-size: 13px;
    cursor: pointer;

    &.is-active { background: var(--ink); color: var(--bg); border-color: var(--ink); }
  }

  &__info { min-width: 0; flex: 1; @include stack($space-3); align-items: flex-start; }

  &__cover { margin: 0; flex-shrink: 0; position: relative; --ear: 22px; }

  &__cover-img { width: 84px; height: 84px; border-radius: 50%; object-fit: cover; border: 4px solid var(--bg); }

  &__name { font-size: 24px; line-height: 1.05; }

  &__name-link { @include plain-link; }

  &__sub { margin: -4px 0 0; color: var(--muted); font-size: 14px; font-weight: 700; }

  &__badges { list-style: none; margin: 0; padding: 0; @include cluster($space-2); }

  &__badge {
    display: inline-flex;
    align-items: center;
    gap: $space-1;
    font: inherit;
    font-size: 12px;
    font-weight: 900;
    cursor: pointer;
    padding: 4px 11px 4px 8px;
    border-radius: $radius-pill;
    border: 2px solid transparent;
    background: var(--coral-soft);
    // Testo scuro: il corallo sul rosa chiaro non si leggeva abbastanza, soprattutto nel tema scuro
    color: var(--ink);

    &.is-active { border-color: var(--coral-deep); }

    // Cuori: il numero spicca, come prima nel riquadro
    &--hearts { background: var(--bg); color: var(--coral-deep); font-variant-numeric: tabular-nums; }
  }

  &__trophy {
    display: inline-flex;
    align-items: center;
    gap: $space-1;
    font-size: 12px;
    font-weight: 900;
    text-decoration: none;
    padding: 3px 12px 3px 4px;
    border-radius: $radius-pill;
    background: var(--sun);
    color: var(--sun-ink);
  }

  &__rosette { width: 18px; height: 24px; }

  &__grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: $space-2;

    @include mq(md) { grid-template-columns: repeat(8, minmax(0, 1fr)); gap: $space-3; }
  }

  &__photo { margin: 0; position: relative; aspect-ratio: 3 / 4; border-radius: $radius-sm; overflow: hidden; background: var(--line); }

  &__photo-img {
    width: 100%;
    height: 100%;
    object-fit: cover;

    .pet-gallery__photo--pending & { opacity: .6; }
  }

  &__zoom {
    display: block;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: none;
    cursor: zoom-in;
    border-radius: inherit;

    &--static { cursor: auto; }

    .pet-gallery__cover & { height: auto; }
  }

  &__tile {
    aspect-ratio: 3 / 4;
    border-radius: $radius-sm;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    font-weight: 800;
    text-decoration: none;
    padding: 6px;
    font-size: 12px;
    cursor: pointer;
    line-height: 1.2;

    &--more {
      border: 0;
      background: var(--bg);
      color: var(--ink);

      b { font-family: var(--display); font-size: 24px; color: var(--coral); }
    }

    &--add { border: 2px dashed var(--line); color: var(--coral); }

    // Limite di immagini raggiunto
    &--full { margin: 0; padding: $space-2; border: 2px dashed var(--line); color: var(--muted); font-size: 12px; font-weight: 700; line-height: 1.3; }
    // Nascoste dal filtro dei contenuti
    &--hidden {
      gap: 2px; padding: $space-2; border: 2px dashed var(--line); background: var(--bg); color: var(--ink); text-decoration: none;
      font-size: 12px; font-weight: 700; line-height: 1.3; text-align: center;

      b { font-family: var(--display); font-size: 24px; color: var(--coral); }
      small { color: var(--coral-deep); font-weight: 800; }
    }
  }

  &__less { align-self: center; border: 0; background: none; color: var(--coral-deep); font-weight: 800; cursor: pointer; margin-top: -6px; }

  &__credit {
    position: absolute;
    inset: auto 0 0 0;
    padding: 14px 8px 5px;
    font-size: 9px;
    color: #fff;
    text-decoration: none;
    background: linear-gradient(transparent, rgba(30, 15, 5, .65));
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__gone { height: 100%; display: flex; flex-direction: column; gap: $space-2; align-items: center; justify-content: center; text-align: center; padding: 10px; font-size: 12px; color: var(--muted); }

  &__tip { font-size: 11px; line-height: 1.35; color: var(--ink); }

  &__caption { position: absolute; inset: auto 0 0 0; display: flex; justify-content: space-between; align-items: center; gap: $space-1; padding: 6px; background: linear-gradient(transparent, $scrim); }

  &__dismiss {
    min-height: 26px;
    padding: 0 9px;
    border: 1px solid rgba(255, 255, 255, .45);
    border-radius: $radius-pill;
    background: rgba(0, 0, 0, .35);
    color: #fff;
    font: inherit;
    font-size: 11px;
    font-weight: 800;
    cursor: pointer;

    &:hover, &:focus-visible { border-color: #fff; }

    &.is-confirming { background: var(--coral-deep); border-color: var(--coral-deep); }
  }

  &__status {
    font-size: 11px;
    font-weight: 800;
    color: #fff;

    .pet-gallery__photo--pending & { color: #ffd166; }

    .pet-gallery__photo--rejected & { color: #ff9a8a; }
  }

  &__manager { @include stack($space-3); }

  &__summary { margin: 0; font-weight: 900; font-size: 15px; }

  &__warn {
    margin: 0;
    padding: 10px 14px;
    border-radius: $radius-sm;
    background: var(--coral-soft);
    color: var(--ink);
    font-weight: 700;
    font-size: 14px;
    line-height: 1.4;
  }

  &__rows { list-style: none; margin: 0; padding: 0; @include stack($space-2); }

  &__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: $space-3;
    padding: 8px;
    border: 2px solid var(--line);
    border-radius: $radius-md;
    background: var(--surface);

    &.is-off { border-style: dashed; }
  }

  &__row-thumb {
    flex-shrink: 0;
    width: 64px;
    height: 64px;
    padding: 0;
    border: 0;
    border-radius: 12px;
    overflow: hidden;
    background: var(--line);
    cursor: zoom-in;

    .pet-gallery__row.is-off & { opacity: .55; }

    &--gone { display: grid; place-items: center; color: var(--muted); font-weight: 900; cursor: auto; }
  }

  &__row-img { width: 100%; height: 100%; object-fit: cover; display: block; }

  &__row-info { flex: 1; min-width: 0; @include stack(2px); align-items: flex-start; }

  &__row-status {
    font-size: 12px;
    font-weight: 900;
    color: var(--muted);

    &--pending { color: var(--ink); }

    &--rejected { color: var(--coral-deep); }
  }

  &__row-note { font-size: 12px; color: var(--muted); line-height: 1.35; }

  // Tutta la scritta è cliccabile: bersaglio alto 44px
  &__row-duel { display: inline-flex; align-items: center; gap: $space-2; min-height: 44px; font-weight: 800; font-size: 15px; cursor: pointer; }

  &__row-artist {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px $space-3;
    max-width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
  }

  &__row-artist-edit { color: var(--link); font-weight: 900; text-decoration: underline; text-underline-offset: 2px; }

  &__row-credit { flex-basis: 100%; @include stack($space-3); padding: $space-3 $space-2 $space-2; border-top: 2px dashed var(--line); }

  &__row-box { width: 22px; height: 22px; margin: 0; accent-color: var(--action); cursor: pointer; }

  &__row-remove {
    flex-shrink: 0;
    min-height: 44px;
    border: 2px solid var(--line);
    background: var(--bg);
    color: var(--ink);
    @include pill(6px, 14px);
    font-weight: 800;
    font-size: 13px;
    cursor: pointer;

    &.is-confirming { background: var(--coral-deep); border-color: var(--coral-deep); color: #fff; }
  }

  &__hint { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.45; }

  &__add-link { align-self: flex-start; }

  &__full { margin: 0; color: var(--muted); font-size: 13px; font-weight: 700; }

  &__tools { @include cluster($space-3); justify-content: flex-end; }

  &__edit { @include stack($space-4); border-top: 2px dashed var(--line); padding-top: 12px; }

  &__fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap: $space-3; }

  &__field { @include stack($space-1); font-weight: 700; font-size: 13px; }

  // Pagina del pet: grande foto in cornice e dati accanto (sotto, su mobile)
  &--hero {
    background: none;
    box-shadow: none;
    padding: 0;

    .pet-gallery__head {
      flex-direction: column;
      align-items: stretch;
      gap: 16px;

      // Dati accanto alla foto, allineati in alto
      @include mq(md) { flex-direction: row; align-items: flex-start; gap: 28px; }
    }

    .pet-gallery__cover {
      --ear: 48px;
      background: var(--surface);
      padding: 7px;
      border-radius: 30px;
      box-shadow: 0 18px 30px -18px var(--glow);

      @include mq(md) { width: 340px; --ear: 64px; }

      // Spazio sopra la cornice solo per le orecchie disegnate (PetEars, sul sito degli animali):
      // altrove la foto sta subito sotto il link "← @utente"
      &:has(.pet-ears) { margin-top: 30px; }
    }

    .pet-gallery__cover-img {
      width: 100%;
      height: auto;
      aspect-ratio: 1 / 1;
      border-radius: 22px;
      border: 0;

      @include mq(md) { aspect-ratio: 3 / 4; }
    }

    .pet-gallery__name { font-size: 34px; }

    .pet-gallery__badge--hearts { background: var(--surface); box-shadow: inset 0 0 0 1px var(--line); }

    .pet-gallery__grid { grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); }

    &:has(.pet-gallery__grid:empty) .pet-gallery__grid { display: none; }

    .pet-gallery__aside { @include stack($space-4); min-width: 0; }

    // Su computer due colonne: a sinistra la foto e sotto le altre immagini, a destra nome, azioni e poi
    // scheda e complimenti, che riempiono lo spazio accanto alla foto invece di finire in fondo.
    // L'ultima riga è flessibile: se la colonna destra è lunga, cresce lei e non si apre un buco sotto la foto
    @include mq(md) {
      display: grid;
      grid-template-columns: 340px minmax(0, 1fr);
      grid-template-rows: auto auto 1fr;
      gap: 16px 28px;
      align-items: start;

      .pet-gallery__head { display: contents; }

      .pet-gallery__cover { grid-column: 1; grid-row: 1 / 3; }

      .pet-gallery__info { grid-column: 2; grid-row: 1; }

      .pet-gallery__aside { grid-column: 2; grid-row: 2 / 4; }

      .pet-gallery__grid { grid-column: 1; grid-row: 3; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: $space-2; }

      // Gestione, modifica dei dati ed errori: a tutta larghezza, sotto
      > :not(.pet-gallery__head, .pet-gallery__aside, .pet-gallery__grid) { grid-column: 1 / -1; }
    }
  }
}
</style>
