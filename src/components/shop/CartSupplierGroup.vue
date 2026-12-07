<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import PriceTag from '@/components/ui/PriceTag.vue'

import CartItemCard from './CartItemCard.vue'
import type { CartSupplierGroup } from './types'

/**
 * One supplier's lines in the cart (Figma 192:3055): «الشركة رقم N» (never the supplier's name) with
 * the group total, then the lines, each with its own stock chip. The total counts the available
 * lines only, and is left out when none of them is.
 */
defineProps<{ group: CartSupplierGroup }>()
const emit = defineEmits<{ quantity: [id: string, value: number]; remove: [id: string] }>()
const { t } = useI18n()
</script>

<template>
  <section class="flex flex-col gap-4 rounded-lg border border-line p-3">
    <header class="flex items-center justify-between gap-4">
      <h3 class="text-h4 text-ink">
        {{ t('shop.cart.supplierLabel', { position: group.position }) }}
      </h3>
      <span
        v-if="group.items.some((item) => item.available)"
        class="inline-flex items-center rounded-full bg-surface px-3 py-1 text-sm leading-7 font-semibold text-ink"
        :aria-label="
          t('shop.cart.groupTotal', {
            supplier: t('shop.cart.supplierLabel', { position: group.position }),
          })
        "
      >
        <PriceTag :amount="group.total" decimals :grouping="false" small-symbol />
      </span>
    </header>
    <ul class="flex flex-col gap-4">
      <li v-for="item in group.items" :key="item.id">
        <CartItemCard
          :item="item"
          @update:quantity="emit('quantity', item.id, $event)"
          @remove="emit('remove', item.id)"
        />
      </li>
    </ul>
  </section>
</template>
