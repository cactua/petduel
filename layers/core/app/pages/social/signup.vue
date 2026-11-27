<script setup lang="ts">
import { SOCIAL_LABEL, socialSignupSchema, type PendingSocial } from '#shared/models'

// Iscrizione con un account esterno appena confermato (Discord, Bluesky, Telegram): si sceglie il nome utente
// e si accettano regole ed età, come nell'iscrizione con email. Niente email né password
const { t } = useI18n()
useHead({ title: () => t('social.signupTitle') })
const { fetch: refreshSession } = useUserSession()
const { data: pending } = await useFetch<PendingSocial | null>('/api/auth/social/pending')

const form = reactive({ username: pending.value?.suggested ?? '', rules: false, age: false })
const limits = useSiteLimits()
const error = ref('')
const sending = ref(false)

async function submit() {
  const check = socialSignupSchema.safeParse(form)
  if (!check.success) {
    error.value = tr(check.error.issues[0]?.message ?? 'validation.check')
    return
  }
  sending.value = true
  error.value = ''
  try {
    const res = await $fetch<{ to: string }>('/api/auth/social/complete', { method: 'POST', body: check.data })
    await refreshSession()
    await navigateTo(safeRedirect(res.to))
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    sending.value = false
  }
}
</script>

<template>
  <section class="auth-form">
    <div v-if="!pending" class="auth-form__form">
      <SiteMascot class="auth-form__mascot" />
      <h1 class="auth-form__title">{{ $t('social.signupTitle') }}</h1>
      <p class="auth-form__lead">{{ $t('social.expired') }}</p>
      <NuxtLink to="/login" class="btn btn--primary btn--lg">{{ $t('social.backToLogin') }}</NuxtLink>
    </div>
    <form v-else class="auth-form__form" novalidate @submit.prevent="submit">
      <SiteMascot class="auth-form__mascot" />
      <h1 class="auth-form__title">{{ $t('social.signupTitle') }}</h1>
      <p class="auth-form__lead">
        {{ pending.handle
          ? $t('social.signupLead', { provider: SOCIAL_LABEL[pending.provider], handle: pending.handle })
          : $t('social.signupLeadNoHandle', { provider: SOCIAL_LABEL[pending.provider] }) }}
      </p>
      <p v-if="limits.signupsClosed.value" class="auth-form__closed" role="status">{{ $t('limits.signupsClosed') }}</p>

      <label for="username" class="label auth-form__label">{{ $t('auth.username') }}</label>
      <input id="username" v-model="form.username" autocomplete="username" autocapitalize="none" required :placeholder="$t('auth.usernamePlaceholder')" class="input auth-form__input">
      <small class="auth-form__help">{{ $t('auth.usernameHelp') }}</small>

      <label class="auth-form__rules">
        <input v-model="form.rules" type="checkbox" class="auth-form__rules-check">
        <i18n-t keypath="auth.rulesAccept" tag="span" scope="global">
          <template #rules><NuxtLink to="/rules" target="_blank">{{ $t('rules.link') }}</NuxtLink></template>
        </i18n-t>
      </label>
      <label class="auth-form__rules">
        <input v-model="form.age" type="checkbox" class="auth-form__rules-check">
        <span>{{ $t('auth.ageConfirm') }}</span>
      </label>
      <p v-if="error" class="error auth-form__error" role="alert">{{ error }}</p>
      <i18n-t keypath="auth.legal" tag="p" class="auth-form__legal" scope="global">
        <template #terms><NuxtLink to="/terms" target="_blank">{{ $t('legal.terms') }}</NuxtLink></template>
        <template #privacy><NuxtLink to="/privacy" target="_blank">{{ $t('legal.privacy') }}</NuxtLink></template>
      </i18n-t>
      <button type="submit" class="btn btn--primary btn--lg auth-form__submit" :disabled="sending || limits.signupsClosed.value">
        {{ sending ? $t('auth.wait') : $t('social.signupSubmit') }}
      </button>
    </form>
  </section>
</template>

<style lang="scss" scoped>
// Pagina: iscrizione con un account esterno (stessa forma del modulo di accesso)
.auth-form {
  display: flex;
  align-items: flex-start;
  justify-content: center;

  &__form { width: 100%; max-width: 400px; @include stack($space-2); padding-block: 12px; }

  &__mascot { width: 76px; height: 69px; margin-bottom: 4px; }

  &__title { font-size: 26px; }

  &__lead { color: var(--muted); margin: 0 0 10px; }

  &__label { margin-top: $space-2; }

  &__input { padding: 12px 14px; background: var(--surface); }

  &__help { color: var(--muted); font-size: 12px; }

  &__forgot { align-self: flex-end; color: var(--coral-deep); font-size: 14px; font-weight: 700; }

  &__error { color: var(--coral); margin-top: $space-2; }

  &__closed {
    margin: $space-2 0 0;
    padding: 10px 14px;
    border-radius: $radius-md;
    background: color-mix(in srgb, var(--sun) 18%, var(--surface));
    border: 1px solid color-mix(in srgb, var(--sun-deep) 45%, var(--line));
    font-weight: 700;
    font-size: 14px;
  }

  &__legal {
    margin: 4px 0 0;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.45;

    a { color: var(--coral-deep); font-weight: 800; }
  }

  &__submit { margin-top: 12px; padding: 14px; }

  &__switch {
    text-align: center;
    color: var(--muted);

    a { color: var(--coral); font-weight: 700; }
  }

  &__rules { display: flex; gap: $space-3; align-items: flex-start; font-size: 14px; font-weight: 700; line-height: 1.4; }

  &__rules-check { margin-top: 3px; accent-color: var(--action); }
}
</style>
