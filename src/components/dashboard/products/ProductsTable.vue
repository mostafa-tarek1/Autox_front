<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import DeleteIcon from '@/assets/icons/delete-01--stroke-rounded.svg'
import HotPriceIcon from '@/assets/icons/hot-price--stroke-rounded.svg'
import EditIcon from '@/assets/icons/pencil-edit-02--stroke-rounded.svg'
import ReloadIcon from '@/assets/icons/reload--stroke-rounded.svg'
import ToggleOffIcon from '@/assets/icons/toggle-off--solid-rounded.svg'
import ToggleOnIcon from '@/assets/icons/toggle-on--solid-rounded.svg'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import type { SupplierProduct } from '@/mocks/dashboard-products'

/**
 * Supplier parts table (754:15902 / row component 780:8965, Nov 2026). Columns: part number 154,
 * name 260, type 83, available quantity 83 (blank when the supplier gave none), price 116,
 * controls 431, 16px apart. Controls (start → end): alternatives,
 * "اضافة عرض", edit, delete and the availability switch. Below lg each part is a card.
 */
defineProps<{ products: SupplierProduct[] }>()
const emit = defineEmits<{
  edit: [id: string]
  alternatives: [id: string]
  offer: [id: string]
  delete: [id: string]
  availability: [id: string, available: boolean]
}>()
const { t } = useI18n()
const localized = useLocalizedText()

/** Phone: label and value on one row; lg: the bare value in its table column. */
const cell = 'flex items-center justify-between gap-4 lg:contents'
const cellLabel = 'text-body-sm text-secondary lg:hidden'
/**
 * Table columns from lg, defined once on the wrapper; the header, the list and every row are
 * subgrids of it, so the controls column takes the width of the widest row (English labels, the
 * "غير متوفر" switch) and the header stays aligned. A table of 1200px or more uses the design's
 * pixel widths; a narrower one (tablets, small laptops) uses proportional columns with icon-only
 * actions instead of overflowing.
 */
const tableGrid =
  'lg:grid lg:grid-cols-[1.2fr_2fr_0.7fr_0.7fr_1fr_auto] lg:gap-x-4 lg:@min-[1200px]:grid-cols-[minmax(0,154px)_minmax(0,260px)_minmax(0,83px)_minmax(0,83px)_minmax(0,116px)_minmax(431px,auto)] lg:@min-[1200px]:justify-between'
const columns = 'lg:col-span-full lg:grid lg:grid-cols-subgrid lg:items-center'
/** Action text stays for screen readers when the narrow table shows the icons only. */
const actionText = 'lg:@max-[1200px]:sr-only'
const action =
  'inline-flex h-[42px] shrink-0 items-center gap-1 rounded-lg border border-line bg-surface p-2 text-body-sm whitespace-nowrap transition-colors hover:bg-accent/30'
const iconAction =
  'grid size-9 shrink-0 place-items-center rounded-lg bg-surface p-2 transition-colors'
</script>

<template>
  <div class="@container rounded-2xl bg-white p-2">
    <div :class="tableGrid">
      <div
        class="hidden h-14 rounded-xl bg-surface p-4 text-body-md text-ink"
        :class="columns"
        aria-hidden="true"
      >
        <span>{{ t('dashboard.products.columns.partNumber') }}</span>
        <span>{{ t('dashboard.products.columns.name') }}</span>
        <span>{{ t('dashboard.products.columns.type') }}</span>
        <span>{{ t('dashboard.products.columns.quantity') }}</span>
        <span>{{ t('dashboard.products.columns.price') }}</span>
        <span>{{ t('dashboard.products.columns.controls') }}</span>
      </div>

      <ul :aria-label="t('dashboard.products.listTitle')" class="lg:mt-2" :class="columns">
        <li
          v-if="!products.length"
          class="py-12 text-center text-body-md text-secondary lg:col-span-full"
        >
          {{ t('dashboard.products.empty') }}
        </li>
        <li
          v-for="(product, index) in products"
          :key="product.id"
          class="flex flex-col gap-3 p-4 transition-colors hover:bg-surface lg:min-h-[73px]"
          :class="[columns, index < products.length - 1 && 'border-b border-line']"
        >
          <!-- Phones show each value with its column label (like the orders and invoices cards);
          from lg the labels hide and the values line up under the table header. -->
          <span :class="cell">
            <span :class="cellLabel">{{ t('dashboard.products.columns.partNumber') }}</span>
            <span class="text-body-sm text-ink rtl:text-right" dir="ltr">{{
              product.partNumber
            }}</span>
          </span>
          <span :class="cell">
            <span :class="cellLabel">{{ t('dashboard.products.columns.name') }}</span>
            <span class="text-body-sm text-ink">{{ localized(product.name) }}</span>
          </span>
          <span :class="cell">
            <span :class="cellLabel">{{ t('dashboard.products.columns.type') }}</span>
            <span class="text-body-sm text-ink">{{ t(`catalog.partTypes.${product.type}`) }}</span>
          </span>
          <span :class="cell">
            <span :class="cellLabel">{{ t('dashboard.products.columns.quantity') }}</span>
            <span class="text-body-sm text-ink tabular-nums">
              <template v-if="product.quantity !== null">{{ product.quantity }}</template>
              <span v-else class="text-secondary">{{ t('dashboard.products.quantityUnset') }}</span>
            </span>
          </span>
          <span :class="cell">
            <span :class="cellLabel">{{ t('dashboard.products.columns.price') }}</span>
            <PriceTag :amount="product.price" decimals class="text-h4 text-ink" />
          </span>
          <span
            class="flex flex-wrap items-center gap-3 lg:flex-nowrap lg:justify-end lg:gap-2 lg:@min-[1200px]:gap-5"
          >
            <button
              type="button"
              :class="[action, 'text-primary']"
              @click="emit('alternatives', product.id)"
            >
              <ReloadIcon class="size-5 shrink-0" aria-hidden="true" />
              <span :class="actionText">{{ t('dashboard.products.manageAlternatives') }}</span>
            </button>
            <button
              type="button"
              :class="[action, 'text-orange']"
              @click="emit('offer', product.id)"
            >
              <HotPriceIcon class="size-5 shrink-0" aria-hidden="true" />
              <span :class="actionText">{{ t('dashboard.products.addOffer') }}</span>
            </button>
            <button
              type="button"
              :class="[iconAction, 'text-primary hover:bg-accent/30']"
              :aria-label="t('dashboard.products.editPart', { part: product.partNumber })"
              @click="emit('edit', product.id)"
            >
              <EditIcon class="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              :class="[iconAction, 'text-error hover:bg-error/10']"
              :aria-label="t('dashboard.products.delete.label', { part: product.partNumber })"
              @click="emit('delete', product.id)"
            >
              <DeleteIcon class="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              role="switch"
              :aria-checked="product.available"
              :aria-label="t('dashboard.products.availabilityFor', { part: product.partNumber })"
              class="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg bg-surface p-2 text-body-sm whitespace-nowrap transition-colors hover:bg-accent/30"
              :class="product.available ? 'text-success' : 'text-secondary'"
              @click="emit('availability', product.id, !product.available)"
            >
              <ToggleOnIcon v-if="product.available" class="size-5 shrink-0" aria-hidden="true" />
              <ToggleOffIcon v-else class="size-5 shrink-0 text-placeholder" aria-hidden="true" />
              <span :class="actionText">{{
                product.available
                  ? t('dashboard.products.available')
                  : t('dashboard.products.unavailable')
              }}</span>
            </button>
          </span>
        </li>
      </ul>
    </div>
  </div>
</template>
