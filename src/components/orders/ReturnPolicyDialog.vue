<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import BaseModal from '@/components/ui/BaseModal.vue'
import { fetchShipments } from '@/services/api/orders'

interface PolicySection {
  title: string
  intro: string
  points: string[]
}

/**
 * "سياسة الاسترجاع" dialog (Figma 696:9786), opened from each order card. It shows the one policy
 * the admin sets (C-129), the `return_policy` of `order`'s shipments, read when it opens (once
 * per language); the fixed text below only when the API has none or cannot be reached.
 */
const props = defineProps<{ order?: string }>()
const open = defineModel<boolean>('open', { default: false })
const { t, tm, rt, locale } = useI18n()

const policy = ref<string | null>(null)
const isLoading = ref(false)
/** The language `policy` was read in. */
let readIn = ''
let generation = 0

async function readPolicy(order: string): Promise<void> {
  const language = locale.value
  if (readIn === language) {
    return
  }
  const current = ++generation
  isLoading.value = true
  try {
    const { return_policy } = await fetchShipments(order)
    if (current === generation) {
      policy.value = return_policy?.trim() || null
      readIn = language
    }
  } catch {
    // The fixed text stands in; the next opening asks again.
    if (current === generation) {
      policy.value = null
    }
  } finally {
    if (current === generation) {
      isLoading.value = false
    }
  }
}

watch(
  [open, () => props.order, locale],
  ([isOpen, order]) => {
    if (isOpen && order) {
      void readPolicy(order)
    }
  },
  { immediate: true },
)

function sections(): PolicySection[] {
  const raw = tm('orders.returnPolicy.sections') as unknown as Array<Record<string, unknown>>
  return raw.map((section) => ({
    title: rt(section.title as never),
    intro: rt(section.intro as never),
    points: (section.points as unknown[]).map((point) => rt(point as never)),
  }))
}
</script>

<template>
  <BaseModal
    v-model:open="open"
    :title="t('orders.returnPolicy.title')"
    panel-class="max-w-[952px] px-6 pt-[72px] pb-10 sm:px-10"
    title-class="mb-6 text-h2"
  >
    <p v-if="isLoading" class="text-body-sm text-secondary" role="status">
      {{ t('orders.returnPolicy.loading') }}
    </p>
    <!-- The admin's text keeps its own line breaks. -->
    <p v-else-if="policy" class="text-body-sm whitespace-pre-line text-ink">{{ policy }}</p>
    <div v-else class="flex flex-col gap-6">
      <section v-for="section in sections()" :key="section.title" class="flex flex-col gap-3">
        <h3 class="text-h4 text-ink">{{ section.title }}</h3>
        <div class="text-body-sm text-ink">
          <p v-if="section.intro">{{ section.intro }}</p>
          <ul class="list-disc ps-5">
            <li v-for="point in section.points" :key="point">{{ point }}</li>
          </ul>
        </div>
      </section>
    </div>
  </BaseModal>
</template>
