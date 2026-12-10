<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import BuildingIcon from '@/assets/icons/building-03--stroke-rounded.svg'
import FileIcon from '@/assets/icons/file-02--solid-rounded.svg'
import EditIcon from '@/assets/icons/pencil-edit-02--solid-rounded.svg'
import ViewIcon from '@/assets/icons/view--solid-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import AccountDetailList from '@/components/account/AccountDetailList.vue'
import CompanyInfoForm, { type CompanyFormValues } from '@/components/account/CompanyInfoForm.vue'
import ResultDialog from '@/components/shop/ResultDialog.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { openProtectedFile } from '@/composables/useProtectedFile'
import {
  cancelChangeRequest,
  requestDocumentChange,
  requestProfileChange,
} from '@/services/api/account'
import {
  acceptedExtensions,
  DEFAULT_REGISTRATION_REQUIREMENTS,
  fetchRegistrationRequirements,
  type RegistrationRequirements,
} from '@/services/api/auth'
import { ApiError } from '@/services/api/client'
import { useAuthStore } from '@/stores/auth'

/**
 * «معلومات المؤسسة»: the company details and the documents on file. Changes are a request to the
 * admin (`POST traders/me/change-requests/profile`): nothing changes until it is approved, one
 * request at a time, and a waiting request can be withdrawn. A document's pencil picks a file that
 * goes alone in such a request (the details form has no documents).
 */
const { t, locale } = useI18n()
const auth = useAuthStore()
const errorMessage = useApiErrorMessage()
const { formatDateTime } = useDateTime()

const isEditing = ref(false)
const isSaving = ref(false)
const isSentOpen = ref(false)
const formError = ref('')
const serverErrors = ref<Partial<Record<keyof CompanyFormValues, string>>>({})
const cancellingId = ref<number | null>(null)
const listError = ref('')

const company = computed<CompanyFormValues>(() => ({
  name: auth.account?.organization.name ?? '',
  commercialRegister: auth.account?.organization.commercial_register ?? '',
  taxNumber: auth.account?.organization.vat_number ?? '',
  nationalAddress: auth.account?.organization.national_address ?? '',
  unifiedNumber: auth.account?.organization.unified_number ?? '',
}))

/** The design's four lines: name, unified number, VAT number and national address. */
const details = computed(() => [
  { label: t('account.company.name'), value: company.value.name },
  { label: t('account.company.unifiedNumber'), value: company.value.unifiedNumber, ltr: true },
  { label: t('account.company.taxNumber'), value: company.value.taxNumber, ltr: true },
  { label: t('account.company.nationalAddress'), value: company.value.nationalAddress },
])

const documents = computed(() => auth.account?.documents ?? [])

/** The design's names for the documents («السجل التجاري»…); another type keeps the API's label. */
const DOCUMENT_KINDS: Readonly<Record<string, string>> = {
  commercial_register: 'account.company.documentKinds.commercialRegister',
  vat_certificate: 'account.company.documentKinds.taxRegister',
  national_address: 'account.company.documentKinds.nationalAddress',
}

function documentName(document: { type: string; type_label: string }): string {
  const key = DOCUMENT_KINDS[document.type]
  return key ? t(key) : document.type_label
}

/** Where the document's file is served, when it has one (C-286). */
function documentUrl(document: { type: string; url?: string | null }): string | null {
  const file = auth.account?.document_files?.[document.type]
  return file ? (file.has_file ? file.url : null) : (document.url ?? null)
}

const openingType = ref<string | null>(null)

/** The file is served with the token only: it opens from a downloaded copy, in a new tab. */
async function openDocument(document: { type: string; url?: string | null }): Promise<void> {
  if (openingType.value) {
    return
  }
  openingType.value = document.type
  listError.value = ''
  try {
    await openProtectedFile(async () => documentUrl(document))
  } catch (caught) {
    listError.value = errorMessage(caught)
  } finally {
    openingType.value = null
  }
}

const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
/** The document whose pencil was pressed, then the one being sent. */
const replacingType = ref<string | null>(null)
const uploadingType = ref<string | null>(null)
/** The picker offers the API's types; the picked file is checked against the current limits. */
const accept = acceptedExtensions(DEFAULT_REGISTRATION_REQUIREMENTS.accepted_types).join(',')
let limits: Promise<RegistrationRequirements> | null = null

/** The size limit is an admin setting: read once, the API's defaults if it cannot be read. */
function documentLimits(): Promise<RegistrationRequirements> {
  limits ??= fetchRegistrationRequirements()
    .then((read) =>
      read.max_file_kb > 0 && acceptedExtensions(read.accepted_types).length
        ? read
        : DEFAULT_REGISTRATION_REQUIREMENTS,
    )
    .catch(() => {
      limits = null
      return DEFAULT_REGISTRATION_REQUIREMENTS
    })
  return limits
}

/** Why the file cannot go (its type or size), as registration says it; `''` when it can. */
function fileRefusal(file: File, requirements: RegistrationRequirements): string {
  const extensions = acceptedExtensions(requirements.accepted_types)
  const extension = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`
  if (!extensions.includes(extension)) {
    const names = [...new Set(extensions.map((name) => name.slice(1)))]
      .filter((name) => name !== 'jpeg')
      .map((name) => name.toUpperCase())
    const types = new Intl.ListFormat(locale.value, { type: 'disjunction' }).format(names)
    return t('auth.errors.fileType', { types })
  }
  if (file.size > requirements.max_file_kb * 1024) {
    return t('auth.errors.fileSize', {
      size: Math.round((requirements.max_file_kb / 1024) * 10) / 10,
    })
  }
  return ''
}

function pickReplacement(document: { type: string }): void {
  if (uploadingType.value || !fileInput.value) {
    return
  }
  replacingType.value = document.type
  void documentLimits()
  fileInput.value.value = ''
  fileInput.value.click()
}

/**
 * Sends the picked file as a change request: the waiting request then shows above the details,
 * as one sent from the form does. A refusal (`409 change_request_open`, `422` on the file) shows
 * in the card's error line.
 */
async function replaceDocument(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  const type = replacingType.value
  input.value = ''
  replacingType.value = null
  if (!file || !type || uploadingType.value) {
    return
  }
  uploadingType.value = type
  listError.value = ''
  try {
    const refusal = fileRefusal(file, await documentLimits())
    if (refusal) {
      listError.value = refusal
      return
    }
    auth.account = (await requestDocumentChange(type, file)).data
    isSentOpen.value = true
  } catch (caught) {
    const fieldError =
      caught instanceof ApiError
        ? (caught.fieldErrors[`documents.${type}`]?.[0] ?? caught.fieldErrors.documents?.[0])
        : undefined
    listError.value = fieldError ?? errorMessage(caught)
  } finally {
    uploadingType.value = null
  }
}

const pendingRequests = computed(() => auth.account?.pending_change_requests ?? [])

const FIELDS: Record<string, keyof CompanyFormValues> = {
  organization_name: 'name',
  commercial_register: 'commercialRegister',
  vat_number: 'taxNumber',
  national_address: 'nationalAddress',
  unified_number: 'unifiedNumber',
}

function startEditing(): void {
  formError.value = ''
  serverErrors.value = {}
  isEditing.value = true
}

async function save(values: CompanyFormValues): Promise<void> {
  if (isSaving.value) {
    return
  }
  isSaving.value = true
  formError.value = ''
  serverErrors.value = {}
  const form = new FormData()
  form.append('organization_name', values.name)
  form.append('commercial_register', values.commercialRegister)
  form.append('vat_number', values.taxNumber)
  // Spec 023 §11; an empty value would be ignored anyway.
  form.append('national_address', values.nationalAddress)
  form.append('unified_number', values.unifiedNumber)
  try {
    const reply = await requestProfileChange(form)
    auth.account = reply.data
    isEditing.value = false
    isSentOpen.value = true
  } catch (caught) {
    const found: Partial<Record<keyof CompanyFormValues, string>> = {}
    if (caught instanceof ApiError) {
      for (const [field, key] of Object.entries(FIELDS)) {
        const message = caught.fieldErrors[field]?.[0]
        if (message) {
          found[key] = message
        }
      }
    }
    serverErrors.value = found
    formError.value = Object.keys(found).length ? '' : errorMessage(caught)
  } finally {
    isSaving.value = false
  }
}

async function withdraw(id: number): Promise<void> {
  cancellingId.value = id
  listError.value = ''
  try {
    auth.account = (await cancelChangeRequest(id)).data
  } catch (caught) {
    listError.value = errorMessage(caught)
  } finally {
    cancellingId.value = null
  }
}
</script>

<template>
  <AccountCard :title="t('account.company.title')" :icon="BuildingIcon" heading-id="company-title">
    <template #action>
      <BaseButton variant="soft" :disabled="!auth.account" @click="startEditing">
        {{ t('account.edit') }}
      </BaseButton>
    </template>

    <p
      v-if="listError"
      class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ listError }}
    </p>
    <ul v-if="pendingRequests.length" class="mb-4 flex flex-col gap-3">
      <li
        v-for="request in pendingRequests"
        :key="request.id"
        class="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-orange/10 p-3"
      >
        <span class="flex flex-col gap-1">
          <span class="text-body-sm text-orange">
            {{ t('account.company.pendingChange', { kind: request.kind_label }) }}
          </span>
          <span class="text-caption text-secondary">
            {{ t('account.company.requestedAt', { date: formatDateTime(request.created_at) }) }}
          </span>
        </span>
        <BaseButton
          variant="soft"
          size="sm"
          :loading="cancellingId === request.id"
          @click="withdraw(request.id)"
        >
          {{ t('account.company.withdrawChange') }}
        </BaseButton>
      </li>
    </ul>

    <AccountDetailList v-if="auth.account" :items="details">
      <div v-if="documents.length" class="flex flex-col gap-1 border-t border-line pt-3">
        <dt class="text-body-sm text-secondary">{{ t('account.company.documents') }}</dt>
        <dd>
          <ul class="flex flex-wrap gap-3">
            <li
              v-for="document in documents"
              :key="document.type"
              class="flex h-12 items-center gap-6 rounded-lg bg-surface p-3"
              :title="document.original_name"
            >
              <span class="flex items-center gap-1">
                <span class="grid size-6 place-items-center rounded-lg bg-white p-1 text-secondary">
                  <FileIcon class="size-4" aria-hidden="true" />
                </span>
                <span class="text-body-sm text-primary">{{ documentName(document) }}</span>
              </span>
              <span class="flex items-center gap-2 text-primary">
                <button
                  type="button"
                  class="transition-opacity hover:opacity-70 aria-busy:opacity-50"
                  :aria-label="
                    t('account.company.replaceDocument', { name: documentName(document) })
                  "
                  :aria-busy="uploadingType === document.type || undefined"
                  @click="pickReplacement(document)"
                >
                  <EditIcon class="size-4" aria-hidden="true" />
                </button>
                <button
                  v-if="documentUrl(document)"
                  type="button"
                  class="transition-opacity hover:opacity-70 aria-busy:opacity-50"
                  :aria-label="t('account.company.viewDocument', { name: documentName(document) })"
                  :aria-busy="openingType === document.type || undefined"
                  @click="openDocument(document)"
                >
                  <ViewIcon class="size-4" aria-hidden="true" />
                </button>
              </span>
            </li>
          </ul>
          <input
            ref="fileInput"
            type="file"
            class="hidden"
            :accept="accept"
            @change="replaceDocument"
          />
        </dd>
      </div>
    </AccountDetailList>
    <p v-else class="py-6 text-center text-body-md text-secondary" role="status">
      {{ t('account.loading') }}
    </p>
  </AccountCard>

  <BaseModal
    tone="surface"
    panel-class="max-w-[582px] px-5 pt-14 pb-8 sm:px-10"
    title-class="mb-6 text-h2"
    close-class="top-3 start-2.5"
    v-model:open="isEditing"
    :dismissible="!isSaving"
    :title="t('account.company.formTitle')"
  >
    <p
      v-if="formError"
      class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ formError }}
    </p>
    <CompanyInfoForm
      v-if="isEditing"
      :company="company"
      :loading="isSaving"
      :server-errors="serverErrors"
      @save="save"
    />
  </BaseModal>

  <ResultDialog
    v-model:open="isSentOpen"
    :message="t('account.review.title')"
    :description="t('account.review.subtitle')"
    :action-label="t('account.review.ok')"
    @action="isSentOpen = false"
  />
</template>
