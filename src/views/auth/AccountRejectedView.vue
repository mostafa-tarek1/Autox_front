<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import FileUnknownIcon from '@/assets/icons/file-unknown--stroke-rounded.svg'
import UserBlockIcon from '@/assets/icons/user-block-01--duotone-rounded.svg'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import SupportContacts from '@/components/auth/SupportContacts.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { canResubmit, rejectionReason } from '@/mocks/auth'

/**
 * Registration rejected by the admin (Figma 1292:12207): the admin's reason and the support
 * contacts. A rejected trader cannot register again; the administration sorts it out. Once the
 * admin opens it (the API's `can_resubmit`, spec 022) the screen offers one resubmission.
 */
const { t } = useI18n()
const localized = useLocalizedText()
const router = useRouter()

const phone = ref<string | null>(null)
const isResubmissionOpen = ref(false)

/**
 * The phone comes in the history state, which the pre-rendered page does not have: it is read once
 * mounted, so a reload of this page still shows the resubmission when it is open.
 */
onMounted(() => {
  const historyPhone = router.options.history.state.phone
  phone.value = typeof historyPhone === 'string' ? historyPhone : null
  isResubmissionOpen.value = canResubmit(phone.value)
})
</script>

<template>
  <AuthCard aria-labelledby="rejected-title" role="status">
    <span class="grid size-16 place-items-center rounded-full bg-white text-error">
      <UserBlockIcon class="size-8" aria-hidden="true" />
    </span>
    <div class="flex w-full max-w-[376px] flex-col gap-3">
      <AuthHeading
        title-id="rejected-title"
        :title="t('auth.rejected.title')"
        :subtitle="t('auth.rejected.subtitle')"
      />
      <div class="flex flex-col items-start gap-2 rounded-2xl bg-white p-4">
        <p class="flex items-center gap-2 text-body-md text-secondary">
          <FileUnknownIcon class="size-4 shrink-0 text-error" aria-hidden="true" />
          {{ t('auth.rejected.reasonTitle') }}
        </p>
        <p class="text-body-md whitespace-pre-line text-ink">{{ localized(rejectionReason) }}</p>
      </div>
      <div
        v-if="isResubmissionOpen"
        class="flex flex-col items-stretch gap-3 rounded-2xl bg-white p-4"
        role="status"
      >
        <p class="text-body-md text-ink">{{ t('auth.resubmit.opened') }}</p>
        <BaseButton block :to="{ name: 'account-resubmit', state: { phone } }">
          {{ t('auth.resubmit.title') }}
        </BaseButton>
      </div>
    </div>
    <SupportContacts />
  </AuthCard>
</template>
