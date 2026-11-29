<script setup lang="ts">
import { HAS_CONVENTIONS } from '#shared/models'
definePageMeta({ middleware: 'admin' })

// Cornice comune di tutte le pagine admin: menu con i numeri di ciò che aspetta.
// Le pagine figlie lo aggiornano con refreshNuxtData('admin-todo') dopo un'azione
const { data: todo, refresh, error } = await useFetch<{ photos: number, shelters: number, reports: number }>('/api/admin/todo', { key: 'admin-todo' })
const route = useRoute()
watch(() => route.path, () => refresh())
const { features } = useAppConfig()
const { t } = useI18n()

const items = computed(() => [
  { to: '/admin', label: t('admin.nav.overview'), emoji: '📊', exact: true },
  { to: '/admin/photos', label: t('admin.nav.photos'), emoji: '📸', badge: todo.value?.photos },
  { to: '/admin/reports', label: t('admin.nav.reports'), emoji: '⚑', badge: todo.value?.reports },
  { to: '/admin/users', label: t('admin.nav.users'), emoji: '👥' },
  ...(features.shelters ? [{ to: '/admin/shelters', label: t('admin.nav.shelters'), emoji: '🏠', badge: todo.value?.shelters }] : []),
  { to: '/admin/challenges', label: t('admin.nav.challenges'), emoji: '🏁' },
  { to: '/admin/categories', label: t('admin.nav.categories'), emoji: '🏷️' },
  ...(HAS_CONVENTIONS ? [{ to: '/admin/conventions', label: t('admin.nav.conventions'), emoji: '📍' }] : []),
  { to: '/admin/ads', label: t('admin.nav.ads'), emoji: '📣' },
  { to: '/admin/settings', label: t('admin.nav.settings'), emoji: '⚙️' },
  { to: '/admin/log', label: t('admin.nav.log'), emoji: '📜' },
])
// Senza verifica in due passaggi le API admin rispondono 403: si spiega dove attivarla
const needsTotp = computed(() => (error.value?.data as { statusMessage?: string } | undefined)?.statusMessage === 'errors.totpRequired')
const isActive = (to: string, exact?: boolean) => (exact ? route.path === to : route.path.startsWith(to))
</script>

<template>
  <div v-if="needsTotp" class="admin-shell__totp" role="alert">
    <h1 class="admin-shell__totp-title">🔐 {{ $t('admin.totp.title') }}</h1>
    <p>{{ $t('admin.totp.text') }}</p>
    <NuxtLink to="/account#two-factor" class="btn btn--primary">{{ $t('admin.totp.action') }}</NuxtLink>
  </div>
  <div v-else class="admin-shell">
    <nav class="admin-shell__menu" :aria-label="$t('admin.nav.label')">
      <NuxtLink
        v-for="i in items" :key="i.to" :to="i.to" class="admin-shell__link" :class="{ 'is-active': isActive(i.to, i.exact) }"
        :aria-current="isActive(i.to, i.exact) ? 'page' : undefined"
      >
        <span aria-hidden="true">{{ i.emoji }}</span>{{ i.label }}
        <b v-if="i.badge" class="admin-shell__badge" :aria-label="$t('admin.nav.waiting', { n: i.badge })">{{ i.badge > 99 ? '99+' : i.badge }}</b>
      </NuxtLink>
    </nav>
    <div class="admin-shell__content">
      <NuxtPage />
    </div>
  </div>
</template>

<style lang="scss" scoped>
// Pagina: contenitore del pannello admin con il menu delle sezioni
.admin-shell {
  @include stack($space-6);
  padding-bottom: 12px;
  min-width: 0;

  @include mq(md) { flex-direction: row; align-items: flex-start; gap: 24px; }

  // Telefono: una riga che scorre; computer: colonna fissa a sinistra
  &__menu {
    display: flex;
    gap: $space-2;
    @include scroll-row;
    margin-inline: -16px;
    padding-inline: 16px;

    @include mq(md) { position: sticky; top: 12px; flex-direction: column; width: 190px; flex-shrink: 0; margin: 0; padding: 0; overflow: visible; }
  }

  &__link {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 7px;
    @include pill(8px, 14px);
    background: var(--surface);
    @include plain-link(var(--ink));
    font-weight: 800;
    font-size: 14px;
    box-shadow: $shadow-flat;

    @include mq(md) { border-radius: 16px; padding: 10px 14px; }

    &.is-active { background: var(--ink); color: var(--bg); box-shadow: none; }
  }

  &__badge {
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    border-radius: $radius-pill;
    display: grid;
    place-items: center;
    background: var(--action);
    color: #fff;
    font-size: 11px;
    font-variant-numeric: tabular-nums;

    @include mq(md) { margin-left: auto; }
  }

  &__content { min-width: 0; flex: 1; }

  &__totp {
    @include stack($space-4);
    align-items: flex-start;
    max-width: 560px;
    padding: 24px;
    border-radius: 20px;
    background: var(--surface);
    box-shadow: $shadow-flat;

    p { margin: 0; line-height: 1.5; }
  }

  &__totp-title { margin: 0; font-size: 22px; }
}
</style>
