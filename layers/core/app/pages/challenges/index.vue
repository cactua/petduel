<script setup lang="ts">
import { HAS_CONVENTIONS, type ChallengeList } from '#shared/models'

const { t } = useI18n()
useHead({ title: () => `${t('challenges.title')}` })
const { data } = await useFetch<ChallengeList>('/api/challenges')

// In evidenza: le sfide in corso; se non ce ne sono, la prossima in arrivo (con il conto alla rovescia).
// Così la pagina non è mai solo una card piccola in un angolo
const featured = computed(() => data.value?.current.length ? data.value.current : data.value?.upcoming.slice(0, 1) ?? [])
const nextOnly = computed(() => !data.value?.current.length && featured.value.length > 0)
const upcoming = computed(() => (nextOnly.value ? data.value?.upcoming.slice(1) : data.value?.upcoming) ?? [])

// Siti con site.conventions: sotto la sfida in corso, la prossima convention con "Ci sarò" e il link alle altre
const cons = useConventions()

const STEPS = [
  { key: 'join', icon: '📸' },
  { key: 'vote', icon: '💖' },
  { key: 'win', icon: '🏆' },
] as const
</script>

<template>
  <section class="challenges-page">
    <header class="challenges-page__header">
      <h1 class="challenges-page__title">{{ $t('challenges.title') }}</h1>
      <p class="challenges-page__lead">{{ $t('challenges.lead') }}</p>
    </header>

    <div v-if="featured.length" class="challenges-page__current">
      <p v-if="nextOnly" class="challenges-page__eyebrow">{{ $t('challenges.next') }}</p>
      <ChallengeCard v-for="c in featured" :key="c.id" :challenge="c" big />
    </div>

    <section v-if="HAS_CONVENTIONS && cons.next.value" class="challenges-page__cons" aria-labelledby="next-con">
      <h2 id="next-con" class="challenges-page__eyebrow">{{ $t('conventions.next') }}</h2>
      <ConventionTeaser
        :convention="cons.next.value" variant="card" :busy="cons.busy.value === cons.next.value.id"
        @toggle="cons.toggle(cons.next.value!)"
      />
      <p v-if="cons.error.value" class="error" role="alert">{{ cons.error.value }}</p>
      <NuxtLink to="/conventions" class="challenges-page__cons-all">{{ $t('conventions.all') }} →</NuxtLink>
    </section>

    <!-- Come funziona: tre passi, per chi arriva qui la prima volta -->
    <section class="challenges-page__how" :aria-label="$t('challenges.how')">
      <ol class="challenges-page__steps">
        <li v-for="(s, i) in STEPS" :key="s.key" class="challenges-page__step">
          <span class="challenges-page__step-icon" aria-hidden="true">{{ s.icon }}</span>
          <span class="challenges-page__step-text">
            <b><span class="challenges-page__step-n">{{ i + 1 }}.</span> {{ $t(`challenges.steps.${s.key}.title`) }}</b>
            <small>{{ $t(`challenges.steps.${s.key}.text`) }}</small>
          </span>
        </li>
      </ol>
    </section>

    <template v-if="upcoming.length">
      <h2 class="challenges-page__heading">{{ $t('challenges.upcoming') }}</h2>
      <div class="challenges-page__grid">
        <ChallengeCard v-for="c in upcoming" :key="c.id" :challenge="c" />
      </div>
    </template>

    <h2 class="challenges-page__heading">🏆 {{ $t('challenges.past') }}</h2>
    <div v-if="data?.past.length" class="challenges-page__grid">
      <ChallengeCard v-for="c in data.past" :key="c.id" :challenge="c" />
    </div>
    <p v-else class="challenges-page__empty">{{ $t('challenges.pastEmpty') }}</p>
  </section>
</template>

<style lang="scss" scoped>
// Pagina: elenco delle sfide (in evidenza, come funziona, in arrivo, albo d'oro)
.challenges-page {
  @include stack($space-6);
  padding-bottom: 12px;

  &__title { font-size: 26px; }

  &__lead { margin: $space-1 0 0; color: var(--muted); max-width: 60ch; }

  &__cons { @include stack($space-2); }

  &__cons-all { align-self: flex-start; color: var(--link, var(--ink)); font-weight: 800; font-size: 14px; }

  &__eyebrow { @include eyebrow; margin: 0 0 (-$space-2); }

  &__heading { font-size: 18px; margin-top: $space-3; }

  &__current { @include stack($space-4); }

  &__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: $space-4; }

  &__steps {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
    gap: $space-3;
    margin: 0;
    padding: 0;
    list-style: none;

    @include mq-down(sm) { gap: 0; border: 1px solid var(--line); border-radius: $radius-lg; overflow: hidden; }
  }

  &__step {
    display: flex;
    align-items: center;
    gap: $space-4;
    padding: 14px 16px;
    border-radius: $radius-lg;
    background: color-mix(in srgb, var(--surface) 70%, transparent);
    border: 1px solid var(--line);

    // Sui telefoni i tre passi sono righe di un'unica scheda, non tre scatole alte
    @include mq-down(sm) {
      padding: 10px 14px;
      gap: $space-3;
      border-radius: 0;
      border-width: 0 0 1px;

      &:first-child { border-radius: $radius-lg $radius-lg 0 0; }

      &:last-child { border-radius: 0 0 $radius-lg $radius-lg; border-bottom: 0; }
    }
  }

  &__step-icon {
    flex-shrink: 0;
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--bg);
    font-size: 22px;

    @include mq-down(sm) { width: 36px; height: 36px; font-size: 18px; }
  }

  &__step-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;

    b { font-size: 15px; }

    small { color: var(--muted); font-size: 13px; line-height: 1.4; }
  }

  &__step-n { color: var(--coral); }

  // Albo d'oro vuoto: un invito, non uno spazio nero
  &__empty {
    margin: 0;
    padding: 22px;
    border-radius: $radius-lg;
    border: 2px dashed var(--line);
    color: var(--muted);
    font-weight: 700;
    text-align: center;
  }
}
</style>
