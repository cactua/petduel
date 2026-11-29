<script setup lang="ts">
import { EXPLORE_TABS, HAS_ARTISTS, type ExploreItem, type ExploreResult, type ExploreTab } from '#shared/models'
import { profileImageSources } from '#shared/images'

// Esplora: tre schede (nuovi, più amati della settimana, da chi segui), filtri per categoria e commissioni aperte
// e una ricerca per nome. Tutto sta nell'indirizzo (?tab=&category=&open=1&q=), così si può condividere e tornare indietro
const { t } = useI18n()
useHead({ title: () => t('explore.title') })
const route = useRoute()
const router = useRouter()
const { loggedIn } = useUserSession()
const { ids: speciesIds } = useCategories()

const text = (v: unknown) => (typeof v === 'string' ? v : '')
const tab = computed<ExploreTab>(() => EXPLORE_TABS.find(x => x === route.query.tab) ?? 'new')
const category = computed(() => (speciesIds.value.includes(text(route.query.category)) ? text(route.query.category) : undefined))
const open = computed(() => HAS_ARTISTS && route.query.open === '1')
const q = computed(() => text(route.query.q).trim().slice(0, 40))

// Cambia un pezzo dell'indirizzo senza aggiungere una voce alla cronologia per ogni lettera scritta
function setQuery(patch: Record<string, string | undefined>, replace = false) {
  const query = Object.fromEntries(Object.entries({ ...route.query, ...patch }).filter(([k, v]) => v && !(k === 'tab' && v === 'new')))
  return replace ? router.replace({ query }) : router.push({ query })
}
const categoryModel = computed({
  get: () => category.value,
  set: (c: string | undefined) => setQuery({ category: c }),
})

// La ricerca parte 300 ms dopo l'ultima lettera
const search = ref(q.value)
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => setQuery({ q: v.trim() || undefined }, true), 300)
})
watch(q, (v) => {
  if (v !== search.value.trim()) search.value = v
})
onBeforeUnmount(() => clearTimeout(timer))

const needsLogin = computed(() => tab.value === 'following' && !loggedIn.value)
const params = computed(() => ({ tab: tab.value, category: category.value, open: open.value ? '1' : undefined, q: q.value || undefined }))
const { data, status } = await useAsyncData<ExploreResult>(
  'explore',
  () => (needsLogin.value ? Promise.resolve({ items: [], people: [], more: false }) : $fetch<ExploreResult>('/api/explore', { query: params.value })),
  { watch: [params, needsLogin], default: () => ({ items: [], people: [], more: false }) },
)

// "Mostra altri": le pagine dopo la prima si aggiungono sotto; si azzerano quando cambiano scheda, filtri o ricerca
const extra = ref<ExploreItem[]>([])
const more = ref(false)
watch(data, (v) => {
  extra.value = []
  more.value = v.more
}, { immediate: true })
const items = computed(() => [...data.value.items, ...extra.value])
const loadingMore = ref(false)
const moreError = ref('')
async function loadMore() {
  loadingMore.value = true
  moreError.value = ''
  try {
    const next = await $fetch<ExploreResult>('/api/explore', { query: { ...params.value, offset: items.value.length } })
    extra.value.push(...next.items.filter(i => !items.value.some(x => x.id === i.id)))
    more.value = next.more
  }
  catch (e) {
    moreError.value = errorMessage(e)
  }
  finally {
    loadingMore.value = false
  }
}

const filtered = computed(() => !!(category.value || open.value))
const emptyText = computed(() => {
  if (q.value) return t('explore.empty.search', { q: q.value })
  if (filtered.value) return t('explore.empty.filtered')
  return t(`explore.empty.${tab.value}`)
})
</script>

<template>
  <section class="explore">
    <!-- Testata in due righe, così la griglia arriva subito: titolo e ricerca, poi schede e filtri.
         Su telefono il titolo resta solo per i lettori di schermo (la barra in basso dice già dove sei) -->
    <header class="explore__top">
      <div class="explore__heading-group">
        <h1 class="explore__title">{{ $t('explore.title') }}</h1>
        <p class="explore__lead">{{ $t('explore.lead') }}</p>
      </div>
      <form class="explore__search" role="search" @submit.prevent="setQuery({ q: search.trim() || undefined }, true)">
        <label for="explore-q" class="u-visually-hidden">{{ $t('explore.searchLabel') }}</label>
        <span class="explore__search-icon" aria-hidden="true">⌕</span>
        <input id="explore-q" v-model="search" type="search" class="input explore__search-input" :placeholder="$t('explore.search')" maxlength="40" autocomplete="off" enterkeyhint="search">
        <button v-if="search" type="button" class="explore__clear" :aria-label="$t('explore.clear')" @click="search = ''">✕</button>
      </form>
    </header>

    <div class="explore__bar">
      <nav class="explore__tabs" :aria-label="$t('explore.tabsLabel')">
        <NuxtLink
          v-for="x in EXPLORE_TABS" :key="x" :to="{ query: { ...route.query, tab: x === 'new' ? undefined : x } }"
          class="explore__tab" :class="{ 'is-active': tab === x }" :aria-current="tab === x ? 'page' : undefined"
        >
          {{ $t(`explore.tabs.${x}`) }}
        </NuxtLink>
      </nav>
      <button
        v-if="HAS_ARTISTS" type="button" class="explore__toggle" :class="{ 'is-active': open }" :aria-pressed="open"
        @click="setQuery({ open: open ? undefined : '1' })"
      >
        🎨 {{ $t('explore.open') }}
      </button>
      <!-- L'elenco degli artisti, con le loro commissioni -->
      <NuxtLink v-if="HAS_ARTISTS" to="/artists" class="explore__toggle explore__artists">{{ $t('artists.title') }} →</NuxtLink>
    </div>
    <!-- Le categorie, se il sito ne ha: una riga che scorre -->
    <SpeciesChips v-if="speciesIds.length" v-model="categoryModel" class="explore__chips" />
    <p v-if="tab === 'loved'" class="explore__note">{{ $t('explore.lovedNote') }}</p>

    <section v-if="data.people.length" class="explore__people" :aria-label="$t('explore.people')">
      <h2 class="explore__heading">{{ $t('explore.people') }}</h2>
      <ul class="explore__people-list">
        <li v-for="p in data.people" :key="p.username">
          <NuxtLink :to="`/u/${p.username}`" class="explore__person">
            <picture v-if="p.avatar" class="explore__avatar">
              <source v-for="s in profileImageSources(p.avatar, 'avatar', '40px').sources" :key="s.type" v-bind="s">
              <img :src="profileImageSources(p.avatar, 'avatar', '40px').src" alt="" loading="lazy">
            </picture>
            <span v-else class="explore__avatar explore__avatar--letter" aria-hidden="true">{{ p.username.slice(0, 1).toUpperCase() }}</span>
            <span class="explore__person-name">@{{ p.username }}</span>
            <span v-if="p.commissions === 'open'" class="explore__open-dot" :title="$t('explore.open')"><span class="u-visually-hidden">{{ $t('explore.open') }}</span></span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <div v-if="needsLogin" class="explore__empty">
      <p>{{ $t('explore.login') }}</p>
      <NuxtLink :to="{ path: '/login', query: { redirect: route.fullPath } }" class="btn btn--primary">{{ $t('nav.login') }}</NuxtLink>
    </div>
    <template v-else>
      <h2 v-if="data.people.length && items.length" class="explore__heading">{{ $t('explore.items') }}</h2>
      <ul v-if="items.length" class="explore__grid" :class="{ 'is-loading': status === 'pending' }">
        <PetTile v-for="p in items" :id="p.id" :key="p.id" :name="p.name" :image="p.image" :owner="p.owner" :credit="p.credit">
          <span v-if="p.hearts" class="pet-tile__line explore__hearts">{{ $t('explore.hearts', { n: p.hearts }) }}</span>
        </PetTile>
      </ul>
      <div v-else-if="status !== 'pending'" class="explore__empty">
        <p>{{ emptyText }}</p>
        <button v-if="filtered" type="button" class="btn btn--ghost" @click="setQuery({ category: undefined, open: undefined })">{{ $t('explore.resetFilters') }}</button>
        <NuxtLink v-else-if="tab === 'loved' && !q" to="/" class="btn btn--primary">{{ $t('explore.vote') }}</NuxtLink>
      </div>
      <p v-if="moreError" class="error" role="alert">{{ moreError }}</p>
      <button v-if="more" type="button" class="btn btn--ghost explore__more" :disabled="loadingMore" @click="loadMore">
        {{ loadingMore ? '…' : $t('explore.more') }}
      </button>
    </template>
  </section>
</template>

<style lang="scss" scoped>
// Pagina: Esplora, con ricerca, schede, filtri e la griglia dei personaggi
.explore {
  @include stack($space-4);
  padding-bottom: 12px;

  // Riga 1: titolo e ricerca affiancati su computer; su telefono solo la ricerca
  &__top {
    display: flex;
    align-items: center;
    gap: $space-4;
  }

  &__heading-group {
    flex: 0 1 auto;
    min-width: 0;

    @include mq-down(md) { @include visually-hidden; }
  }

  &__title { font-size: 26px; }

  &__lead { margin: 2px 0 0; color: var(--muted); font-size: 14px; }

  &__search { position: relative; flex: 1 1 320px; max-width: 520px; margin-left: auto; }

  // Riga 2: schede e "commissioni aperte" sulla stessa riga; su telefono la riga scorre invece di andare a capo
  &__bar {
    display: flex;
    align-items: center;
    gap: $space-2;

    @include mq-down(md) { @include scroll-row; margin-inline: -4px; padding: 2px 4px; }
  }

  &__search-icon { position: absolute; left: 14px; top: 50%; transform: translateY(-52%); color: var(--muted); font-size: 22px; pointer-events: none; }

  &__search-input {
    width: 100%;
    padding-left: 42px;
    padding-right: 44px;
    border-radius: $radius-pill;

    // La x del browser si toglie: c'è la nostra, più grande
    &::-webkit-search-cancel-button { appearance: none; }
  }

  &__clear {
    position: absolute;
    right: 6px;
    top: 50%;
    width: 34px;
    height: 34px;
    transform: translateY(-50%);
    border: 0;
    border-radius: 50%;
    background: var(--bg);
    color: var(--ink);
    font-weight: 900;
    cursor: pointer;

    &:hover, &:focus-visible { background: var(--line); }
  }

  // Schede: sui telefoni la riga scorre invece di andare a capo
  &__tabs {
    display: flex;
    flex-shrink: 0;
    gap: 2px;
    padding: $space-1;
    scrollbar-width: none;
    border-radius: $radius-pill;
    background: var(--surface);
    box-shadow: $shadow-flat;
  }

  &__tab {
    @include pill(7px, 15px);
    @include plain-link(var(--muted));
    flex-shrink: 0;
    font-weight: 800;
    font-size: 14px;
    white-space: nowrap;

    &.is-active { background: var(--sun); color: var(--sun-ink); }
  }

  &__note { margin: (-$space-2) 0 0; color: var(--muted); font-size: 13px; }

  &__chips { min-width: 0; }

  &__artists { text-decoration: none; }

  &__toggle {
    @include pill(7px, 14px);
    flex-shrink: 0;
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

  &__heading { font-size: 16px; margin: $space-2 0 0; }

  &__people-list { display: flex; gap: $space-2; margin: 0; padding: 2px 0; overflow-x: auto; list-style: none; scrollbar-width: none; }

  &__person {
    @include pill(5px, 14px 5px 5px);
    @include plain-link(var(--ink));
    display: flex;
    align-items: center;
    gap: $space-2;
    background: var(--surface);
    box-shadow: $shadow-flat;
    font-weight: 800;
    font-size: 14px;
    white-space: nowrap;
  }

  &__avatar {
    width: 32px;
    height: 32px;
    flex-shrink: 0;
    overflow: hidden;
    border-radius: 50%;
    background: var(--bg);

    img { display: block; width: 100%; height: 100%; object-fit: cover; }

    &--letter { display: grid; place-items: center; font-weight: 900; color: var(--muted); }
  }

  &__open-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--mint); }

  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(46%, 190px), 1fr));
    gap: $space-3;
    margin: 0;
    padding: 0;
    list-style: none;
    transition: opacity .15s;

    &.is-loading { opacity: .5; }
  }

  &__hearts { color: var(--coral-deep); font-weight: 900; }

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
