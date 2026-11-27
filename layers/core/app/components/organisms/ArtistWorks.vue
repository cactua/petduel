<script setup lang="ts">
import type { Artwork } from '#shared/models'

// Organismo: immagini caricate da altri che indicano questa persona come artista.
// Sul proprio profilo ogni immagine ha un pulsante ⋯ che apre una piccola modale con le due scelte, spiegate:
// "non l'ho disegnata io" (toglie il nome, due tocchi) o "è mia ma senza permesso" (segnalazione già impostata)
// heading: false quando sta in una scheda del profilo che ha già il suo nome (il titolo resta per i lettori di schermo)
const props = withDefaults(defineProps<{ artworks: Artwork[], isMe: boolean, heading?: boolean }>(), { heading: true })
const emit = defineEmits<{ changed: [] }>()

const uid = useId()
// Disegni dei propri personaggi caricati da sé: si è sia artista sia autore del caricamento, quindi
// "non l'ho disegnata io" e "senza permesso" non hanno senso e il ⋯ non compare
const { user } = useUserSession()
const canAct = (a: Artwork) => props.isMe && a.owner !== user.value?.username
const anyActionable = computed(() => props.artworks.some(canAct))
const dialog = ref<HTMLDialogElement>()
const current = ref<Artwork | null>(null)
const confirming = ref(false)
const busy = ref(false)
const error = ref('')

function openOptions(a: Artwork) {
  current.value = a
  confirming.value = false
  error.value = ''
  nextTick(() => dialog.value?.showModal())
}
function close() {
  if (dialog.value?.open) dialog.value.close()
}
// Alla chiusura il fuoco torna sul ⋯ dell'immagine
function onClose() {
  const id = current.value?.photoId
  confirming.value = false
  nextTick(() => document.getElementById(`${uid}-more-${id}`)?.focus())
}

async function untag() {
  if (!current.value) return
  if (!confirming.value) {
    confirming.value = true
    return
  }
  error.value = ''
  busy.value = true
  try {
    await $fetch(`/api/me/credits/${current.value.photoId}`, { method: 'DELETE' })
    close()
    emit('changed')
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    busy.value = false
    confirming.value = false
  }
}
</script>

<template>
  <section class="artist-works" aria-labelledby="artist-works-title">
    <h2 id="artist-works-title" class="artist-works__title" :class="{ 'u-visually-hidden': !heading }">🎨 {{ $t('artist.works', props.artworks.length) }}</h2>
    <p v-if="anyActionable" class="artist-works__help">{{ $t('artist.worksHelp') }}</p>
    <ul class="artist-works__grid">
      <li v-for="a in artworks" :key="a.photoId" class="artist-works__item">
        <NuxtLink :to="entryUrl(a)" class="artist-works__link">
          <picture><source v-for="s in photoSources(a.image, 'v', '(min-width: 760px) 150px, 31vw')" :key="`${s.media}${s.type}`" v-bind="s"><img :src="a.image" :alt="a.name" loading="lazy" class="artist-works__img"></picture>
          <span class="artist-works__name">{{ a.name }}</span>
        </NuxtLink>
        <button
          v-if="canAct(a)" :id="`${uid}-more-${a.photoId}`" type="button" class="artist-works__more" aria-haspopup="dialog"
          :aria-label="$t('artist.workOptions', { name: a.name })" :title="$t('artist.workOptions', { name: a.name })" @click="openOptions(a)"
        >
          <AppIcon name="more" />
        </button>
      </li>
    </ul>

    <dialog v-if="anyActionable" ref="dialog" class="artist-works__dialog" :aria-labelledby="`${uid}-title`" @click.self="close" @close="onClose">
      <div v-if="current" class="artist-works__sheet">
        <header class="artist-works__head">
          <picture><source v-for="s in photoSources(current.image, 's', '48px')" :key="`${s.media}${s.type}`" v-bind="s"><img :src="current.image" alt="" class="artist-works__thumb"></picture>
          <h2 :id="`${uid}-title`" class="artist-works__sheet-title">{{ $t('artist.workOptions', { name: current.name }) }}</h2>
          <button type="button" class="artist-works__close" :aria-label="$t('common.close')" @click="close">✕</button>
        </header>

        <!-- Non sono io: il primo tocco chiede conferma, il secondo toglie il nome -->
        <button type="button" class="artist-works__option" :class="{ 'is-danger': confirming }" :disabled="busy" @click="untag">
          <span class="artist-works__option-icon" aria-hidden="true">{{ confirming ? '⚠️' : '🙅' }}</span>
          <span class="artist-works__option-text">
            <b>{{ confirming ? $t('artist.notMeConfirm') : $t('artist.notMe') }}</b>
            <small>{{ $t('artist.notMeHint') }}</small>
          </span>
        </button>

        <!-- È mia ma senza permesso: la segnalazione si apre con il motivo già scelto -->
        <ReportButton :key="current.photoId" :photo-id="current.photoId" preset="stolen" :label="$t('artist.notAllowed')">
          <template #trigger="{ open }">
            <button type="button" class="artist-works__option" @click.stop="open">
              <span class="artist-works__option-icon" aria-hidden="true">⚑</span>
              <span class="artist-works__option-text">
                <b>{{ $t('artist.notAllowed') }}</b>
                <small>{{ $t('artist.notAllowedHint') }}</small>
              </span>
            </button>
          </template>
        </ReportButton>

        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </div>
    </dialog>
  </section>
</template>

<style lang="scss" scoped>
.artist-works {
  @include stack($space-4);

  &__title { font-size: 20px; }

  &__help { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.45; }

  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(31%, 150px), 1fr));
    gap: $space-3;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__item { position: relative; min-width: 0; }

  &__link { @include stack($space-1); @include plain-link(var(--ink)); min-width: 0; }

  &__img { display: block; width: 100%; height: auto; aspect-ratio: 3 / 4; object-fit: cover; border-radius: 16px; background: var(--line); }

  &__name { font-weight: 800; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  // ⋯ sull'angolo dell'immagine: scuro e tondo, leggibile su qualunque disegno
  &__more {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 50%;
    background: rgba(20, 12, 6, .62);
    color: #fff;
    cursor: pointer;
    backdrop-filter: blur(4px);
    transition: background-color .15s;

    .icon { width: 18px; height: 18px; }

    &:hover, &:focus-visible { background: rgba(20, 12, 6, .85); }
  }

  &__dialog {
    border: 0;
    padding: 0;
    width: min(420px, calc(100vw - 24px));
    border-radius: 24px;
    background: var(--surface);
    color: var(--ink);

    &::backdrop { background: rgba(20, 10, 5, .55); }

    &[open] { animation: artist-works-in .18s ease-out; }

    @media (prefers-reduced-motion: reduce) {
      &[open] { animation: none; }
    }
  }

  &__sheet { @include stack($space-2); padding: 16px; }

  &__head { display: flex; align-items: center; gap: $space-3; margin-bottom: $space-2; }

  &__thumb { display: block; width: 48px; height: 48px; border-radius: 12px; object-fit: cover; }

  &__sheet-title { flex: 1; min-width: 0; margin: 0; font-size: 18px; }

  &__close {
    width: 36px;
    height: 36px;
    flex-shrink: 0;
    border: 0;
    border-radius: 50%;
    background: var(--bg);
    color: var(--ink);
    font-weight: 900;
    cursor: pointer;

    &:hover, &:focus-visible { background: var(--line); }
  }

  // Ogni scelta è una riga grande: cosa fa, e sotto una frase che lo spiega
  &__option {
    display: flex;
    align-items: center;
    gap: $space-3;
    width: 100%;
    padding: 12px 14px;
    border: 2px solid var(--line);
    border-radius: $radius-md;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: border-color .15s, background-color .15s;

    &:hover, &:focus-visible { border-color: var(--ink); }

    &.is-danger {
      border-color: var(--coral-deep);
      background: color-mix(in srgb, var(--coral-deep) 12%, var(--surface));

      b { color: var(--coral-deep); }
    }

    &:disabled { opacity: .6; cursor: progress; }
  }

  // ReportButton avvolge il pulsante in uno span: deve occupare tutta la riga
  :deep(.report-button) { display: block; }

  &__option-icon {
    flex-shrink: 0;
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--bg);
    font-size: 17px;
  }

  &__option-text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;

    b { font-size: 15px; }

    small { color: var(--muted); font-size: 13px; }
  }
}

@keyframes artist-works-in {
  from { opacity: 0; transform: translateY(8px) scale(.98); }
  to { opacity: 1; transform: none; }
}
</style>
