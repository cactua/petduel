<script setup lang="ts">
import type { Species } from '#shared/models'
import { DAILY_GOAL } from '#shared/streak'

const species = ref<Species>()
const { current, votes, day, toast, hint, failed, result, celebrate, ad, dismissAd, load, reset, vote, skip } = useDuelQueue(() => ({
  duelUrl: '/api/duel',
  voteUrl: '/api/vote',
  query: { species: species.value },
}))

// Nella testata: totale, giorni di fila (da 2 in su, uno solo non è una serie) e la barretta dell'obiettivo di oggi
const goalPercent = computed(() => Math.min(100, Math.round((day.value.today / DAILY_GOAL) * 100)))
const { t } = useI18n()
const countLabel = computed(() => [
  t('duel.votedTimes', { n: votes.value }),
  t('duel.dayStatus', { today: Math.min(day.value.today, DAILY_GOAL), goal: DAILY_GOAL }),
  ...(day.value.streak ? [t('duel.streakDays', { n: day.value.streak }, day.value.streak)] : []),
].join(' · '))

// Convention vicina (siti con site.conventions): finché non la si chiude prende il posto della striscia
// della sfida, così il duello non perde altro spazio (la sfida resta a un tocco in Sfide)
const cons = useConventions()

watch(species, reset)
onMounted(load)
</script>

<template>
  <section class="home u-fit-screen">
    <ClientOnly>
      <ConventionTeaser
        v-if="cons.soon.value" :convention="cons.soon.value" variant="banner" :busy="cons.busy.value === cons.soon.value.id"
        @toggle="cons.toggle(cons.soon.value!)" @dismiss="cons.dismiss(cons.soon.value!.slug)"
      />
      <ChallengeBanner v-else />
    </ClientOnly>
    <p v-if="cons.error.value" class="error" role="alert">{{ cons.error.value }}</p>
    <div class="home__head">
      <div class="home__ask">
        <SiteMascot class="home__mascot" />
        <h1 class="home__question">{{ $t('duel.question') }}</h1>
      </div>
    </div>
    <SpeciesChips v-model="species" />
    <!-- I voti dati stanno nella barra in alto, accanto alla campanella: qui ogni pixel va alle foto -->
    <ClientOnly>
      <Teleport to="#header-extra">
        <NuxtLink
          to="/voted" class="home__count" :class="{ 'is-done': goalPercent === 100 }" :title="countLabel" :aria-label="countLabel"
          :style="{ '--goal': `${goalPercent}%` }"
        >
          ♥ {{ votes }}<span v-if="day.streak > 1" class="home__streak" aria-hidden="true">🔥{{ day.streak }}</span>
        </NuxtLink>
      </Teleport>
    </ClientOnly>

    <DuelPanel :duel="current" :failed="failed" :votes="votes" :hint="hint" :toast="toast" :result="result" :celebrate="celebrate" :ad="ad" @vote="vote" @skip="skip" @retry="load" @ad-continue="dismissAd">
      <template #empty>
        <p>{{ $t('duel.allVoted') }} 🎉</p>
        <NuxtLink to="/upload">{{ $t('duel.uploadYours') }}</NuxtLink>
      </template>
    </DuelPanel>
  </section>
</template>

<style lang="scss" scoped>
// Pagina: duello della home
.home {
  flex: 1;
  @include stack($space-4);

  // Su telefono ogni pixel in altezza va alle foto: la domanda resta solo per i lettori di schermo
  &__head {
    display: flex;
    align-items: flex-end;

    @include mq-down(md) { @include visually-hidden; }

    // Su computer la domanda sta al centro, sopra le due card
    @include mq(lg) { justify-content: center; }
  }

  // La mascotte fa la domanda dentro un fumetto (se il sito non ne ha, resta il fumetto senza punta)
  &__ask { display: flex; align-items: flex-end; gap: $space-1; min-width: 0; }

  &__mascot {
    width: 54px;
    height: 49px;

    @include mq(md) { width: 72px; height: 65px; }
  }

  &__question {
    margin-bottom: 10px;
    font-size: 19px;
    font-weight: 600;
    background: var(--surface);
    padding: 7px 14px;
    border-radius: 20px 20px 20px 4px;
    box-shadow: 0 8px 18px -12px var(--shadow);

    @include mq(md) { font-size: 24px; margin-bottom: 14px; }

    @include mq(lg) { font-size: 28px; padding: 8px 20px; }

    &:first-child { border-radius: 20px; }
  }

  // Nella barra in alto (Teleport): gli stili scoped seguono l'elemento anche lì
  &__count {
    font-weight: 900;
    font-size: 13px;
    @include pill(6px, 12px);
    background: var(--heart-soft);
    color: var(--heart);
    font-variant-numeric: tabular-nums;
    // Porta a "Votati da te"
    text-decoration: none;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    position: relative;
    overflow: hidden;

    // L'obiettivo di oggi: una barretta sul fondo della pillola che si riempie voto dopo voto
    &::after {
      content: '';
      position: absolute;
      left: 0;
      bottom: 0;
      height: 3px;
      width: var(--goal, 0%);
      background: var(--heart);
      transition: width .3s ease;

      @media (prefers-reduced-motion: reduce) { transition: none; }
    }

    &.is-done::after { background: var(--sun); }
  }

  &__streak { font-weight: 800; color: var(--ink); }
}
</style>
