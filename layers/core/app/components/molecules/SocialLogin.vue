<script setup lang="ts">
import { SOCIAL_LABEL, type SocialProvider } from '#shared/models'

/**
 * Molecola: "Continua con Discord / Bluesky / Telegram" sotto il modulo di accesso e iscrizione.
 * Si vedono solo i servizi configurati sul sito. Sono link veri (pagina intera): il servizio esterno chiede la conferma
 * e torna qui. Bluesky prima chiede l'handle (nome.bsky.social), perché ogni account può stare su un server diverso
 */
const route = useRoute()
const { t } = useI18n()
const { data: providers } = await useFetch<SocialProvider[]>('/api/auth/providers', { key: 'social-providers', default: () => [] })

const redirect = computed(() => safeRedirect(route.query.redirect))
const href = (p: SocialProvider, extra: Record<string, string> = {}) =>
  `/auth/${p}?${new URLSearchParams({ redirect: redirect.value, ...extra })}`

const askHandle = ref(false)
const handle = ref('')
const handleInput = ref<HTMLInputElement>()
function openBluesky() {
  askHandle.value = true
  nextTick(() => handleInput.value?.focus())
}
function goBluesky() {
  const h = handle.value.trim().replace(/^@/, '')
  if (h) location.assign(href('bluesky', { handle: h }))
}

// Di ritorno da un servizio esterno con un problema (?social=failed|banned)
const notice = computed(() => {
  const provider = SOCIAL_LABEL[route.query.provider as SocialProvider] ?? ''
  if (route.query.social === 'banned') return t('social.banned')
  if (route.query.social === 'failed') return provider ? t('social.failed', { provider }) : t('errors.socialFailed')
  return ''
})
</script>

<template>
  <div v-if="providers.length" class="social-login">
    <p v-if="notice" class="error social-login__notice" role="alert">{{ notice }}</p>
    <p class="social-login__or"><span>{{ $t('social.or') }}</span></p>
    <template v-for="p in providers" :key="p">
      <button v-if="p === 'bluesky' && !askHandle" type="button" class="social-login__btn social-login__btn--bluesky" @click="openBluesky">
        <span class="social-login__dot" aria-hidden="true" />{{ $t('social.withProvider', { provider: SOCIAL_LABEL[p] }) }}
      </button>
      <div v-else-if="p === 'bluesky'" class="social-login__handle">
        <label for="bsky-handle" class="label">{{ $t('social.blueskyHandle') }}</label>
        <div class="social-login__handle-row">
          <input
            id="bsky-handle" ref="handleInput" v-model="handle" class="input" autocapitalize="none" autocomplete="username" spellcheck="false"
            :placeholder="$t('social.blueskyPlaceholder')" @keydown.enter.prevent="goBluesky"
          >
          <button type="button" class="btn btn--primary" :disabled="!handle.trim()" @click="goBluesky">{{ $t('social.go') }}</button>
        </div>
      </div>
      <a v-else :href="href(p)" class="social-login__btn" :class="`social-login__btn--${p}`">
        <span class="social-login__dot" aria-hidden="true" />{{ $t('social.withProvider', { provider: SOCIAL_LABEL[p] }) }}
      </a>
    </template>
  </div>
</template>

<style lang="scss" scoped>
// Molecola: pulsanti per entrare con un account esterno, ognuno con il colore del suo servizio
.social-login {
  @include stack($space-2);

  &__notice { margin: 0; }

  // "oppure" tra due linee
  &__or {
    display: flex;
    align-items: center;
    gap: $space-3;
    margin: $space-2 0;
    color: var(--muted);
    font-size: 13px;
    font-weight: 700;

    &::before, &::after { content: ''; flex: 1; height: 1px; background: var(--line); }
  }

  &__btn {
    --brand: var(--ink);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: $space-2;
    width: 100%;
    padding: 12px 14px;
    border: 2px solid var(--line);
    border-radius: $radius-pill;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-weight: 800;
    text-decoration: none;
    cursor: pointer;
    transition: border-color .15s;

    &:hover, &:focus-visible { border-color: var(--brand); }

    &--discord { --brand: #5865f2; }
    &--bluesky { --brand: #1185fe; }
    &--telegram { --brand: #229ed9; }
  }

  &__dot { width: 12px; height: 12px; border-radius: 50%; background: var(--brand); }

  &__handle { @include stack($space-1); }

  &__handle-row {
    display: flex;
    gap: $space-2;

    .input { flex: 1; min-width: 0; background: var(--surface); }
  }
}
</style>
