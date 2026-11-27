<script setup lang="ts">
import type { AdminChallengeDetail, AdminChallengeList, ChallengeFields } from '#shared/models'

definePageMeta({ middleware: 'admin' })

// Modifica di una sfida: testi, traduzioni ed emoji sempre; la data finché non è iniziata;
// per chi è aperta finché nessuno partecipa. L'indirizzo pubblico resta lo stesso
const route = useRoute()
const id = computed(() => Number(route.params.id))
const { data: detail, error: loadError } = await useFetch<AdminChallengeDetail>(() => `/api/admin/challenges/${id.value}`)
const { data: list } = await useFetch<AdminChallengeList>('/api/admin/challenges', { default: () => ({ items: [], hasThemes: false }) })
const { t } = useI18n()
useHead({ title: () => `${detail.value?.fields.title ?? t('admin.challenges.one')} · ${t('admin.title')}` })

const dirty = ref(false)
useLeaveGuard(dirty)
const saving = ref(false)
const error = ref('')
const notice = useState<string>('admin-challenge-notice', () => '')

async function save(fields: ChallengeFields) {
  error.value = ''
  saving.value = true
  try {
    await $fetch(`/api/admin/challenges/${id.value}`, { method: 'PATCH', body: fields })
    notice.value = t('admin.challenges.updated', { title: fields.title })
    dirty.value = false
    await navigateTo('/admin/challenges')
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    saving.value = false
  }
}

// Eliminare: solo senza partecipanti, con una seconda conferma
const confirmDelete = ref(false)
async function remove() {
  error.value = ''
  try {
    await $fetch(`/api/admin/challenges/${id.value}`, { method: 'DELETE' })
    notice.value = t('admin.challenges.deleted', { title: detail.value!.fields.title })
    dirty.value = false
    await navigateTo('/admin/challenges')
  }
  catch (e) {
    error.value = errorMessage(e)
  }
}
</script>

<template>
  <section class="admin-page challenge-edit">
    <nav :aria-label="$t('admin.challenges.breadcrumb')">
      <NuxtLink to="/admin/challenges" class="admin-page__back">← {{ $t('admin.nav.challenges') }}</NuxtLink>
    </nav>
    <p v-if="loadError" class="error" role="alert">{{ $t('admin.challenges.notFound') }}</p>
    <template v-else-if="detail">
      <header class="admin-page__header challenge-edit__header">
        <h1 class="admin-page__title"><span aria-hidden="true">{{ detail.fields.emoji }}</span> {{ detail.fields.title }}</h1>
        <span class="challenge-edit__status" :class="`challenge-edit__status--${detail.status}`">{{ $t(`admin.challenges.status.${detail.status}`) }}</span>
      </header>
      <p class="challenge-edit__meta">
        {{ $t('admin.challenges.entries', { n: detail.entries }, detail.entries) }}
        <template v-if="detail.automatic"> · 🤖 {{ $t('admin.challenges.automaticNote') }}</template>
        · <NuxtLink :to="`/challenges/${detail.slug}`" class="challenge-edit__public">{{ $t('admin.challenges.publicPage') }}</NuxtLink>
      </p>
      <ChallengeForm
        :initial="detail.fields" :others="list.items" :self-id="detail.id" :lock-date="detail.status !== 'upcoming'" :lock-audience="detail.entries > 0"
        :saving="saving" :error="error" :submit-label="$t('admin.challenges.saveChanges')"
        @save="save" @dirty="dirty = $event" @cancel="navigateTo('/admin/challenges')"
      />
      <section v-if="!detail.entries" class="challenge-edit__danger" aria-labelledby="ce-danger">
        <h2 id="ce-danger" class="challenge-edit__danger-title">{{ $t('admin.challenges.deleteTitle') }}</h2>
        <p>{{ $t('admin.challenges.deleteHelp') }}</p>
        <div class="challenge-edit__danger-actions">
          <template v-if="confirmDelete">
            <button type="button" class="btn btn--danger" @click="remove">{{ $t('admin.challenges.deleteYes') }}</button>
            <button type="button" class="btn btn--ghost" @click="confirmDelete = false">{{ $t('admin.settings.cancel') }}</button>
          </template>
          <button v-else type="button" class="btn btn--ghost challenge-edit__delete" @click="confirmDelete = true">{{ $t('admin.challenges.deleteDots') }}</button>
        </div>
      </section>
    </template>
  </section>
</template>

<style lang="scss" scoped>
// Pagina admin: modifica di una sfida
.challenge-edit {
  &__header { flex-wrap: wrap; justify-content: flex-start; gap: $space-3; }

  &__status {
    padding: 3px 12px;
    border-radius: $radius-pill;
    font-size: 13px;
    font-weight: 800;
    background: color-mix(in srgb, var(--line) 60%, var(--surface));

    &--active { background: color-mix(in srgb, var(--mint) 22%, var(--surface)); }

    &--upcoming { background: color-mix(in srgb, var(--sun) 35%, var(--surface)); }
  }

  &__meta { margin: 0; color: var(--muted); font-size: 14px; font-weight: 700; }

  &__public { color: var(--link); }

  &__danger {
    @include stack($space-2);
    max-width: 620px;
    padding: 16px 18px;
    border-radius: $radius-lg;
    border: 2px dashed color-mix(in srgb, var(--coral) 45%, var(--line));

    p { margin: 0; color: var(--muted); font-size: 14px; }
  }

  &__danger-title { margin: 0; font-size: 17px; }

  &__danger-actions { display: flex; flex-wrap: wrap; gap: $space-2; }

  &__delete { color: var(--link); }
}
</style>
