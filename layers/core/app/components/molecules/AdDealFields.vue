<script setup lang="ts">
import type { AdDeal } from '#shared/models'

// Accordo con l'inserzionista (admin): referente, prezzo, tetti e note. Non compare mai nell'annuncio
const d = defineModel<AdDeal>({ required: true })

// Prezzo scritto in euro ("12,50"), salvato in centesimi
const price = ref(d.value.priceCents ? (d.value.priceCents / 100).toFixed(2) : '')
watch(price, (v) => {
  const n = Number(v.replace(/\s|€/g, '').replace(',', '.'))
  d.value.priceCents = Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0
})
// Etichetta della cifra: admin.deal.priceLabel.<tipo>

// Tetti: campo vuoto = nessun limite
const cap = (key: 'maxViews' | 'maxClicks' | 'maxPerPersonDay') => computed({
  get: () => d.value[key] ?? '',
  set: (v: number | string) => (d.value[key] = v === '' || !Number(v) ? null : Math.max(1, Math.round(Number(v)))),
})
const maxViews = cap('maxViews')
const maxClicks = cap('maxClicks')
const maxPerPersonDay = cap('maxPerPersonDay')
</script>

<template>
  <div class="admin-form ad-deal">
    <div class="admin-form__group">
      <span class="admin-form__label">{{ $t('admin.deal.contact') }}</span>
      <div class="admin-form__grid">
        <label>{{ $t('admin.deal.name') }}<input v-model="d.contactName" maxlength="80" :placeholder="$t('admin.deal.namePlaceholder')" autocomplete="off"></label>
        <label>{{ $t('admin.users.email') }}<input v-model="d.contactEmail" type="email" maxlength="254" placeholder="name@example.com" autocomplete="off"></label>
        <label>{{ $t('admin.deal.phone') }}<input v-model="d.contactPhone" type="tel" maxlength="40" placeholder="+39 011 123 4567" autocomplete="off"></label>
      </div>
    </div>

    <div class="admin-form__group">
      <span class="admin-form__label">{{ $t('admin.deal.price') }}</span>
      <div class="admin-form__options" role="radiogroup" :aria-label="$t('admin.deal.priceType')">
        <label class="admin-form__option" :class="{ 'is-active': d.priceType === 'none' }"><input v-model="d.priceType" type="radio" value="none"> {{ $t('admin.deal.types.none') }}</label>
        <label class="admin-form__option" :class="{ 'is-active': d.priceType === 'flat' }"><input v-model="d.priceType" type="radio" value="flat"> {{ $t('admin.deal.types.flat') }}</label>
        <label class="admin-form__option" :class="{ 'is-active': d.priceType === 'cpm' }"><input v-model="d.priceType" type="radio" value="cpm"> {{ $t('admin.deal.types.cpm') }}</label>
        <label class="admin-form__option" :class="{ 'is-active': d.priceType === 'cpc' }"><input v-model="d.priceType" type="radio" value="cpc"> {{ $t('admin.deal.types.cpc') }}</label>
      </div>
      <label v-if="d.priceType !== 'none'" class="ad-deal__money">{{ $t(`admin.deal.priceLabel.${d.priceType}`) }}
        <span class="ad-deal__euro"><span class="ad-deal__sign" aria-hidden="true">€</span><input v-model="price" inputmode="decimal" placeholder="0.00" class="ad-deal__amount"></span>
      </label>
      <small class="admin-form__hint">{{ $t('admin.deal.priceHint') }}</small>
    </div>

    <div class="admin-form__group">
      <span class="admin-form__label">{{ $t('admin.deal.caps') }} <em>{{ $t('admin.deal.capsHint') }}</em></span>
      <div class="admin-form__grid">
        <label>{{ $t('admin.deal.maxViews') }}<input v-model="maxViews" type="number" min="1" :placeholder="$t('admin.deal.eg', { n: 10000 })"></label>
        <label>{{ $t('admin.deal.maxClicks') }}<input v-model="maxClicks" type="number" min="1" :placeholder="$t('admin.deal.eg', { n: 200 })"></label>
        <label>{{ $t('admin.deal.perPerson') }}<input v-model="maxPerPersonDay" type="number" min="1" max="50" :placeholder="$t('admin.deal.eg', { n: 3 })"></label>
      </div>
      <small class="admin-form__hint">{{ $t('admin.deal.capsHelp') }}</small>
    </div>

    <label>{{ $t('admin.deal.notes') }} <em>{{ $t('admin.ads.onlyYou') }}</em>
      <textarea v-model="d.notes" rows="3" maxlength="2000" :placeholder="$t('admin.deal.notesPlaceholder')" />
    </label>
  </div>
</template>

<style lang="scss" scoped>
// Molecola: referente, prezzo e tetti di una campagna
.ad-deal {
  &__money { max-width: 260px; }

  &__euro { position: relative; display: block; }

  &__sign { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); font-weight: 800; color: var(--muted); }

  .ad-deal__amount { padding-left: 28px; font-variant-numeric: tabular-nums; }
}
</style>
