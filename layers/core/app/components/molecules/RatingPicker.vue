<script setup lang="ts">
import { ratingsUpTo, type Rating } from '#shared/models'

// Molecola: scelta del livello di maturità di un'immagine (siti con site.ratings), fino al massimo ammesso dal sito.
// Con il solo "sicuro" ammesso non si mostra: le immagini sono tutte sicure
const props = withDefaults(defineProps<{ max: Rating, compact?: boolean, disabled?: boolean }>(), { compact: false, disabled: false })
const model = defineModel<Rating>({ required: true })
const levels = computed(() => ratingsUpTo(props.max))
const uid = useId()
</script>

<template>
  <fieldset v-if="levels.length > 1" class="rating-picker" :class="{ 'rating-picker--compact': compact }" :disabled="disabled">
    <legend class="label rating-picker__legend">{{ $t('rating.label') }}</legend>
    <div class="rating-picker__options">
      <label v-for="r in levels" :key="r" class="rating-picker__option" :class="[`rating-picker__option--${r}`, { 'is-active': model === r }]">
        <input v-model="model" type="radio" :name="`${uid}-rating`" :value="r" class="u-visually-hidden">
        <b>{{ $t(`rating.levels.${r}`) }}</b>
        <small v-if="!compact">{{ $t(`rating.hints.${r}`) }}</small>
      </label>
    </div>
  </fieldset>
</template>

<style lang="scss" scoped>
.rating-picker {
  border: 0; margin: 0; padding: 0; min-width: 0;

  &__legend { margin-bottom: $space-2; }
  &__options { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: $space-2; }

  &__option {
    display: flex; flex-direction: column; gap: 2px; min-height: 44px; padding: 10px 14px;
    border: 2px solid var(--line); border-radius: 14px; background: var(--surface); cursor: pointer;

    small { color: var(--muted); font-size: 13px; line-height: 1.35; }
    &.is-active { border-color: var(--action); background: color-mix(in srgb, var(--action) 12%, var(--surface)); }
    &:has(:focus-visible) { outline: 3px solid var(--action); outline-offset: 2px; }
  }

  &--compact &__options { display: flex; flex-wrap: wrap; }
  &--compact &__option { flex-direction: row; align-items: center; min-height: 36px; padding: 0 12px; border-radius: 999px; font-size: 14px; }
  &[disabled] &__option { opacity: .6; cursor: progress; }
}
</style>
