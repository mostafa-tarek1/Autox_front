<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import LockIcon from '@/assets/icons/security-lock--stroke-rounded.svg'
import OtpInput from '@/components/auth/OtpInput.vue'
import { PIN_LENGTH, useSupplierPin } from '@/components/dashboard/finance/useSupplierPin'
import BackLogoHeader from '@/components/dashboard/layout/BackLogoHeader.vue'
import DashboardFooter from '@/components/dashboard/layout/DashboardFooter.vue'
import BaseButton from '@/components/ui/BaseButton.vue'

/** Length of the SMS code sent to the supplier's phone. */
const CODE_LENGTH = 4

/**
 * "يرجي ادخال كود PIN للدخول" (Figma "PIN" 1195:16117): where a WhatsApp link (an RFQ to price or an
 * availability request to answer) lands, then the linked request opens (`?redirect=/dashboard/...`).
 * Signing in to the dashboard itself stays phone + OTP. Three states (spec 022, the API's
 * `pin_set` and `423 link_locked`):
 * - the supplier has a PIN: it types it;
 * - no PIN yet: the SMS code sent to its phone, then the PIN it picks for every link after this;
 * - too many wrong tries locked all its links: it changes the PIN from its profile to unlock them.
 * Mock: `?preview=new` or `?preview=locked` shows the last two.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const supplierPin = useSupplierPin()

/**
 * Read once mounted: the static build pre-renders this page without a query, and the page keeps
 * that route while it hydrates, so the query is only there afterwards.
 */
onMounted(() => {
  const previewTarget = route.query.preview
  if (previewTarget === 'new' || previewTarget === 'locked') {
    supplierPin.preview(previewTarget)
  }
})

/** Only a dashboard path is followed, never another site (`//host`) or page. */
const target = computed(() => {
  const redirect = route.query.redirect
  return typeof redirect === 'string' && /^\/dashboard(\/|$)/.test(redirect) ? redirect : null
})
const titleId = useId()
const errorId = useId()

const mode = computed<'enter' | 'choose' | 'locked'>(() => {
  if (supplierPin.isLocked.value) {
    return 'locked'
  }
  return supplierPin.hasPin.value ? 'enter' : 'choose'
})

const pin = ref('')
const code = ref('')
const newPin = ref('')
const error = ref('')
const isSubmitting = ref(false)

const isComplete = computed(() =>
  mode.value === 'choose'
    ? code.value.length === CODE_LENGTH && newPin.value.length === PIN_LENGTH
    : pin.value.length === PIN_LENGTH,
)

function clearError(): void {
  error.value = ''
}

async function submit(): Promise<void> {
  if (!isComplete.value || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  try {
    await new Promise((resolve) => setTimeout(resolve, 400))
    const result =
      mode.value === 'choose'
        ? supplierPin.choosePin(code.value, newPin.value)
        : supplierPin.verifyPin(pin.value)
    if (result === 'opened') {
      await router.replace(target.value ?? { name: 'dashboard' })
      return
    }
    if (result === 'wrong') {
      error.value = t('dashboard.pin.wrong')
    } else if (result === 'wrongCode') {
      error.value = t('dashboard.pin.wrongCode')
    } else if (result === 'alreadySet') {
      error.value = t('dashboard.pin.alreadySet')
    }
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface">
    <BackLogoHeader />
    <main id="main" class="flex flex-1 justify-center px-4 pt-16 pb-16 sm:pt-[157px]">
      <section
        v-if="mode === 'locked'"
        class="flex h-fit w-full max-w-[582px] flex-col items-center gap-8 rounded-3xl bg-white px-5 py-14 text-center shadow-soft sm:px-10"
        :aria-labelledby="titleId"
        role="alert"
      >
        <span class="grid size-16 place-items-center rounded-full bg-error/10 text-error">
          <LockIcon class="size-8" aria-hidden="true" />
        </span>
        <div class="flex flex-col gap-3">
          <h1 :id="titleId" class="text-h2 text-ink">{{ t('dashboard.pin.lockedTitle') }}</h1>
          <p class="text-body-md text-secondary">{{ t('dashboard.pin.lockedHint') }}</p>
        </div>
        <BaseButton :to="{ name: 'dashboard-profile' }" class="w-full sm:w-[304px]">
          {{ t('dashboard.pin.changeFromProfile') }}
        </BaseButton>
      </section>

      <form
        v-else
        class="flex h-fit w-full max-w-[582px] flex-col items-center gap-12 rounded-3xl bg-white px-5 py-14 shadow-soft sm:px-10"
        :aria-labelledby="titleId"
        novalidate
        @submit.prevent="submit"
      >
        <div class="flex flex-col items-center gap-3 text-center">
          <h1 :id="titleId" class="text-h2 text-ink">
            {{ mode === 'choose' ? t('dashboard.pin.chooseTitle') : t('dashboard.pin.enterTitle') }}
          </h1>
          <p v-if="mode === 'choose'" class="text-body-md text-secondary">
            {{ t('dashboard.pin.chooseHint') }}
          </p>
        </div>
        <div class="flex w-full flex-col items-center gap-8">
          <div v-if="mode === 'choose'" class="flex flex-col items-center gap-6">
            <div class="flex flex-col items-center gap-2">
              <p class="text-body-sm text-secondary">{{ t('dashboard.pin.codeLabel') }}</p>
              <OtpInput
                v-model="code"
                :length="CODE_LENGTH"
                tone="light"
                :label="t('dashboard.pin.codeLabel')"
                :invalid="Boolean(error)"
                :described-by="error ? errorId : undefined"
                @update:model-value="clearError"
              />
            </div>
            <div class="flex flex-col items-center gap-2">
              <p class="text-body-sm text-secondary">{{ t('dashboard.pin.newPinLabel') }}</p>
              <OtpInput
                v-model="newPin"
                :length="PIN_LENGTH"
                tone="light"
                :autofocus="false"
                :label="t('dashboard.pin.newPinLabel')"
                @update:model-value="clearError"
              />
            </div>
          </div>
          <OtpInput
            v-else
            v-model="pin"
            :length="PIN_LENGTH"
            tone="light"
            :invalid="Boolean(error)"
            :described-by="error ? errorId : undefined"
            @update:model-value="clearError"
          />
          <p v-if="error" :id="errorId" class="-mt-6 text-caption text-error" role="alert">
            {{ error }}
          </p>
          <BaseButton
            type="submit"
            class="w-full sm:w-[304px]"
            :disabled="!isComplete"
            :loading="isSubmitting"
          >
            {{ mode === 'choose' ? t('dashboard.pin.chooseSubmit') : t('dashboard.pin.enter') }}
          </BaseButton>
        </div>
      </form>
    </main>
    <DashboardFooter />
  </div>
</template>
