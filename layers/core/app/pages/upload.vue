<script setup lang="ts">
import site from '#site'
import { HAS_BREED_CITY, HAS_RATINGS, NO_SPECIES, petFieldsSchema, photoCreditSchema, type PetGallery, type Profile, type Rating, type Species } from '#shared/models'
import type { Crops } from '#shared/images'
const { ids: speciesIds, emoji: speciesEmoji } = useCategories()

definePageMeta({ middleware: 'auth' })
const { t } = useI18n()
useHead({ title: () => `${t('nav.upload')}` })

const route = useRoute()
const { user } = useUserSession()
const { data: profile, refresh: refreshProfile } = await useFetch<Profile>(() => `/api/users/${user.value!.username}`)

// "new" = nuovo pet, altrimenti l'id di un pet esistente a cui aggiungere la foto
const target = ref<'new' | number>(Number(route.query.pet) || 'new')
const blankForm = () => ({ name: '', species: (speciesIds.value[0] ?? NO_SPECIES) as Species, breed: '', city: '' })
const form = reactive(blankForm())
const photo = ref<File | null>(null)
const preview = ref('')
const crops = ref<Crops | null>(null)
// Artista dell'immagine, sui siti che lo chiedono
const credit = reactive({ credit: '', creditUrl: '', artist: '' })
// Le immagini vanno nei duelli salvo scelta diversa (es. schizzi o reference che si vogliono solo nel profilo)
const inDuels = ref(true)
// Livello di maturità (siti con site.ratings): si sceglie solo se l'admin ammette più del sicuro
const rating = ref<Rating>('safe')
const sending = ref(false)
const error = ref('')
const done = ref(false)

watchEffect(() => {
  if (profile.value && target.value !== 'new' && !profile.value.pets.some(p => p.id === target.value)) target.value = 'new'
})

// Limiti decisi dall'admin: si avvisa prima, e le scelte che non si possono fare restano visibili ma spente
const limits = useSiteLimits()
const petCount = computed(() => profile.value?.pets.length ?? 0)
const canCreate = computed(() => !limits.petsFull(petCount.value))
const openPets = computed(() => profile.value?.pets.filter(p => !limits.photosFull(p)) ?? [])
// Niente da fare: nessuna voce nuova e tutte quelle che ha sono piene
const nothingLeft = computed(() => !canCreate.value && !openPets.value.length)
watchEffect(() => {
  const full = target.value === 'new' ? !canCreate.value : profile.value?.pets.some(p => p.id === target.value && limits.photosFull(p))
  if (full && openPets.value[0]) target.value = openPets.value[0].id
})

// Miniatura del pet nella scelta: la prima foto approvata, altrimenti la più recente
const thumb = (p: PetGallery) => p.photos.find(ph => ph.status === 'approved')?.image ?? p.photos[0]?.image
const targetPet = computed(() => profile.value?.pets.find(p => p.id === target.value))

function setPhoto(file: File | null) {
  if (preview.value) URL.revokeObjectURL(preview.value)
  photo.value = file
  preview.value = file ? URL.createObjectURL(file) : ''
  error.value = ''
}
const onFile = (e: Event) => {
  const input = e.target as HTMLInputElement
  setPhoto(input.files?.[0] ?? null)
  input.value = '' // così si può riscegliere lo stesso file
}
onBeforeUnmount(() => preview.value && URL.revokeObjectURL(preview.value))

// La foto si può anche incollare (Ctrl+V o pulsante) o trascinare sulla pagina
const { dragging, canRead, readClipboard } = usePhotoPaste(setPhoto, () => !done.value)
async function pasteButton() {
  error.value = await readClipboard()
}

async function submit() {
  error.value = ''
  if (!photo.value) {
    error.value = t('join.pickPhoto')
    return
  }
  const body = new FormData()
  if (target.value === 'new') {
    const check = petFieldsSchema.safeParse(form)
    if (!check.success) {
      error.value = tr(check.error.issues[0]?.message ?? 'validation.check')
      return
    }
    Object.entries(check.data).forEach(([k, v]) => body.append(k, v))
  }
  if (site.askCredit) {
    const check = photoCreditSchema.safeParse(credit)
    if (!check.success) {
      error.value = tr(check.error.issues[0]?.message ?? 'validation.check')
      return
    }
    body.append('credit', check.data.credit)
    body.append('creditUrl', check.data.creditUrl)
    body.append('artist', check.data.artist)
  }
  sending.value = true
  // Troppo grande: si rimpicciolisce qui invece di farla rifiutare
  body.append('photo', await shrinkImage(photo.value))
  if (crops.value) body.append('crops', JSON.stringify(crops.value))
  body.append('inDuels', String(inDuels.value))
  if (HAS_RATINGS) body.append('rating', rating.value)

  sending.value = true
  try {
    await $fetch(target.value === 'new' ? '/api/pets' : `/api/pets/${target.value}/photos`, { method: 'POST', body })
    done.value = true
    sentDialog.value?.open()
  }
  catch (e) {
    error.value = errorMessage(e, 'upload.failed')
  }
  finally {
    sending.value = false
  }
}

const sentDialog = ref<{ open: () => void }>()

// Si ricomincia da zero: modulo vuoto, e il pet appena creato compare tra quelli già esistenti
function again() {
  if (!done.value) return
  done.value = false
  setPhoto(null)
  crops.value = null
  Object.assign(form, blankForm())
  Object.assign(credit, { credit: '', creditUrl: '', artist: '' })
  inDuels.value = true
  rating.value = 'safe'
  refreshProfile()
}
</script>

<template>
  <section class="upload-page">
    <!-- Immagine inviata: una modale sopra il modulo. Chiudendola (Esc, fuori, "Carica un'altra") il modulo riparte vuoto -->
    <ResultDialog ref="sentDialog" icon="🎉" :title="$t('upload.sent')" :text="$t('upload.sentHelp')" @close="again">
      <template #default="{ close }">
        <NuxtLink :to="`/u/${user!.username}`" class="btn btn--primary btn--lg" autofocus>{{ $t('upload.toProfile') }}</NuxtLink>
        <button type="button" class="btn btn--ghost btn--lg" @click="close">{{ $t('upload.another') }}</button>
      </template>
    </ResultDialog>

    <!-- Su telefono una colonna: per quale pet, la foto, i dati del nuovo pet.
         Su computer la foto va a sinistra e il resto in una card a destra.
         I numeri dei passi li mette il CSS, così restano in ordine anche quando un blocco manca -->
    <form class="upload-page__form" :class="{ 'upload-page__form--blocked': nothingLeft || limits.uploadsClosed.value }" @submit.prevent="submit">
      <header class="upload-page__intro">
        <h1 class="upload-page__title">{{ $t('nav.uploadPhoto') }}</h1>
        <p class="upload-page__lead">{{ $t('upload.intro') }}</p>
        <!-- Limiti attivi: si dice subito quanti se ne possono ancora caricare -->
        <div v-if="limits.uploadsClosed.value || limits.maxPets.value !== null || limits.maxPhotos.value !== null" class="upload-page__limits" role="status">
          <span class="upload-page__limits-icon" aria-hidden="true">ℹ️</span>
          <div class="upload-page__limits-text">
            <p v-if="limits.uploadsClosed.value">{{ $t('limits.closed') }}</p>
            <template v-else>
              <p v-if="nothingLeft">{{ $t('limits.allFull', { max: limits.maxPets.value }) }}</p>
              <p v-else-if="limits.maxPets.value !== null">
                {{ canCreate ? $t('limits.pets', { max: limits.maxPets.value, n: petCount }) : $t('limits.petsFull', { max: limits.maxPets.value }) }}
              </p>
              <p v-if="!nothingLeft && limits.maxPhotos.value !== null && targetPet">
                {{ limits.photosFull(targetPet)
                  ? $t('limits.photosFull', { name: targetPet.name, max: limits.maxPhotos.value })
                  : $t('limits.photos', { max: limits.maxPhotos.value, name: targetPet.name, n: limits.photoCount(targetPet) }) }}
              </p>
            </template>
          </div>
        </div>
      </header>

      <div v-if="profile?.pets.length" class="upload-page__col upload-page__col--who">
        <h2 id="who-title" class="upload-page__step-title"><span class="upload-page__step" /> {{ $t('upload.forWhich') }}</h2>
        <div class="upload-page__targets" role="radiogroup" aria-labelledby="who-title">
          <label
            v-for="p in profile.pets" :key="p.id" class="upload-page__option upload-page__option--target"
            :class="{ 'is-active': target === p.id, 'is-disabled': limits.photosFull(p) }"
          >
            <input v-model="target" type="radio" name="target" :value="p.id" class="upload-page__hidden-input" :disabled="limits.photosFull(p)">
            <img v-if="thumb(p)" :src="thumb(p)" alt="" class="upload-page__thumb">
            <span v-else class="upload-page__thumb upload-page__thumb--empty" aria-hidden="true">{{ speciesEmoji(p.species) || '🐾' }}</span>
            <b class="upload-page__target-name">{{ p.name }}</b>
            <small v-if="limits.maxPhotos.value !== null" class="upload-page__target-count">{{ limits.photoCount(p) }}/{{ limits.maxPhotos.value }}</small>
          </label>
          <label class="upload-page__option upload-page__option--target" :class="{ 'is-active': target === 'new', 'is-disabled': !canCreate }">
            <input v-model="target" type="radio" name="target" value="new" class="upload-page__hidden-input" :disabled="!canCreate">
            <span class="upload-page__thumb upload-page__thumb--empty" aria-hidden="true">+</span>
            <b class="upload-page__target-name">{{ $t('upload.newPet') }}</b>
            <small v-if="limits.maxPets.value !== null" class="upload-page__target-count">{{ petCount }}/{{ limits.maxPets.value }}</small>
          </label>
        </div>
      </div>

      <!-- Limiti raggiunti o caricamenti chiusi: restano l'avviso e la scelta con i conteggi, senza un modulo che non si può inviare -->
      <div v-if="!nothingLeft && !limits.uploadsClosed.value" class="upload-page__col upload-page__col--photo">
        <h2 class="upload-page__step-title"><span class="upload-page__step" /> {{ $t('upload.stepPhoto') }}</h2>
        <!-- Scelta la foto, si decide come ritagliarla per ogni forma usata dal sito -->
        <template v-if="preview">
          <PhotoCropper v-model="crops" :src="preview" />
          <div class="upload-page__photo-actions">
            <label class="btn btn--ghost upload-page__file-btn">
              {{ $t('upload.change') }}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/avif" class="upload-page__hidden-input" @change="onFile">
            </label>
            <button v-if="canRead" type="button" class="btn btn--ghost" @click="pasteButton">📋 {{ $t('upload.paste') }}</button>
            <button type="button" class="btn btn--ghost u-muted" @click="setPhoto(null)">{{ $t('upload.remove') }}</button>
          </div>
        </template>
        <div v-else class="upload-page__drop" :class="{ 'is-dragging': dragging }">
          <label class="upload-page__drop-area">
            <span class="upload-page__drop-icon" aria-hidden="true">📷</span>
            <b class="upload-page__drop-title upload-page__touch">{{ $t('upload.pick') }}</b>
            <b class="upload-page__drop-title upload-page__mouse">{{ $t('upload.drop') }}</b>
            <small class="upload-page__drop-help upload-page__touch">{{ $t('upload.pickHelp') }}</small>
            <small class="upload-page__drop-help upload-page__mouse">{{ $t('upload.dropHelp') }}</small>
            <span class="upload-page__browse">{{ $t('upload.browse') }}</span>
            <input id="photo" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/avif" class="upload-page__hidden-input" @change="onFile">
          </label>
          <button v-if="canRead" type="button" class="btn btn--ghost" @click="pasteButton">📋 {{ $t('upload.paste') }}</button>
        </div>
      </div>

      <div v-if="!nothingLeft && !limits.uploadsClosed.value" class="upload-page__col upload-page__col--details" :class="{ 'upload-page__col--alone': !profile?.pets.length }">
        <template v-if="target === 'new'">
          <h2 class="upload-page__step-title"><span class="upload-page__step" /> {{ $t('upload.stepDetails') }}</h2>
          <div class="field">
            <label for="name" class="label">{{ $t('pet.name') }}</label>
            <input id="name" v-model="form.name" required maxlength="40" :placeholder="$t('upload.namePlaceholder')" class="input upload-page__input">
          </div>

          <fieldset v-if="speciesIds.length" class="upload-page__species">
            <legend class="label upload-page__legend">{{ $t('pet.species') }}</legend>
            <label v-for="sp in speciesIds" :key="sp" class="upload-page__option" :class="{ 'is-active': form.species === sp }">
              <input v-model="form.species" type="radio" name="species" :value="sp" class="upload-page__hidden-input">
              <span v-if="speciesEmoji(sp)" aria-hidden="true">{{ speciesEmoji(sp) }}</span> {{ speciesText(sp, 'one') }}
            </label>
          </fieldset>

          <div v-if="HAS_BREED_CITY" class="upload-page__two">
            <div class="field">
              <label for="breed" class="label">{{ $t('pet.breed') }} <small>({{ $t('common.optional') }})</small></label>
              <input id="breed" v-model="form.breed" maxlength="40" :placeholder="$t('upload.breedPlaceholder')" class="input upload-page__input">
            </div>
            <div class="field">
              <label for="city" class="label">{{ $t('pet.city') }} <small>({{ $t('common.optional') }})</small></label>
              <input id="city" v-model="form.city" maxlength="40" :placeholder="$t('upload.cityPlaceholder')" class="input upload-page__input">
            </div>
          </div>
        </template>
        <p v-else-if="targetPet" class="upload-page__adding">{{ $t('upload.addTo', { name: targetPet.name }) }}</p>
        <CreditFields v-if="site.askCredit" v-model="credit" />
        <RatingPicker v-if="HAS_RATINGS" v-model="rating" :max="limits.maxRating.value" />
        <label class="upload-page__duels">
          <input v-model="inDuels" type="checkbox" class="upload-page__duels-box" aria-describedby="duels-hint">
          <span class="upload-page__duels-text">
            <b>{{ $t('gallery.inDuels') }}</b>
            <small id="duels-hint">{{ $t('gallery.inDuelsHint') }}</small>
          </span>
        </label>

        <p class="upload-page__rules">{{ $t('upload.rules') }}</p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button type="submit" class="btn btn--primary btn--lg btn--block" :disabled="sending || nothingLeft || limits.uploadsClosed.value">
          {{ sending ? $t('upload.uploading') : $t('upload.submit') }}
        </button>
      </div>
    </form>
  </section>
</template>

<style lang="scss" scoped>
// Pagina: carica una foto (per un pet esistente o nuovo)
.upload-page {
  &__form {
    max-width: 460px;
    margin: 0 auto;
    @include stack($space-7);
    padding-bottom: 12px;
    counter-reset: step;

    // Computer: foto a sinistra, dati in una card a destra
    @include mq(lg) {
      max-width: none;
      display: grid;
      gap: 0 32px;
      align-items: start;
      grid-template-columns: minmax(0, 1fr) 400px;
      grid-template-rows: auto auto 1fr;
      grid-template-areas: "intro intro" "photo who" "photo details";
    }

    // Niente da caricare: una colonna sola con l'avviso e la scelta
    &--blocked { @include mq(lg) { grid-template-columns: minmax(0, 560px); grid-template-areas: "intro" "who"; } }
  }

  &__intro {
    @include mq(lg) { grid-area: intro; margin-bottom: 20px; }
  }

  &__title {
    font-size: 24px;
    margin: 0;

    @include mq(lg) { font-size: 30px; }
  }

  &__lead { margin: $space-1 0 0; color: var(--muted); font-size: 14px; }

  // Avviso dei limiti decisi dall'admin
  &__limits {
    display: flex;
    gap: $space-3;
    align-items: flex-start;
    margin-top: $space-3;
    padding: 10px 14px;
    border-radius: $radius-md;
    background: color-mix(in srgb, var(--sun) 18%, var(--surface));
    border: 1px solid color-mix(in srgb, var(--sun-deep) 45%, var(--line));
    font-size: 14px;
    font-weight: 700;

    p { margin: 0; }
  }

  &__limits-text { @include stack(2px); }

  &__target-count { color: var(--muted); font-size: 12px; font-weight: 800; font-variant-numeric: tabular-nums; }

  &__col {
    @include stack($space-5);
    min-width: 0;

    &--photo { @include mq(lg) { grid-area: photo; } }

    // "Per quale pet?" e i dati formano un'unica card
    &--who, &--details {
      @include mq(lg) { background: var(--surface); box-shadow: 0 16px 34px -22px var(--shadow); }
    }

    &--who { @include mq(lg) { grid-area: who; border-radius: 28px 28px 0 0; padding: 22px 22px 8px; } }

    &--details { @include mq(lg) { grid-area: details; align-self: start; gap: 16px; border-radius: 0 0 28px 28px; padding: 14px 22px 22px; } }

    &--alone { @include mq(lg) { border-radius: 28px; padding-top: 22px; } }
  }

  &__step-title { display: flex; align-items: center; gap: $space-3; margin: 0; font-size: 17px; }

  &__step {
    display: inline-grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--coral-soft);
    color: var(--coral);
    font-size: 14px;
    font-weight: 900;

    &::before { counter-increment: step; content: counter(step); }
  }

  &__input {
    padding: 12px 14px;
    background: var(--surface);

    @include mq(lg) { background: var(--bg); }
  }

  // Input nascosti ma raggiungibili da tastiera: si vede il contenitore che li avvolge
  &__hidden-input { position: absolute; opacity: 0; width: 1px; height: 1px; pointer-events: none; }

  &__two { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: $space-5; }

  &__species { border: 0; margin: 0; padding: 0; min-width: 0; @include cluster($space-3); }

  &__legend { padding: 0; margin-bottom: $space-3; }

  // Foto non ancora scelta: area grande per toccare, cliccare o trascinare
  &__drop { display: flex; flex-direction: column; align-items: center; gap: $space-4; }

  &__drop-area {
    position: relative;
    width: 100%;
    min-height: 260px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: $space-2;
    padding: 28px 20px;
    text-align: center;
    cursor: pointer;
    border: 2px dashed var(--line);
    border-radius: 24px;
    background: var(--surface);
    color: var(--muted);
    transition: border-color .15s, background .15s;

    &:hover { border-color: var(--coral); }

    &:has(input:focus-visible) { border-color: var(--coral); outline: 2px solid var(--coral); outline-offset: 3px; }

    .is-dragging > & { border-color: var(--coral); border-style: solid; background: var(--coral-soft); }

    @include mq(lg) { min-height: 440px; }
  }

  &__drop-icon { font-size: 40px; line-height: 1; margin-bottom: $space-1; }

  &__drop-title { color: var(--ink); font-size: 16px; }

  &__drop-help { font-size: 13px; max-width: 34ch; }

  &__browse { margin-top: 10px; background: var(--ink); color: var(--bg); @include pill(10px, 18px); font-weight: 800; font-size: 14px; }

  // Testi diversi per chi tocca e chi usa il mouse (dove si può trascinare)
  &__mouse { display: none; }

  @media (hover: hover) and (pointer: fine) {
    &__touch { display: none; }

    &__mouse { display: block; }
  }

  &__photo-actions { @include cluster($space-3); justify-content: center; }

  &__file-btn {
    position: relative;

    &:has(input:focus-visible) { border-color: var(--coral); }
  }

  // Scelta del pet e della specie: pillole al posto del menu a tendina
  &__targets { @include cluster($space-3); }

  &__duels {
    display: flex;
    gap: $space-3;
    align-items: flex-start;
    padding: 12px 14px;
    border: 2px solid var(--line);
    border-radius: $radius-md;
    cursor: pointer;
  }

  &__duels-box { width: 22px; height: 22px; margin: 1px 0 0; flex-shrink: 0; accent-color: var(--action); }

  &__duels-text {
    @include stack(2px);
    font-size: 15px;

    small { color: var(--muted); font-size: 13px; font-weight: 600; line-height: 1.4; }
  }

  &__option {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: $space-2;
    @include pill(8px, 14px);
    cursor: pointer;
    border: 2px solid var(--line);
    background: var(--surface);
    font-weight: 700;
    font-size: 14px;

    @include mq(lg) { background: var(--bg); }

    &--target { gap: $space-3; padding: 5px 14px 5px 5px; max-width: 100%; }

    &:hover { border-color: var(--coral); }

    &.is-active, &.is-active:hover { border-color: var(--coral); background: var(--coral-soft); }

    // Piena (limite raggiunto): resta visibile ma non si sceglie
    &.is-disabled { opacity: .55; cursor: not-allowed; border-style: dashed; }

    &.is-disabled:hover { border-color: var(--line); }

    &:has(input:focus-visible) { outline: 2px solid var(--coral); outline-offset: 2px; }
  }

  &__thumb {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    object-fit: cover;
    flex-shrink: 0;

    &--empty { display: grid; place-items: center; background: var(--bg); font-size: 18px; font-weight: 900; color: var(--coral); }
  }

  &__target-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  &__adding {
    margin: 0;
    padding: 12px 14px;
    border-radius: 16px;
    background: var(--surface);
    color: var(--muted);
    font-size: 14px;

    @include mq(lg) { background: var(--bg); }
  }

  &__rules { font-size: 13px; color: var(--muted); margin: 0; }
}
</style>
