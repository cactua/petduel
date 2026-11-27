<script setup lang="ts">
import { SOCIAL_LABEL, type MyIdentities, type SocialProvider } from '#shared/models'

/**
 * Organismo: account esterni collegati (Discord, Bluesky, Telegram) nella pagina /account.
 * Collega porta al servizio e torna qui; Scollega chiede un secondo tocco. L'ultimo modo per entrare non si toglie
 */
const route = useRoute()
const { t } = useI18n()
const { data, refresh } = await useFetch<MyIdentities>('/api/me/identities', { key: 'my-identities' })

const rows = computed(() => (data.value?.available ?? []).map(p => ({ provider: p, linked: data.value?.linked.find(l => l.provider === p) })))
// Di ritorno dal servizio (?social=linked|taken)
const notice = computed(() => (route.query.social === 'linked' ? t('social.linkedOk') : ''))
const taken = computed(() => (route.query.social === 'taken' ? SOCIAL_LABEL[route.query.provider as SocialProvider] ?? '' : ''))

const confirming = ref<SocialProvider | null>(null)
const busy = ref(false)
const error = ref('')
async function unlink(p: SocialProvider) {
  if (confirming.value !== p) {
    confirming.value = p
    return
  }
  busy.value = true
  error.value = ''
  try {
    await $fetch(`/api/me/identities/${p}`, { method: 'DELETE' })
    confirming.value = null
    await refresh()
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    busy.value = false
  }
}
const linkHref = (p: SocialProvider) => (p === 'bluesky' ? null : `/auth/${p}?redirect=/account`)

// Bluesky chiede prima l'handle
const handle = ref('')
const askHandle = ref(false)
function goBluesky() {
  const h = handle.value.trim().replace(/^@/, '')
  if (h) location.assign(`/auth/bluesky?${new URLSearchParams({ handle: h, redirect: '/account' })}`)
}
</script>

<template>
  <div v-if="rows.length" class="linked-accounts">
    <p class="linked-accounts__text">{{ $t('social.accountText') }}</p>
    <p v-if="notice" class="linked-accounts__ok" role="status">{{ notice }}</p>
    <p v-if="taken" class="error" role="alert">{{ $t('social.taken', { provider: taken }) }}</p>
    <ul class="linked-accounts__list">
      <li v-for="r in rows" :key="r.provider" class="linked-accounts__row">
        <span class="linked-accounts__dot" :class="`linked-accounts__dot--${r.provider}`" aria-hidden="true" />
        <span class="linked-accounts__name">
          <b>{{ SOCIAL_LABEL[r.provider] }}</b>
          <small v-if="r.linked">{{ r.linked.handle ? `@${r.linked.handle}` : '✓' }}</small>
        </span>
        <button
          v-if="r.linked" type="button" class="btn btn--ghost btn--sm" :class="{ 'linked-accounts__danger': confirming === r.provider }"
          :disabled="busy" @click="unlink(r.provider)"
        >
          {{ confirming === r.provider ? $t('social.unlinkConfirm') : $t('social.unlink') }}
        </button>
        <a v-else-if="linkHref(r.provider)" :href="linkHref(r.provider)!" class="btn btn--ghost btn--sm">{{ $t('social.link') }}</a>
        <button v-else-if="!askHandle" type="button" class="btn btn--ghost btn--sm" @click="askHandle = true">{{ $t('social.link') }}</button>
        <span v-else class="linked-accounts__handle">
          <label for="link-bsky" class="u-visually-hidden">{{ $t('social.blueskyHandle') }}</label>
          <input id="link-bsky" v-model="handle" class="input" autocapitalize="none" spellcheck="false" :placeholder="$t('social.blueskyPlaceholder')" @keydown.enter.prevent="goBluesky">
          <button type="button" class="btn btn--primary btn--sm" :disabled="!handle.trim()" @click="goBluesky">{{ $t('social.go') }}</button>
        </span>
      </li>
    </ul>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style lang="scss" scoped>
// Organismo: account esterni collegati, una riga per servizio
.linked-accounts {
  @include stack($space-3);

  &__text { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.5; }

  &__ok { margin: 0; color: var(--mint); font-weight: 800; }

  &__list { margin: 0; padding: 0; list-style: none; }

  &__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: $space-2 $space-3;
    padding: 10px 0;

    & + & { border-top: 1px solid var(--line); }
  }

  &__dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;

    &--discord { background: #5865f2; }
    &--bluesky { background: #1185fe; }
    &--telegram { background: #229ed9; }
  }

  &__name {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;

    small { color: var(--muted); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  }

  &__danger { border-color: var(--coral-deep); color: var(--coral-deep); }

  &__handle {
    display: flex;
    gap: $space-2;
    flex-basis: 100%;

    .input { flex: 1; min-width: 0; }
  }
}
</style>
