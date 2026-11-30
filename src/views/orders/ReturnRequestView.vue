<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import CancelIcon from '@/assets/icons/cancel-01--stroke-rounded.svg'
import FileDropzone from '@/components/form/FileDropzone.vue'
import SelectField from '@/components/form/SelectField.vue'
import TextField from '@/components/form/TextField.vue'
import PageHero from '@/components/layout/PageHero.vue'
import ReturnItemOption from '@/components/orders/ReturnItemOption.vue'
import ReturnSuccessModal from '@/components/orders/ReturnSuccessModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { orderItemsFor, returnReasons } from '@/mocks/orders'

type ReturnReason = (typeof returnReasons)[number]

/** A return request covers one part of the order, with up to three photos of it. */
const MAX_PHOTOS = 3

const props = defineProps<{ id: string }>()
const { t } = useI18n()

const items = computed(() => orderItemsFor(props.id))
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

const reasonOptions = computed(() =>
  returnReasons.map((value) => ({ value, label: t(`returns.form.reasons.${value}`) })),
)

watch(pickedPhoto, (file) => {
  if (file && photos.value.length < MAX_PHOTOS) {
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

const hasSelection = computed(() => selectedItemId.value !== null)
const reasonError = computed(() =>
  submitted.value && !reason.value ? t('returns.form.reasonRequired') : '',
)
/** Photos are required ("يرجي ارفاق صور الطلب (اجباري)", Figma 753:12283). */
const photoError = computed(() =>
  submitted.value && !photos.value.length ? t('returns.form.photoRequired') : '',
)
const itemsError = computed(() =>
  submitted.value && !hasSelection.value ? t('returns.form.itemsRequired') : '',
)

async function submit(): Promise<void> {
  submitted.value = true
  if (!reason.value || !photos.value.length || !hasSelection.value) {
    return
  }
  isSubmitting.value = true
  // UI phase: simulate the API round-trip.
  await new Promise((resolve) => setTimeout(resolve, 400))
  isSubmitting.value = false
  showSuccess.value = true
}
</script>

<template>
  <PageHero
    :title="t('orders.titles.returnRequest')"
    :breadcrumbs="[
      { label: t('orders.home'), to: { name: 'home' } },
      { label: t('orders.orders'), to: { name: 'orders' } },
      { label: t('orders.titles.details'), to: { name: 'order-details', params: { id } } },
      { label: t('orders.titles.returnRequest') },
    ]"
  />

  <div class="page-container mt-12">
    <form
      class="mx-auto flex max-w-[792px] flex-col items-center gap-8 rounded-3xl bg-white p-6 shadow-card sm:p-12"
      novalidate
      @submit.prevent="submit"
    >
      <h2 class="text-center text-h3 text-ink">{{ t('returns.form.intro') }}</h2>

      <div class="flex w-full flex-col gap-6">
        <SelectField
          v-model="reason"
          :options="reasonOptions"
          :label="t('returns.form.reason')"
          :placeholder="t('returns.form.reasonPlaceholder')"
          :error="reasonError"
          required
        />
        <div class="flex flex-col gap-3">
          <FileDropzone
            v-if="photos.length < MAX_PHOTOS"
            v-model="pickedPhoto"
            :label="t('returns.form.photos', { max: MAX_PHOTOS })"
            :hint="t('returns.form.photosCount', { count: photos.length, max: MAX_PHOTOS })"
            :error="photoError"
            accept=".png,.jpg,.jpeg"
          />
          <p v-else class="text-body-sm text-secondary">
            {{ t('returns.form.photosFull', { max: MAX_PHOTOS }) }}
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

      <BaseButton type="submit" block :loading="isSubmitting">{{
        t('returns.form.submit')
      }}</BaseButton>
    </form>
  </div>

  <ReturnSuccessModal v-model:open="showSuccess" />
</template>
