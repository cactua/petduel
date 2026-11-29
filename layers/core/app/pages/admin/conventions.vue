<script setup lang="ts">
import { conventionFieldsSchema, type AdminChallengeList, type AdminConvention } from '#shared/models'

definePageMeta({ middleware: 'admin' })
const { t } = useI18n()
useHead({ title: () => `${t('admin.nav.conventions')} · ${t('admin.title')}` })

// Convention (siti con site.conventions): nome, date, città, sito e una sfida a tema facoltativa.
// Modulo in pagina, niente finestre: "Modifica" lo riempie con quella scelta e ci porta il fuoco
const { data: list, refresh } = await useFetch<AdminConvention[]>('/api/admin/conventions', { default: () => [] })
const { data: challenges } = await useFetch<AdminChallengeList>('/api/admin/challenges', { default: () => ({ items: [], hasThemes: false }) })

const empty = () => ({ name: '', slug: '', city: '', startsOn: '', endsOn: '', url: '', challengeId: null as number | null })
const form = reactive(empty())
const editing = ref<number | null>(null)
const slugTouched = ref(false)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const confirmDelete = ref<number | null>(null)
const formEl = ref<HTMLFormElement>()

const slugify = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
// Per una convention nuova l'indirizzo segue il nome (con l'anno) finché non lo si cambia a mano
watch(() => [form.name, form.startsOn], () => {
  if (editing.value || slugTouched.value) return
  form.slug = slugify(`${form.name} ${form.startsOn.slice(0, 4)}`)
})
// Chi sceglie l'inizio di solito ha anche la fine poco dopo
watch(() => form.startsOn, (v) => {
  if (v && (!form.endsOn || form.endsOn < v)) form.endsOn = v
})

function edit(c: AdminConvention) {
  editing.value = c.id
  slugTouched.value = true
  error.value = ''
  notice.value = ''
  Object.assign(form, { name: c.name, slug: c.slug, city: c.city, startsOn: c.startsOn, endsOn: c.endsOn, url: c.url, challengeId: c.challengeId })
  nextTick(() => {
    formEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    formEl.value?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
  })
}
function reset() {
  editing.value = null
  slugTouched.value = false
  Object.assign(form, empty())
}

async function save() {
  error.value = ''
  notice.value = ''
  const check = conventionFieldsSchema.safeParse(form)
  if (!check.success) {
    error.value = tr(check.error.issues[0]?.message ?? 'validation.check')
    return
  }
  busy.value = true
  try {
    if (editing.value) await $fetch(`/api/admin/conventions/${editing.value}`, { method: 'PATCH', body: check.data })
    else await $fetch('/api/admin/conventions', { method: 'POST', body: check.data })
    notice.value = editing.value ? t('admin.conventions.updated') : t('admin.conventions.added')
    reset()
    await refresh()
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    busy.value = false
  }
}

async function remove(c: AdminConvention) {
  if (confirmDelete.value !== c.id) {
    confirmDelete.value = c.id
    return
  }
  notice.value = ''
  try {
    await $fetch(`/api/admin/conventions/${c.id}`, { method: 'DELETE' })
    if (editing.value === c.id) reset()
    confirmDelete.value = null
    notice.value = t('admin.conventions.deleted')
    await refresh()
  }
  catch (e) {
    notice.value = errorMessage(e)
  }
}

const today = new Date().toISOString().slice(0, 10)
const challengeTitle = (id: number | null) => challenges.value.items.find(c => c.id === id)?.title ?? ''
</script>

<template>
  <section class="admin-page cons-admin">
    <header>
      <h1 class="admin-page__title">{{ $t('admin.nav.conventions') }}</h1>
      <p class="cons-admin__lead">{{ $t('admin.conventions.lead') }}</p>
    </header>

    <form ref="formEl" class="cons-admin__form" novalidate @submit.prevent="save">
      <h2 class="cons-admin__form-title">{{ editing ? $t('admin.conventions.edit') : $t('admin.conventions.new') }}</h2>
      <label class="field">
        <span class="label">{{ $t('admin.conventions.f.name') }}</span>
        <input v-model="form.name" class="input" maxlength="80" required placeholder="Furizon">
      </label>
      <div class="cons-admin__row">
        <label class="field">
          <span class="label">{{ $t('admin.conventions.f.startsOn') }}</span>
          <input v-model="form.startsOn" type="date" class="input" required>
        </label>
        <label class="field">
          <span class="label">{{ $t('admin.conventions.f.endsOn') }}</span>
          <input v-model="form.endsOn" type="date" class="input" :min="form.startsOn || undefined" required>
        </label>
      </div>
      <label class="field">
        <span class="label">{{ $t('admin.conventions.f.city') }}</span>
        <input v-model="form.city" class="input" maxlength="80">
      </label>
      <label class="field">
        <span class="label">{{ $t('admin.conventions.f.url') }}</span>
        <input v-model="form.url" type="url" class="input" maxlength="300" placeholder="https://">
      </label>
      <label class="field">
        <span class="label">{{ $t('admin.conventions.f.challenge') }}</span>
        <select v-model="form.challengeId" class="input">
          <option :value="null">{{ $t('admin.conventions.noChallenge') }}</option>
          <option v-for="c in challenges.items" :key="c.id" :value="c.id">{{ c.title }}</option>
        </select>
        <small class="hint">{{ $t('admin.conventions.challengeHint') }}</small>
      </label>
      <label class="field">
        <span class="label">{{ $t('admin.conventions.f.slug') }}</span>
        <input v-model="form.slug" class="input" maxlength="60" required @input="slugTouched = true">
        <small class="hint">/conventions#{{ form.slug || '…' }}</small>
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="cons-admin__buttons">
        <button type="submit" class="btn btn--primary" :disabled="busy">{{ editing ? $t('common.save') : $t('admin.conventions.add') }}</button>
        <button v-if="editing" type="button" class="btn btn--ghost" @click="reset">{{ $t('common.cancel') }}</button>
      </div>
    </form>

    <p v-if="notice" class="cons-admin__notice" role="status">{{ notice }}</p>

    <ul v-if="list.length" class="cons-admin__list">
      <li v-for="c in list" :key="c.id" class="cons-admin__item" :class="{ 'is-past': c.endsOn < today }">
        <div class="cons-admin__info">
          <b>{{ c.name }}</b>
          <span>{{ c.startsOn }} → {{ c.endsOn }}<template v-if="c.city"> · {{ c.city }}</template></span>
          <span>{{ $t('conventions.going', { n: c.attendees }, c.attendees) }}<template v-if="c.challengeId"> · 🏆 {{ challengeTitle(c.challengeId) }}</template></span>
        </div>
        <div class="cons-admin__item-actions">
          <button type="button" class="btn btn--ghost" @click="edit(c)">{{ $t('admin.conventions.editBtn') }}</button>
          <button type="button" class="btn btn--ghost cons-admin__delete" @click="remove(c)">
            {{ confirmDelete === c.id ? $t('admin.conventions.confirmDelete') : $t('admin.conventions.delete') }}
          </button>
        </div>
      </li>
    </ul>
    <p v-else class="cons-admin__lead">{{ $t('admin.conventions.empty') }}</p>
  </section>
</template>

<style lang="scss" scoped>
.cons-admin {
  @include stack($space-4);

  &__lead { margin: $space-1 0 0; color: var(--muted); }

  &__form { @include card(18px, 20px); @include stack($space-3); max-width: 560px; scroll-margin-top: 80px; }
  &__form-title { font-size: 18px; margin: 0; }
  &__row { display: grid; grid-template-columns: 1fr 1fr; gap: $space-3; }
  &__buttons { display: flex; gap: $space-2; }

  &__notice { margin: 0; font-weight: 800; }

  &__list { @include stack($space-2); margin: 0; padding: 0; list-style: none; }

  &__item {
    @include card(12px 16px, 16px);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: $space-2;

    &.is-past { opacity: .6; }
  }

  &__info { display: flex; flex-direction: column; gap: 2px; font-size: 14px; span { color: var(--muted); } }
  &__item-actions { display: flex; gap: $space-2; }
  &__delete { color: var(--danger, var(--coral-deep)); }
}
</style>
