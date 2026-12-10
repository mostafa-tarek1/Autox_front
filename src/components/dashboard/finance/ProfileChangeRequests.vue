<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import HistoryIcon from '@/assets/icons/time-04--stroke-standard.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import {
  cancelSupplierChangeRequest,
  fetchSupplierChangeRequests,
  type SupplierChangeRequest,
  type SupplierChangeRequestStatus,
} from '@/services/api/supplier/account'

/**
 * «طلبات تعديل البيانات» (not in the design, 025 §18): the supplier's requests to the admin,
 * newest first, each with what it changes (before → after), the documents it sends, its state in
 * the API's words, why it was refused, and «سحب الطلب» while it waits. Hidden until there is one.
 * The page reads it again (`reload`) after a change from the cards above.
 */
const emit = defineEmits<{ changed: [] }>()
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()
const { formatDateTime } = useDateTime()

const requests = ref<SupplierChangeRequest[]>([])
const page = ref(1)
const lastPage = ref(1)
const isLoading = ref(false)
const error = ref('')

let generation = 0

/** The first page again, or the next one after those shown (`more`). */
async function load(more = false): Promise<void> {
  const current = ++generation
  const next = more ? page.value + 1 : 1
  isLoading.value = true
  error.value = ''
  try {
    const read = await fetchSupplierChangeRequests(next)
    if (current !== generation) {
      return
    }
    requests.value = more ? [...requests.value, ...read.change_requests] : read.change_requests
    page.value = read.meta.current_page
    lastPage.value = read.meta.last_page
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

onMounted(() => load())
defineExpose({ reload: () => load() })
/**
 * The API's labels (each request's kind, state, fields and documents) come in the UI language:
 * read the list again from its first page when it changes. The cards' forms are not touched.
 */
watch(locale, () => load())

/** «السجل التجاري والسجل الضريبي», in the UI language. */
function listNames(names: string[]): string {
  return new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(names)
}

const tones: Record<SupplierChangeRequestStatus, string> = {
  pending: 'bg-orange/10 text-waiting',
  approved: 'bg-success/10 text-success',
  rejected: 'bg-error/15 text-error',
  cancelled: 'bg-surface text-secondary',
}

const cancellingId = ref<number | null>(null)

async function withdraw(id: number): Promise<void> {
  if (cancellingId.value) {
    return
  }
  cancellingId.value = id
  error.value = ''
  try {
    await cancelSupplierChangeRequest(id)
  } catch (caught) {
    error.value = errorMessage(caught)
  } finally {
    cancellingId.value = null
    // Withdrawn, or decided meanwhile (`409 not_cancellable`): the cards and this list read it again.
    emit('changed')
  }
}
</script>

<template>
  <AccountCard
    v-if="requests.length || error"
    :title="t('dashboard.supplierProfile.history.title')"
    :icon="HistoryIcon"
    heading-id="change-requests-title"
  >
    <p
      v-if="error"
      class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ error }}
    </p>
    <ul class="flex flex-col gap-3">
      <li
        v-for="request in requests"
        :key="request.id"
        class="flex flex-col gap-3 rounded-lg border border-line p-3"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span class="flex flex-col gap-1">
            <span class="text-body-md text-ink">{{ request.kind_label }}</span>
            <span class="text-caption text-secondary">
              {{ t('account.company.requestedAt', { date: formatDateTime(request.created_at) }) }}
            </span>
          </span>
          <span class="flex items-center gap-3">
            <span
              class="inline-flex h-8 items-center rounded-full p-2 text-sm leading-4 whitespace-nowrap"
              :class="tones[request.status]"
            >
              {{ request.status_label }}
            </span>
            <BaseButton
              v-if="request.status === 'pending'"
              variant="soft"
              size="sm"
              :loading="cancellingId === request.id"
              @click="withdraw(request.id)"
            >
              {{ t('account.company.withdrawChange') }}
            </BaseButton>
          </span>
        </div>
        <dl v-if="request.changes.length" class="flex flex-col gap-1 text-body-sm">
          <div v-for="change in request.changes" :key="change.field" class="flex flex-wrap gap-1">
            <dt class="text-secondary">{{ change.label }}:</dt>
            <dd class="wrap-anywhere text-ink">
              <bdi>{{ change.old || '—' }}</bdi>
              <!-- Before, then after, in the reading direction. -->
              <span class="px-1 text-secondary" aria-hidden="true"
                ><span class="rtl:hidden">→</span><span class="ltr:hidden">←</span></span
              >
              <span class="sr-only">{{ t('dashboard.supplierProfile.history.to') }}</span>
              <bdi>{{ change.new || '—' }}</bdi>
            </dd>
          </div>
        </dl>
        <p v-if="request.documents.length" class="text-body-sm text-secondary">
          {{
            t('dashboard.supplierProfile.history.documents', {
              names: listNames(request.documents.map((document) => document.type_label)),
            })
          }}
        </p>
        <p v-if="request.reason" class="text-body-sm text-error">
          {{ t('dashboard.supplierProfile.history.reason', { reason: request.reason }) }}
        </p>
      </li>
    </ul>
    <BaseButton
      v-if="page < lastPage"
      variant="soft"
      class="self-center"
      :loading="isLoading"
      @click="load(true)"
    >
      {{ t('dashboard.supplierProfile.history.more') }}
    </BaseButton>
  </AccountCard>
</template>
