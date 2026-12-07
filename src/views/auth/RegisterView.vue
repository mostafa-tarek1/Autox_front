<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'

import BuildingIcon from '@/assets/icons/building-03--stroke-rounded.svg'
import FileIcon from '@/assets/icons/file-02--stroke-rounded.svg'
import MailIcon from '@/assets/icons/mail-01--stroke-rounded.svg'
import UserIcon from '@/assets/icons/user--stroke-rounded.svg'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import DocumentTile from '@/components/auth/DocumentTile.vue'
import {
  isValidEmail,
  isValidSaudiMobile,
  isValidUnifiedNumber,
  isValidVatNumber,
} from '@/components/auth/validation'
import PhoneField from '@/components/form/PhoneField.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import {
  canResubmit,
  registerTrader,
  registrationDocuments,
  rejectedApplication,
  resubmitApplication,
  type RegistrationDocumentKey,
} from '@/mocks/auth'

/**
 * Trader registration: personal and company details with the VAT number, then the documents the
 * API asks for, each marked required or optional. No address: the trader adds it later. A number
 * whose application was rejected cannot register again (`409 account_rejected`).
 * «هل لديك حساب؟ تسجيل الدخول» under the form leads back to sign-in.
 *
 * `resubmit` (route `account-resubmit`, spec 022): a rejected trader the admin let resubmit sends
 * the same form once more, prefilled, without the phone; the documents on file stay unless one is
 * sent again. It then waits for review. The phone comes from the rejected screen (history state).
 */
const props = withDefaults(defineProps<{ resubmit?: boolean }>(), { resubmit: false })
const { t } = useI18n()
const router = useRouter()

const historyPhone = router.options.history.state.phone
const resubmitPhone = typeof historyPhone === 'string' ? historyPhone : null

onMounted(() => {
  if (props.resubmit && !canResubmit(resubmitPhone)) {
    router.replace({ name: 'account-rejected', state: { phone: resubmitPhone } })
  }
})

const form = reactive({
  ...(props.resubmit
    ? rejectedApplication
    : { fullName: '', email: '', companyName: '', unifiedNumber: '', vatNumber: '' }),
  phone: '',
})

const documents = reactive<Partial<Record<RegistrationDocumentKey, File | null>>>({})

/** On resubmission the documents on file count: none is missing. */
const missingDocuments = computed(() =>
  props.resubmit
    ? []
    : registrationDocuments.filter((document) => document.required && !documents[document.key]),
)

/** The API refused the number (`account_rejected`); cleared once the number changes. */
const phoneRefusal = ref('')
watch(
  () => form.phone,
  () => {
    phoneRefusal.value = ''
  },
)

const submitted = ref(false)
const isSubmitting = ref(false)
const documentError = ref('')

const errors = computed(() => {
  if (!submitted.value) {
    return {}
  }
  return {
    fullName: form.fullName.trim().length < 3 ? t('auth.errors.fullName') : '',
    phone:
      props.resubmit || isValidSaudiMobile(form.phone)
        ? phoneRefusal.value
        : t('auth.errors.phone'),
    email: isValidEmail(form.email) ? '' : t('auth.errors.email'),
    companyName: form.companyName.trim().length < 2 ? t('auth.errors.companyName') : '',
    unifiedNumber: isValidUnifiedNumber(form.unifiedNumber) ? '' : t('auth.errors.unifiedNumber'),
    vatNumber: isValidVatNumber(form.vatNumber) ? '' : t('auth.errors.vatNumber'),
    documents: missingDocuments.value.length ? t('auth.errors.documents') : '',
  }
})

const hasErrors = computed(() => Object.values(errors.value).some(Boolean))

function onRejected(reason: 'size' | 'type'): void {
  documentError.value =
    reason === 'size' ? t('auth.errors.fileSize', { size: 5 }) : t('auth.errors.fileType')
}

function onDocumentPicked(key: RegistrationDocumentKey, file: File | null): void {
  documents[key] = file
  documentError.value = ''
}

/** Digits only, at most 15. */
function onVatInput(value: string): void {
  form.vatNumber = value.replace(/\D/g, '').slice(0, 15)
}

async function submit(): Promise<void> {
  submitted.value = true
  if (hasErrors.value || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  try {
    const attached = Object.fromEntries(
      Object.entries(documents).filter((entry): entry is [string, File] => Boolean(entry[1])),
    )
    if (props.resubmit) {
      const result = await resubmitApplication(resubmitPhone ?? '', {
        fullName: form.fullName,
        email: form.email,
        companyName: form.companyName,
        unifiedNumber: form.unifiedNumber,
        vatNumber: form.vatNumber,
        documents: attached,
      })
      await router.replace(
        result.status === 'underReview'
          ? { name: 'pending-approval' }
          : { name: 'account-rejected', state: { phone: resubmitPhone } },
      )
      return
    }
    const result = await registerTrader({ ...form, documents: attached })
    if (result.status === 'accountRejected') {
      phoneRefusal.value = t('auth.errors.accountRejected')
      return
    }
    await router.push({ name: 'verify-otp', state: { phone: result.phone, flow: 'register' } })
  } finally {
    isSubmitting.value = false
  }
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
      @submit.prevent="submit"
    >
      <!-- Text-field labels are Plex 400 14/24 in this design; the phone label and documents title stay Noto. -->
      <div class="contents [&_label]:font-sans [&_label]:text-body-sm [&_label]:font-normal">
        <TextField
          v-model="form.fullName"
          :label="t('auth.fields.fullName')"
          :placeholder="t('auth.placeholders.fullName')"
          :icon="UserIcon"
          :error="errors.fullName"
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
          v-model="form.companyName"
          :label="t('auth.fields.companyName')"
          :placeholder="t('auth.placeholders.companyName')"
          :icon="BuildingIcon"
          :error="errors.companyName"
          autocomplete="organization"
        />
        <TextField
          v-model="form.unifiedNumber"
          dir="ltr"
          class="rtl:text-right"
          :label="t('auth.fields.unifiedNumber')"
          :placeholder="t('auth.placeholders.unifiedNumber')"
          :icon="FileIcon"
          :error="errors.unifiedNumber"
        />
        <TextField
          :model-value="form.vatNumber"
          dir="ltr"
          class="rtl:text-right"
          inputmode="numeric"
          :label="t('auth.fields.vatNumber')"
          :placeholder="t('auth.placeholders.vatNumber')"
          :icon="FileIcon"
          :error="errors.vatNumber"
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
            v-for="document in registrationDocuments"
            :key="document.key"
            :model-value="documents[document.key] ?? null"
            :label="t(`auth.register.documents.${document.key}`)"
            :requirement="
              resubmit
                ? t('auth.resubmit.documentOnFile')
                : document.required
                  ? t('auth.register.documents.required')
                  : t('auth.register.documents.optional')
            "
            :invalid="Boolean(errors.documents) && document.required && !documents[document.key]"
            @update:model-value="onDocumentPicked(document.key, $event)"
            @rejected="onRejected"
          />
        </div>
        <p v-if="documentError || errors.documents" class="text-caption text-white" role="alert">
          {{ documentError || errors.documents }}
        </p>
      </div>

      <BaseButton type="submit" block :loading="isSubmitting">{{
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
