<script setup lang="ts">
// Ritorno dalla conferma di Telegram: i dati firmati arrivano nell'ancora dell'indirizzo (#tgAuthResult=...),
// che il server non vede. La pagina li manda al server, che controlla la firma, e poi va dove deve
const { t } = useI18n()
useHead({ title: () => t('social.telegramWait') })
const route = useRoute()
const { fetch: refreshSession } = useUserSession()
const error = ref('')

onMounted(async () => {
  const raw = new URLSearchParams(location.hash.slice(1)).get('tgAuthResult')
  // L'ancora non deve restare nella cronologia
  history.replaceState(history.state, '', location.pathname)
  if (!raw) return navigateTo('/login?social=failed&provider=telegram', { replace: true })
  try {
    const data = JSON.parse(atob(raw.replace(/-/g, '+').replace(/_/g, '/')))
    const res = await $fetch<{ to: string }>('/api/auth/telegram', { method: 'POST', body: { state: route.query.state, data } })
    await refreshSession()
    await navigateTo(safeRedirect(res.to), { replace: true })
  }
  catch (e) {
    error.value = errorMessage(e)
  }
})
</script>

<template>
  <section class="telegram-return">
    <p v-if="!error" class="telegram-return__wait" role="status">{{ $t('social.telegramWait') }}</p>
    <template v-else>
      <p class="error" role="alert">{{ error }}</p>
      <NuxtLink to="/login" class="btn btn--primary">{{ $t('social.backToLogin') }}</NuxtLink>
    </template>
  </section>
</template>

<style lang="scss" scoped>
// Pagina: attesa durante l'accesso con Telegram
.telegram-return {
  @include stack($space-4);
  align-items: center;
  padding: 48px 16px;
  text-align: center;

  &__wait { margin: 0; color: var(--muted); font-weight: 800; }
}
</style>
