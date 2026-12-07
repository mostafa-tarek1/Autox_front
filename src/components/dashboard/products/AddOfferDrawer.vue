<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import StopIcon from '@/assets/icons/cancel-circle--stroke-standard.svg'
import DeleteIcon from '@/assets/icons/delete-01--stroke-standard.svg'
import DiscountIcon from '@/assets/icons/discount--solid-rounded.svg'
import DashboardDrawer from '@/components/dashboard/shared/DashboardDrawer.vue'
import DateSelectField from '@/components/form/DateSelectField.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseChip from '@/components/ui/BaseChip.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { formatFinanceDate } from '@/mocks/dashboard-finance'
import type { ProductOffer, SupplierProduct } from '@/mocks/dashboard-products'

/**
 * "اضافة عرض علي القطعة" side panel (Figma "Add offer", Nov 30): the part's price during the offer
 * ("سعر القطعة بالعرض", starting from its current price) and the dates it runs between.
 *
 * A part that already has a discount shows it first, in a card with its state, price and dates, and
 * the supplier can stop it now or remove it (C-260). A stopped discount can be applied again from
 * the form below.
 */
const props = defineProps<{ product: SupplierProduct | null }>()
const emit = defineEmits<{ apply: [offer: ProductOffer]; stop: []; remove: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()

const form = ref({ price: '', startsOn: '', endsOn: '' })
const submitted = ref(false)

const currentPrice = computed(() => props.product?.price ?? 0)
const currentOffer = computed(() => props.product?.offer)

watch(open, (isOpen) => {
  if (isOpen) {
    const offer = props.product?.offer
    form.value = {
      price: offer ? offer.priceAfter.toFixed(2) : currentPrice.value.toFixed(2),
      startsOn: offer?.startsOn ?? '',
      endsOn: offer?.endsOn ?? '',
    }
    submitted.value = false
  }
})

const errors = computed(() => {
  if (!submitted.value) {
    return {}
  }
  const price = Number(form.value.price)
  return {
    price:
      Number.isFinite(price) && price > 0 && price < currentPrice.value
        ? ''
        : t('dashboard.products.offer.errors.price'),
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
    priceAfter: Number(form.value.price),
    startsOn: form.value.startsOn,
    endsOn: form.value.endsOn,
  })
  open.value = false
}

function stop(): void {
  emit('stop')
  open.value = false
}

function remove(): void {
  emit('remove')
  open.value = false
}

function sanitizePrice(value: string): string {
  return value.replace(/[^\d.]/g, '')
}
</script>

<template>
  <DashboardDrawer v-model:open="open" :title="t('dashboard.products.offer.title')">
    <div class="flex flex-col gap-6 px-6 py-4">
      <section
        v-if="currentOffer"
        class="flex flex-col gap-4 rounded-xl border border-line p-4"
        aria-labelledby="current-offer-title"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 id="current-offer-title" class="text-h4 text-ink">
            {{ t('dashboard.products.offer.current') }}
          </h3>
          <BaseChip
            :tone="currentOffer.stopped ? 'neutral' : 'success'"
            class="h-6! px-2! py-1!"
            role="status"
          >
            <template v-if="!currentOffer.stopped" #icon>
              <DiscountIcon class="size-3.5" aria-hidden="true" />
            </template>
            {{
              currentOffer.stopped
                ? t('dashboard.products.offer.stopped')
                : t('dashboard.products.offer.running')
            }}
          </BaseChip>
        </div>
        <dl class="flex flex-col gap-2 rounded-lg bg-surface p-3 text-body-sm">
          <div class="flex items-center justify-between gap-4">
            <dt class="text-secondary">{{ t('dashboard.products.offer.price') }}</dt>
            <dd>
              <PriceTag :amount="currentOffer.priceAfter" decimals size="md" tone="primary" />
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4">
            <dt class="text-secondary">{{ t('dashboard.products.offer.period') }}</dt>
            <dd class="text-ink tabular-nums">
              {{ formatFinanceDate(currentOffer.startsOn) }} -
              {{ formatFinanceDate(currentOffer.endsOn) }}
            </dd>
          </div>
        </dl>
        <div class="flex flex-wrap gap-3">
          <BaseButton v-if="!currentOffer.stopped" variant="soft" size="sm" @click="stop">
            <template #icon><StopIcon class="size-5" aria-hidden="true" /></template>
            {{ t('dashboard.products.offer.stop') }}
          </BaseButton>
          <BaseButton variant="soft" size="sm" class="text-error!" @click="remove">
            <template #icon><DeleteIcon class="size-5" aria-hidden="true" /></template>
            {{ t('dashboard.products.offer.remove') }}
          </BaseButton>
        </div>
      </section>

      <form class="flex flex-col gap-6" novalidate @submit.prevent="apply">
        <div class="flex flex-col gap-4 [&_label]:text-muted">
          <TextField
            :model-value="form.price"
            :label="t('dashboard.products.offer.price')"
            inputmode="decimal"
            dir="ltr"
            class="font-semibold rtl:text-right"
            :error="errors.price"
            @update:model-value="form.price = sanitizePrice($event)"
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
    </div>
  </DashboardDrawer>
</template>
