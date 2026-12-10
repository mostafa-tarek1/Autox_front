<script setup lang="ts">
import { useClipboard } from '@vueuse/core'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import BankIcon from '@/assets/icons/bank--stroke-rounded.svg'
import CopyIcon from '@/assets/icons/copy-01--duotone-rounded.svg'
import DeleteIcon from '@/assets/icons/delete-01--stroke-standard.svg'
import EditIcon from '@/assets/icons/pencil-edit-02--stroke-standard.svg'
import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import BankAccountForm from '@/components/account/BankAccountForm.vue'
import { bankLabel } from '@/components/account/banks'
import DefaultChoice from '@/components/account/DefaultChoice.vue'
import type { BankAccountValues } from '@/components/account/types'
import { formatIban } from '@/components/account/validators'
import DashboardDrawer from '@/components/dashboard/shared/DashboardDrawer.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import OtpDialog from '@/components/ui/OtpDialog.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useLocalizedText } from '@/composables/useLocalizedText'
import type { OtpChallenge } from '@/services/api/auth'
import {
  addBankAccount,
  deleteBankAccount,
  fetchBankAccounts,
  requestBankAccountCode,
  setDefaultBankAccount,
  updateBankAccount,
  type ApiBankAccount,
  type BankAccountList,
  type PayoutScope,
} from '@/services/api/bankAccounts'
import { ApiError, type ApiEnvelope } from '@/services/api/client'

/**
 * Bank accounts of the trader (and of the supplier, in its profile). Several are allowed (C-257):
 * a new account shows «قيد المراجعة» until the admin approves it; an edit of an approved account
 * shows «تعديل قيد المراجعة» while the account keeps working with its current details. A rejected
 * account shows «مرفوض» with the admin's reason, and editing it sends it for review again; a
 * rejected edit shows «تم رفض التعديل» with its reason while the account keeps working (spec 022).
 * The default is picked among the approved ones (withdrawals preselect it). At the API's `max`
 * adding is disabled and the card says why. Every add and edit is confirmed with an SMS code; a
 * deletion is asked about first (decision 4).
 *
 * `drawer`: the supplier profile adds an account in a side panel that ends on "تم ارسال بيانات
 * الحساب" (Figma "Add Account" 1212:12819); editing stays a dialog there too (1330:14657).
 */
const props = withDefaults(defineProps<{ addLayout?: 'modal' | 'drawer'; scope?: PayoutScope }>(), {
  addLayout: 'modal',
  scope: 'trader',
})
const { t } = useI18n()
const localized = useLocalizedText()
const errorMessage = useApiErrorMessage()
const isAddDrawerOpen = ref(false)
const isAddSent = ref(false)

const accounts = ref<ApiBankAccount[]>([])
const max = ref(5)
const isLoading = ref(true)
const listError = ref('')
const busyId = ref<number | null>(null)

/** The API's `max`: no more accounts can be added past it. */
const isAtLimit = computed(() => accounts.value.length >= max.value)
const { copy, copied } = useClipboard({ legacy: true })

/** `null` = closed, `'new'` = adding, otherwise the account being edited. */
const editing = ref<ApiBankAccount | 'new' | null>(null)
const isSaved = ref(false)
const isOtpOpen = ref(false)
const isRequestingCode = ref(false)
const formError = ref('')
const serverErrors = ref<Partial<Record<keyof BankAccountValues, string>>>({})
/** Bank details wait for the code before they are sent (Figma 1319:14254 next to "Edit"). */
const pending = ref<{ values: BankAccountValues; id?: number; wasApproved: boolean } | null>(null)
const challenge = ref<OtpChallenge['verification'] | null>(null)
/** The details came back refused (`422` on a field): the form opens again on confirm. */
const reopenForm = ref<ApiBankAccount | 'new' | null>(null)
const copiedKey = ref('')

async function load(): Promise<void> {
  isLoading.value = true
  listError.value = ''
  try {
    apply(await fetchBankAccounts(props.scope))
  } catch (caught) {
    listError.value = errorMessage(caught)
  } finally {
    isLoading.value = false
  }
}

onMounted(load)

function apply(list: BankAccountList): void {
  accounts.value = list.bank_accounts
  max.value = list.max
}

function startAdding(): void {
  formError.value = ''
  serverErrors.value = {}
  pending.value = null
  if (props.addLayout === 'drawer') {
    isAddSent.value = false
    isAddDrawerOpen.value = true
    return
  }
  editing.value = 'new'
}

function startEditing(account: ApiBankAccount): void {
  formError.value = ''
  serverErrors.value = {}
  pending.value = null
  editing.value = account
}

const isFormOpen = computed({
  get: () => editing.value !== null && !(props.addLayout === 'drawer' && editing.value === 'new'),
  set: (open) => {
    if (!open && !isRequestingCode.value) {
      editing.value = null
    }
  },
})
const editedAccount = computed(() =>
  editing.value && editing.value !== 'new' ? editing.value : undefined,
)
/** An edit already waiting for the admin is what the form shows, so it can be corrected. */
const formAccount = computed<BankAccountValues | undefined>(() => {
  const account = editedAccount.value
  const shown = account?.pending_change ?? account
  return shown
    ? { bankName: shown.bank_name, holder: shown.account_holder, iban: shown.iban }
    : undefined
})
/** The saved dialog's hint: a new account waits to be usable; an edit leaves it usable meanwhile. */
const savedHint = ref('')

const bankName = (name: string) => bankLabel(name, localized)

async function copyValue(key: string, value: string): Promise<void> {
  await copy(value)
  copiedKey.value = key
}

/** Asks for the code first; the details go with it once the trader types it. */
async function save(values: BankAccountValues): Promise<void> {
  if (isRequestingCode.value) {
    return
  }
  const account = editedAccount.value
  isRequestingCode.value = true
  formError.value = ''
  serverErrors.value = {}
  try {
    challenge.value = await requestBankAccountCode(props.scope)
    pending.value = { values, id: account?.id, wasApproved: account?.status === 'approved' }
    reopenForm.value = null
    editing.value = null
    isOtpOpen.value = true
  } catch (caught) {
    formError.value = errorMessage(caught)
  } finally {
    isRequestingCode.value = false
  }
}

const FIELDS: Record<string, keyof BankAccountValues> = {
  bank_name: 'bankName',
  account_holder: 'holder',
  iban: 'iban',
}

/**
 * Sends the details with the code. A wrong code keeps the dialog open with the server's message;
 * refused details close it and open the form again with the field errors.
 */
async function confirmWithCode(code: string): Promise<void> {
  const current = pending.value
  if (!current || !challenge.value) {
    return
  }
  try {
    const reply =
      current.id === undefined
        ? await addBankAccount(props.scope, current.values, challenge.value.otp_token, code)
        : await updateBankAccount(
            props.scope,
            current.id,
            current.values,
            challenge.value.otp_token,
            code,
          )
    apply(reply.data)
    savedHint.value = current.wasApproved
      ? t('account.bank.changePendingHint')
      : t('account.bank.pendingHint')
  } catch (caught) {
    const found: Partial<Record<keyof BankAccountValues, string>> = {}
    if (caught instanceof ApiError) {
      for (const [field, key] of Object.entries(FIELDS)) {
        const message = caught.fieldErrors[field]?.[0]
        if (message) {
          found[key] = message
        }
      }
    }
    if (!Object.keys(found).length && !(caught instanceof ApiError && caught.status === 422)) {
      throw caught
    }
    // Refused details (or `nothing_to_change`, `bank_accounts_limit`): back to the form.
    serverErrors.value = found
    formError.value = Object.keys(found).length ? '' : errorMessage(caught)
    reopenForm.value =
      current.id === undefined
        ? 'new'
        : (accounts.value.find((account) => account.id === current.id) ?? 'new')
  }
}

function afterCode(): void {
  if (reopenForm.value) {
    if (reopenForm.value === 'new' && props.addLayout === 'drawer') {
      isAddDrawerOpen.value = true
    } else {
      editing.value = reopenForm.value
    }
    reopenForm.value = null
    return
  }
  pending.value = null
  if (isAddDrawerOpen.value) {
    isAddSent.value = true
  } else {
    isSaved.value = true
  }
}

async function resendCode(): Promise<void> {
  challenge.value = await requestBankAccountCode(props.scope)
}

/** The account whose «حذف» was pressed: nothing is deleted before the trader confirms. */
const deleting = ref<ApiBankAccount | null>(null)
const deleteError = ref('')
const isDeleteOpen = computed({
  get: () => deleting.value !== null,
  set: (open) => {
    if (!open && busyId.value === null) {
      deleting.value = null
    }
  },
})

function askDelete(account: ApiBankAccount): void {
  deleteError.value = ''
  deleting.value = account
}

/** Closes on success; a refusal stays in the dialog with the API's message. */
async function confirmDelete(): Promise<void> {
  const account = deleting.value
  if (!account || busyId.value !== null) {
    return
  }
  busyId.value = account.id
  deleteError.value = ''
  listError.value = ''
  try {
    apply((await deleteBankAccount(props.scope, account.id)).data)
    deleting.value = null
  } catch (caught) {
    deleteError.value = errorMessage(caught)
  } finally {
    busyId.value = null
  }
}

async function run(
  id: number,
  action: (scope: PayoutScope, id: number) => Promise<ApiEnvelope<BankAccountList>>,
): Promise<void> {
  if (busyId.value !== null) {
    return
  }
  busyId.value = id
  listError.value = ''
  try {
    apply((await action(props.scope, id)).data)
  } catch (caught) {
    listError.value = errorMessage(caught)
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <AccountCard :title="t('account.bank.title')" :icon="BankIcon" heading-id="bank-title">
    <template #action>
      <BaseButton variant="soft" :disabled="isLoading || isAtLimit" @click="startAdding">
        <template #icon><AddIcon class="size-5" aria-hidden="true" /></template>
        {{ t('account.bank.add') }}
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
    <p v-if="isAtLimit" class="mb-4 text-body-sm text-secondary" role="status">
      {{ t('account.bank.limitReached', { max }) }}
    </p>
    <ul v-if="accounts.length" class="flex flex-col gap-6" :aria-busy="busyId !== null">
      <li
        v-for="account in accounts"
        :key="account.id"
        class="flex flex-col items-start gap-6 rounded-lg border border-line p-4"
      >
        <div v-if="account.status === 'approved'" class="flex flex-col items-start gap-3">
          <DefaultChoice
            :selected="account.is_default"
            :selected-label="t('account.bank.default')"
            :select-label="t('account.bank.setDefault')"
            @select="run(account.id, setDefaultBankAccount)"
          />
          <p v-if="account.pending_change" class="flex flex-col items-start gap-1" role="status">
            <span
              class="inline-flex h-[34px] items-center rounded-lg bg-orange/10 px-2 py-1 text-body-sm text-orange"
            >
              {{ t('account.bank.changePending') }}
            </span>
            <span class="text-body-sm text-secondary">
              {{ t('account.bank.changePendingHint') }}
            </span>
          </p>
          <p
            v-else-if="account.change_rejection_reason"
            class="flex flex-col items-start gap-1"
            role="status"
          >
            <span
              class="inline-flex h-[34px] items-center rounded-lg bg-error/10 px-2 py-1 text-body-sm text-error"
            >
              {{ t('account.bank.changeRejected') }}
            </span>
            <span class="text-body-sm text-ink">
              {{ t('account.bank.reason', { reason: account.change_rejection_reason }) }}
            </span>
            <span class="text-body-sm text-secondary">
              {{ t('account.bank.changeRejectedHint') }}
            </span>
          </p>
        </div>
        <p v-else-if="account.status === 'rejected'" class="flex flex-col items-start gap-1">
          <span
            class="inline-flex h-[34px] items-center rounded-lg bg-error/10 px-2 py-1 text-body-sm text-error"
          >
            {{ t('account.bank.rejected') }}
          </span>
          <span v-if="account.rejection_reason" class="text-body-sm text-ink">
            {{ t('account.bank.reason', { reason: account.rejection_reason }) }}
          </span>
          <span class="text-body-sm text-secondary">{{ t('account.bank.rejectedHint') }}</span>
        </p>
        <p v-else class="flex flex-col items-start gap-1">
          <span
            class="inline-flex h-[34px] items-center rounded-lg bg-orange/10 px-2 py-1 text-body-sm text-orange"
          >
            {{ t('account.bank.pending') }}
          </span>
          <span class="text-body-sm text-secondary">{{ t('account.bank.pendingHint') }}</span>
        </p>

        <dl class="flex w-full flex-col gap-4">
          <div class="flex flex-col gap-1">
            <dt class="text-body-md text-secondary">{{ t('account.bank.bankName') }}</dt>
            <dd class="text-h4 text-ink">{{ bankName(account.bank_name) }}</dd>
          </div>
          <hr class="border-line" />
          <div class="flex flex-col gap-1">
            <dt class="text-body-md text-secondary">{{ t('account.bank.beneficiary') }}</dt>
            <dd class="flex items-center justify-between gap-4">
              <span class="min-w-0 text-h4 break-words text-ink">{{ account.account_holder }}</span>
              <button
                type="button"
                class="flex shrink-0 items-center gap-1 text-body-md text-secondary hover:text-primary"
                :aria-label="t('account.bank.copyField', { field: t('account.bank.beneficiary') })"
                @click="copyValue(`${account.id}-beneficiary`, account.account_holder)"
              >
                <TickIcon
                  v-if="copied && copiedKey === `${account.id}-beneficiary`"
                  class="size-6 text-success"
                  aria-hidden="true"
                />
                <CopyIcon v-else class="size-6 text-primary" aria-hidden="true" />
                {{ t('account.bank.copy') }}
              </button>
            </dd>
          </div>
          <hr class="border-line" />
          <div class="flex flex-col gap-1">
            <dt class="text-body-md text-secondary">{{ t('account.bank.iban') }}</dt>
            <dd class="flex items-center justify-between gap-2 sm:gap-4">
              <span
                dir="ltr"
                class="min-w-0 text-xs/6 font-semibold whitespace-nowrap text-ink tabular-nums min-[400px]:text-[13px] sm:text-h4"
                >{{ formatIban(account.iban) }}</span
              >
              <button
                type="button"
                class="flex shrink-0 items-center gap-1 text-body-md text-secondary hover:text-primary"
                :aria-label="t('account.bank.copyField', { field: t('account.bank.iban') })"
                @click="copyValue(`${account.id}-iban`, account.iban)"
              >
                <TickIcon
                  v-if="copied && copiedKey === `${account.id}-iban`"
                  class="size-6 text-success"
                  aria-hidden="true"
                />
                <CopyIcon v-else class="size-6 text-primary" aria-hidden="true" />
                <span class="hidden sm:inline">{{ t('account.bank.copy') }}</span>
              </button>
            </dd>
          </div>
        </dl>

        <div class="flex flex-wrap gap-6">
          <BaseButton
            variant="soft"
            :aria-label="t('account.bank.editAccount', { name: bankName(account.bank_name) })"
            @click="startEditing(account)"
          >
            <template #icon><EditIcon class="size-5" aria-hidden="true" /></template>
            {{ t('account.edit') }}
          </BaseButton>
          <BaseButton
            variant="soft"
            class="text-error!"
            :aria-label="t('account.bank.deleteAccount', { name: bankName(account.bank_name) })"
            :disabled="busyId !== null"
            @click="askDelete(account)"
          >
            <template #icon><DeleteIcon class="size-5" aria-hidden="true" /></template>
            {{ t('account.bank.delete') }}
          </BaseButton>
        </div>
      </li>
    </ul>
    <p v-else-if="isLoading" class="py-6 text-center text-body-md text-secondary" role="status">
      {{ t('account.loading') }}
    </p>
    <p v-else-if="!listError" class="py-6 text-center text-body-md text-secondary">
      {{ t('account.bank.empty') }}
    </p>
    <p class="sr-only" aria-live="polite">{{ copied ? t('account.bank.copied') : '' }}</p>
  </AccountCard>

  <BaseModal
    v-model:open="isFormOpen"
    labelled-by="bank-form-title"
    panel-class="max-w-[822px] px-5 py-8 sm:px-12"
    close-class="top-4 end-4"
    :dismissible="!isRequestingCode"
  >
    <h2 id="bank-form-title" class="mb-[31px] flex items-center gap-2 text-h2 text-ink">
      <BankIcon class="size-6 shrink-0 text-secondary" aria-hidden="true" />
      {{ editedAccount ? t('account.bank.editTitle') : t('account.bank.addTitle') }}
    </h2>
    <p
      v-if="formError"
      class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ formError }}
    </p>
    <BankAccountForm
      v-if="editing"
      :key="editedAccount?.id ?? 'new'"
      :account="pending?.values ?? formAccount"
      :server-errors="serverErrors"
      :scope="scope"
      :loading="isRequestingCode"
      :submit-label="editedAccount ? t('account.edit') : t('account.bank.submitAdd')"
      @save="save"
    />
  </BaseModal>

  <DashboardDrawer
    v-if="addLayout === 'drawer'"
    v-model:open="isAddDrawerOpen"
    :title="t('account.bank.addTitle')"
  >
    <div v-if="isAddSent" class="px-6 py-4" role="status">
      <div class="flex flex-col items-center gap-2 rounded-2xl bg-surface px-6 py-12 text-center">
        <span class="grid size-10 place-items-center rounded-full bg-accent text-primary">
          <TickIcon class="size-8" aria-hidden="true" />
        </span>
        <p class="text-h4 text-ink">{{ t('dashboard.finance.withdraw.accountSent') }}</p>
        <p class="text-body-md text-secondary">
          {{ t('dashboard.finance.withdraw.accountSentHint') }}
        </p>
      </div>
    </div>
    <div v-else class="px-6 py-4">
      <p
        v-if="formError"
        class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ formError }}
      </p>
      <BankAccountForm
        v-if="isAddDrawerOpen"
        :account="pending?.values"
        :server-errors="serverErrors"
        :scope="scope"
        :loading="isRequestingCode"
        :submit-label="t('account.bank.submitAdd')"
        class="[&_button[type=submit]]:w-full!"
        @save="save"
      />
    </div>
  </DashboardDrawer>

  <ConfirmDialog
    v-model:open="isDeleteOpen"
    :title="t('account.bank.deleteConfirm.title')"
    :hint="t('account.bank.deleteConfirm.hint')"
    :confirm-label="t('account.bank.deleteConfirm.yes')"
    :cancel-label="t('account.bank.deleteConfirm.no')"
    :loading="deleting !== null && busyId === deleting.id"
    :error="deleteError"
    @confirm="confirmDelete"
  />

  <OtpDialog
    v-model:open="isOtpOpen"
    :code-length="challenge?.code_length"
    :verify="confirmWithCode"
    :resend="resendCode"
    :resend-at="challenge?.resend_available_at"
    @confirmed="afterCode"
  />

  <BaseModal
    v-model:open="isSaved"
    tone="surface"
    panel-class="max-w-[320px] rounded-2xl px-6 py-12"
    close-class="top-2 start-2"
  >
    <div class="flex flex-col items-center gap-2 text-center" role="status">
      <span class="grid size-10 place-items-center rounded-full bg-accent text-primary">
        <TickIcon class="size-8" aria-hidden="true" />
      </span>
      <p class="text-h4 text-secondary">{{ t('account.bank.saved') }}</p>
      <p class="text-body-md text-secondary">{{ savedHint }}</p>
    </div>
  </BaseModal>
</template>
