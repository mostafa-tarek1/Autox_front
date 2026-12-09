<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import FileDownloadIcon from '@/assets/icons/file-download--stroke-rounded.svg'
import SearchListIcon from '@/assets/icons/search-list-02--stroke-standard.svg'
import XlsIcon from '@/assets/icons/xls-02--stroke-standard.svg'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { fetchOffersTemplate } from '@/services/api/supplier/products'

/**
 * "اضافة قطع غيار" card (Figma 754:15902): from the catalog, manually or from an Excel file, then
 * a divider and the Excel template to fill before uploading.
 *
 * The template is the API's own (`GET supplier/offers/template`: number, name, type, brand, origin,
 * price and the optional quantity), read with the supplier's token and saved, so a column added on
 * the backend reaches suppliers at once (spec 020 §1).
 */
const emit = defineEmits<{ excel: [] }>()
const { t } = useI18n()
const errorMessage = useApiErrorMessage()
const isDownloading = ref(false)
const downloadError = ref('')

async function downloadTemplate(): Promise<void> {
  if (isDownloading.value) {
    return
  }
  isDownloading.value = true
  downloadError.value = ''
  try {
    const url = URL.createObjectURL(await fetchOffersTemplate())
    Object.assign(document.createElement('a'), {
      href: url,
      download: 'offers-template.xlsx',
    }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1_000)
  } catch (caught) {
    downloadError.value = errorMessage(caught)
  } finally {
    isDownloading.value = false
  }
}
</script>

<template>
  <section
    class="flex flex-col items-start gap-4 rounded-xl bg-white p-4 shadow-card"
    aria-labelledby="add-products-title"
  >
    <h2 id="add-products-title" class="text-h4 text-ink">{{ t('dashboard.products.addTitle') }}</h2>
    <div class="flex w-full flex-col gap-4 xl:flex-row xl:items-center xl:gap-8">
      <div class="grid w-full grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4 xl:w-auto xl:flex-1">
        <BaseButton variant="soft" :to="{ name: 'dashboard-catalog' }" block>
          <template #icon><SearchListIcon class="size-5" aria-hidden="true" /></template>
          {{ t('dashboard.products.addFromCatalog') }}
        </BaseButton>
        <BaseButton variant="soft" :to="{ name: 'dashboard-product-new' }" block>
          <template #icon><AddIcon class="size-5" aria-hidden="true" /></template>
          {{ t('dashboard.products.addManual') }}
        </BaseButton>
        <BaseButton variant="soft" block @click="emit('excel')">
          <template #icon><XlsIcon class="size-5" aria-hidden="true" /></template>
          {{ t('dashboard.products.addExcel') }}
        </BaseButton>
      </div>
      <span class="hidden h-[46px] w-px shrink-0 bg-line xl:block" aria-hidden="true" />
      <BaseButton
        variant="soft"
        class="w-full xl:w-auto xl:px-10!"
        :loading="isDownloading"
        @click="downloadTemplate"
      >
        <template #icon><FileDownloadIcon class="size-5" aria-hidden="true" /></template>
        {{ t('dashboard.products.downloadTemplate') }}
      </BaseButton>
    </div>
    <p v-if="downloadError" class="text-caption text-error" role="alert">{{ downloadError }}</p>
  </section>
</template>
