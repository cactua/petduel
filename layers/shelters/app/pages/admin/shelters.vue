<script setup lang="ts">
import type { ShelterReviewItem } from '#shared/models'

definePageMeta({ middleware: 'admin' })
const { t, locale } = useI18n()
useHead({ title: () => `${t('admin.shelters.short')} · ${t('admin.title')}` })

const { data, refresh, error: loadError } = await useFetch<{ pending: ShelterReviewItem[], approved: ShelterReviewItem[] }>('/api/admin/shelters')
const reason = reactive<Record<number, string>>({})
const busy = ref<number | null>(null)
const error = ref('')
// Per rifiutare o revocare si apre prima il campo del motivo
const asking = ref<{ id: number, action: 'reject' | 'revoke' } | null>(null)

async function review(item: ShelterReviewItem, action: 'approve' | 'reject' | 'revoke') {
  if (action !== 'approve' && (asking.value?.id !== item.id || asking.value.action !== action)) {
    asking.value = { id: item.id, action }
    return
  }
  busy.value = item.id
  error.value = ''
  try {
    await $fetch(`/api/admin/shelters/${item.id}`, {
      method: 'POST',
      body: action === 'approve' ? { action } : { action, reason: reason[item.id] ?? '' },
    })
    asking.value = null
    await refresh()
    refreshNuxtData('admin-todo')
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    busy.value = null
  }
}
// Link per le donazioni e IBAN cambiati da rifugi già verificati
const paymentChanges = computed(() => data.value?.approved.filter(s => s.pendingIban !== null || s.pendingDonateUrl !== null) ?? [])
async function reviewPayment(item: ShelterReviewItem, approve: boolean) {
  busy.value = item.id
  error.value = ''
  try {
    await $fetch(`/api/admin/shelters/${item.id}`, {
      method: 'POST',
      body: approve
        ? { action: 'approvePayment', pendingIban: item.pendingIban, pendingDonateUrl: item.pendingDonateUrl }
        : { action: 'rejectPayment' },
    })
    await refresh()
    refreshNuxtData('admin-todo')
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    busy.value = null
  }
}
const when = (iso: string) => new Date(iso).toLocaleDateString(locale.value, { dateStyle: 'medium' })
</script>

<template>
  <section class="admin-page shelter-review">
    <header class="admin-page__header">
      <h1 class="admin-page__title">{{ $t('admin.shelters.title') }}</h1>
    </header>
    <p class="admin-page__lead">
      {{ $t('admin.shelters.lead') }}
    </p>
    <p v-if="error || loadError" class="error" role="alert">{{ error || $t('admin.shelters.loadError') }}</p>

    <h2 class="admin-page__heading">{{ $t('admin.shelters.pending') }}</h2>
    <p v-if="data && !data.pending.length" class="admin-page__empty">{{ $t('admin.shelters.emptyPending') }}</p>
    <div class="admin-page__list">
      <article v-for="s in data?.pending" :key="s.id" class="admin-page__item">
        <h3 class="shelter-review__name">{{ s.name }}</h3>
        <p class="shelter-review__meta">📍 {{ s.city }} · {{ $t('admin.shelters.from') }} <NuxtLink :to="`/u/${s.owner}`" class="shelter-review__link">@{{ s.owner }}</NuxtLink> · {{ when(s.createdAt) }}</p>
        <p class="shelter-review__desc">{{ s.description }}</p>
        <dl class="shelter-review__facts">
          <dt>{{ $t('admin.shelters.taxCode') }}</dt><dd><code>{{ s.taxCode }}</code></dd>
          <dt>{{ $t('admin.users.email') }}</dt><dd>{{ s.contactEmail }}</dd>
          <dt v-if="s.phone">{{ $t('admin.deal.phone') }}</dt><dd v-if="s.phone">{{ s.phone }}</dd>
          <dt v-if="s.website">{{ $t('admin.shelters.website') }}</dt><dd v-if="s.website"><a :href="s.website" target="_blank" rel="noopener noreferrer nofollow" class="shelter-review__link">{{ s.website }}</a></dd>
        </dl>
        <input
          v-if="asking?.id === s.id" v-model="reason[s.id]" maxlength="200" class="input"
          :placeholder="$t('admin.shelters.rejectPlaceholder')" :aria-label="$t('admin.shelters.rejectReason')"
        >
        <div class="admin-page__actions">
          <button type="button" class="btn btn--ok shelter-review__button" :disabled="busy === s.id" @click="review(s, 'approve')">{{ $t('admin.photos.approve') }}</button>
          <button type="button" class="btn btn--primary shelter-review__button" :disabled="busy === s.id" @click="review(s, 'reject')">{{ asking?.id === s.id ? $t('admin.shelters.confirmReject') : $t('admin.photos.reject') }}</button>
        </div>
      </article>
    </div>

    <template v-if="paymentChanges.length">
      <h2 class="admin-page__heading">{{ $t('admin.shelters.paymentTitle') }}</h2>
      <p class="admin-page__lead">
        {{ $t('admin.shelters.paymentLead') }}
      </p>
      <div class="admin-page__list">
        <article v-for="s in paymentChanges" :key="s.id" class="admin-page__item">
          <h3 class="shelter-review__name"><NuxtLink :to="`/shelters/${s.slug}`" class="shelter-review__name-link">{{ s.name }}</NuxtLink></h3>
          <p class="shelter-review__meta">@{{ s.owner }} · {{ s.contactEmail }}<template v-if="s.phone"> · {{ s.phone }}</template></p>
          <dl class="shelter-review__facts">
            <template v-if="s.pendingIban !== null">
              <dt>{{ $t('admin.shelters.ibanBefore') }}</dt><dd><code>{{ s.iban || '—' }}</code></dd>
              <dt>{{ $t('admin.shelters.ibanNew') }}</dt><dd><code>{{ s.pendingIban }}</code></dd>
            </template>
            <template v-if="s.pendingDonateUrl !== null">
              <dt>{{ $t('admin.shelters.linkBefore') }}</dt><dd>{{ s.donateUrl || '—' }}</dd>
              <dt>{{ $t('admin.shelters.linkNew') }}</dt><dd><a :href="s.pendingDonateUrl" target="_blank" rel="noopener noreferrer nofollow" class="shelter-review__link">{{ s.pendingDonateUrl }}</a></dd>
            </template>
          </dl>
          <div class="admin-page__actions">
            <button type="button" class="btn btn--ok shelter-review__button" :disabled="busy === s.id" @click="reviewPayment(s, true)">{{ $t('admin.photos.approve') }}</button>
            <button type="button" class="btn btn--primary shelter-review__button" :disabled="busy === s.id" @click="reviewPayment(s, false)">{{ $t('admin.photos.reject') }}</button>
          </div>
        </article>
      </div>
    </template>

    <h2 class="admin-page__heading">{{ $t('admin.shelters.approved') }}</h2>
    <p v-if="data && !data.approved.length" class="admin-page__empty">{{ $t('admin.shelters.emptyApproved') }}</p>
    <div class="admin-page__list">
      <article v-for="s in data?.approved" :key="s.id" class="admin-page__item">
        <h3 class="shelter-review__name"><NuxtLink :to="`/shelters/${s.slug}`" class="shelter-review__name-link">{{ s.name }}</NuxtLink></h3>
        <p class="shelter-review__meta">📍 {{ s.city }} · @{{ s.owner }} · <code>{{ s.taxCode }}</code></p>
        <input
          v-if="asking?.id === s.id" v-model="reason[s.id]" maxlength="200" class="input"
          :placeholder="$t('admin.shelters.revokeReason')" :aria-label="$t('admin.shelters.revokeReason')"
        >
        <button type="button" class="btn btn--danger shelter-review__revoke" :disabled="busy === s.id" @click="review(s, 'revoke')">
          {{ asking?.id === s.id ? $t('admin.shelters.confirmRevoke') : $t('admin.shelters.revoke') }}
        </button>
      </article>
    </div>
  </section>
</template>

<style lang="scss" scoped>
// Pagina admin: verifica dei rifugi
.shelter-review {
  &__name { font-size: 19px; }

  &__name-link { color: inherit; }

  &__meta { margin: 0; color: var(--muted); font-size: 14px; font-weight: 700; }

  &__link { color: var(--coral-deep); }

  &__desc { margin: 0; font-size: 14px; white-space: pre-line; overflow-wrap: anywhere; }

  &__facts {
    margin: 0;
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px 10px;
    font-size: 14px;

    dt { color: var(--muted); font-weight: 700; }

    dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  }

  &__button { flex: 1; }

  &__revoke { align-self: flex-start; }
}
</style>
