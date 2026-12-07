<script setup lang="ts">
import { useClipboard } from '@vueuse/core'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import BankIcon from '@/assets/icons/bank--stroke-rounded.svg'
import CopyIcon from '@/assets/icons/copy-01--duotone-rounded.svg'
import DeleteIcon from '@/assets/icons/delete-01--stroke-standard.svg'
import EditIcon from '@/assets/icons/pencil-edit-02--stroke-standard.svg'
import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import DashboardDrawer from '@/components/dashboard/shared/DashboardDrawer.vue'
import BankAccountForm from '@/components/account/BankAccountForm.vue'
import DefaultChoice from '@/components/account/DefaultChoice.vue'
import { useAccountState, type BankAccountValues } from '@/components/account/useAccountState'
import { formatIban } from '@/components/account/validators'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import OtpDialog from '@/components/ui/OtpDialog.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { BANK_ACCOUNT_LIMIT, saudiBanks, type BankAccount } from '@/mocks/account'

/**
 * Bank accounts of the trader (and of the supplier, in its profile). Several are allowed (C-257):
 * a new account shows «قيد المراجعة» until the admin approves it; an edit of an approved account
 * shows «تعديل قيد المراجعة» while the account keeps working with its current details. A rejected
 * account shows «مرفوض» with the admin's reason, and editing it sends it for review again; a
 * rejected edit shows «تم رفض التعديل» with its reason while the account keeps working (spec 022).
 * The default is picked among the approved ones (withdrawals preselect it). At the API's `max`
 * adding is disabled and the card says why.
 *
 * `drawer`: the supplier profile adds an account in a side panel that ends on "تم ارسال بيانات
 * الحساب" (Figma "Add Account" 1212:12819); editing stays a dialog there too (1330:14657).
 */
const props = withDefaults(defineProps<{ addLayout?: 'modal' | 'drawer' }>(), {
  addLayout: 'modal',
})
const { t } = useI18n()
const localized = useLocalizedText()
const isAddDrawerOpen = ref(false)
const isAddSent = ref(false)
const { state, saveBankAccount, removeBankAccount, setDefaultBankAccount } = useAccountState()

/** The API's `max`: no more accounts can be added past it. */
const isAtLimit = computed(() => state.bankAccounts.length >= BANK_ACCOUNT_LIMIT)
const { copy, copied } = useClipboard({ legacy: true })

/** `null` = closed, `'new'` = adding, otherwise the account being edited. */
const editing = ref<BankAccount | 'new' | null>(null)
const isSaved = ref(false)
const isOtpOpen = ref(false)
/** Bank details wait for the OTP before they are sent (Figma 1319:14254 next to "Edit"). */
const pending = ref<{ values: BankAccountValues; id?: string } | null>(null)
const copiedKey = ref('')

function startAdding(): void {
  if (props.addLayout === 'drawer') {
    isAddSent.value = false
    isAddDrawerOpen.value = true
    return
  }
  editing.value = 'new'
}

function saveFromDrawer(values: BankAccountValues): void {
  pending.value = { values }
  isOtpOpen.value = true
}

const isFormOpen = computed({
  get: () => editing.value !== null && !(props.addLayout === 'drawer' && editing.value === 'new'),
  set: (open) => {
    if (!open) {
      editing.value = null
    }
  },
})
const editedAccount = computed(() =>
  editing.value && editing.value !== 'new' ? editing.value : undefined,
)
/** An edit already waiting for the admin is what the form shows, so it can be corrected. */
const formAccount = computed(() => {
  const account = editedAccount.value
  return account?.pendingChange ? { ...account, ...account.pendingChange } : account
})
/** The saved dialog's hint: a new account waits to be usable; an edit leaves it usable meanwhile. */
const savedHint = ref('')

const bankName = (bankId: string) => {
  const bank = saudiBanks.find((entry) => entry.id === bankId)
  return bank ? localized(bank.name) : bankId
}

async function copyValue(key: string, value: string): Promise<void> {
  await copy(value)
  copiedKey.value = key
}

function save(values: BankAccountValues): void {
  pending.value = { values, id: editedAccount.value?.id }
  editing.value = null
  isOtpOpen.value = true
}

function confirmSave(): void {
  if (!pending.value) {
    return
  }
  const { id } = pending.value
  const wasApproved = state.bankAccounts.some(
    (account) => account.id === id && account.status === 'approved',
  )
  savedHint.value = wasApproved
    ? t('account.bank.changePendingHint')
    : t('account.bank.pendingHint')
  saveBankAccount(pending.value.values, id)
  if (isAddDrawerOpen.value) {
    isAddSent.value = true
  } else {
    isSaved.value = true
  }
  pending.value = null
}
</script>

<template>
  <AccountCard :title="t('account.bank.title')" :icon="BankIcon" heading-id="bank-title">
    <template #action>
      <BaseButton variant="soft" :disabled="isAtLimit" @click="startAdding">
        <template #icon><AddIcon class="size-5" aria-hidden="true" /></template>
        {{ t('account.bank.add') }}
      </BaseButton>
    </template>

    <p v-if="isAtLimit" class="mb-4 text-body-sm text-secondary" role="status">
      {{ t('account.bank.limitReached', { max: BANK_ACCOUNT_LIMIT }) }}
    </p>
    <ul v-if="state.bankAccounts.length" class="flex flex-col gap-6">
      <li
        v-for="account in state.bankAccounts"
        :key="account.id"
        class="flex flex-col items-start gap-6 rounded-lg border border-line p-4"
      >
        <div v-if="account.status === 'approved'" class="flex flex-col items-start gap-3">
          <DefaultChoice
            :selected="account.isDefault"
            :selected-label="t('account.bank.default')"
            :select-label="t('account.bank.setDefault')"
            @select="setDefaultBankAccount(account.id)"
          />
          <p v-if="account.pendingChange" class="flex flex-col items-start gap-1" role="status">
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
            v-else-if="account.changeRejectionReason"
            class="flex flex-col items-start gap-1"
            role="status"
          >
            <span
              class="inline-flex h-[34px] items-center rounded-lg bg-error/10 px-2 py-1 text-body-sm text-error"
            >
              {{ t('account.bank.changeRejected') }}
            </span>
            <span class="text-body-sm text-ink">
              {{ t('account.bank.reason', { reason: localized(account.changeRejectionReason) }) }}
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
          <span v-if="account.rejectionReason" class="text-body-sm text-ink">
            {{ t('account.bank.reason', { reason: localized(account.rejectionReason) }) }}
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
            <dd class="text-h4 text-ink">{{ bankName(account.bankId) }}</dd>
          </div>
          <hr class="border-line" />
          <div class="flex flex-col gap-1">
            <dt class="text-body-md text-secondary">{{ t('account.bank.beneficiary') }}</dt>
            <dd class="flex items-center justify-between gap-4">
              <span class="min-w-0 text-h4 break-words text-ink">{{
                localized(account.beneficiary)
              }}</span>
              <button
                type="button"
                class="flex shrink-0 items-center gap-1 text-body-md text-secondary hover:text-primary"
                :aria-label="t('account.bank.copyField', { field: t('account.bank.beneficiary') })"
                @click="copyValue(`${account.id}-beneficiary`, localized(account.beneficiary))"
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
            :aria-label="t('account.bank.editAccount', { name: bankName(account.bankId) })"
            @click="editing = account"
          >
            <template #icon><EditIcon class="size-5" aria-hidden="true" /></template>
            {{ t('account.edit') }}
          </BaseButton>
          <BaseButton
            variant="soft"
            class="text-error!"
            :aria-label="t('account.bank.deleteAccount', { name: bankName(account.bankId) })"
            @click="removeBankAccount(account.id)"
          >
            <template #icon><DeleteIcon class="size-5" aria-hidden="true" /></template>
            {{ t('account.bank.delete') }}
          </BaseButton>
        </div>
      </li>
    </ul>
    <p v-else class="py-6 text-center text-body-md text-secondary">{{ t('account.bank.empty') }}</p>
    <p class="sr-only" aria-live="polite">{{ copied ? t('account.bank.copied') : '' }}</p>
  </AccountCard>

  <BaseModal
    v-model:open="isFormOpen"
    labelled-by="bank-form-title"
    panel-class="max-w-[822px] px-5 py-8 sm:px-12"
    close-class="top-4 end-4"
  >
    <h2 id="bank-form-title" class="mb-[31px] flex items-center gap-2 text-h2 text-ink">
      <BankIcon class="size-6 shrink-0 text-secondary" aria-hidden="true" />
      {{ editedAccount ? t('account.bank.editTitle') : t('account.bank.addTitle') }}
    </h2>
    <BankAccountForm
      v-if="editing"
      :key="editedAccount?.id ?? 'new'"
      :account="formAccount"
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
      <BankAccountForm
        v-if="isAddDrawerOpen"
        :submit-label="t('account.bank.submitAdd')"
        class="[&_button[type=submit]]:w-full!"
        @save="saveFromDrawer"
      />
    </div>
  </DashboardDrawer>

  <OtpDialog v-model:open="isOtpOpen" @confirmed="confirmSave" />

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
