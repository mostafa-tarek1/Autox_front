<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import DeleteIcon from '@/assets/icons/delete-01--stroke-rounded.svg'
import DashboardDrawer from '@/components/dashboard/shared/DashboardDrawer.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseChip from '@/components/ui/BaseChip.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import {
  fetchAlternatives,
  removeAlternative,
  type OfferAlternative,
  type SupplierProduct,
} from '@/services/api/supplier/products'
import { amount } from '@/services/api/types'

import AddAlternativeMenu from './AddAlternativeMenu.vue'
import ProductSummaryCard from './ProductSummaryCard.vue'

/**
 * "ادارة البدائل" side panel (976:10488): the main part, its alternatives, and "اضافة بديل اخر".
 * The alternatives are catalogue parts the API keeps for this offer (`GET …/alternatives`, C-101),
 * read each time the panel opens. Each shows the supplier's own offer on it (025 §14 `my_offer`):
 * its price and quantity, «غير متوفر» when that offer is paused, and «قيد المراجعة» for one of the
 * supplier's new parts the admin still reviews. The trash takes the part off the alternatives
 * (`DELETE …/alternatives/{part}`); the supplier's offer on it stays.
 */
const props = defineProps<{ product: SupplierProduct | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ addAlternative: [method: 'manual' | 'catalog'] }>()
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()

const alternatives = ref<OfferAlternative[]>([])
const isLoading = ref(false)
const error = ref('')
/** Why the last removal failed, or what the API said once it was done. */
const actionError = ref('')
const notice = ref('')
const removing = ref<number | null>(null)
const isAddMenuOpen = ref(false)
const listTitle = useTemplateRef<HTMLElement>('listTitle')
let generation = 0

async function load(offerId: number): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  actionError.value = ''
  notice.value = ''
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

async function remove(alternative: OfferAlternative): Promise<void> {
  const offerId = props.product?.id
  if (!offerId || removing.value !== null) {
    return
  }
  const current = generation
  removing.value = alternative.id
  actionError.value = ''
  notice.value = ''
  try {
    const { message, data } = await removeAlternative(offerId, alternative.id)
    if (current === generation) {
      alternatives.value = data.alternatives
      notice.value = message
      // The removed card took the focused button with it.
      listTitle.value?.focus()
    }
  } catch (caught) {
    if (current !== generation) {
      return
    }
    if (caught instanceof ApiError && caught.status === 404) {
      // Not linked any more (changed elsewhere): show the list as it is now.
      await load(offerId)
    }
    actionError.value = errorMessage(caught)
  } finally {
    removing.value = null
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

/**
 * The API's labels (the parts' names and countries) come in the UI language: an open panel reads
 * the alternatives again when it changes. The page reads the main part again.
 */
watch(locale, () => {
  if (open.value && props.product) {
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
        <h3
          id="alt-list-title"
          ref="listTitle"
          tabindex="-1"
          class="rounded-xl bg-surface px-3 py-3 text-h4 text-ink outline-none"
        >
          {{ t('dashboard.products.alternatives') }}
        </h3>
        <p v-if="actionError" class="text-body-sm text-error" role="alert">{{ actionError }}</p>
        <p v-else-if="notice" class="text-body-sm text-success" role="status">{{ notice }}</p>
        <ProductSummaryCard
          v-for="alternative in alternatives"
          :key="alternative.id"
          :name="alternative.name"
          :number="alternative.number"
          :type="alternative.type"
          :origin="alternative.origin"
        >
          <template #action>
            <button
              type="button"
              class="grid size-9 shrink-0 place-items-center rounded-lg bg-surface p-2 text-error transition-colors hover:bg-error/10 disabled:opacity-50"
              :aria-label="t('dashboard.products.removeAlternative', { part: alternative.number })"
              :disabled="removing !== null"
              :aria-busy="removing === alternative.id || undefined"
              @click="remove(alternative)"
            >
              <DeleteIcon class="size-5" aria-hidden="true" />
            </button>
          </template>
          <span
            v-if="alternative.status === 'pending' || alternative.my_offer?.is_active === false"
            class="flex flex-wrap gap-2"
          >
            <BaseChip v-if="alternative.status === 'pending'" tone="warning">
              {{ t('dashboard.products.inReview') }}
            </BaseChip>
            <BaseChip v-if="alternative.my_offer?.is_active === false">
              {{ t('dashboard.products.unavailable') }}
            </BaseChip>
          </span>
          <dl
            v-if="alternative.my_offer"
            class="grid w-full grid-cols-2 gap-3 border-t border-line pt-3"
          >
            <div class="flex flex-col gap-1">
              <dt class="text-body-sm text-secondary">
                {{ t('dashboard.products.columns.price') }}
              </dt>
              <dd>
                <PriceTag
                  :amount="amount(alternative.my_offer.price)"
                  decimals
                  class="text-h4 text-ink"
                />
              </dd>
            </div>
            <div class="flex flex-col gap-1">
              <dt class="text-body-sm text-secondary">
                {{ t('dashboard.products.columns.quantity') }}
              </dt>
              <dd class="text-h4 text-ink">
                {{ alternative.my_offer.quantity ?? t('dashboard.products.quantityUnset') }}
              </dd>
            </div>
          </dl>
          <p v-else class="text-body-sm text-secondary">
            {{ t('dashboard.products.noOfferOnAlternative') }}
          </p>
        </ProductSummaryCard>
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
