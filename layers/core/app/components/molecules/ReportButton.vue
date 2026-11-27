<script setup lang="ts">
import { PHOTO_REPORT_REASONS, REPORT_NOTE_MIN_ANONYMOUS, USER_REPORT_REASONS, emailSchema, type ReportInput, type ReportReason } from '#shared/models'

/**
 * Molecola: "Segnala" un'immagine pubblicata (photoId) o un profilo (username) ai moderatori.
 * Apre un foglio con il motivo e una nota facoltativa. Si può segnalare anche senza account (DSA, art. 16):
 * in quel caso servono un'email per la risposta, una spiegazione e la dichiarazione di buona fede
 */
// icon: solo la bandierina tonda, da appoggiare su una foto (il testo resta per i lettori di schermo)
const props = defineProps<{ photoId?: number, username?: string, preset?: ReportReason, label?: string, icon?: boolean }>()

const { loggedIn } = useUserSession()
const { locale } = useI18n()
const email = ref('')
const goodFaith = ref(false)
const dialog = ref<HTMLDialogElement>()
const reasons = computed<readonly ReportReason[]>(() => (props.photoId ? PHOTO_REPORT_REASONS : USER_REPORT_REASONS))
const reason = ref<ReportReason | null>(null)
const note = ref('')
const sending = ref(false)
const sent = ref(false)
const error = ref('')
const id = useId()

function open() {
  reason.value = props.preset ?? null
  note.value = ''
  sent.value = false
  error.value = ''
  dialog.value?.showModal()
}

async function send() {
  if (!reason.value) return
  error.value = ''
  if (!loggedIn.value) {
    if (!emailSchema.safeParse(email.value).success) return (error.value = tr('validation.email'))
    if (note.value.trim().length < REPORT_NOTE_MIN_ANONYMOUS) return (error.value = tr('validation.reportNote'))
    if (!goodFaith.value) return (error.value = tr('validation.goodFaith'))
  }
  sending.value = true
  // Il motivo viene dalla lista giusta per il tipo di segnalazione (reasons), il server lo ricontrolla
  const who = loggedIn.value ? {} : { email: email.value, goodFaith: goodFaith.value, locale: locale.value }
  const body = (props.photoId
    ? { target: 'photo', id: props.photoId, reason: reason.value, note: note.value, ...who }
    : { target: 'user', username: props.username ?? '', reason: reason.value, note: note.value, ...who }) as ReportInput
  try {
    await $fetch('/api/reports', { method: 'POST', body })
    sent.value = true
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
  <span class="report-button">
    <!-- Slot "trigger": chi la usa può disegnare il proprio pulsante (per esempio una voce di menu) -->
    <slot name="trigger" :open="open">
      <button v-if="icon" type="button" class="report-button__open report-button__open--icon" :aria-label="label ?? $t('report.open')" :title="label ?? $t('report.open')" @click.stop="open">⚑</button>
      <button v-else type="button" class="report-button__open" @click.stop="open">⚑ {{ label ?? $t('report.open') }}</button>
    </slot>
    <dialog
ref="dialog" class="report-button__sheet" :aria-labelledby="`${id}-title`" @click.self="dialog?.close()"
      @pointerdown.stop @pointerup.stop>
      <form class="report-button__inner" @submit.prevent="send">
        <header class="report-button__head">
          <h2 :id="`${id}-title`" class="report-button__title">{{ photoId ? $t('report.titlePhoto') :
            $t('report.titleUser') }}</h2>
          <button
type="button" class="report-button__close" :aria-label="$t('common.close')"
            @click="dialog?.close()">✕</button>
        </header>
        <template v-if="!sent">
          <fieldset class="report-button__reasons">
            <legend class="label">{{ $t('report.why') }}</legend>
            <label v-for="r in reasons" :key="r" class="report-button__reason" :class="{ 'is-active': reason === r }">
              <input v-model="reason" type="radio" :name="`${id}-reason`" :value="r" class="report-button__radio">
              {{ $t(`report.reason.${r}`) }}
            </label>
          </fieldset>
          <div class="field">
            <label :for="`${id}-note`" class="label">{{ $t('report.note') }} <small v-if="loggedIn">({{ $t('common.optional')
                }})</small></label>
            <textarea
:id="`${id}-note`" v-model="note" maxlength="300" rows="3" class="input"
              :placeholder="$t('report.notePlaceholder')" />
          </div>
          <template v-if="!loggedIn">
            <p class="report-button__hint">{{ $t('report.anonymousLead') }}</p>
            <div class="field">
              <label :for="`${id}-email`" class="label">{{ $t('report.email') }}</label>
              <input :id="`${id}-email`" v-model="email" type="email" autocomplete="email" inputmode="email" required class="input">
            </div>
            <label class="report-button__faith">
              <input v-model="goodFaith" type="checkbox">
              <span>{{ $t('report.goodFaith') }}</span>
            </label>
          </template>
          <p class="report-button__hint">{{ $t('report.hint') }} <NuxtLink to="/rules" target="_blank">{{
            $t('rules.link') }}</NuxtLink>
          </p>
          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <button type="submit" class="btn btn--primary" :disabled="!reason || sending">{{ sending ? $t('auth.wait') :
            $t('report.send') }}</button>
        </template>
        <template v-else>
          <p class="report-button__thanks" role="status">💜 {{ loggedIn ? $t('report.thanks') : $t('report.thanksEmail') }}</p>
          <button type="button" class="btn btn--ghost" @click="dialog?.close()">{{ $t('common.close') }}</button>
        </template>
      </form>
    </dialog>
  </span>
</template>

<style lang="scss" scoped>
.report-button {
  &__open {
    border: 0;
    padding: 4px 6px;
    background: none;
    color: inherit;
    opacity: .75;
    font: inherit;
    font-size: 13px;
    font-weight: 800;
    cursor: pointer;

    // Sulla foto: tonda e scura come la "i" dei crediti, leggibile su qualunque immagine
    &--icon {
      width: 24px;
      height: 24px;
      padding: 0;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: rgba(30, 16, 10, .45);
      color: #fff;
      opacity: 1;
      font-size: 12px;
      line-height: 1;
    }

    &:hover,
    &:focus-visible {
      opacity: 1;
      text-decoration: underline;
    }
  }

  &__sheet {
    border: 0;
    padding: 0;
    background: var(--surface);
    color: var(--ink);
    // Dentro il visore delle foto erediterebbe il testo centrato
    text-align: left;
    width: min(440px, 100vw);
    max-width: 100vw;
    max-height: 100dvh;
    border-radius: 24px;
    overflow-y: auto;

    &::backdrop {
      background: rgba(20, 10, 5, .55);
    }

    @include mq-down(sm) {
      margin: auto 0 0;
      width: 100vw;
      border-radius: 24px 24px 0 0;
    }
  }

  &__inner {
    @include stack($space-5);
    padding: 16px;

    @include mq-down(sm) {
      padding-bottom: max(16px, env(safe-area-inset-bottom));
    }
  }

  &__head {
    display: flex;
    align-items: center;
    gap: $space-3;
  }

  &__title {
    font-size: 20px;
    margin-right: auto;
  }

  &__close {
    border: 0;
    background: var(--bg);
    border-radius: $radius-pill;
    width: 36px;
    height: 36px;
    cursor: pointer;
    font-size: 16px;
    color: var(--ink);
  }

  &__reasons {
    @include stack($space-2);
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }

  &__reason {
    display: flex;
    gap: $space-3;
    align-items: center;
    padding: 10px 12px;
    border: 2px solid var(--line);
    border-radius: $radius-md;
    font-weight: 700;
    cursor: pointer;

    &.is-active {
      border-color: var(--action);
      background: var(--coral-soft);
    }
  }

  &__radio {
    accent-color: var(--action);
  }

  &__hint {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.45;
    white-space: break-spaces
  }

  &__faith {
    display: flex;
    gap: $space-3;
    align-items: flex-start;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.4;

    input { margin-top: 2px; accent-color: var(--action); }
  }

  &__thanks {
    margin: 0;
    font-weight: 800;
    line-height: 1.5;
  }
}
</style>
