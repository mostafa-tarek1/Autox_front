<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import DashboardDrawer from '@/components/dashboard/shared/DashboardDrawer.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import {
  fetchAlternatives,
  type SupplierPart,
  type SupplierProduct,
} from '@/services/api/supplier/products'

import AddAlternativeMenu from './AddAlternativeMenu.vue'
import ProductSummaryCard from './ProductSummaryCard.vue'

/**
 * "ادارة البدائل" side panel (976:10488): the main part, its alternatives, and "اضافة بديل اخر".
 * The alternatives are catalogue parts the API keeps for this offer (`GET …/alternatives`, C-101),
 * read each time the panel opens.
 */
const props = defineProps<{ product: SupplierProduct | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ addAlternative: [method: 'manual' | 'catalog'] }>()
const { t } = useI18n()
const errorMessage = useApiErrorMessage()

const alternatives = ref<SupplierPart[]>([])
const isLoading = ref(false)
const error = ref('')
const isAddMenuOpen = ref(false)
let generation = 0

async function load(offerId: number): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  alternatives.value = []
  try {
    const parts = await fetchAlternatives(offerId)
    if (current === generation) {
      alternatives.value = parts
    }
  } catch (caught) {
    if (current === generation) {
      error.value = errorMessage(caught)
    }
  } finally {
    if (current === generation) {
      isLoading.value = false
    }
  }
}

watch(open, (isOpen) => {
  if (!isOpen) {
    isAddMenuOpen.value = false
    generation++
    return
  }
  if (props.product) {
    void load(props.product.id)
  }
})
</script>

<template>
  <DashboardDrawer v-model:open="open" :title="t('dashboard.products.manageAlternatives')">
    <div v-if="product" class="flex flex-col">
      <section class="flex flex-col gap-4 px-6 py-4" aria-labelledby="alt-main-title">
        <h3 id="alt-main-title" class="rounded-xl bg-surface px-3 py-3 text-h4 text-ink">
          {{ t('dashboard.products.mainPart') }}
        </h3>
        <ProductSummaryCard
          :name="product.name"
          :number="product.partNumber"
          :type="product.type"
          :origin="product.origin"
        />
      </section>
      <section class="flex flex-col gap-4 px-6 py-4" aria-labelledby="alt-list-title">
        <h3 id="alt-list-title" class="rounded-xl bg-surface px-3 py-3 text-h4 text-ink">
          {{ t('dashboard.products.alternatives') }}
        </h3>
        <ProductSummaryCard
          v-for="alternative in alternatives"
          :key="alternative.id"
          :name="alternative.name"
          :number="alternative.number"
          :type="alternative.type"
          :origin="alternative.origin"
        />
        <p v-if="error" class="text-body-sm text-error" role="alert">{{ error }}</p>
        <p v-else-if="isLoading" class="text-body-sm text-secondary" role="status">
          {{ t('dashboard.products.alternativesLoading') }}
        </p>
        <p v-else-if="!alternatives.length" class="text-body-sm text-secondary">
          {{ t('dashboard.products.noAlternatives') }}
        </p>
        <div class="relative">
          <BaseButton
            variant="outline"
            block
            data-add-alternative-trigger
            :aria-expanded="isAddMenuOpen"
            @click="isAddMenuOpen = !isAddMenuOpen"
          >
            <template #icon><AddIcon class="size-5" aria-hidden="true" /></template>
            {{ t('dashboard.products.addAnotherAlternative') }}
          </BaseButton>
          <AddAlternativeMenu
            v-model:open="isAddMenuOpen"
            @choose="emit('addAlternative', $event)"
          />
        </div>
      </section>
    </div>
  </DashboardDrawer>
</template>
