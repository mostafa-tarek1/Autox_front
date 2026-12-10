<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import CancelIcon from '@/assets/icons/cancel-01--stroke-rounded.svg'
import FileDropzone from '@/components/form/FileDropzone.vue'
import SelectField from '@/components/form/SelectField.vue'
import TextField from '@/components/form/TextField.vue'
import PageHero from '@/components/layout/PageHero.vue'
import { orderLink } from '@/components/orders/orderLink'
import ReturnItemOption from '@/components/orders/ReturnItemOption.vue'
import ReturnSuccessModal from '@/components/orders/ReturnSuccessModal.vue'
import type { OrderItem as UiOrderItem } from '@/components/orders/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import {
  fetchOrder,
  fetchShipments,
  openReturn,
  partDetails,
  RETURN_REASON_KEYS,
  type OrderShipments,
  type ReturnReason,
  type ReturnType,
} from '@/services/api/orders'
import { amount } from '@/services/api/types'

/**
 * A return («إرجاع») or a «لم تصل» report for one paid item of the order (spec 011): only items
 * the API says can be returned now are offered, up to what is left to refund. A return needs a
 * reason and photos; «other» needs a note. `?type=not_received` opens the report.
 */
const REASONS = Object.entries(RETURN_REASON_KEYS) as Array<[ReturnReason, string]>
/** What the API takes when it does not say (spec 011): the drop area's own default too. */
const DEFAULT_TYPES = ['png', 'jpg', 'jpeg', 'pdf']

const props = defineProps<{ id: string }>()
const { t, locale } = useI18n()
const route = useRoute()
const errorMessage = useApiErrorMessage()

const state = ref<'loading' | 'ready' | 'error'>('loading')
const loadError = ref('')
const shipments = ref<OrderShipments | null>(null)
const items = ref<UiOrderItem[]>([])

const type = ref<ReturnType>(route.query.type === 'not_received' ? 'not_received' : 'return')
const reason = ref<ReturnReason | null>(null)
const photos = ref<File[]>([])
/** The drop area adds one photo at a time to the list, then empties for the next one. */
const pickedPhoto = ref<File | null>(null)
const notes = ref('')
const selectedItemId = ref<string | null>(null)
const quantities = reactive<Record<string, number>>({})
const submitted = ref(false)
const isSubmitting = ref(false)
const showSuccess = ref(false)
const serverError = ref('')
const fieldErrors = ref<Record<string, string[]>>({})

const limits = computed(() => shipments.value?.photo_limits ?? { count: 3, kb: 5120, types: [] })
const types = computed(() => (limits.value.types.length ? limits.value.types : DEFAULT_TYPES))
const accept = computed(() => types.value.map((ext) => `.${ext}`).join(','))
/** The drop area's hint: «JPG أو PNG أو PDF · 1 من 3». */
const photosHint = computed(() =>
  t('returns.form.photosCount', {
    types: new Intl.ListFormat(locale.value, { type: 'disjunction' }).format(
      types.value.map((ext) => ext.toUpperCase()),
    ),
    count: photos.value.length,
    max: limits.value.count,
  }),
)
const isReturn = computed(() => type.value === 'return')
const typeOptions = computed(() => [
  { value: 'return' as const, label: t('returns.form.types.return') },
  { value: 'not_received' as const, label: t('returns.form.types.notReceived') },
])
const reasonOptions = computed(() =>
  REASONS.map(([value, key]) => ({ value, label: t(`returns.form.reasons.${key}`) })),
)

async function load(): Promise<void> {
  state.value = 'loading'
  try {
    const [order, nextShipments] = await Promise.all([
      fetchOrder(props.id),
      fetchShipments(props.id),
    ])
    const prices = new Map(order.items.map((item) => [item.id, item.unit_price.total]))
    shipments.value = nextShipments
    items.value = nextShipments.items
      .filter((item) => item.can_request_return && item.refundable_quantity > 0)
      .map((item) => ({
        id: String(item.order_item_id),
        title: item.part.name,
        partNumber: item.part.number,
        ...partDetails(item.part),
        quantity: item.refundable_quantity,
        price: amount(prices.get(item.order_item_id)),
      }))
    if (items.value.length === 1) {
      selectedItemId.value = items.value[0]!.id
    }
    state.value = 'ready'
  } catch (error) {
    loadError.value =
      error instanceof ApiError && error.status === 404
        ? t('orders.details.notFound')
        : errorMessage(error)
    state.value = 'error'
  }
}

onMounted(load)
watch(locale, load)

watch(pickedPhoto, (file) => {
  if (file && photos.value.length < limits.value.count) {
    photos.value.push(file)
  }
  if (file) {
    pickedPhoto.value = null
  }
})

function removePhoto(index: number): void {
  photos.value.splice(index, 1)
}

function quantityOf(itemId: string): number {
  quantities[itemId] ??= 1
  return quantities[itemId]
}

/** The server's message for a field, else ours once the form was sent. */
function fieldError(field: string, ours: string | false): string {
  return fieldErrors.value[field]?.[0] ?? (submitted.value && ours ? ours : '')
}

const reasonError = computed(() =>
  fieldError('reason', isReturn.value && !reason.value && t('returns.form.reasonRequired')),
)
const photoError = computed(() =>
  fieldError('photos', isReturn.value && !photos.value.length && t('returns.form.photoRequired')),
)
const notesError = computed(() =>
  fieldError(
    'note',
    reason.value === 'other' && !notes.value.trim() && t('returns.form.noteRequired'),
  ),
)
const itemsError = computed(() =>
  fieldError('quantity', !selectedItemId.value && t('returns.form.itemsRequired')),
)

async function submit(): Promise<void> {
  submitted.value = true
  serverError.value = ''
  fieldErrors.value = {}
  if (reasonError.value || photoError.value || notesError.value || itemsError.value) {
    return
  }
  const itemId = selectedItemId.value
  if (!itemId || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  try {
    await openReturn(props.id, Number(itemId), {
      type: type.value,
      reason: reason.value,
      note: notes.value,
      quantity: quantityOf(itemId),
      photos: isReturn.value || photos.value.length ? photos.value : [],
    })
    showSuccess.value = true
  } catch (error) {
    if (error instanceof ApiError) {
      fieldErrors.value = Object.fromEntries(
        Object.entries(error.fieldErrors).map(([field, messages]) => [
          field.startsWith('photos') ? 'photos' : field,
          messages,
        ]),
      )
    }
    serverError.value = errorMessage(error)
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <PageHero
    :title="t('orders.titles.returnRequest')"
    :breadcrumbs="[
      { label: t('orders.home'), to: { name: 'home' } },
      { label: t('orders.orders'), to: { name: 'orders' } },
      { label: t('orders.titles.details'), to: orderLink(id) },
      { label: t('orders.titles.returnRequest') },
    ]"
  />

  <div class="page-container mt-12">
    <div
      v-if="state !== 'ready' || !items.length"
      class="mx-auto flex max-w-[792px] flex-col items-center gap-4 rounded-3xl bg-white p-10 text-center shadow-card"
    >
      <p
        class="text-body-md"
        :class="state === 'error' ? 'text-ink' : 'text-secondary'"
        :role="state === 'loading' ? 'status' : state === 'error' ? 'alert' : undefined"
      >
        {{
          state === 'loading'
            ? t('orders.loading')
            : state === 'error'
              ? loadError
              : t('returns.form.nothingToReturn')
        }}
      </p>
      <BaseButton
        v-if="state !== 'loading'"
        variant="outline"
        :to="orderLink(id)"
      >
        {{ t('orders.titles.details') }}
      </BaseButton>
    </div>

    <form
      v-else
      class="mx-auto flex max-w-[792px] flex-col items-center gap-8 rounded-3xl bg-white p-6 shadow-card sm:p-12"
      novalidate
      @submit.prevent="submit"
    >
      <h2 class="text-center text-h3 text-ink">{{ t('returns.form.intro') }}</h2>

      <div class="flex w-full flex-col gap-6">
        <SelectField
          v-model="type"
          :options="typeOptions"
          :label="t('returns.form.type')"
          :error="fieldErrors.type?.[0]"
          required
        />
        <SelectField
          v-model="reason"
          :options="reasonOptions"
          :label="t('returns.form.reason')"
          :placeholder="t('returns.form.reasonPlaceholder')"
          :error="reasonError"
          :required="isReturn"
        />

        <div class="flex flex-col gap-3">
          <FileDropzone
            v-if="photos.length < limits.count"
            v-model="pickedPhoto"
            :label="
              isReturn
                ? t('returns.form.photos', { max: limits.count })
                : t('returns.form.photosOptional', { max: limits.count })
            "
            :hint="photosHint"
            :error="photoError"
            :accept="accept"
            :max-size-mb="limits.kb / 1024"
          />
          <p v-else class="text-body-sm text-secondary">
            {{ t('returns.form.photosFull', { max: limits.count }) }}
          </p>
          <ul v-if="photos.length" class="flex flex-wrap gap-2">
            <li
              v-for="(file, index) in photos"
              :key="`${file.name}-${index}`"
              class="flex max-w-full items-center gap-2 rounded-lg bg-surface px-3 py-1.5 text-body-sm text-ink"
            >
              <span class="truncate">{{ file.name }}</span>
              <button
                type="button"
                class="shrink-0 text-error hover:opacity-70"
                :aria-label="t('returns.form.removePhoto', { name: file.name })"
                @click="removePhoto(index)"
              >
                <CancelIcon class="size-4" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </div>

        <TextField
          v-model="notes"
          :label="t('returns.form.notes')"
          :placeholder="t('returns.form.notesPlaceholder')"
          :error="notesError || undefined"
          :maxlength="1000"
        />
      </div>

      <hr class="w-full border-line" />

      <!-- min-w-0: a fieldset otherwise grows to its widest unbreakable line and leaves the card. -->
      <fieldset class="flex w-full min-w-0 flex-col gap-6">
        <legend class="mb-2 text-h4 text-black">{{ t('returns.form.itemsTitle') }}</legend>
        <p class="-mt-4 text-body-sm text-secondary">{{ t('returns.form.oneItemHint') }}</p>
        <ul class="flex flex-col gap-4">
          <li v-for="item in items" :key="item.id">
            <ReturnItemOption
              :selected="selectedItemId === item.id"
              :quantity="quantityOf(item.id)"
              :item="item"
              @update:selected="selectedItemId = $event ? item.id : selectedItemId"
              @update:quantity="quantities[item.id] = $event"
            />
          </li>
        </ul>
        <p v-if="itemsError" class="text-caption text-error" role="alert">{{ itemsError }}</p>
      </fieldset>

      <p v-if="shipments?.return_policy" class="w-full text-body-sm text-secondary">
        {{ shipments.return_policy }}
      </p>
      <p
        v-if="serverError"
        class="flex w-full items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ serverError }}
      </p>

      <BaseButton type="submit" block :loading="isSubmitting">
        {{ t('returns.form.submit') }}
      </BaseButton>
    </form>
  </div>

  <ReturnSuccessModal v-model:open="showSuccess" />
</template>
