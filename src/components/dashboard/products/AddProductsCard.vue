<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import FileDownloadIcon from '@/assets/icons/file-download--stroke-rounded.svg'
import SearchListIcon from '@/assets/icons/search-list-02--stroke-standard.svg'
import XlsIcon from '@/assets/icons/xls-02--stroke-standard.svg'
import BaseButton from '@/components/ui/BaseButton.vue'
import { SUPPLIER_OFFERS_TEMPLATE_URL } from '@/services/endpoints'

/**
 * "اضافة قطع غيار" card (Figma 754:15902): from the catalog, manually or from an Excel file, then
 * a divider and the Excel template to fill before uploading (served by the API, so its columns
 * always match what the importer reads).
 */
const emit = defineEmits<{ excel: [] }>()
const { t } = useI18n()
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
        :href="SUPPLIER_OFFERS_TEMPLATE_URL"
        download
        class="w-full xl:w-auto xl:px-10!"
      >
        <template #icon><FileDownloadIcon class="size-5" aria-hidden="true" /></template>
        {{ t('dashboard.products.downloadTemplate') }}
      </BaseButton>
    </div>
  </section>
</template>
