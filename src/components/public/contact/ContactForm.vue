<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import MailIcon from '@/assets/icons/mail-01--stroke-rounded.svg'
import SentIcon from '@/assets/icons/sent--stroke-standard.svg'
import UserIcon from '@/assets/icons/user--stroke-rounded.svg'
import FileDropzone from '@/components/form/FileDropzone.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import {
  CONTACT_ATTACHMENT_MAX_MB,
  CONTACT_ATTACHMENT_TYPES,
  CONTACT_MESSAGE_MIN,
  sendContactMessage,
} from '@/services/api/contact'
import { useAuthStore } from '@/stores/auth'

/** «تواصل معنا» (spec 023 §18): the message goes to the admins, with the optional screenshot. */
const { t } = useI18n()
const errorMessage = useApiErrorMessage()

const auth = useAuthStore()

type Field = 'name' | 'email' | 'subject' | 'message' | 'attachment'

/** Name and email come prefilled from the signed-in account, as in the design. */
const form = reactive({ name: '', email: '', subject: '', message: '' })
watch(
  () => auth.account,
  (account) => {
    form.name ||= account?.name ?? ''
    form.email ||= account?.email ?? ''
  },
  { immediate: true },
)
/** Optional screenshot of the problem. */
const attachment = ref<File | null>(null)
const submitted = ref(false)
const isSending = ref(false)
/** The server's answer once sent. */
const sentMessage = ref('')
const formError = ref('')
const serverErrors = ref<Partial<Record<Field, string>>>({})

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const errors = computed<Partial<Record<Field, string>>>(() => {
  const message = form.message.trim()
  const local = submitted.value
    ? {
        name: form.name.trim() ? undefined : t('public.contact.errors.required'),
        email: !form.email.trim()
          ? t('public.contact.errors.required')
          : EMAIL_PATTERN.test(form.email.trim())
            ? undefined
            : t('public.contact.errors.email'),
        subject: form.subject.trim() ? undefined : t('public.contact.errors.required'),
        message: !message
          ? t('public.contact.errors.required')
          : message.length < CONTACT_MESSAGE_MIN
            ? t('public.contact.errors.messageLength', { min: CONTACT_MESSAGE_MIN })
            : undefined,
      }
    : {}
  return {
    ...serverErrors.value,
    ...Object.fromEntries(Object.entries(local).filter(([, text]) => text)),
  }
})

const hasErrors = computed(() => Object.values(errors.value).some(Boolean))

async function submit(): Promise<void> {
  submitted.value = true
  sentMessage.value = ''
  formError.value = ''
  serverErrors.value = {}
  if (hasErrors.value || isSending.value) {
    return
  }
  isSending.value = true
  try {
    const reply = await sendContactMessage({ ...form, attachment: attachment.value })
    sentMessage.value = reply.message || t('public.contact.sent')
    Object.assign(form, { subject: '', message: '' })
    attachment.value = null
    submitted.value = false
  } catch (caught) {
    const found: Partial<Record<Field, string>> = {}
    if (caught instanceof ApiError) {
      for (const field of ['name', 'email', 'subject', 'message', 'attachment'] as const) {
        const text = caught.fieldErrors[field]?.[0]
        if (text) {
          found[field] = text
        }
      }
    }
    serverErrors.value = found
    formError.value = Object.keys(found).length ? '' : errorMessage(caught)
  } finally {
    isSending.value = false
  }
}
</script>

<template>
  <form class="flex flex-col gap-6 p-6 sm:p-12" novalidate @submit.prevent="submit">
    <h2 class="text-h2 text-ink">{{ t('public.contact.formTitle') }}</h2>

    <div class="flex flex-col gap-5">
      <!-- These labels are Plex 400 14/24 ink in the design; the message label keeps the Noto label style. -->
      <div
        class="contents [&_label]:font-sans [&_label]:text-body-sm [&_label]:font-normal [&_label]:text-ink"
      >
        <TextField
          v-model="form.name"
          :label="t('public.contact.fields.name')"
          :placeholder="t('public.contact.placeholders.name')"
          :icon="UserIcon"
          :error="errors.name"
          class="placeholder:font-sans! placeholder:text-body-md! placeholder:font-normal! placeholder:text-ink/50!"
          autocomplete="name"
        />
        <TextField
          v-model="form.email"
          type="email"
          :label="t('public.contact.fields.email')"
          :placeholder="t('public.contact.placeholders.email')"
          :icon="MailIcon"
          :error="errors.email"
          class="placeholder:font-sans! placeholder:text-body-md! placeholder:font-normal! placeholder:text-ink/50!"
          autocomplete="email"
        />
        <TextField
          v-model="form.subject"
          :label="t('public.contact.fields.subject')"
          :placeholder="t('public.contact.placeholders.subject')"
          :error="errors.subject"
          class="placeholder:font-sans! placeholder:text-body-md! placeholder:font-normal! placeholder:text-ink/50!"
          maxlength="150"
        />
        <FileDropzone
          v-model="attachment"
          :label="t('public.contact.fields.attachment')"
          :accept="CONTACT_ATTACHMENT_TYPES"
          :max-size-mb="CONTACT_ATTACHMENT_MAX_MB"
          :error="errors.attachment"
        />
      </div>
      <!-- The message label is the Noto label style (14/20, secondary) in the design. -->
      <div
        class="[&_label]:font-label [&_label]:text-label [&_label]:leading-5 [&_label]:text-secondary"
      >
        <TextField
          v-model="form.message"
          multiline
          :rows="4"
          :label="t('public.contact.fields.message')"
          :placeholder="t('public.contact.placeholders.subject')"
          :error="errors.message"
          sample-placeholder
          class="h-[97px]"
          maxlength="5000"
        />
      </div>

      <p
        v-if="formError"
        class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ formError }}
      </p>
      <div class="flex flex-wrap items-center gap-4">
        <BaseButton type="submit" :loading="isSending">
          <template #icon><SentIcon class="size-5" aria-hidden="true" /></template>
          {{ t('public.contact.submit') }}
        </BaseButton>
        <p v-if="sentMessage" class="text-body-sm text-success" role="status">
          {{ sentMessage }}
        </p>
      </div>
    </div>
  </form>
</template>
