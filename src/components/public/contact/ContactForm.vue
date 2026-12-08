<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import MailIcon from '@/assets/icons/mail-01--stroke-rounded.svg'
import SentIcon from '@/assets/icons/sent--stroke-standard.svg'
import UserIcon from '@/assets/icons/user--stroke-rounded.svg'
import FileDropzone from '@/components/form/FileDropzone.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()

const auth = useAuthStore()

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
const isSent = ref(false)

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const errors = computed(() => {
  if (!submitted.value) {
    return {}
  }
  return {
    name: form.name.trim() ? undefined : t('public.contact.errors.required'),
    email: !form.email.trim()
      ? t('public.contact.errors.required')
      : EMAIL_PATTERN.test(form.email.trim())
        ? undefined
        : t('public.contact.errors.email'),
    subject: form.subject.trim() ? undefined : t('public.contact.errors.required'),
    message: form.message.trim() ? undefined : t('public.contact.errors.required'),
  }
})

const hasErrors = computed(() => Object.values(errors.value).some(Boolean))

/** Mock submit for the UI phase; replaced by the contact API call. */
async function submit(): Promise<void> {
  submitted.value = true
  isSent.value = false
  if (hasErrors.value) {
    return
  }
  isSending.value = true
  await new Promise((resolve) => setTimeout(resolve, 600))
  isSending.value = false
  isSent.value = true
  Object.assign(form, { subject: '', message: '' })
  attachment.value = null
  submitted.value = false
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
        />
        <FileDropzone
          v-model="attachment"
          :label="t('public.contact.fields.attachment')"
          accept=".png,.jpg,.jpeg,.pdf"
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
        />
      </div>

      <div class="flex flex-wrap items-center gap-4">
        <BaseButton type="submit" :loading="isSending">
          <template #icon><SentIcon class="size-5" aria-hidden="true" /></template>
          {{ t('public.contact.submit') }}
        </BaseButton>
        <p v-if="isSent" class="text-body-sm text-success" role="status">
          {{ t('public.contact.sent') }}
        </p>
      </div>
    </div>
  </form>
</template>
