<script setup lang="ts">
import site from '#site'
import { ANON_VOTE_WEIGHT } from '#shared/models'

/**
 * Organismo: benvenuto al primo accesso, una volta sola per dispositivo. Spiega il sito in tre punti.
 * Aspetta la richiesta dei cookie (che va decisa prima) e non compare a chi ha già un account,
 * né sulle pagine legali, d'accesso e di amministrazione. Esc, il pulsante o un tocco fuori lo chiudono
 */
const SEEN_KEY = 'welcome-seen'
const QUIET_PATHS = ['/rules', '/privacy', '/cookie', '/terms', '/accessibility', '/advertise', '/login', '/signup', '/forgot-password', '/reset-password', '/verify-email']

const { loggedIn } = useUserSession()
const { show: consentOpen } = useConsent()
const { signupsClosed } = useSiteLimits()
const route = useRoute()
const dialog = ref<HTMLDialogElement>()
const seen = ref(true)
const weightTimes = Math.round(1 / ANON_VOTE_WEIGHT)

onMounted(() => {
  try { seen.value = localStorage.getItem(SEEN_KEY) === '1' }
  catch { seen.value = false }
})

const quiet = computed(() => QUIET_PATHS.includes(route.path) || route.path.startsWith('/admin'))
const show = computed(() => !seen.value && !loggedIn.value && !consentOpen.value && !quiet.value)

watch(show, (open) => {
  if (open && !dialog.value?.open) nextTick(() => dialog.value?.showModal())
}, { flush: 'post' })

// Qualunque modo di chiuderlo (pulsante, Esc, tocco fuori) vale come "visto"
function onClose() {
  seen.value = true
  try { localStorage.setItem(SEEN_KEY, '1') }
  catch { /* senza storage ricompare alla prossima visita */ }
}

function start() {
  dialog.value?.close()
  if (route.path !== '/') navigateTo('/')
}
</script>

<template>
  <dialog
    v-if="!seen" ref="dialog" class="welcome" aria-labelledby="welcome-title"
    @close="onClose" @click.self="dialog?.close()"
  >
    <div class="welcome__inner">
      <span class="welcome__logo" aria-hidden="true"><SiteIcon /></span>
      <h2 id="welcome-title" class="welcome__title">{{ $t('welcome.title', { site: site.name }) }}</h2>
      <p class="welcome__lead">{{ $t('welcome.lead') }}</p>
      <ol class="welcome__steps">
        <li class="welcome__step">
          <span class="welcome__icon welcome__icon--heart" aria-hidden="true"><AppIcon name="heart" /></span>
          <span><b class="welcome__step-title">{{ $t('welcome.voteTitle') }}</b>{{ $t('welcome.voteText') }}</span>
        </li>
        <li class="welcome__step">
          <span class="welcome__icon" aria-hidden="true"><AppIcon name="camera" /></span>
          <span><b class="welcome__step-title">{{ $t('duel.uploadYours') }}</b>{{ $t('welcome.uploadText') }}</span>
        </li>
        <li class="welcome__step">
          <span class="welcome__icon" aria-hidden="true"><AppIcon name="podium" /></span>
          <span><b class="welcome__step-title">{{ $t('welcome.challengeTitle') }}</b>{{ $t('welcome.challengeText') }}</span>
        </li>
      </ol>
      <p class="welcome__note">{{ $t('welcome.note', { n: weightTimes }) }}</p>
      <button type="button" class="btn btn--primary welcome__start" autofocus @click="start">{{ $t('welcome.start') }}</button>
      <NuxtLink v-if="!signupsClosed" to="/signup" class="welcome__signup" @click="dialog?.close()">{{ $t('welcome.signUp') }}</NuxtLink>
    </div>
  </dialog>
</template>

<style lang="scss" scoped>
// Telefono: foglio dal basso; computer: finestra al centro
.welcome {
  margin: auto auto 0;
  width: 100%;
  max-width: 100%;
  max-height: 100dvh;
  padding: 0;
  border: 0;
  border-radius: $radius-xl $radius-xl 0 0;
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 -10px 30px var(--shadow);

  &::backdrop { background: rgba(20, 14, 10, .55); }

  @include mq(md) {
    margin: auto;
    width: min(480px, calc(100vw - 32px));
    border-radius: $radius-xl;
    box-shadow: 0 30px 60px -20px rgba(0, 0, 0, .5);
  }

  &__inner {
    @include stack($space-4);
    padding: 22px 20px max(18px, env(safe-area-inset-bottom));

    @include mq(md) { padding: 28px 28px 20px; }
  }

  &__logo {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    background: var(--coral-soft);
    color: var(--coral-deep);

    :deep(.icon) { width: 28px; height: 28px; }
  }

  &__title { margin: 0; font-size: 26px; line-height: 1.1; }

  &__lead { margin: -4px 0 0; color: var(--muted); font-size: 16px; }

  &__steps { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: $space-4; }

  &__step {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    gap: $space-4;
    align-items: start;
    font-size: 14px;
    color: var(--muted);
    line-height: 1.4;
  }

  &__step-title { display: block; color: var(--ink); font-size: 16px; line-height: 1.3; }

  &__icon {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--bg);
    color: var(--coral-deep);
    box-shadow: inset 0 0 0 1px var(--line);

    .icon { width: 20px; height: 20px; }

    &--heart { color: var(--heart); }
  }

  &__note { margin: 2px 0 0; padding: 10px 12px; border-radius: $radius-sm; background: var(--bg); font-size: 14px; }

  &__start { width: 100%; justify-content: center; min-height: 48px; font-size: 16px; }

  &__signup {
    align-self: center;
    padding: 8px 12px;
    color: var(--link);
    font-weight: 800;
    font-size: 14px;
    text-decoration: none;

    &:hover, &:focus-visible { text-decoration: underline; }
  }
}
</style>
