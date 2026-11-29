<script setup lang="ts">
import { HAS_ARTISTS, type ArtistCard, type ArtistDirectory } from '#shared/models'
import { profileImageSources } from '#shared/images'

// Elenco degli artisti (idea 7, siti con askCredit): card con commissioni, due righe di bio e gli ultimi disegni.
// Filtri nell'indirizzo (?open=1&category=&q=), così si può condividere e tornare indietro
if (!HAS_ARTISTS) throw createError({ statusCode: 404, fatal: true })
const { t } = useI18n()
useHead({ title: () => t('artists.title') })
const route = useRoute()
const router = useRouter()
const { ids: categoryIds } = useCategories()

const text = (v: unknown) => (typeof v === 'string' ? v : '')
const open = computed(() => route.query.open === '1')
const category = computed(() => (categoryIds.value.includes(text(route.query.category)) ? text(route.query.category) : undefined))
const q = computed(() => text(route.query.q).trim().slice(0, 40))

function setQuery(patch: Record<string, string | undefined>, replace = false) {
  const query = Object.fromEntries(Object.entries({ ...route.query, ...patch }).filter(([, v]) => v))
  return replace ? router.replace({ query }) : router.push({ query })
}
const categoryModel = computed({
  get: () => category.value,
  set: (c: string | undefined) => setQuery({ category: c }),
})

const search = ref(q.value)
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => setQuery({ q: v.trim() || undefined }, true), 300)
})
onBeforeUnmount(() => clearTimeout(timer))

const params = computed(() => ({ open: open.value ? '1' : undefined, category: category.value, q: q.value || undefined }))
const { data, status } = await useAsyncData<ArtistDirectory>(
  'artists',
  () => $fetch<ArtistDirectory>('/api/artists/directory', { query: params.value }),
  { watch: [params], default: () => ({ artists: [], more: false }) },
)

const extra = ref<ArtistCard[]>([])
watch(data, () => (extra.value = []))
const artists = computed(() => [...data.value.artists, ...extra.value])
const more = ref(false)
watch(data, v => (more.value = v.more), { immediate: true })
const loadingMore = ref(false)
async function loadMore() {
  loadingMore.value = true
  try {
    const next = await $fetch<ArtistDirectory>('/api/artists/directory', { query: { ...params.value, offset: artists.value.length } })
    extra.value.push(...next.artists.filter(a => !artists.value.some(x => x.username === a.username)))
    more.value = next.more
  }
  finally {
    loadingMore.value = false
  }
}
const filtered = computed(() => !!(open.value || category.value || q.value))
</script>

<template>
  <section class="artists">
    <header class="artists__top">
      <div>
        <h1 class="artists__title">{{ $t('artists.title') }}</h1>
        <p class="artists__lead">{{ $t('artists.lead') }}</p>
      </div>
      <form class="artists__search" role="search" @submit.prevent="setQuery({ q: search.trim() || undefined }, true)">
        <label for="artists-q" class="u-visually-hidden">{{ $t('artists.searchLabel') }}</label>
        <input id="artists-q" v-model="search" type="search" class="input" :placeholder="$t('artists.search')" maxlength="40" autocomplete="off" enterkeyhint="search">
      </form>
    </header>

    <div class="artists__bar">
      <button type="button" class="artists__toggle" :class="{ 'is-active': open }" :aria-pressed="open" @click="setQuery({ open: open ? undefined : '1' })">
        🎨 {{ $t('explore.open') }}
      </button>
    </div>
    <SpeciesChips v-if="categoryIds.length" v-model="categoryModel" />

    <ul v-if="artists.length" class="artists__grid" :class="{ 'is-loading': status === 'pending' }">
      <li v-for="a in artists" :key="a.username" class="artists__card">
        <NuxtLink :to="`/u/${a.username}`" class="artists__head">
          <picture v-if="a.avatar" class="artists__avatar">
            <source v-for="s in profileImageSources(a.avatar, 'avatar', '48px').sources" :key="s.type" v-bind="s">
            <img :src="profileImageSources(a.avatar, 'avatar', '48px').src" alt="" loading="lazy">
          </picture>
          <span v-else class="artists__avatar artists__avatar--letter" aria-hidden="true">{{ a.username.slice(0, 1).toUpperCase() }}</span>
          <span class="artists__name">@{{ a.username }}</span>
        </NuxtLink>
        <p class="artists__status">
          <span v-if="a.commissions" class="artists__pill" :class="`artists__pill--${a.commissions}`">
            {{ $t(`artist.commissions.${a.commissions}`) }}
          </span>
          <span class="artists__works">{{ $t('artists.works', { n: a.works }, a.works) }}</span>
        </p>
        <p v-if="a.bio" class="artists__bio">{{ a.bio }}</p>
        <NuxtLink v-if="a.images.length" :to="`/u/${a.username}`" class="artists__thumbs" tabindex="-1" aria-hidden="true">
          <picture v-for="img in a.images" :key="img">
            <source v-for="s in photoSources(img, 'v', '96px')" :key="`${s.media}${s.type}`" v-bind="s">
            <img :src="img" alt="" loading="lazy">
          </picture>
        </NuxtLink>
        <a v-if="a.commissionsUrl" :href="a.commissionsUrl" target="_blank" rel="noopener nofollow ugc" class="btn btn--primary artists__ask">
          {{ $t('artist.ask') }} ↗
        </a>
      </li>
    </ul>
    <div v-else-if="status !== 'pending'" class="artists__empty">
      <p>{{ filtered ? $t('artists.emptyFiltered') : $t('artists.empty') }}</p>
      <button v-if="filtered" type="button" class="btn btn--ghost" @click="search = ''; setQuery({ open: undefined, category: undefined, q: undefined })">
        {{ $t('explore.resetFilters') }}
      </button>
    </div>
    <button v-if="more" type="button" class="btn btn--ghost artists__more" :disabled="loadingMore" @click="loadMore">
      {{ loadingMore ? '…' : $t('explore.more') }}
    </button>
  </section>
</template>

<style lang="scss" scoped>
.artists {
  @include stack($space-4);
  padding-bottom: 12px;

  &__top { display: flex; flex-wrap: wrap; align-items: center; gap: $space-3 $space-4; }
  &__title { font-size: 26px; }
  &__lead { margin: 2px 0 0; color: var(--muted); font-size: 14px; }
  &__search { flex: 1 1 260px; max-width: 420px; margin-left: auto; }

  &__bar { display: flex; gap: $space-2; }

  &__toggle {
    @include pill(7px, 14px);
    border: 2px solid var(--line);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-weight: 800;
    font-size: 14px;
    cursor: pointer;

    &:hover, &:focus-visible { border-color: var(--ink); }
    &.is-active { border-color: var(--mint); background: color-mix(in srgb, var(--mint) 18%, var(--surface)); }
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
    gap: $space-3;
    margin: 0;
    padding: 0;
    list-style: none;
    transition: opacity .15s;

    &.is-loading { opacity: .5; }
  }

  &__card { @include card(16px, 20px); @include stack($space-2); min-width: 0; }

  &__head { @include plain-link(var(--ink)); display: flex; align-items: center; gap: $space-2; min-width: 0; }

  // picture ha display: contents nel CSS di base: qui serve un riquadro vero
  &__avatar {
    display: block;
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    overflow: hidden;
    border-radius: 50%;
    background: var(--bg);

    img { display: block; width: 100%; height: 100%; object-fit: cover; }
    &--letter { display: grid; place-items: center; font-weight: 900; color: var(--muted); }
  }

  &__name { font-weight: 900; font-size: 16px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  &__status { display: flex; flex-wrap: wrap; align-items: center; gap: $space-2; margin: 0; font-size: 13px; }

  &__pill {
    @include pill(3px, 10px);
    font-weight: 800;
    background: var(--bg);
    color: var(--muted);

    &--open { background: color-mix(in srgb, var(--mint) 22%, var(--surface)); color: var(--ink); }
  }

  &__works { color: var(--muted); font-weight: 700; }

  &__bio {
    margin: 0;
    color: var(--ink);
    font-size: 14px;
    line-height: 1.4;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  &__thumbs {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;

    img { display: block; width: 100%; aspect-ratio: 3 / 4; object-fit: cover; border-radius: 12px; background: var(--line); }
  }

  &__ask { align-self: flex-start; }

  &__empty {
    @include stack($space-3);
    align-items: center;
    padding: 28px 20px;
    border: 2px dashed var(--line);
    border-radius: $radius-lg;
    color: var(--muted);
    font-weight: 700;
    text-align: center;

    p { margin: 0; }
  }

  &__more { align-self: center; }
}
</style>
