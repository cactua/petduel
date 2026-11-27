<script setup lang="ts">
import site from '#site'
import { HAS_SONA, entrySlug, entryUrl, type MyShelter, type PetGallery } from '#shared/models'
const { rankingPath: speciesRanking } = useCategories()

// Pagina di un partecipante: /u/<proprietario>/<nome> (entryUrl). Prima si trova quale partecipante è,
// poi si caricano i suoi dati; un vecchio nome o le maiuscole portano all'indirizzo giusto
const route = useRoute()
const username = computed(() => String(route.params.username))
const { data: found, error } = await useFetch<{ id: number, slug: string }>(
  () => `/api/users/${encodeURIComponent(username.value)}/pets/${encodeURIComponent(String(route.params.slug))}`,
)
const { data: pet, refresh } = await useFetch<PetGallery & { isMine: boolean, speciesRank: number | null }>(
  () => `/api/pets/${found.value?.id}`,
  { immediate: !!found.value, watch: [found] },
)
if (found.value && found.value.slug !== route.params.slug) {
  await navigateTo({ path: `/u/${username.value}/${encodeURIComponent(found.value.slug)}`, query: route.query }, { replace: true, redirectCode: 301 })
}

// Dopo una rinomina dalla pagina stessa, l'indirizzo segue il nome nuovo
async function onChanged() {
  await refresh()
  if (pet.value && entrySlug(pet.value.name) !== route.params.slug) {
    await navigateTo({ path: entryUrl(pet.value), query: route.query }, { replace: true })
  }
}

// Il rifugio verificato che possiede il pet può compilarne la scheda di adozione (solo sui siti con i rifugi)
const { features } = useAppConfig()
const { data: mine, execute: loadMine } = useLazyFetch<MyShelter>('/api/shelters/me', { server: false, immediate: false })
onMounted(() => watch(() => pet.value?.isMine, isMine => isMine && features.shelters && loadMine(), { immediate: true }))
const manage = computed(() => !!pet.value?.isMine && mine.value?.shelter?.status === 'approved')

// Un solo pulsante Gestisci: apre insieme la gestione delle immagini e il modulo della scheda
const managing = ref(false)

async function onDeleted() {
  await navigateTo(`/u/${pet.value!.owner}`)
}

// Link condivisi da una sfida: ?challenge=<slug>
const challengeSlug = computed(() => {
  const q = route.query.challenge
  return typeof q === 'string' && /^[a-z0-9-]{1,80}$/.test(q) ? q : undefined
})

// Da un avviso di festa (?share=1) la card da condividere è già aperta, solo per il proprietario
const shareNow = computed(() => route.query.share === '1' && !!pet.value?.isMine)

// Anteprima del link su WhatsApp, Telegram, Facebook, X…
const origin = useRequestURL().origin
const isPublic = computed(() => !!pet.value?.photos.some(p => p.status === 'approved'))
// La copertina è la prima foto approvata: è quella che si segnala da qui (le altre dal visore)
const coverId = computed(() => pet.value?.photos.find(p => p.status === 'approved')?.id)
const { t } = useI18n()
const title = () => pet.value?.name ?? ''
useSeoMeta({
  title,
  // Nelle anteprime dei link il titolo non passa dal titleTemplate: il nome del sito si aggiunge qui
  ogTitle: () => [title(), site.name].filter(Boolean).join(' · '),
  ogDescription: () => (pet.value ? t('pet.ogDescription', { name: pet.value.name }) : ''),
  ogImage: () => (isPublic.value && pet.value ? `${origin}/card/${pet.value.id}.png?format=og${challengeSlug.value ? `&challenge=${challengeSlug.value}` : ''}` : undefined),
  ogImageWidth: 1200,
  ogImageHeight: 630,
  twitterCard: 'summary_large_image',
})

</script>

<template>
  <section class="pet-page">
    <p v-if="error" class="pet-page__empty">{{ $t('pet.notFound') }}</p>
    <template v-else-if="pet">
      <NuxtLink :to="`/u/${pet.owner}`" class="pet-page__owner">← @{{ pet.owner }}</NuxtLink>
      <NuxtLink v-if="challengeSlug" :to="`/challenges/${challengeSlug}`" class="pet-page__challenge">
        🏆 {{ $t('pet.inChallenge', { name: pet.name }) }} →
      </NuxtLink>
      <PetGallery v-model:managing="managing" :pet="pet" :editable="pet.isMine" hero @changed="onChanged" @deleted="onDeleted">
        <template #actions>
          <div class="pet-page__actions">
            <NuxtLink
              v-if="pet.speciesRank"
              :to="{ path: speciesRanking(pet.species), query: { period: 'all' } }"
              class="pet-page__rank"
            >
              <PetRosette v-if="pet.speciesRank <= 3" :place="pet.speciesRank" class="pet-page__rosette" />
              {{ $t('pet.rank', { rank: pet.speciesRank, among: speciesText(pet.species, 'among') }) }}
            </NuxtLink>
            <ShareCard v-if="isPublic" :pet-id="pet.id" :pet-name="pet.name" :owner="pet.owner" :challenge="challengeSlug" :auto-open="shareNow" />
            <FavoriteButton v-if="isPublic && !pet.isMine" :pet-id="pet.id" />
            <ReportButton v-if="coverId && !pet.isMine" :photo-id="coverId" icon class="pet-page__report" />
          </div>
        </template>
        <!-- Su computer stanno nella colonna accanto alla foto; sul telefono dopo le immagini -->
        <template #aside>
          <!-- Siti con le sona: la scheda del personaggio (reference, colori, regole) sta qui, non più nel profilo -->
          <SonaSheet v-if="HAS_SONA" v-model:editing="managing" :pet="pet" :editable="pet.isMine" embedded @changed="onChanged" />
          <PetCompliments v-if="isPublic" :pet-id="pet.id" />
          <AdoptionCard :pet="pet" :manage="manage" @changed="refresh()" />
        </template>
      </PetGallery>
    </template>
  </section>
</template>

<style lang="scss" scoped>
// Pagina: un pet, con galleria e scheda di adozione
.pet-page {
  @include stack($space-4);
  padding-bottom: 12px;

  &__owner { @include plain-link(var(--muted)); font-weight: 700; }

  // Azioni: tutte alte uguali, a pillola. Condividi è la principale, Salva secondaria, Segnala un'icona tonda
  &__actions {
    @include cluster($space-2);
    align-items: center;

    :deep(.share-card__open),
    :deep(.favorite-button),
    :deep(.report-button__open--icon) {
      min-height: 40px;
      border-radius: $radius-pill;
      font-size: 14px;
      font-weight: 800;
    }

    :deep(.share-card__open) {
      padding: 0 18px;
      border: 2px solid var(--action);
      background: var(--action);
      color: #fff;

      &:hover, &:focus-visible { background: color-mix(in srgb, var(--action) 85%, #000); }
    }

    :deep(.favorite-button) { padding: 0 16px; }

    :deep(.report-button__open--icon) {
      width: 40px;
      height: 40px;
      border: 2px solid var(--line);
      background: var(--surface);
      color: var(--ink);
      font-size: 15px;

      &:hover, &:focus-visible { border-color: var(--ink); }
    }
  }

  &__challenge { background: var(--sun); color: var(--sun-ink); font-weight: 800; padding: 12px 16px; border-radius: $radius-md; text-decoration: none; }

  &__rank {
    display: inline-flex;
    align-items: center;
    gap: $space-1;
    min-height: 40px;
    background: var(--coral-soft);
    color: var(--coral);
    font-weight: 900;
    @include pill(0, 14px);
    text-decoration: none;
  }

  &__rosette { width: 18px; height: 24px; margin: -4px 0; }

  &__empty { text-align: center; color: var(--muted); padding: 30px 0; }
}
</style>
