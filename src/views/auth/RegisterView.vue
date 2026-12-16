<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import BuildingIcon from '@/assets/icons/building-03--stroke-rounded.svg'
import FileIcon from '@/assets/icons/file-02--stroke-rounded.svg'
import MailIcon from '@/assets/icons/mail-01--stroke-rounded.svg'
import UserIcon from '@/assets/icons/user--stroke-rounded.svg'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import DocumentTile from '@/components/auth/DocumentTile.vue'
import {
  isValidCommercialRegister,
  isValidEmail,
  isValidSaudiMobile,
  isValidUnifiedNumber,
  isValidVatNumber,
} from '@/components/auth/validation'
import PhoneField from '@/components/form/PhoneField.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { accountStatusRoute } from '@/router/authGuard'
import {
  acceptedExtensions,
  DEFAULT_REGISTRATION_REQUIREMENTS,
  fetchRegistrationRequirements,
  registerTrader,
  resubmitApplication,
  type RegistrationRequirements,
  type TraderApplication,
  type TraderDocumentType,
} from '@/services/api/auth'
import { ApiError } from '@/services/api/client'
import { readStoredToken, useAuthStore } from '@/stores/auth'

/**
 * Trader registration (`POST traders/register`, multipart): personal and company details, then
 * the documents, each marked required or optional. Which documents, their size limit and file
 * types come from `GET traders/registration-requirements` (the admin's settings). No address: the trader adds one later. The
 * server texts a code; its `otp_token` goes to the OTP screen through history state (never the
 * URL), and verifying it signs the trader in, under review. «هل لديك حساب؟ تسجيل الدخول» under the
 * form leads back to sign-in.
 *
 * `resubmit` (route `account-resubmit`, spec 022): a signed-in rejected trader the admin let
 * resubmit (`can_resubmit`) sends the form once more (`POST traders/me/resubmit`), prefilled from
 * `GET traders/me`, without the phone. The documents on file stay unless one is sent again.
 *
 * Server refusals come in the UI language: validation errors land on their fields, and so do the
 * refusals about one field (`data.code` `phone_registered`, `email_taken`…); the others
 * (`organization_registered`, `account_rejected`, `registration_not_possible`) above the button.
 */
const props = withDefaults(defineProps<{ resubmit?: boolean }>(), { resubmit: false })
const { t, locale } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const errorMessage = useApiErrorMessage()

type Field =
  | 'name'
  | 'phone'
  | 'email'
  | 'organization_name'
  | 'unified_number'
  | 'commercial_register'
  | 'vat_number'

const FIELDS: readonly Field[] = [
  'name',
  'phone',
  'email',
  'organization_name',
  'unified_number',
  'commercial_register',
  'vat_number',
]

const DOCUMENT_LABELS: Readonly<Record<string, string>> = {
  commercial_register: 'auth.register.documents.commercialRegister',
  vat_certificate: 'auth.register.documents.vatCertificate',
  national_address: 'auth.register.documents.nationalAddress',
}

/** Keys are the API's field names, so its 422 errors map one to one. */
const form = reactive<Record<Field, string>>({
  name: '',
  phone: '',
  email: '',
  organization_name: '',
  unified_number: '',
  commercial_register: '',
  vat_number: '',
})
/** Resubmission: the national address on file, sent again so it is kept (the form has no field). */
const nationalAddress = ref('')
const documents = reactive<Partial<Record<string, File | null>>>({})
/** The API's defaults until `registration-requirements` answers. */
const requirements = ref<RegistrationRequirements>(DEFAULT_REGISTRATION_REQUIREMENTS)
/** Resubmission: the document types already on file. */
const documentsOnFile = ref<string[]>([])

/** Resubmission waits for the account before it can be sent. */
const isLoading = ref(props.resubmit)
const submitted = ref(false)
const isSubmitting = ref(false)
/** A refusal that is not about one field. */
const formError = ref('')
/** `403` on resubmission: the admin closed it, or it was already used. */
const isClosed = ref(false)
/** A file the tile refused (size or type), or the server's `missing_documents`. */
const documentError = ref('')
/** The server's 422 messages by field (`documents.<type>` for a file), until it changes. */
const serverErrors = reactive<Record<string, string>>({})

watch(
  () => ({ ...form }),
  (now, before) => {
    for (const field of FIELDS) {
      if (now[field] !== before[field]) {
        delete serverErrors[field]
        if (!isClosed.value) {
          formError.value = ''
        }
      }
    }
  },
)

onMounted(async () => {
  void loadRequirements()
  if (props.resubmit) {
    await loadApplication()
  }
})

/** Unread, the defaults stay: the server checks the files again anyway. */
async function loadRequirements(): Promise<void> {
  try {
    const read = await fetchRegistrationRequirements()
    if (read.documents.length) {
      requirements.value = read
    }
  } catch {
    // Keep the defaults.
  }
}

const documentList = computed(() => requirements.value.documents)
const accept = computed(() => {
  const extensions = acceptedExtensions(requirements.value.accepted_types)
  return (extensions.length ? extensions : ['.png', '.jpg', '.jpeg', '.pdf']).join(',')
})
/** `max_file_kb` in MB, as the copy says it (5120 → 5). */
const maxSizeMb = computed(() => Math.round((requirements.value.max_file_kb / 1024) * 10) / 10)

function documentLabel(document: { type: string; label: string }): string {
  const key = DOCUMENT_LABELS[document.type as TraderDocumentType]
  return key ? t(key) : document.label
}

/**
 * The rejected application, from `GET traders/me`. Read once mounted (the pre-rendered page has
 * no session). A trader who cannot resubmit goes back to their status screen.
 */
async function loadApplication(): Promise<void> {
  if (!readStoredToken()) {
    await router.replace({ name: 'login' })
    return
  }
  try {
    const account = await auth.loadAccount()
    if (account.status !== 'rejected') {
      await router.replace(accountStatusRoute(account.status) ?? { name: 'home' })
      return
    }
    if (!account.can_resubmit) {
      await router.replace({ name: 'account-rejected' })
      return
    }
    Object.assign(form, {
      name: account.name,
      email: account.email ?? '',
      organization_name: account.organization.name,
      unified_number: account.organization.unified_number ?? '',
      commercial_register: account.organization.commercial_register,
      vat_number: account.organization.vat_number,
    })
    nationalAddress.value = account.organization.national_address ?? ''
    documentsOnFile.value = (account.documents ?? []).map((document) => document.type)
    isLoading.value = false
  } catch (error) {
    formError.value = errorMessage(error)
  }
}

/** Required documents neither picked nor (on resubmission) on file. */
const missingDocuments = computed(() =>
  documentList.value
    .filter(
      ({ type, required }) => required && !documents[type] && !documentsOnFile.value.includes(type),
    )
    .map(({ type }) => type),
)

function localError(field: Field): string {
  switch (field) {
    case 'name':
      return form.name.trim().length < 3 ? t('auth.errors.fullName') : ''
    case 'phone':
      return props.resubmit || isValidSaudiMobile(form.phone) ? '' : t('auth.errors.phone')
    case 'email':
      return isValidEmail(form.email) ? '' : t('auth.errors.email')
    case 'organization_name':
      return form.organization_name.trim().length < 2 ? t('auth.errors.companyName') : ''
    case 'unified_number':
      return isValidUnifiedNumber(form.unified_number) ? '' : t('auth.errors.unifiedNumber')
    case 'commercial_register':
      return isValidCommercialRegister(form.commercial_register)
        ? ''
        : t('auth.errors.commercialRegister')
    case 'vat_number':
      return isValidVatNumber(form.vat_number) ? '' : t('auth.errors.vatNumber')
  }
}

const errors = computed(
  () =>
    Object.fromEntries(
      FIELDS.map((field) => [
        field,
        (submitted.value && localError(field)) || serverErrors[field] || '',
      ]),
    ) as Record<Field, string>,
)

const hasLocalErrors = computed(
  () => FIELDS.some((field) => localError(field)) || missingDocuments.value.length > 0,
)

/** Under the tiles: a refused file, the missing ones, then the server's file errors. */
const documentMessages = computed(() => {
  const messages = [
    documentError.value,
    submitted.value && missingDocuments.value.length ? t('auth.errors.documents') : '',
    serverErrors.documents ?? '',
    ...documentList.value.map(({ type }) => serverErrors[`documents.${type}`] ?? ''),
  ]
  return [...new Set(messages.filter(Boolean))]
})

function isDocumentInvalid(type: string): boolean {
  return (
    (submitted.value && missingDocuments.value.includes(type)) ||
    Boolean(serverErrors[`documents.${type}`])
  )
}

function requirementOf(type: string, required: boolean): string {
  if (documentsOnFile.value.includes(type)) {
    return t('auth.resubmit.documentOnFile')
  }
  return required ? t('auth.register.documents.required') : t('auth.register.documents.optional')
}

function onRejected(reason: 'size' | 'type'): void {
  documentError.value =
    reason === 'size'
      ? t('auth.errors.fileSize', { size: maxSizeMb.value })
      : t('auth.errors.fileType', { types: typeNames.value })
}

/** «PNG أو JPG أو PDF», in the UI language. */
const typeNames = computed(() => {
  const names = [...new Set(accept.value.split(',').map((extension) => extension.slice(1)))]
    .filter((name) => name !== 'jpeg')
    .map((name) => name.toUpperCase())
  return new Intl.ListFormat(locale.value, { type: 'disjunction' }).format(names)
})

function onDocumentPicked(type: string, file: File | null): void {
  documents[type] = file
  documentError.value = ''
  delete serverErrors.documents
  delete serverErrors[`documents.${type}`]
}

/** Digits only, at most 15. */
function onVatInput(value: string): void {
  form.vat_number = value.replace(/\D/g, '').slice(0, 15)
}

function application(): TraderApplication {
  const attached = Object.fromEntries(
    Object.entries(documents).filter((entry): entry is [string, File] =>
      Boolean(entry[1]),
    ),
  )
  return {
    name: form.name.trim(),
    email: form.email.trim(),
    organization_name: form.organization_name.trim(),
    unified_number: form.unified_number.replace(/[\s-]/g, ''),
    national_address: nationalAddress.value,
    commercial_register: form.commercial_register.trim(),
    vat_number: form.vat_number,
    documents: attached,
  }
}

async function submit(): Promise<void> {
  submitted.value = true
  if (hasLocalErrors.value || isSubmitting.value || isLoading.value || isClosed.value) {
    return
  }
  isSubmitting.value = true
  formError.value = ''
  try {
    if (props.resubmit) {
      auth.account = await resubmitApplication(application())
      await router.replace({ name: 'pending-approval' })
      return
    }
    const challenge = await registerTrader({ ...application(), phone: form.phone })
    await router.push({
      name: 'verify-otp',
      state: {
        otpToken: challenge.otp_token,
        resendAt: challenge.verification.resend_available_at ?? null,
      },
    })
  } catch (error) {
    onRefused(error)
  } finally {
    isSubmitting.value = false
  }
}

/** Whether a 422 field has a place on this form. */
function isShown(field: string): boolean {
  if (field === 'phone') {
    return !props.resubmit
  }
  return (FIELDS as readonly string[]).includes(field) || field.startsWith('documents')
}

/** Refusals about one field (`data.code`): their message goes under it. */
const CODE_FIELDS: Readonly<Record<string, Field>> = {
  phone_registered: 'phone',
  email_taken: 'email',
  pending_email_conflict: 'email',
}

/** Resubmission is over: the admin closed it, it was used, or the account is no longer rejected. */
const CLOSED_CODES: readonly string[] = ['resubmission_closed', 'not_allowed_in_status']

function onRefused(error: unknown): void {
  if (!(error instanceof ApiError)) {
    formError.value = errorMessage(error)
    return
  }
  const fields = Object.entries(error.fieldErrors)
  if (error.status === 422 && fields.length) {
    for (const [field, messages] of fields) {
      serverErrors[field] = messages[0] ?? error.message
    }
    if (!fields.some(([field]) => isShown(field))) {
      formError.value = error.message
    }
    return
  }
  const field = error.code ? CODE_FIELDS[error.code] : undefined
  if (field && isShown(field)) {
    serverErrors[field] = error.message
    return
  }
  if (props.resubmit && error.code && CLOSED_CODES.includes(error.code)) {
    isClosed.value = true
    formError.value = error.message
    return
  }
  if (error.code === 'missing_documents') {
    documentError.value = error.message
    return
  }
  formError.value = errorMessage(error)
}
</script>

<template>
  <AuthCard aria-labelledby="register-title" class="sm:-mt-4">
    <AuthHeading
      title-id="register-title"
      :title="resubmit ? t('auth.resubmit.title') : t('auth.register.title')"
      :subtitle="resubmit ? t('auth.resubmit.subtitle') : undefined"
    />

    <form
      class="flex w-full flex-col gap-6 [&_label]:text-white"
      novalidate
      :aria-busy="isLoading || undefined"
      @submit.prevent="submit"
    >
      <!-- Text-field labels are Plex 400 14/24 in this design; the phone label and documents title stay Noto. -->
      <div class="contents [&_label]:font-sans [&_label]:text-body-sm [&_label]:font-normal">
        <TextField
          v-model="form.name"
          :label="t('auth.fields.fullName')"
          :placeholder="t('auth.placeholders.fullName')"
          :icon="UserIcon"
          :error="errors.name"
          autocomplete="name"
        />
      </div>
      <PhoneField
        v-if="!resubmit"
        v-model="form.phone"
        :bordered="false"
        size="sm"
        :label="t('auth.fields.phone')"
        :placeholder="t('auth.placeholders.phone')"
        :error="errors.phone"
        class="[&_input]:placeholder:text-secondary/50 [&_label]:font-label [&_label]:leading-5"
      />
      <div class="contents [&_label]:font-sans [&_label]:text-body-sm [&_label]:font-normal">
        <TextField
          v-model="form.email"
          type="email"
          dir="ltr"
          class="rtl:text-right"
          :label="t('auth.fields.email')"
          :placeholder="t('auth.placeholders.email')"
          :icon="MailIcon"
          :error="errors.email"
          autocomplete="email"
        />
        <TextField
          v-model="form.organization_name"
          :label="t('auth.fields.companyName')"
          :placeholder="t('auth.placeholders.companyName')"
          :icon="BuildingIcon"
          :error="errors.organization_name"
          autocomplete="organization"
        />
        <TextField
          v-model="form.unified_number"
          dir="ltr"
          class="rtl:text-right"
          inputmode="numeric"
          :label="t('auth.fields.unifiedNumber')"
          :placeholder="t('auth.placeholders.unifiedNumber')"
          :icon="FileIcon"
          :error="errors.unified_number"
        />
        <TextField
          v-model="form.commercial_register"
          dir="ltr"
          class="rtl:text-right"
          inputmode="numeric"
          :label="t('auth.fields.commercialRegister')"
          :placeholder="t('auth.placeholders.commercialRegister')"
          :icon="FileIcon"
          :error="errors.commercial_register"
        />
        <TextField
          :model-value="form.vat_number"
          dir="ltr"
          class="rtl:text-right"
          inputmode="numeric"
          :label="t('auth.fields.vatNumber')"
          :placeholder="t('auth.placeholders.vatNumber')"
          :icon="FileIcon"
          :error="errors.vat_number"
          @update:model-value="onVatInput"
        />
      </div>

      <div role="group" aria-labelledby="register-documents-title" class="flex flex-col gap-2">
        <div class="flex flex-col gap-1">
          <p id="register-documents-title" class="font-label text-label leading-5 text-white">
            {{ t('auth.register.documents.title') }}
          </p>
          <p class="text-body-sm text-white/70">{{ t('auth.register.documents.hint') }}</p>
        </div>
        <div class="grid grid-cols-1 gap-2 min-[480px]:grid-cols-3">
          <DocumentTile
            v-for="document in documentList"
            :key="document.type"
            :model-value="documents[document.type] ?? null"
            :label="documentLabel(document)"
            :requirement="requirementOf(document.type, document.required)"
            :accept="accept"
            :max-size-mb="maxSizeMb"
            :invalid="isDocumentInvalid(document.type)"
            @update:model-value="onDocumentPicked(document.type, $event)"
            @rejected="onRejected"
          />
        </div>
        <p
          v-for="message in documentMessages"
          :key="message"
          class="text-caption text-error"
          role="alert"
        >
          {{ message }}
        </p>
      </div>

      <p
        v-if="formError"
        class="flex items-start gap-2 rounded-2xl bg-white p-4 text-body-sm text-error"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0" aria-hidden="true" />
        <span>{{ formError }}</span>
      </p>

      <BaseButton type="submit" block :disabled="isLoading || isClosed" :loading="isSubmitting">{{
        resubmit ? t('auth.resubmit.submit') : t('auth.register.submit')
      }}</BaseButton>
    </form>

    <p v-if="!resubmit" class="flex flex-wrap justify-center gap-2 text-body-md text-white">
      {{ t('auth.register.haveAccount') }}
      <RouterLink
        :to="{ name: 'login' }"
        class="text-accent underline-offset-4 transition-opacity hover:underline hover:opacity-90"
        >{{ t('auth.register.signIn') }}</RouterLink
      >
    </p>
  </AuthCard>
</template>
