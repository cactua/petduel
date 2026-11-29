<script setup lang="ts">
import type { Convention } from '#shared/models'
import { profileImageSources } from '#shared/images'

/**
 * Molecola: una convention con "Ci sarò" da toccare sul posto.
 * banner: una riga sopra il duello, con ✕ per chiuderla. card: in Sfide, con le facce di chi ci va.
 * Il nome porta alla pagina delle convention, sulla sua card
 */
const props = defineProps<{ convention: Convention, variant: 'banner' | 'card', busy?: boolean }>()
const emit = defineEmits<{ toggle: [], dismiss: [] }>()
const { loggedIn } = useUserSession()
const route = useRoute()
const days = computed(() => daysUntil(props.convention.startsOn))
</script>

<template>
  <div class="con-teaser" :class="`con-teaser--${variant}`">
    <span class="con-teaser__pin" aria-hidden="true">📍</span>
    <div class="con-teaser__text">
      <NuxtLink :to="`/conventions#${convention.slug}`" class="con-teaser__name">{{ convention.name }}</NuxtLink>
      <span class="con-teaser__when">
        {{ days === 0 ? $t('conventions.now') : $t('conventions.inDays', { n: days }, days) }}<template v-if="variant === 'card' && convention.city"> · {{ convention.city }}</template>
      </span>
      <span class="con-teaser__people">
        <span v-if="convention.faces.length" class="con-teaser__faces" aria-hidden="true">
          <template v-for="f in convention.faces.slice(0, variant === 'card' ? 5 : 3)" :key="f.username">
            <picture v-if="f.avatar" class="con-teaser__face">
              <source v-for="s in profileImageSources(f.avatar, 'avatar', '24px').sources" :key="s.type" v-bind="s">
              <img :src="profileImageSources(f.avatar, 'avatar', '24px').src" alt="" loading="lazy">
            </picture>
            <span v-else class="con-teaser__face con-teaser__face--letter">{{ f.username.slice(0, 1).toUpperCase() }}</span>
          </template>
        </span>
        <span class="con-teaser__count">{{ convention.attendees ? $t('conventions.going', { n: convention.attendees }, convention.attendees) : $t('conventions.nobody') }}</span>
      </span>
    </div>
    <button
      v-if="loggedIn" type="button" class="con-teaser__go" :class="{ 'is-on': convention.going }"
      :aria-pressed="convention.going" :disabled="busy" @click="emit('toggle')"
    >
      {{ convention.going ? `✓ ${$t('conventions.imGoing')}` : $t('conventions.willGo') }}
    </button>
    <NuxtLink v-else :to="{ path: '/login', query: { redirect: route.fullPath } }" class="con-teaser__go">{{ $t('conventions.willGo') }}</NuxtLink>
    <button
      v-if="variant === 'banner'" type="button" class="con-teaser__close"
      :aria-label="$t('conventions.hide', { name: convention.name })" @click="emit('dismiss')"
    >
      ✕
    </button>
  </div>
</template>

<style lang="scss" scoped>
.con-teaser {
  display: flex;
  align-items: center;
  gap: $space-3;
  border-radius: $radius-md;
  background: var(--surface);
  box-shadow: $shadow-flat;

  &--banner { padding: 7px 6px 7px 12px; }
  &--card { padding: 14px 16px; }

  &__pin { font-size: 20px; flex: none; }
  &--card &__pin { font-size: 26px; }

  &__text { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; column-gap: $space-2; row-gap: 2px; }

  &__name {
    @include plain-link(var(--ink));
    font-family: var(--display);
    font-weight: 600;
    font-size: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;

    &:hover, &:focus-visible { text-decoration: underline; }
  }
  &--card &__name { font-size: 19px; }

  &__when { color: var(--muted); font-weight: 800; font-size: 12px; }

  &__people { flex-basis: 100%; display: flex; align-items: center; gap: $space-2; }

  &__faces { display: flex; padding-left: 5px; }

  // picture ha display: contents nel CSS di base: qui serve un cerchio vero
  &__face {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    margin-left: -5px;
    overflow: hidden;
    border: 2px solid var(--surface);
    border-radius: 50%;
    background: var(--bg);
    color: var(--muted);
    font-size: 10px;
    font-weight: 900;

    img { display: block; width: 100%; height: 100%; object-fit: cover; }
  }
  &--card &__face { width: 28px; height: 28px; font-size: 12px; }

  &__count { color: var(--muted); font-weight: 700; font-size: 12px; }

  &__go {
    @include pill(7px, 14px);
    flex: none;
    min-height: 36px;
    display: inline-flex;
    align-items: center;
    border: 0;
    background: var(--action);
    color: #fff;
    font: inherit;
    font-weight: 900;
    font-size: 13px;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;

    &.is-on { background: color-mix(in srgb, var(--mint) 30%, var(--surface)); color: var(--ink); }
    &:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
    &:disabled { opacity: .6; }
  }

  &__close {
    flex: none;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-weight: 900;
    cursor: pointer;

    &:hover, &:focus-visible { background: var(--bg); color: var(--ink); }
  }
}
</style>
