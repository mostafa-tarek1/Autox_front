<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import InfoIcon from '@/assets/icons/information-circle--solid-rounded.svg'
import LegalDocument from '@/components/public/legal/LegalDocument.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { formatFinanceDate } from '@/mocks/dashboard-finance'
import { supplierTerms } from '@/mocks/dashboard'
import { termsAndConditions } from '@/mocks/public'
import type { AppLocale } from '@/plugins/i18n'

/**
 * Supplier terms inside the dashboard (Figma 1314:13662). The terms are versioned: the current
 * version shows its number and date, and the supplier accepts it once (a new version asks again).
 */
const { t, locale } = useI18n()
const sections = computed(
  () => termsAndConditions[locale.value as AppLocale] ?? termsAndConditions.ar,
)

const acceptedVersion = ref(supplierTerms.acceptedVersion)
const isAccepted = computed(() => acceptedVersion.value === supplierTerms.version)
const isAccepting = ref(false)

async function accept(): Promise<void> {
  isAccepting.value = true
  // Mock request until the terms endpoint exists.
  await new Promise((resolve) => setTimeout(resolve, 400))
  acceptedVersion.value = supplierTerms.version
  isAccepting.value = false
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <section
      class="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6"
      aria-labelledby="terms-version-title"
    >
      <div class="flex flex-col gap-1">
        <h2 id="terms-version-title" class="text-h3 text-ink">
          {{ t('dashboard.terms.version', { version: supplierTerms.version }) }}
        </h2>
        <p class="text-body-sm text-secondary">
          {{
            t('dashboard.terms.publishedOn', { date: formatFinanceDate(supplierTerms.publishedOn) })
          }}
        </p>
      </div>
      <p v-if="isAccepted" class="flex items-center gap-2 text-body-md text-success" role="status">
        <TickIcon class="size-5 shrink-0" aria-hidden="true" />
        {{ t('dashboard.terms.accepted') }}
      </p>
      <div v-else class="flex flex-col gap-3 sm:items-end">
        <p class="flex items-center gap-2 text-body-sm text-orange">
          <InfoIcon class="size-4 shrink-0" aria-hidden="true" />
          {{ t('dashboard.terms.newVersion') }}
        </p>
        <BaseButton :loading="isAccepting" @click="accept">
          {{ t('dashboard.terms.accept') }}
        </BaseButton>
      </div>
    </section>
    <LegalDocument :sections="sections" embedded />
  </div>
</template>
