<script setup lang="ts">
import { CATEGORY_FORMS, categoryFieldsSchema, type AdminCategory, type CategoryForm } from '#shared/models'
import { LANGUAGES } from '../../../i18n/languages'

definePageMeta({ middleware: 'admin' })
const { t } = useI18n()
useHead({ title: () => `${t('admin.nav.categories')} · ${t('admin.title')}` })

// Categorie del sito (specie, tipi...): si aggiungono, si rinominano, si riordinano e si nascondono.
// Una categoria usata da qualcuno non si cancella: nascosta non si sceglie più, ma chi l'ha la tiene
const { data: list, refresh } = await useFetch<AdminCategory[]>('/api/admin/categories', { default: () => [] })
const categories = useCategories()

const OTHER_LANGS = LANGUAGES.filter(l => l.code !== 'it')
// Etichette ed esempi delle tre forme del nome: admin.categories.forms.<forma> e admin.categories.hints.<forma>

type Names = Record<string, Record<CategoryForm, string>>
const emptyNames = (): Names => Object.fromEntries(LANGUAGES.map(l => [l.code, { one: '', many: '', among: '' }]))

const dialog = ref<HTMLDialogElement>()
const editing = ref<AdminCategory | null>(null)
const form = reactive({ slug: '', emoji: '', hidden: false, names: emptyNames() })
// Per una categoria nuova l'indirizzo segue il plurale finché non lo si cambia a mano
const slugTouched = ref(false)
const confirmDelete = ref(false)
const busy = ref(false)
const error = ref('')
const notice = ref('')

const slugify = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

watch(() => form.names.it!.many, (many) => {
  if (!editing.value && !slugTouched.value) form.slug = slugify(many)
})

function open(c: AdminCategory | null) {
  editing.value = c
  error.value = ''
  confirmDelete.value = false
  slugTouched.value = !!c
  const names = emptyNames()
  if (c) {
    for (const l of LANGUAGES) {
      const saved = c.names[l.code]
      if (saved) names[l.code] = { ...saved }
    }
    // Le categorie di partenza hanno i nomi nei file di lingua: in italiano si mostrano per poterli correggere
    if (!c.names.it) names.it = Object.fromEntries(CATEGORY_FORMS.map(f => [f, categories.italian(c.id, f)])) as Record<CategoryForm, string>
  }
  Object.assign(form, { slug: c?.slug ?? '', emoji: c?.emoji ?? '', hidden: c?.hidden ?? false, names })
  nextTick(() => dialog.value?.showModal())
}
const close = () => dialog.value?.open && dialog.value.close()

async function done(message: string) {
  notice.value = message
  close()
  await Promise.all([refresh(), categories.refresh()])
}

async function save() {
  error.value = ''
  const check = categoryFieldsSchema.safeParse(form)
  if (!check.success) {
    error.value = tr(check.error.issues[0]?.message ?? 'validation.check')
    return
  }
  busy.value = true
  try {
    if (editing.value) await $fetch(`/api/admin/categories/${editing.value.id}`, { method: 'PATCH', body: check.data })
    else await $fetch('/api/admin/categories', { method: 'POST', body: check.data })
    await done(editing.value ? t('admin.categories.updated') : t('admin.categories.added'))
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    busy.value = false
  }
}

async function remove() {
  if (!editing.value) return
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  busy.value = true
  try {
    await $fetch(`/api/admin/categories/${editing.value.id}`, { method: 'DELETE' })
    await done(t('admin.categories.deleted'))
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    busy.value = false
  }
}

async function move(index: number, by: -1 | 1) {
  const ids = list.value.map(c => c.id)
  const [id] = ids.splice(index, 1)
  ids.splice(index + by, 0, id!)
  notice.value = ''
  try {
    await $fetch('/api/admin/categories/order', { method: 'POST', body: { ids } })
    await Promise.all([refresh(), categories.refresh()])
    // Il fuoco resta sulla freccia della stessa categoria, che si è spostata
    nextTick(() => document.getElementById(`cat-${by < 0 ? 'up' : 'down'}-${id}`)?.focus())
  }
  catch (e) {
    notice.value = errorMessage(e)
  }
}
</script>

<template>
  <section class="admin-page categories-admin">
    <header class="admin-page__header">
      <h1 class="admin-page__title">{{ $t('admin.nav.categories') }}</h1>
      <button type="button" class="btn btn--primary" @click="open(null)">＋ {{ $t('admin.categories.new') }}</button>
    </header>
    <p class="admin-page__lead">
      {{ $t('admin.categories.lead') }}
    </p>
    <p v-if="notice" class="admin-page__notice" role="status">{{ notice }}</p>

    <p v-if="!list.length" class="categories-admin__empty">{{ $t('admin.categories.empty') }}</p>
    <ol v-else class="categories-admin__list">
      <li v-for="(c, i) in list" :key="c.id" class="categories-admin__row" :class="{ 'is-hidden': c.hidden }">
        <span class="categories-admin__emoji" aria-hidden="true">{{ c.emoji || c.slug.charAt(0).toUpperCase() }}</span>
        <span class="categories-admin__info">
          <b>{{ speciesText(c.id, 'many') }}</b>
          <small>/leaderboard/{{ c.slug }} · {{ $t('admin.categories.uses', { n: c.uses }, c.uses) }}</small>
        </span>
        <span v-if="c.hidden" class="categories-admin__tag">{{ $t('admin.categories.hidden') }}</span>
        <span class="categories-admin__moves">
          <button :id="`cat-up-${c.id}`" type="button" class="categories-admin__move" :disabled="i === 0" :aria-label="$t('admin.categories.moveUp', { name: speciesText(c.id, 'many') })" @click="move(i, -1)">↑</button>
          <button :id="`cat-down-${c.id}`" type="button" class="categories-admin__move" :disabled="i === list.length - 1" :aria-label="$t('admin.categories.moveDown', { name: speciesText(c.id, 'many') })" @click="move(i, 1)">↓</button>
        </span>
        <button type="button" class="btn btn--ghost btn--sm" @click="open(c)">{{ $t('admin.categories.edit') }}</button>
      </li>
    </ol>

    <dialog ref="dialog" class="categories-admin__dialog" aria-labelledby="cat-dialog-title" @click.self="close">
      <form class="categories-admin__sheet" novalidate @submit.prevent="save">
        <header class="categories-admin__head">
          <h2 id="cat-dialog-title" class="categories-admin__title">{{ editing ? $t('admin.categories.editTitle') : $t('admin.categories.new') }}</h2>
          <button type="button" class="categories-admin__close" :aria-label="$t('admin.users.close')" @click="close">✕</button>
        </header>

        <div class="categories-admin__top">
          <label class="categories-admin__field categories-admin__field--emoji">{{ $t('admin.categories.emoji') }} <small>{{ $t('admin.categories.optional') }}</small>
            <input v-model="form.emoji" class="input" maxlength="16" placeholder="🐱">
          </label>
          <label class="categories-admin__field">{{ $t('admin.categories.slug') }}
            <span class="categories-admin__slug"><small>/leaderboard/</small><input v-model="form.slug" class="input" maxlength="40" required :placeholder="$t('admin.categories.hints.slug')" @input="slugTouched = true"></span>
          </label>
        </div>

        <fieldset class="categories-admin__names">
          <legend>{{ $t('admin.categories.namesIt') }}</legend>
          <label v-for="f in CATEGORY_FORMS" :key="f" class="categories-admin__field">{{ $t(`admin.categories.forms.${f}`) }}
            <input v-model="form.names.it![f]" class="input" maxlength="60" required :placeholder="$t(`admin.categories.hints.${f}`)">
          </label>
        </fieldset>

        <details class="categories-admin__langs">
          <summary>{{ $t('admin.categories.otherLangs') }} <small>{{ $t('admin.categories.otherLangsHint') }}</small></summary>
          <fieldset v-for="l in OTHER_LANGS" :key="l.code" class="categories-admin__names">
            <legend>{{ l.name }}</legend>
            <label v-for="f in CATEGORY_FORMS" :key="f" class="categories-admin__field">{{ $t(`admin.categories.forms.${f}`) }}
              <input v-model="form.names[l.code]![f]" class="input" maxlength="60" :lang="l.code">
            </label>
          </fieldset>
        </details>

        <label class="categories-admin__switch">
          <input v-model="form.hidden" type="checkbox" role="switch">
          <span><b>{{ $t('admin.categories.hidden') }}</b><small>{{ $t('admin.categories.hiddenHelp') }}</small></span>
        </label>

        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <div class="categories-admin__actions">
          <button type="submit" class="btn btn--primary" :disabled="busy">{{ busy ? $t('admin.settings.saving') : $t('admin.categories.save') }}</button>
          <button
            v-if="editing && !editing.uses" type="button" class="btn btn--ghost categories-admin__delete" :class="{ 'is-danger': confirmDelete }"
            :disabled="busy" @click="remove"
          >
            {{ confirmDelete ? $t('admin.categories.deleteSure') : $t('admin.categories.delete') }}
          </button>
        </div>
      </form>
    </dialog>
  </section>
</template>

<style lang="scss" scoped>
// Pagina admin: elenco delle categorie del sito con la modale per aggiungerle e modificarle
.categories-admin {
  &__empty { margin: 0; padding: 22px; border: 2px dashed var(--line); border-radius: $radius-lg; color: var(--muted); font-weight: 700; text-align: center; }

  &__list { @include card(6px, $radius-lg); margin: 0; padding-left: 0; list-style: none; max-width: 720px; }

  &__row {
    display: flex;
    align-items: center;
    gap: $space-3;
    padding: 10px 12px;

    & + & { border-top: 1px solid var(--line); }

    &.is-hidden { opacity: .6; }
  }

  &__emoji { width: 40px; height: 40px; flex-shrink: 0; display: grid; place-items: center; border-radius: 50%; background: var(--bg); font-size: 20px; }

  &__info {
    @include stack(2px);
    flex: 1;
    min-width: 0;

    b { font-size: 15px; }

    small { color: var(--muted); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  }

  &__tag { padding: 2px 10px; border-radius: 999px; background: var(--bg); color: var(--muted); font-size: 12px; font-weight: 800; }

  &__moves { display: flex; gap: 2px; }

  &__move {
    width: 34px;
    height: 34px;
    border: 0;
    border-radius: 50%;
    background: var(--bg);
    color: var(--ink);
    font-weight: 900;
    cursor: pointer;

    &:hover:not(:disabled), &:focus-visible { background: var(--line); }

    &:disabled { opacity: .35; cursor: default; }
  }

  &__dialog {
    border: 0;
    padding: 0;
    width: min(520px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    border-radius: 24px;
    background: var(--surface);
    color: var(--ink);

    &::backdrop { background: rgba(20, 10, 5, .55); }
  }

  &__sheet { @include stack($space-4); padding: 18px; }

  &__head { display: flex; align-items: center; gap: $space-3; }

  &__title { flex: 1; margin: 0; font-size: 20px; }

  &__close {
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 50%;
    background: var(--bg);
    color: var(--ink);
    font-weight: 900;
    cursor: pointer;

    &:hover, &:focus-visible { background: var(--line); }
  }

  &__top { display: flex; gap: $space-3; }

  &__field {
    @include stack(4px);
    flex: 1;
    min-width: 0;
    font-size: 13px;
    font-weight: 800;

    &--emoji { flex: 0 0 96px; text-align: center; input { text-align: center; font-size: 20px; } small { color: var(--muted); font-weight: 600; } }
  }

  &__slug {
    display: flex;
    align-items: center;
    gap: 4px;

    small { color: var(--muted); font-weight: 700; }

    input { flex: 1; min-width: 0; }
  }

  &__names {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    gap: $space-3;
    margin: 0;
    padding: 0;
    border: 0;

    legend { grid-column: 1 / -1; padding: 0; margin-bottom: $space-2; font-weight: 800; }
  }

  &__langs {
    @include stack($space-4);
    padding: 12px 14px;
    border: 1px solid var(--line);
    border-radius: $radius-md;

    summary { font-weight: 800; cursor: pointer; }

    small { color: var(--muted); font-weight: 600; }
  }

  &__switch {
    display: flex;
    align-items: flex-start;
    gap: $space-3;
    cursor: pointer;

    input { width: 22px; height: 22px; margin: 2px 0 0; flex-shrink: 0; accent-color: var(--coral); }

    span { @include stack(2px); }

    small { color: var(--muted); font-size: 13px; }
  }

  &__actions { @include cluster($space-3); }

  &__delete.is-danger { border-color: var(--coral-deep); color: var(--coral-deep); }
}
</style>
