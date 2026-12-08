<script setup lang="ts">
import QuantityStepper from '@/components/ui/QuantityStepper.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import { useLocalizedText } from '@/composables/useLocalizedText'

import type { OrderItem } from './types'

/** One part of the order; a return request takes one part, so the parts are radio choices. */
defineProps<{ item: OrderItem }>()
const selected = defineModel<boolean>('selected', { default: false })
const quantity = defineModel<number>('quantity', { default: 1 })
const { t } = useI18n()
const localized = useLocalizedText()
const checkboxId = useId()

/** Picking a quantity implies the line is part of the return. */
watch(quantity, () => (selected.value = true))
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-4 rounded-2xl border-[0.5px] bg-white p-2 transition-colors sm:flex-nowrap"
    :class="selected ? 'border-accent' : 'border-line'"
  >
    <input
      :id="checkboxId"
      type="radio"
      name="return-item"
      :checked="selected"
      class="peer sr-only"
      @change="selected = true"
    />
    <label
      :for="checkboxId"
      class="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full border border-accent text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
      :class="selected ? 'bg-accent' : 'bg-surface'"
    >
      <TickIcon v-if="selected" class="size-4" aria-hidden="true" />
      <span class="sr-only">{{ t('returns.form.selectItem', { part: item.partNumber }) }}</span>
    </label>

    <label :for="checkboxId" class="flex min-w-0 flex-1 cursor-pointer items-start gap-4">
      <span
        v-if="item.brandLogo || item.brandName"
        class="flex size-[68px] shrink-0 flex-col items-center justify-center gap-[3px] rounded-xl bg-surface"
      >
        <img
          v-if="item.brandLogo"
          :src="item.brandLogo"
          alt=""
          width="38"
          height="20"
          class="h-5 w-[38px] object-contain"
        />
        <span v-if="item.brandName" class="text-[9.7px] leading-[14px] text-muted">{{
          localized(item.brandName)
        }}</span>
      </span>
      <span class="flex min-w-0 flex-col items-start gap-2">
        <span class="text-body-md wrap-anywhere text-ink">{{ localized(item.title) }}</span>
        <span dir="ltr" class="text-body-sm text-primary">{{ item.partNumber }}</span>
      </span>
    </label>

    <!-- Phones: price and quantity on their own row under the part (aligned past the checkbox). -->
    <div
      class="flex w-full items-center justify-between gap-2 ps-10 sm:w-[82px] sm:shrink-0 sm:flex-col sm:justify-start sm:ps-0"
    >
      <PriceTag :grouping="false" :amount="item.price" class="text-h4 text-ink" />
      <QuantityStepper
        variant="surface"
        size="sm"
        :min="1"
        v-model="quantity"
        :max="item.quantity"
        :label="t('common.quantity')"
      />
    </div>
  </div>
</template>
