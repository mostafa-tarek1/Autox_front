<script setup lang="ts">
import { useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import TickIcon from '@/assets/icons/tick-02--stroke-rounded.svg'
import PartTags from '@/components/catalog/PartTags.vue'
import type { CatalogPart } from '@/services/api/supplier/products'

/**
 * Catalog row (910:16685): checkbox card; once selected, the "سعر القطعة" input appears beside it,
 * with the optional «الكمية المتوفرة» under it, as in the manual add (spec 020: blank = no quantity).
 *
 * A part the supplier already offers (`my_offer_id`, `offered`) cannot get a second offer (one per
 * part): its box is locked and a link opens the offer to edit instead (spec 005). Picked as an
 * alternative (`priced` off), a part takes no price: the API keeps the part only (C-101).
 */
withDefaults(
  defineProps<{ entry: CatalogPart; error?: string; offered?: boolean; priced?: boolean }>(),
  { error: '', offered: false, priced: true },
)
const selected = defineModel<boolean>('selected', { default: false })
const price = defineModel<string>('price', { default: '0' })
const quantity = defineModel<string>('quantity', { default: '' })
const { t } = useI18n()
const checkboxId = useId()
const priceId = useId()
const quantityId = useId()

function onPrice(event: Event): void {
  const target = event.target as HTMLInputElement
  price.value = target.value.replace(/[^\d.]/g, '')
  target.value = price.value
}

/** Whole pieces only, so the field never holds a fraction or a sign. */
function onQuantity(event: Event): void {
  const target = event.target as HTMLInputElement
  quantity.value = target.value.replace(/\D/g, '')
  target.value = quantity.value
}
</script>

<template>
  <div class="flex flex-col gap-3 md:flex-row md:items-center md:gap-6">
    <label
      :for="checkboxId"
      class="flex min-h-[82px] flex-1 items-center gap-4 rounded-xl border bg-white p-3 transition-colors"
      :class="[
        selected || offered ? 'border-line' : 'border-line hover:border-accent',
        offered ? 'cursor-default' : 'cursor-pointer',
      ]"
    >
      <input
        :id="checkboxId"
        v-model="selected"
        type="checkbox"
        class="peer sr-only"
        :disabled="offered"
      />
      <span
        class="grid size-6 shrink-0 place-items-center rounded-lg border border-line transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
        :class="selected ? 'bg-accent text-primary' : 'bg-surface'"
        aria-hidden="true"
      >
        <TickIcon v-if="selected" class="size-4" />
      </span>
      <span class="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
        <span class="flex min-w-0 flex-col items-start gap-2">
          <span class="text-body-md text-ink">{{ entry.name }}</span>
          <span class="text-body-md text-primary" dir="ltr">{{ entry.number }}</span>
          <span v-if="offered && entry.my_offer_id" class="text-caption text-secondary">
            {{ t('dashboard.products.alreadyOffered') }}
            <RouterLink
              :to="{
                name: 'dashboard-product-new',
                query: { id: entry.my_offer_id, part: entry.number },
              }"
              class="text-primary underline"
              >{{ t('dashboard.products.editOffer') }}</RouterLink
            >
          </span>
        </span>
        <PartTags v-if="entry.type" :type="entry.type" :country-name="entry.origin" />
      </span>
    </label>

    <div
      v-if="selected && priced"
      class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-3 md:w-[320px]"
    >
      <label :for="priceId" class="text-body-md text-muted">{{
        t('dashboard.products.priceBeforeTax')
      }}</label>
      <input
        :id="priceId"
        :value="price"
        inputmode="decimal"
        dir="ltr"
        :aria-invalid="error ? true : undefined"
        class="h-12 min-w-0 rounded-xl border bg-surface px-4 py-3 text-body-sm text-ink outline-none focus:border-accent rtl:text-right"
        :class="error ? 'border-error' : 'border-line'"
        @input="onPrice"
      />
      <label :for="quantityId" class="text-body-md text-muted">{{
        t('dashboard.products.quantity')
      }}</label>
      <input
        :id="quantityId"
        :value="quantity"
        inputmode="numeric"
        dir="ltr"
        :placeholder="t('dashboard.products.quantityPlaceholder')"
        class="h-12 min-w-0 rounded-xl border border-line bg-surface px-4 py-3 text-body-sm text-ink outline-none placeholder:text-ink/60 focus:border-accent rtl:text-right"
        @input="onQuantity"
      />
    </div>
  </div>
</template>
