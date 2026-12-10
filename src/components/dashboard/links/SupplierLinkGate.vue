<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import LockIcon from '@/assets/icons/security-lock--stroke-rounded.svg'
import OtpInput from '@/components/auth/OtpInput.vue'
import { PIN_LENGTH, useSupplierPin } from '@/components/dashboard/finance/useSupplierPin'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import {
  fetchLinkGate,
  forgetLinkAccess,
  refusal,
  saveLinkAccess,
  sendLinkCode,
  verifyLink,
  type LinkGate,
  type SupplierLink,
} from '@/services/api/supplier/links'

/**
 * "يرجي ادخال كود PIN للدخول" (Figma "PIN" 1195:16117): the card a WhatsApp link (an RFQ to price
 * or an availability request to answer) shows before its request. The link's `401 pin_required`
 * says which of three states it is in (spec 022 §5):
 * - the supplier has a PIN: it types it;
 * - no PIN yet: the SMS code sent to its phone (sent on arrival), then the PIN it picks for every
 *   link after this;
 * - too many wrong tries locked all its links (`423`): it changes the PIN from its profile.
 * A closed request (`410`) or an unknown link (`404`, or `link` null) shows the server's reason
 * alone, with no form: there is nothing to type.
 * The access token the PIN buys opens that one request only: it is kept for this tab
 * (`saveLinkAccess`) and `opened` tells the page to show the request.
 */
const props = defineProps<{ link: SupplierLink | null }>()
const emit = defineEmits<{ opened: [] }>()
const { t } = useI18n()
const errorMessage = useApiErrorMessage()
const { markLocked } = useSupplierPin()

const titleId = useId()
const errorId = useId()

const mode = ref<'enter' | 'choose' | 'locked'>('enter')
const pinLength = ref(PIN_LENGTH)
/** The SMS code's length, as the link's code reply gives it. */
const codeLength = ref(4)
/** Asking the link what it needs; the form waits. */
const isChecking = ref(true)
/** The link cannot be opened (unknown, or its request closed): the form says why and waits. */
const unavailable = ref(false)

const pin = ref('')
const code = ref('')
const newPin = ref('')
/** The refusal shown: the app's own copy by key, so it follows the language, or the server's text. */
const failure = ref<{ key: string } | { text: string } | null>(null)
const error = computed(() => {
  if (failure.value === null) {
    return ''
  }
  return 'key' in failure.value ? t(failure.value.key) : failure.value.text
})
const isSubmitting = ref(false)

const isComplete = computed(() =>
  mode.value === 'choose'
    ? code.value.length === codeLength.value && newPin.value.length === pinLength.value
    : pin.value.length === pinLength.value,
)
const canSubmit = computed(() => isComplete.value && !isChecking.value && !unavailable.value)

/** Asks the link what it needs: on mount (browser only), and for another link. */
async function check(): Promise<void> {
  isChecking.value = true
  unavailable.value = false
  failure.value = null
  mode.value = 'enter'
  if (!props.link) {
    unavailable.value = true
    failure.value = { key: 'dashboard.pin.invalidLink' }
    isChecking.value = false
    return
  }
  try {
    await apply(await fetchLinkGate(props.link))
  } catch (caught) {
    failure.value = { text: errorMessage(caught) }
  } finally {
    isChecking.value = false
  }
}

onMounted(check)
watch(
  () => props.link && `${props.link.kind}/${props.link.token}`,
  () => void check(),
)

async function apply(gate: LinkGate): Promise<void> {
  switch (gate.state) {
    case 'open':
      openTarget()
      return
    case 'pin':
      pinLength.value = gate.pinLength
      if (gate.pinSet) {
        mode.value = 'enter'
        return
      }
      // No PIN yet, or the server does not say: the code step answers `pin_already_set` when there
      // is one, and the card then asks for it instead.
      if (gate.pinSet === false) {
        mode.value = 'choose'
      }
      await sendCode()
      return
    case 'locked':
      mode.value = 'locked'
      markLocked()
      if (props.link) {
        forgetLinkAccess(props.link)
      }
      return
    default:
      unavailable.value = true
      failure.value = { text: gate.message }
  }
}

/** The SMS code a supplier without a PIN opens its first link with. */
async function sendCode(): Promise<void> {
  if (!props.link) {
    return
  }
  try {
    codeLength.value = (await sendLinkCode(props.link)).code_length
    mode.value = 'choose'
  } catch (caught) {
    if (caught instanceof ApiError && caught.code === 'pin_already_set') {
      mode.value = 'enter'
      return
    }
    const refused = refusal(caught)
    if (refused) {
      await apply(refused)
      return
    }
    failure.value = { text: errorMessage(caught) }
  }
}

function openTarget(): void {
  emit('opened')
}

function clearError(): void {
  if (!unavailable.value) {
    failure.value = null
  }
}

async function submit(): Promise<void> {
  if (!canSubmit.value || isSubmitting.value || !props.link) {
    return
  }
  isSubmitting.value = true
  try {
    const access = await verifyLink(
      props.link,
      mode.value === 'choose' ? { code: code.value, new_pin: newPin.value } : { pin: pin.value },
    )
    saveLinkAccess(props.link, access)
    openTarget()
  } catch (caught) {
    await refuse(caught)
  } finally {
    isSubmitting.value = false
  }
}

async function refuse(caught: unknown): Promise<void> {
  if (caught instanceof ApiError) {
    if (caught.code === 'pin_already_set') {
      // Another link picked the PIN meanwhile: that one opens this link too.
      mode.value = 'enter'
      failure.value = { key: 'dashboard.pin.alreadySet' }
      return
    }
    const refused = refusal(caught)
    if (refused) {
      await apply(refused)
      return
    }
    if (caught.status === 400) {
      failure.value = {
        key: mode.value === 'choose' ? 'dashboard.pin.wrongCode' : 'dashboard.pin.wrong',
      }
      return
    }
  }
  failure.value = { text: errorMessage(caught) }
}
</script>

<template>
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

  <section
    v-else-if="unavailable"
    class="flex h-fit w-full max-w-[582px] flex-col items-center gap-8 rounded-3xl bg-white px-5 py-14 text-center shadow-soft sm:px-10"
    :aria-labelledby="titleId"
  >
    <span class="grid size-16 place-items-center rounded-full bg-error/10 text-error">
      <LockIcon class="size-8" aria-hidden="true" />
    </span>
    <div class="flex flex-col gap-3">
      <h1 :id="titleId" class="text-h2 text-ink">{{ t('dashboard.pin.unavailableTitle') }}</h1>
      <p class="text-body-md text-secondary" role="alert">{{ error }}</p>
    </div>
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
            :length="codeLength"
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
            :length="pinLength"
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
        :length="pinLength"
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
        :disabled="!canSubmit"
        :loading="isSubmitting"
      >
        {{ mode === 'choose' ? t('dashboard.pin.chooseSubmit') : t('dashboard.pin.enter') }}
      </BaseButton>
    </div>
  </form>
</template>
