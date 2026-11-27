<script setup lang="ts">
import { lowerRating, ratingsUpTo, type Rating } from '#shared/models'

// Organismo: fin dove si vogliono vedere le immagini (siti con site.ratings), entro il massimo ammesso dal sito.
// Oltre il sicuro si dichiara una volta di essere maggiorenni. Ospiti, anteprime dei link e annunci restano sul sicuro
const { user, fetch: refreshSession } = useUserSession()
const limits = useSiteLimits()
const levels = computed(() => ratingsUpTo(limits.maxRating.value))

const level = ref<Rating>(lowerRating(user.value?.contentFilter ?? 'safe', limits.maxRating.value))
const adult = ref(false)
const saving = ref(false)
const error = ref('')
const saved = ref(false)
const needsAdult = computed(() => level.value !== 'safe' && !user.value?.adult)
const changed = computed(() => level.value !== (user.value?.contentFilter ?? 'safe'))

async function save() {
  error.value = ''
  saved.value = false
  saving.value = true
  try {
    await $fetch('/api/me/content-filter', { method: 'PUT', body: { level: level.value, adult: adult.value || undefined } })
    await refreshSession()
    // Duelli ed elenchi già caricati vanno riletti con il filtro nuovo
    await refreshNuxtData()
    saved.value = true
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <form class="content-filter" @submit.prevent="save">
    <p class="content-filter__intro">{{ $t('rating.filterIntro') }}</p>
    <div class="content-filter__options" role="radiogroup" :aria-label="$t('rating.filterTitle')">
      <label v-for="r in levels" :key="r" class="content-filter__option" :class="{ 'is-active': level === r }">
        <input v-model="level" type="radio" name="content-filter" :value="r" class="u-visually-hidden">
        <b>{{ $t(`rating.filter.${r}`) }}</b>
        <small>{{ $t(`rating.hints.${r}`) }}</small>
      </label>
    </div>
    <label v-if="needsAdult" class="content-filter__adult">
      <input v-model="adult" type="checkbox" required>
      <span>{{ $t('rating.adultConfirm') }}</span>
    </label>
    <p class="content-filter__note">{{ $t('rating.filterNote') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="saved && !changed" class="content-filter__saved" role="status">✓ {{ $t('rating.saved') }}</p>
    <button type="submit" class="btn btn--primary" :disabled="saving || !changed || (needsAdult && !adult)">{{ $t('common.save') }}</button>
  </form>
</template>

<style lang="scss" scoped>
.content-filter {
  display: flex; flex-direction: column; gap: $space-3; align-items: flex-start;

  &__intro, &__note { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.45; }
  &__options { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: $space-2; width: 100%; }

  &__option {
    display: flex; flex-direction: column; gap: 2px; min-height: 44px; padding: 10px 14px;
    border: 2px solid var(--line); border-radius: 14px; background: var(--surface); cursor: pointer;

    small { color: var(--muted); font-size: 13px; line-height: 1.35; }
    &.is-active { border-color: var(--action); background: color-mix(in srgb, var(--action) 12%, var(--surface)); }
    &:has(:focus-visible) { outline: 3px solid var(--action); outline-offset: 2px; }
  }

  &__adult { display: flex; gap: $space-2; align-items: flex-start; font-weight: 700; font-size: 15px; input { margin-top: 3px; width: 18px; height: 18px; } }
  &__saved { margin: 0; color: var(--success, var(--ink)); font-weight: 800; }
}
</style>
