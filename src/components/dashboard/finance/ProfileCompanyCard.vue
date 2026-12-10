<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import BuildingIcon from '@/assets/icons/building-03--stroke-rounded.svg'
import FileIcon from '@/assets/icons/file-02--solid-rounded.svg'
import EditIcon from '@/assets/icons/pencil-edit-02--solid-rounded.svg'
import ViewIcon from '@/assets/icons/view--solid-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import AccountDetailList from '@/components/account/AccountDetailList.vue'
import CompanyInfoForm, { type CompanyFormValues } from '@/components/account/CompanyInfoForm.vue'
import DocumentTile from '@/components/auth/DocumentTile.vue'
import ProfilePendingNotice from '@/components/dashboard/finance/ProfilePendingNotice.vue'
import ResultDialog from '@/components/shop/ResultDialog.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { openProtectedFile } from '@/composables/useProtectedFile'
import { ApiError } from '@/services/api/client'
import {
  cancelSupplierChangeRequest,
  requestSupplierProfileChange,
  type SupplierDocument,
  type SupplierDocumentType,
  type SupplierMe,
} from '@/services/api/supplier/account'
import { supplierApiBlob } from '@/services/api/supplier/client'

/**
 * «معلومات المؤسسة» of the supplier profile (Figma 800:9646), as the trader's card draws it: the
 * design's four lines and the documents on file, from `GET supplier/me` (025 §17). Changes are a
 * request to the admin (025 §18): the old details stay until it is approved, one request at a
 * time, and a waiting one can be withdrawn. The VAT number is the admin's only. A document is
 * replaced from the same form (its pencil opens it): the design has no upload there.
 */
const props = defineProps<{ me: SupplierMe | null }>()
const emit = defineEmits<{ changed: [] }>()
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()

const isEditing = ref(false)
const isSaving = ref(false)
const isSentOpen = ref(false)
const formError = ref('')
const listError = ref('')
const serverErrors = ref<Partial<Record<keyof CompanyFormValues, string>>>({})

const company = computed<CompanyFormValues>(() => ({
  name: props.me?.organization_name ?? '',
  commercialRegister: props.me?.commercial_register ?? '',
  taxNumber: props.me?.vat_number ?? '',
  nationalAddress: props.me?.national_address ?? '',
  unifiedNumber: props.me?.unified_number ?? '',
}))

/** The design's four lines: name, unified number, VAT number and national address. */
const details = computed(() => [
  { label: t('account.company.name'), value: company.value.name },
  { label: t('account.company.unifiedNumber'), value: company.value.unifiedNumber, ltr: true },
  { label: t('account.company.taxNumber'), value: company.value.taxNumber, ltr: true },
  { label: t('account.company.nationalAddress'), value: company.value.nationalAddress },
])

const documents = computed(() => props.me?.documents ?? [])

/** The design's names for the documents («السجل التجاري»…), as on the trader's card. */
const DOCUMENT_KINDS: Readonly<Record<SupplierDocumentType, string>> = {
  commercial_register: 'account.company.documentKinds.commercialRegister',
  vat_certificate: 'account.company.documentKinds.taxRegister',
  national_address: 'account.company.documentKinds.nationalAddress',
}

function documentName(document: Pick<SupplierDocument, 'type' | 'type_label'>): string {
  const key = DOCUMENT_KINDS[document.type] as string | undefined
  return key ? t(key) : document.type_label
}

const openingType = ref<SupplierDocumentType | null>(null)

/** The file is served with the supplier's token: it opens from a downloaded copy, in a new tab. */
async function openDocument(document: SupplierDocument): Promise<void> {
  if (openingType.value || !document.url) {
    return
  }
  openingType.value = document.type
  listError.value = ''
  try {
    await openProtectedFile(async () => document.url, supplierApiBlob)
  } catch (caught) {
    listError.value = errorMessage(caught)
  } finally {
    openingType.value = null
  }
}

/** A waiting request for the company's details or documents (the contact's show on the other card). */
const pendingProfile = computed(() => {
  const pending = props.me?.pending_changes?.profile
  if (!pending) {
    return null
  }
  const ownFields = pending.fields.some((field) => field !== 'contact_name' && field !== 'email')
  return ownFields || pending.documents.length > 0 ? pending : null
})

/** The replacement files picked in the form, by type. */
const files = reactive<Record<SupplierDocumentType, File | null>>({
  commercial_register: null,
  vat_certificate: null,
  national_address: null,
})
const fileErrors = ref<Partial<Record<SupplierDocumentType, string>>>({})

/** The tile's own limit; the API checks the real one (the trader documents' size). */
const MAX_FILE_MB = 5

/** A file the tile refused before sending: too large, or not PNG, JPG or PDF. */
function rejectFile(type: SupplierDocumentType, reason: 'size' | 'type'): void {
  const types = new Intl.ListFormat(locale.value, { type: 'disjunction' }).format([
    'PNG',
    'JPG',
    'PDF',
  ])
  fileErrors.value = {
    ...fileErrors.value,
    [type]:
      reason === 'size'
        ? t('auth.errors.fileSize', { size: MAX_FILE_MB })
        : t('auth.errors.fileType', { types }),
  }
}

function startEditing(): void {
  formError.value = ''
  serverErrors.value = {}
  fileErrors.value = {}
  files.commercial_register = null
  files.vat_certificate = null
  files.national_address = null
  isEditing.value = true
}

const FIELDS: Record<string, keyof CompanyFormValues> = {
  organization_name: 'name',
  commercial_register: 'commercialRegister',
  national_address: 'nationalAddress',
  unified_number: 'unifiedNumber',
}

/**
 * Sends what differs from the details in force, with the files picked; the API keeps only what
 * changed and says so when nothing did (`nothing_to_change`).
 */
async function save(values: CompanyFormValues): Promise<void> {
  if (isSaving.value) {
    return
  }
  isSaving.value = true
  formError.value = ''
  serverErrors.value = {}
  fileErrors.value = {}
  const form = new FormData()
  for (const [field, key] of Object.entries(FIELDS)) {
    if (values[key] !== company.value[key]) {
      form.append(field, values[key])
    }
  }
  for (const [type, file] of Object.entries(files)) {
    if (file) {
      form.append(`documents[${type}]`, file)
    }
  }
  try {
    await requestSupplierProfileChange(form)
    isEditing.value = false
    isSentOpen.value = true
    emit('changed')
  } catch (caught) {
    const found: Partial<Record<keyof CompanyFormValues, string>> = {}
    const foundFiles: Partial<Record<SupplierDocumentType, string>> = {}
    if (caught instanceof ApiError) {
      for (const [field, key] of Object.entries(FIELDS)) {
        const message = caught.fieldErrors[field]?.[0]
        if (message) {
          found[key] = message
        }
      }
      for (const type of Object.keys(files) as SupplierDocumentType[]) {
        const message = caught.fieldErrors[`documents.${type}`]?.[0]
        if (message) {
          foundFiles[type] = message
        }
      }
    }
    serverErrors.value = found
    fileErrors.value = foundFiles
    const shown = Object.keys(found).length + Object.keys(foundFiles).length
    formError.value = shown ? '' : errorMessage(caught)
  } finally {
    isSaving.value = false
  }
}

const cancellingId = ref<number | null>(null)

async function withdraw(id: number): Promise<void> {
  if (cancellingId.value) {
    return
  }
  cancellingId.value = id
  listError.value = ''
  try {
    await cancelSupplierChangeRequest(id)
  } catch (caught) {
    listError.value = errorMessage(caught)
  } finally {
    cancellingId.value = null
    // Withdrawn, or decided meanwhile (`409 not_cancellable`): either way the page reads it again.
    emit('changed')
  }
}
</script>

<template>
  <AccountCard :title="t('account.company.title')" :icon="BuildingIcon" heading-id="company-title">
    <template #action>
      <BaseButton variant="soft" :disabled="!me" @click="startEditing">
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
    <ProfilePendingNotice
      v-if="pendingProfile"
      :text="t('dashboard.supplierProfile.pendingProfile')"
      :created-at="pendingProfile.created_at"
      :loading="cancellingId === pendingProfile.id"
      @cancel="withdraw(pendingProfile.id)"
    />
    <AccountDetailList v-if="me" :items="details">
      <div v-if="documents.length" class="flex flex-col gap-1 border-t border-line pt-3">
        <dt class="text-body-sm text-secondary">{{ t('account.company.documents') }}</dt>
        <dd>
          <ul class="flex flex-wrap gap-3">
            <li
              v-for="document in documents"
              :key="document.type"
              class="flex h-12 items-center gap-6 rounded-lg bg-surface p-3"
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
                  class="transition-opacity hover:opacity-70"
                  :aria-label="
                    t('account.company.replaceDocument', { name: documentName(document) })
                  "
                  @click="startEditing"
                >
                  <EditIcon class="size-4" aria-hidden="true" />
                </button>
                <button
                  v-if="document.url"
                  type="button"
                  class="transition-opacity hover:opacity-70 aria-busy:opacity-50"
                  :aria-label="t('account.company.viewDocument', { name: documentName(document) })"
                  :aria-busy="openingType === document.type || undefined"
                  @click="openDocument(document)"
                >
                  <ViewIcon class="size-4" aria-hidden="true" />
                </button>
                <span v-else class="text-caption text-secondary">
                  {{ t('dashboard.supplierProfile.noDocument') }}
                </span>
              </span>
            </li>
          </ul>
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
      :optional-fields="['nationalAddress', 'unifiedNumber']"
      tax-locked
      @save="save"
    >
      <!-- Not in the design: a document is replaced here, each one optional. -->
      <fieldset class="flex flex-col gap-3">
        <legend class="mb-3 text-body-md text-ink">
          {{ t('dashboard.supplierProfile.replaceDocuments') }}
        </legend>
        <div class="grid gap-3 sm:grid-cols-3">
          <div
            v-for="type in Object.keys(files) as SupplierDocumentType[]"
            :key="type"
            class="flex flex-col gap-1"
          >
            <DocumentTile
              v-model="files[type]"
              :max-size-mb="MAX_FILE_MB"
              :label="documentName({ type, type_label: '' })"
              :invalid="Boolean(fileErrors[type])"
              @rejected="rejectFile(type, $event)"
            />
            <p v-if="fileErrors[type]" class="text-caption text-error" role="alert">
              {{ fileErrors[type] }}
            </p>
          </div>
        </div>
      </fieldset>
    </CompanyInfoForm>
  </BaseModal>

  <ResultDialog
    v-model:open="isSentOpen"
    :message="t('account.review.title')"
    :description="t('account.review.subtitle')"
    :action-label="t('account.review.ok')"
    @action="isSentOpen = false"
  />
</template>
