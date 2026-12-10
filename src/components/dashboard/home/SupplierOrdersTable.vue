<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import ArrowDownIcon from '@/assets/icons/arrow-down-01--stroke-standard.svg'
import FilterIcon from '@/assets/icons/filter-vertical--stroke-standard.svg'
import SearchIcon from '@/assets/icons/search-01--stroke-standard.svg'
import CartRemoveIcon from '@/assets/icons/shopping-cart-remove-02--stroke-rounded.svg'
import ViewIcon from '@/assets/icons/view--stroke-rounded.svg'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDropdown from '@/components/ui/BaseDropdown.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import DropdownItem from '@/components/ui/DropdownItem.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { formatDate } from '@/composables/useDateTime'

import SupplierOrderStatus from './SupplierOrderStatus.vue'
import { SUPPLIER_ORDER_SORTS, type SupplierOrder, type SupplierOrderSort } from './supplierOrders'

/**
 * The page's orders as the API gives them (searched and sorted there); the search, the sort and
 * the page are the view's. «—» stands for what is not known (a request's date the API lacks).
 */
defineProps<{ orders: SupplierOrder[]; lastPage: number; loading?: boolean; error?: string }>()
const emit = defineEmits<{
  view: [order: SupplierOrder]
  cancel: [order: SupplierOrder]
  retry: []
}>()
const query = defineModel<string>('search', { default: '' })
const sort = defineModel<SupplierOrderSort | null>('sort', { default: null })
const page = defineModel<number>('page', { default: 1 })
const { t } = useI18n()

const isSortOpen = ref(false)

/** Figma 754:15572 (Nov 2026): the customer column is gone and the total comes before the date. */
const columns = ['number', 'total', 'date', 'status', 'actions'] as const
const grid =
  'grid grid-cols-[minmax(0,98fr)_minmax(0,199fr)_minmax(0,174fr)_minmax(0,156fr)_minmax(0,329fr)] items-center gap-10 px-4'
</script>

<template>
  <!-- The table needs about 1050px; a narrower section (tablets, 1280 laptops) lists the orders as
    cards, two per row from md. -->
  <section
    class="@container flex flex-col items-center gap-4"
    aria-labelledby="supplier-orders-title"
  >
    <header class="flex w-full flex-wrap items-center justify-between gap-4">
      <h2 id="supplier-orders-title" class="text-h3 text-ink">{{ t('dashboard.home.orders') }}</h2>
      <div class="flex w-full flex-wrap items-start gap-4 sm:w-auto sm:gap-6">
        <label
          class="flex h-[41px] min-w-0 flex-1 items-center gap-2 rounded-lg border-[0.5px] border-line bg-white p-2 focus-within:border-accent sm:w-[197px] sm:flex-none"
        >
          <SearchIcon class="size-4 shrink-0 text-secondary" aria-hidden="true" />
          <span class="sr-only">{{ t('dashboard.home.search') }}</span>
          <input
            v-model="query"
            type="search"
            maxlength="50"
            :placeholder="t('dashboard.home.search')"
            class="min-w-0 flex-1 bg-transparent text-body-sm text-ink outline-none placeholder:text-muted/50"
          />
        </label>
        <BaseDropdown v-model:open="isSortOpen" align="end" width="w-[236px]">
          <template #trigger="{ toggle, menuId }">
            <button
              type="button"
              class="flex h-[41px] w-[236px] max-w-full items-center gap-2 rounded-lg border-[0.5px] border-line bg-white p-2 text-body-sm"
              aria-haspopup="menu"
              :aria-expanded="isSortOpen"
              :aria-controls="menuId"
              @click="toggle"
            >
              <FilterIcon class="size-4 shrink-0 text-secondary" aria-hidden="true" />
              <span class="text-secondary">{{ t('dashboard.home.sortBy') }}</span>
              <span class="text-secondary" aria-hidden="true">|</span>
              <span class="flex-1 truncate text-start text-ink">{{
                sort ? t(`dashboard.home.sort.${sort}`) : t('form.choose')
              }}</span>
              <ArrowDownIcon class="size-4 shrink-0 text-secondary" aria-hidden="true" />
            </button>
          </template>
          <DropdownItem
            v-for="option in SUPPLIER_ORDER_SORTS"
            :key="option"
            :active="option === sort"
            @select="sort = option"
          >
            {{ t(`dashboard.home.sort.${option}`) }}
          </DropdownItem>
        </BaseDropdown>
      </div>
    </header>

    <!-- Desktop table (Figma 754:15667). -->
    <div class="hidden w-full rounded-2xl bg-white p-2 @min-[1050px]:block">
      <!-- Rows are CSS grids, so explicit roles keep the table semantics for screen readers. -->
      <table class="w-full border-collapse text-start" role="table">
        <thead>
          <tr role="row" :class="[grid, 'h-14 rounded-xl bg-surface']">
            <th
              v-for="column in columns"
              :key="column"
              scope="col"
              role="columnheader"
              class="text-start text-body-md font-normal text-ink"
            >
              {{ t(`dashboard.home.columns.${column}`) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-if="error || !orders.length"
            class="block py-10 text-center text-body-md text-secondary"
          >
            <td v-if="error" class="flex flex-col items-center gap-4" role="alert">
              <span class="flex items-center gap-2 text-ink">
                <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
                {{ error }}
              </span>
              <BaseButton variant="outline" @click="emit('retry')">
                {{ t('shop.payment.retry') }}
              </BaseButton>
            </td>
            <td v-else-if="loading" class="block" role="status">
              {{ t('dashboard.home.loading') }}
            </td>
            <td v-else class="block">{{ t('dashboard.home.empty') }}</td>
          </tr>
          <template v-else>
            <tr
              v-for="(order, index) in orders"
              :key="order.key"
              role="row"
              :class="[
                grid,
                'h-[65px] transition-colors hover:bg-surface',
                index < orders.length - 1 && 'border-b border-line',
              ]"
            >
              <td role="cell" class="text-body-md text-secondary">
                <bdi dir="ltr">#{{ order.number }}</bdi>
              </td>
              <td role="cell">
                <PriceTag
                  v-if="order.total !== null"
                  :amount="order.total"
                  decimals
                  :grouping="false"
                  size="md"
                  tone="ink"
                  class="gap-2! [&_svg]:text-secondary"
                />
                <span v-else class="text-body-md text-placeholder" aria-hidden="true">—</span>
              </td>
              <td role="cell" class="text-body-md text-secondary tabular-nums">
                {{ order.date ? formatDate(order.date) : '—' }}
              </td>
              <td role="cell">
                <SupplierOrderStatus :status="order.status" :label="order.statusLabel" />
              </td>
              <td role="cell" class="flex items-center gap-6">
                <button
                  type="button"
                  class="flex h-8 items-center gap-1 rounded-lg bg-surface px-2 py-1 text-body-sm text-primary transition hover:brightness-95"
                  @click="emit('view', order)"
                >
                  <ViewIcon class="size-5" aria-hidden="true" />
                  {{ t('dashboard.home.view') }}
                </button>
                <button
                  v-if="order.cancellable"
                  type="button"
                  class="flex h-8 items-center gap-1 rounded-lg bg-surface px-2 py-1 text-body-sm text-error transition hover:brightness-95"
                  @click="emit('cancel', order)"
                >
                  <CartRemoveIcon class="size-5" aria-hidden="true" />
                  {{ t('dashboard.home.cancel') }}
                </button>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <!-- Phones and tablets: one card per order, two per row from md. -->
    <ul class="grid w-full grid-cols-1 gap-3 md:grid-cols-2 @min-[1050px]:hidden">
      <li
        v-if="error || !orders.length"
        class="py-10 text-center text-body-md text-secondary md:col-span-2"
      >
        <span v-if="error" class="flex flex-col items-center gap-4" role="alert">
          <span class="flex items-center gap-2 text-ink">
            <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
            {{ error }}
          </span>
          <BaseButton variant="outline" @click="emit('retry')">
            {{ t('shop.payment.retry') }}
          </BaseButton>
        </span>
        <span v-else-if="loading" role="status">{{ t('dashboard.home.loading') }}</span>
        <template v-else>{{ t('dashboard.home.empty') }}</template>
      </li>
      <template v-else>
        <li
          v-for="order in orders"
          :key="order.key"
          class="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-card"
        >
          <div class="flex items-center justify-between gap-2">
            <bdi dir="ltr" class="text-h4 text-ink">#{{ order.number }}</bdi>
            <SupplierOrderStatus :status="order.status" :label="order.statusLabel" />
          </div>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-body-sm">
            <dt class="text-secondary">{{ t('dashboard.home.columns.total') }}</dt>
            <dd>
              <PriceTag
                v-if="order.total !== null"
                :amount="order.total"
                decimals
                :grouping="false"
                tone="ink"
              />
              <span v-else class="text-placeholder" aria-hidden="true">—</span>
            </dd>
            <dt class="text-secondary">{{ t('dashboard.home.columns.date') }}</dt>
            <dd class="text-ink tabular-nums">{{ order.date ? formatDate(order.date) : '—' }}</dd>
          </dl>
          <div class="flex items-center gap-3">
            <button
              type="button"
              class="flex h-8 items-center gap-1 rounded-lg bg-surface px-2 py-1 text-body-sm text-primary"
              @click="emit('view', order)"
            >
              <ViewIcon class="size-5" aria-hidden="true" />
              {{ t('dashboard.home.view') }}
            </button>
            <button
              v-if="order.cancellable"
              type="button"
              class="flex h-8 items-center gap-1 rounded-lg bg-surface px-2 py-1 text-body-sm text-error"
              @click="emit('cancel', order)"
            >
              <CartRemoveIcon class="size-5" aria-hidden="true" />
              {{ t('dashboard.home.cancel') }}
            </button>
          </div>
        </li>
      </template>
    </ul>

    <BasePagination v-if="lastPage > 1" v-model="page" :total="lastPage" />
  </section>
</template>
