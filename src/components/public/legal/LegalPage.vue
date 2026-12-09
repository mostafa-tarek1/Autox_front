<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import PageHero from '@/components/layout/PageHero.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import {
  fetchLegalPage,
  toLegalSections,
  type ApiLegalPage,
  type LegalPageKey,
} from '@/services/api/legal'
import { hasRichText, parseRichHtml } from '@/services/api/richHtml'

import LegalDocument from './LegalDocument.vue'

/**
 * «الشروط والأحكام» and «سياسة الخصوصية» as the admin wrote them, read once mounted and again in
 * another language. The pre-rendered page shows the title and waits for the text.
 */
const props = defineProps<{ page: LegalPageKey; title: string }>()
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()

const content = ref<ApiLegalPage | null>(null)
const isLoading = ref(true)
const error = ref('')
let generation = 0

async function load(): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  try {
    const answer = await fetchLegalPage(props.page)
    if (current === generation) {
      content.value = answer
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

onMounted(load)
watch(locale, load)

const sections = computed(() => (content.value ? toLegalSections(content.value) : []))
const intro = computed(() => {
  const nodes = parseRichHtml(content.value?.desc1)
  return hasRichText(nodes) ? nodes : []
})
</script>

<template>
  <PageHero :title="content?.main_title || title" />
  <div
    v-if="error"
    class="page-container mt-10 flex flex-col items-center gap-4 rounded-3xl bg-white p-8 text-center"
    role="alert"
  >
    <p class="flex items-center gap-2 text-body-md text-ink">
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ error }}
    </p>
    <BaseButton variant="outline" @click="load">{{ t('shop.payment.retry') }}</BaseButton>
  </div>
  <p
    v-else-if="isLoading && !content"
    class="page-container pt-10 text-center text-body-md text-secondary"
    role="status"
  >
    {{ t('public.legal.loading') }}
  </p>
  <LegalDocument v-else-if="content" :sections="sections" :intro="intro" />
</template>
