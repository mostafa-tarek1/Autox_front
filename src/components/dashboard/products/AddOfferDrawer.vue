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
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError, type ApiEnvelope } from '@/services/api/client'
import {
  applyDiscount,
  formatDay,
  priceInput,
  removeDiscount,
  stopDiscount,
  type SupplierOffer,
  type SupplierProduct,
} from '@/services/api/supplier/products'

/**
 * "اضافة عرض علي القطعة" side panel (Figma "Add offer", Nov 30): the part's price during the offer
 * ("سعر القطعة بالعرض", starting from its current price) and the dates it runs between
 * (`PUT supplier/offers/{id}/discount`, spec 021).
 *
 * A part that already has a discount shows it first, in a card with its state, price and dates, and
 * the supplier can stop it now (`…/discount/stop`) or remove it (`DELETE …/discount`). Applying
 * again changes it, or starts a stopped one again, with the form below.
 */
type Action = 'apply' | 'stop' | 'remove'

const props = defineProps<{ product: SupplierProduct | null }>()
const emit = defineEmits<{ saved: [offer: SupplierOffer, action: Action] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const errorMessage = useApiErrorMessage()

type Field = 'price' | 'startsOn' | 'endsOn'

const form = ref({ price: '', startsOn: '', endsOn: '' })
const submitted = ref(false)
const busy = ref<Action | null>(null)
const formError = ref('')
const serverErrors = ref<Partial<Record<Field, string>>>({})

const currentPrice = computed(() => props.product?.price ?? 0)
const currentOffer = computed(() => props.product?.discount ?? null)
/** Stopping is refused once the discount has ended, and means nothing once stopped. */
const canStop = computed(
  () => currentOffer.value?.status === 'running' || currentOffer.value?.status === 'scheduled',
)
/** The design names two states; the API's label covers the others (scheduled, ended). */
const statusText = computed(() => {
  const offer = currentOffer.value
  if (!offer) {
    return ''
  }
  if (offer.status === 'running') {
    return t('dashboard.products.offer.running')
  }
  return offer.status === 'stopped' ? t('dashboard.products.offer.stopped') : offer.statusLabel
})

watch(open, (isOpen) => {
  if (isOpen) {
    const offer = props.product?.discount
    form.value = {
      price: offer ? offer.price.toFixed(2) : currentPrice.value.toFixed(2),
      startsOn: offer?.startsOn ?? '',
      endsOn: offer?.endsOn ?? '',
    }
    submitted.value = false
    formError.value = ''
    serverErrors.value = {}
  }
})

const errors = computed<Partial<Record<Field, string>>>(() => {
  if (!submitted.value) {
    return serverErrors.value
  }
  const price = Number(priceInput(form.value.price))
  const local = {
    price:
      price > 0 && price < currentPrice.value ? '' : t('dashboard.products.offer.errors.price'),
    startsOn: form.value.startsOn ? '' : t('dashboard.products.offer.errors.date'),
    endsOn: !form.value.endsOn
      ? t('dashboard.products.offer.errors.date')
      : form.value.startsOn && form.value.endsOn < form.value.startsOn
        ? t('dashboard.products.offer.errors.order')
        : '',
  }
  return {
    ...serverErrors.value,
    ...Object.fromEntries(Object.entries(local).filter(([, message]) => message)),
  }
})

const FIELDS: Record<string, Field> = { price: 'price', starts_on: 'startsOn', ends_on: 'endsOn' }

async function run(action: Action, call: (id: number) => Promise<ApiEnvelope<SupplierOffer>>) {
  const product = props.product
  if (!product || busy.value) {
    return
  }
  busy.value = action
  formError.value = ''
  serverErrors.value = {}
  try {
    const reply = await call(product.id)
    emit('saved', reply.data, action)
    open.value = false
  } catch (caught) {
    const found: Partial<Record<Field, string>> = {}
    if (caught instanceof ApiError) {
      for (const [field, key] of Object.entries(FIELDS)) {
        const message = caught.fieldErrors[field]?.[0]
        if (message) {
          found[key] = message
        }
      }
    }
    serverErrors.value = found
    formError.value = Object.keys(found).length ? '' : errorMessage(caught)
  } finally {
    busy.value = null
  }
}

function apply(): void {
  submitted.value = true
  serverErrors.value = {}
  if (Object.values(errors.value).some(Boolean)) {
    return
  }
  const input = {
    price: priceInput(form.value.price),
    starts_on: form.value.startsOn,
    ends_on: form.value.endsOn,
  }
  void run('apply', (id) => applyDiscount(id, input))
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
            :tone="currentOffer.status === 'running' ? 'success' : 'neutral'"
            class="h-6! px-2! py-1!"
            role="status"
          >
            <template v-if="currentOffer.status === 'running'" #icon>
              <DiscountIcon class="size-3.5" aria-hidden="true" />
            </template>
            {{ statusText }}
          </BaseChip>
        </div>
        <dl class="flex flex-col gap-2 rounded-lg bg-surface p-3 text-body-sm">
          <div class="flex items-center justify-between gap-4">
            <dt class="text-secondary">{{ t('dashboard.products.offer.price') }}</dt>
            <dd>
              <PriceTag :amount="currentOffer.price" decimals size="md" tone="primary" />
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4">
            <dt class="text-secondary">{{ t('dashboard.products.offer.period') }}</dt>
            <dd class="text-ink tabular-nums">
              {{ formatDay(currentOffer.startsOn) }} -
              {{ formatDay(currentOffer.endsOn) }}
            </dd>
          </div>
        </dl>
        <p v-if="currentOffer.stoppedByAdmin" class="text-body-sm text-secondary">
          {{
            t('dashboard.products.offer.stoppedByAdmin', {
              reason: currentOffer.stopReason ?? '—',
            })
          }}
        </p>
        <div class="flex flex-wrap gap-3">
          <BaseButton
            v-if="canStop"
            variant="soft"
            size="sm"
            :loading="busy === 'stop'"
            @click="run('stop', stopDiscount)"
          >
            <template #icon><StopIcon class="size-5" aria-hidden="true" /></template>
            {{ t('dashboard.products.offer.stop') }}
          </BaseButton>
          <BaseButton
            variant="soft"
            size="sm"
            class="text-error!"
            :loading="busy === 'remove'"
            @click="run('remove', removeDiscount)"
          >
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
        <p v-if="formError" class="text-caption text-error" role="alert">{{ formError }}</p>
        <BaseButton type="submit" block :loading="busy === 'apply'">{{
          t('dashboard.products.offer.apply')
        }}</BaseButton>
      </form>
    </div>
  </DashboardDrawer>
</template>
