<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import DashboardDrawer from '@/components/dashboard/shared/DashboardDrawer.vue'
import DateSelectField from '@/components/form/DateSelectField.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import type { ProductOffer, SupplierProduct } from '@/mocks/dashboard-products'

/**
 * "اضافة عرض علي القطعة" side panel (Figma "Add offer" 1167:15924): the current price, the discounted
 * price and the dates the discount runs between.
 */
const props = defineProps<{ product: SupplierProduct | null }>()
const emit = defineEmits<{ apply: [offer: ProductOffer] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()

const form = ref({ priceAfter: '', startsOn: '', endsOn: '' })
const submitted = ref(false)

watch(open, (isOpen) => {
  if (isOpen) {
    const offer = props.product?.offer
    form.value = {
      priceAfter: offer ? String(offer.priceAfter) : '',
      startsOn: offer?.startsOn ?? '',
      endsOn: offer?.endsOn ?? '',
    }
    submitted.value = false
  }
})

const priceBefore = computed(() => (props.product?.price ?? 0).toFixed(2))

const errors = computed(() => {
  if (!submitted.value) {
    return {}
  }
  const price = Number(form.value.priceAfter)
  const before = props.product?.price ?? 0
  return {
    priceAfter:
      Number.isFinite(price) && price > 0 && price < before
        ? ''
        : t('dashboard.products.offer.errors.priceAfter'),
    startsOn: form.value.startsOn ? '' : t('dashboard.products.offer.errors.date'),
    endsOn: !form.value.endsOn
      ? t('dashboard.products.offer.errors.date')
      : form.value.startsOn && form.value.endsOn < form.value.startsOn
        ? t('dashboard.products.offer.errors.order')
        : '',
  }
})

function apply(): void {
  submitted.value = true
  if (Object.values(errors.value).some(Boolean)) {
    return
  }
  emit('apply', {
    priceAfter: Number(form.value.priceAfter),
    startsOn: form.value.startsOn,
    endsOn: form.value.endsOn,
  })
  open.value = false
}

function sanitizePrice(value: string): string {
  return value.replace(/[^\d.]/g, '')
}
</script>

<template>
  <DashboardDrawer v-model:open="open" :title="t('dashboard.products.offer.title')">
    <form class="flex flex-col gap-6 px-6 py-4" novalidate @submit.prevent="apply">
      <div class="flex flex-col gap-4 [&_label]:text-muted">
        <TextField
          :model-value="priceBefore"
          :label="t('dashboard.products.offer.priceBefore')"
          dir="ltr"
          class="font-semibold rtl:text-right"
          readonly
        />
        <TextField
          :model-value="form.priceAfter"
          :label="t('dashboard.products.offer.priceAfter')"
          :placeholder="priceBefore"
          inputmode="decimal"
          dir="ltr"
          class="font-semibold rtl:text-right"
          :error="errors.priceAfter"
          @update:model-value="form.priceAfter = sanitizePrice($event)"
        />
        <DateSelectField
          v-model="form.startsOn"
          :label="t('dashboard.products.offer.startsOn')"
          :placeholder="t('dashboard.products.offer.datePlaceholder')"
          :error="errors.startsOn"
        />
        <DateSelectField
          v-model="form.endsOn"
          :label="t('dashboard.products.offer.endsOn')"
          :placeholder="t('dashboard.products.offer.datePlaceholder')"
          :min="form.startsOn || undefined"
          :error="errors.endsOn"
        />
      </div>
      <BaseButton type="submit" block>{{ t('dashboard.products.offer.apply') }}</BaseButton>
    </form>
  </DashboardDrawer>
</template>
