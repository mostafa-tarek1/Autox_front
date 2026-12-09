<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import InfoIcon from '@/assets/icons/information-circle--solid-rounded.svg'
import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { ApiError } from '@/services/api/client'
import {
  acceptSupplierTerms,
  fetchSupplierTerms,
  termsBody,
  type SupplierTerms,
} from '@/services/api/supplier/terms'
import { useSupplierSessionStore } from '@/stores/supplierSession'

/**
 * Supplier terms inside the dashboard (Figma 1314:13662), from `GET supplier/terms`: the published
 * version, its date and text, and whether the supplier accepted it. Accepting sends the version
 * shown; a newer one published meanwhile (`409`) is read and shown instead. Read once mounted, as
 * the page is pre-rendered without a session. The text is plain (the admin's textarea): its lines
 * are kept as written, in the UI language (Urdu falls back to the binding Arabic).
 */
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()
const { formatDate } = useDateTime()
const session = useSupplierSessionStore()

const terms = ref<SupplierTerms | null>(null)
const loadError = ref('')
const isAccepting = ref(false)
const acceptError = ref('')

const body = computed(() => (terms.value ? termsBody(terms.value, locale.value) : ''))

async function load(): Promise<void> {
  loadError.value = ''
  try {
    terms.value = await fetchSupplierTerms()
  } catch (error) {
    loadError.value = errorMessage(error)
  }
}

onMounted(load)

async function accept(): Promise<void> {
  if (!terms.value || isAccepting.value) {
    return
  }
  const { version } = terms.value
  isAccepting.value = true
  acceptError.value = ''
  try {
    await acceptSupplierTerms(version)
    terms.value = { ...terms.value, accepted: true }
    session.markTermsAccepted(version)
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      await load()
    } else {
      acceptError.value = errorMessage(error)
    }
  } finally {
    isAccepting.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div
      v-if="loadError"
      class="flex flex-col items-center gap-4 rounded-2xl bg-white p-6 text-center shadow-card"
      role="alert"
    >
      <p class="flex items-center gap-2 text-body-md text-ink">
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ loadError }}
      </p>
      <BaseButton variant="outline" @click="load">{{ t('shop.payment.retry') }}</BaseButton>
    </div>
    <p v-else-if="!terms" class="text-center text-body-md text-secondary" role="status">
      {{ t('public.legal.loading') }}
    </p>
    <template v-else>
      <section
        class="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6"
        aria-labelledby="terms-version-title"
      >
        <div class="flex flex-col gap-1">
          <h2 id="terms-version-title" class="text-h3 text-ink">
            {{ t('dashboard.terms.version', { version: terms.version }) }}
          </h2>
          <p class="text-body-sm text-secondary">
            {{ t('dashboard.terms.publishedOn', { date: formatDate(terms.published_at) }) }}
          </p>
        </div>
        <p
          v-if="terms.accepted"
          class="flex items-center gap-2 text-body-md text-success"
          role="status"
        >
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
          <p v-if="acceptError" class="text-body-sm text-error" role="alert">{{ acceptError }}</p>
        </div>
      </section>
      <article class="text-body-sm whitespace-pre-line text-ink">{{ body }}</article>
    </template>
  </div>
</template>
