<script setup lang="ts">
import type { RecapPrefs } from '#shared/models'

// Organismo: riepilogo del lunedì (idea 9). Spento finché non lo si accende, come avviso (campanella e, se attive,
// notifiche push) e/o come email. Ogni interruttore si salva da solo; l'email serve confermata
const { locale } = useI18n()
const { data: prefs } = await useFetch<RecapPrefs>('/api/me/recap', { key: 'my-recap', default: () => ({ notify: false, email: false, canEmail: false }) })
const busy = ref(false)
const error = ref('')
const saved = ref(false)

async function set(patch: Partial<Pick<RecapPrefs, 'notify' | 'email'>>) {
  error.value = ''
  saved.value = false
  busy.value = true
  const before = { ...prefs.value }
  Object.assign(prefs.value, patch)
  try {
    prefs.value = await $fetch<RecapPrefs>('/api/me/recap', {
      method: 'PUT',
      body: { notify: prefs.value.notify, email: prefs.value.email, locale: locale.value },
    })
    saved.value = true
  }
  catch (e) {
    prefs.value = before
    error.value = errorMessage(e)
  }
  finally {
    busy.value = false
  }
}
const on = computed(() => prefs.value.notify || prefs.value.email)
</script>

<template>
  <div class="recap-settings">
    <p class="recap-settings__intro">{{ $t('recap.intro') }}</p>
    <label class="recap-settings__switch">
      <input
        type="checkbox" role="switch" class="recap-settings__input" :checked="prefs.notify" :disabled="busy"
        @change="set({ notify: ($event.target as HTMLInputElement).checked })"
      >
      <span class="recap-settings__track" aria-hidden="true"><span class="recap-settings__thumb" /></span>
      <span>{{ $t('recap.notify') }}</span>
    </label>
    <label class="recap-settings__switch" :class="{ 'is-disabled': !prefs.canEmail }">
      <input
        type="checkbox" role="switch" class="recap-settings__input" :checked="prefs.email" :disabled="busy || (!prefs.canEmail && !prefs.email)"
        aria-describedby="recap-email-hint" @change="set({ email: ($event.target as HTMLInputElement).checked })"
      >
      <span class="recap-settings__track" aria-hidden="true"><span class="recap-settings__thumb" /></span>
      <span>{{ $t('recap.email') }}</span>
    </label>
    <p v-if="!prefs.canEmail" id="recap-email-hint" class="hint">{{ $t('recap.needsEmail') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="saved" class="recap-settings__saved" role="status">✓ {{ on ? $t('recap.savedOn') : $t('recap.savedOff') }}</p>
  </div>
</template>

<style lang="scss" scoped>
.recap-settings {
  @include stack($space-2);

  &__intro { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.45; }

  &__switch {
    display: flex;
    align-items: center;
    gap: $space-4;
    min-height: 44px;
    cursor: pointer;
    font-weight: 800;

    &.is-disabled { cursor: default; color: var(--muted); }
  }

  &__input { @include visually-hidden; }

  &__track {
    flex: none;
    position: relative;
    width: 52px;
    height: 30px;
    border-radius: $radius-pill;
    background: color-mix(in srgb, var(--muted) 55%, var(--surface));
    transition: background .15s;
  }

  &__thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, .3);
    transition: transform .15s;

    @media (prefers-reduced-motion: reduce) { transition: none; }
  }

  &__input:checked + &__track { background: var(--action); }
  &__input:checked + &__track &__thumb { transform: translateX(22px); }
  &__input:focus-visible + &__track { outline: 3px solid var(--ink); outline-offset: 2px; }
  &__input:disabled + &__track { opacity: .5; }

  &__saved { margin: 0; font-weight: 800; }
}
</style>
