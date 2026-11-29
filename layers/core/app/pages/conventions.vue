<script setup lang="ts">
import { HAS_CONVENTIONS, type Convention } from '#shared/models'
import { profileImageSources } from '#shared/images'

// Convention (idea 10, siti con site.conventions): le prossime, con chi ci sarà, "ci sarò" e la sfida a tema.
// Ogni card ha l'ancora #<slug>: ci portano i badge dei profili
if (!HAS_CONVENTIONS) throw createError({ statusCode: 404, fatal: true })
const { t, locale } = useI18n()
useHead({ title: () => t('conventions.title') })
const route = useRoute()
const { loggedIn } = useUserSession()

const { data: list, refresh } = await useFetch<Convention[]>('/api/conventions', { default: () => [] })

// "12–14 giugno 2027", oppure "30 giugno – 2 luglio 2027": le date sono giorni, letti senza fuso orario
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale.value, { ...o, timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
function dates(c: Convention) {
  const full: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }
  if (c.startsOn === c.endsOn) return fmt(c.startsOn, full)
  try {
    return new Intl.DateTimeFormat(locale.value, { ...full, timeZone: 'UTC' })
      .formatRange(new Date(`${c.startsOn}T00:00:00Z`), new Date(`${c.endsOn}T00:00:00Z`))
  }
  catch {
    return `${fmt(c.startsOn, full)} – ${fmt(c.endsOn, full)}`
  }
}
const today = new Date().toISOString().slice(0, 10)
const isNow = (c: Convention) => c.startsOn <= today && today <= c.endsOn

const busy = ref<number | null>(null)
const error = ref('')
async function toggle(c: Convention) {
  error.value = ''
  busy.value = c.id
  try {
    await $fetch(`/api/conventions/${c.id}/going`, { method: 'PUT', body: { going: !c.going } })
    await refresh()
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    busy.value = null
  }
}
</script>

<template>
  <section class="conventions">
    <header>
      <h1 class="conventions__title">{{ $t('conventions.title') }}</h1>
      <p class="conventions__lead">{{ $t('conventions.lead') }}</p>
    </header>

    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <ul v-if="list.length" class="conventions__list">
      <li v-for="c in list" :id="c.slug" :key="c.id" class="conventions__card" :class="{ 'is-target': route.hash === `#${c.slug}` }">
        <div class="conventions__head">
          <h2 class="conventions__name">{{ c.name }}</h2>
          <span v-if="isNow(c)" class="conventions__now">{{ $t('conventions.now') }}</span>
        </div>
        <p class="conventions__meta">
          📅 {{ dates(c) }}<template v-if="c.city"> · 📍 {{ c.city }}</template>
        </p>

        <div class="conventions__people">
          <ul v-if="c.faces.length" class="conventions__faces" :aria-label="$t('conventions.someGoing')">
            <li v-for="f in c.faces" :key="f.username">
              <NuxtLink :to="`/u/${f.username}`" class="conventions__face" :title="`@${f.username}`">
                <picture v-if="f.avatar">
                  <source v-for="s in profileImageSources(f.avatar, 'avatar', '32px').sources" :key="s.type" v-bind="s">
                  <img :src="profileImageSources(f.avatar, 'avatar', '32px').src" :alt="`@${f.username}`" loading="lazy">
                </picture>
                <span v-else aria-hidden="true">{{ f.username.slice(0, 1).toUpperCase() }}</span>
                <span v-if="!f.avatar" class="u-visually-hidden">@{{ f.username }}</span>
              </NuxtLink>
            </li>
          </ul>
          <span class="conventions__count">{{ c.attendees ? $t('conventions.going', { n: c.attendees }, c.attendees) : $t('conventions.nobody') }}</span>
        </div>

        <div class="conventions__actions">
          <button
            v-if="loggedIn" type="button" class="btn" :class="c.going ? 'btn--ghost' : 'btn--primary'"
            :aria-pressed="c.going" :disabled="busy === c.id" @click="toggle(c)"
          >
            {{ c.going ? `✓ ${$t('conventions.imGoing')}` : $t('conventions.willGo') }}
          </button>
          <NuxtLink v-else :to="{ path: '/login', query: { redirect: route.fullPath } }" class="btn btn--primary">{{ $t('conventions.willGo') }}</NuxtLink>
          <NuxtLink v-if="c.challenge" :to="`/challenges/${c.challenge.slug}`" class="btn btn--ghost">🏆 {{ c.challenge.title }}</NuxtLink>
          <a v-if="c.url" :href="c.url" target="_blank" rel="noopener" class="conventions__site">{{ $t('conventions.site') }} ↗</a>
        </div>
        <p v-if="c.going" class="conventions__note">{{ $t('conventions.badgeNote') }}</p>
      </li>
    </ul>
    <div v-else class="conventions__empty">
      <p>{{ $t('conventions.empty') }}</p>
    </div>
  </section>
</template>

<style lang="scss" scoped>
.conventions {
  @include stack($space-4);
  padding-bottom: 12px;

  &__title { font-size: 26px; }
  &__lead { margin: 2px 0 0; color: var(--muted); font-size: 14px; }

  &__list { @include stack($space-3); margin: 0; padding: 0; list-style: none; }

  &__card {
    @include card(18px, 20px);
    @include stack($space-2);
    scroll-margin-top: 80px;

    &.is-target { outline: 3px solid var(--action); outline-offset: 2px; }
  }

  &__head { display: flex; align-items: center; gap: $space-2; flex-wrap: wrap; }
  &__name { font-size: 20px; margin: 0; }

  &__now {
    @include pill(3px, 10px);
    background: color-mix(in srgb, var(--mint) 22%, var(--surface));
    font-size: 12px;
    font-weight: 900;
  }

  &__meta { margin: 0; color: var(--muted); font-weight: 700; font-size: 14px; }

  &__people { display: flex; align-items: center; gap: $space-2; }

  &__faces { display: flex; margin: 0; padding: 0 0 0 6px; list-style: none; }

  &__face {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    margin-left: -6px;
    overflow: hidden;
    border: 2px solid var(--surface);
    border-radius: 50%;
    background: var(--bg);
    color: var(--muted);
    font-weight: 900;
    font-size: 13px;
    text-decoration: none;

    img { display: block; width: 100%; height: 100%; object-fit: cover; }
    &:focus-visible { outline: 3px solid var(--action); outline-offset: 1px; }
  }

  &__count { color: var(--muted); font-weight: 700; font-size: 14px; }

  &__actions { display: flex; flex-wrap: wrap; align-items: center; gap: $space-2; }

  &__site { color: var(--link, var(--ink)); font-weight: 800; font-size: 14px; }

  &__note { margin: 0; color: var(--muted); font-size: 13px; }

  &__empty {
    padding: 28px 20px;
    border: 2px dashed var(--line);
    border-radius: $radius-lg;
    color: var(--muted);
    font-weight: 700;
    text-align: center;

    p { margin: 0; }
  }
}
</style>
