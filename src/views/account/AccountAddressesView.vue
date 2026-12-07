<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import DeleteIcon from '@/assets/icons/delete-01--stroke-standard.svg'
import EditIcon from '@/assets/icons/pencil-edit-02--solid-rounded.svg'
import LocationIcon from '@/assets/icons/location-04--stroke-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import AddressForm from '@/components/account/AddressForm.vue'
import DefaultChoice from '@/components/account/DefaultChoice.vue'
import { useAccountState } from '@/components/account/useAccountState'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { ADDRESS_LIMIT, type TraderAddress, type TraderAddressValues } from '@/mocks/account'

/**
 * "عناوين الشحن" (Figma account / addresses): every shipping address in its own card, numbered
 * «العنوان N», with the default marked and «تحديد كعنوان افتراضي» on the others. "اضافة جديد"
 * adds one; the first address becomes the default (the cart also asks for it and saves it here).
 * At the limit (the API's `max`) adding is disabled and the card says why. «حذف» beside «تعديل»
 * removes an address (C-283, not in the design); a deleted default passes to the latest one left.
 */
const { t } = useI18n()
const { state, saveAddress, removeAddress, setDefaultAddress } = useAccountState()

/** `null` = closed, `'new'` = adding, otherwise the address being edited. */
const editing = ref<TraderAddress | 'new' | null>(null)

const isModalOpen = computed({
  get: () => editing.value !== null,
  set: (open) => {
    if (!open) {
      editing.value = null
    }
  },
})

const isAtLimit = computed(() => state.addresses.length >= ADDRESS_LIMIT)

const editedAddress = computed(() =>
  editing.value && editing.value !== 'new' ? editing.value : undefined,
)

function save(values: TraderAddressValues): void {
  saveAddress(values, editedAddress.value?.id)
  editing.value = null
}
</script>

<template>
  <AccountCard
    :title="t('account.addresses.title')"
    :icon="LocationIcon"
    heading-id="addresses-title"
  >
    <template #action>
      <BaseButton variant="soft" :disabled="isAtLimit" @click="editing = 'new'">{{
        t('account.addresses.add')
      }}</BaseButton>
    </template>

    <p v-if="isAtLimit" class="mb-4 text-body-sm text-secondary" role="status">
      {{ t('account.addresses.limitReached', { max: ADDRESS_LIMIT }) }}
    </p>

    <ul v-if="state.addresses.length" class="flex flex-col gap-3">
      <li
        v-for="(address, index) in state.addresses"
        :key="address.id"
        class="flex flex-col items-start gap-4 rounded-xl border border-line p-4"
      >
        <DefaultChoice
          :selected="address.isDefault"
          :selected-label="t('account.addresses.default')"
          :select-label="t('account.addresses.setDefault')"
          @select="setDefaultAddress(address.id)"
        />
        <div class="flex w-full flex-col items-start gap-6">
          <div class="flex min-w-0 flex-col gap-1">
            <p class="text-body-sm text-secondary">
              {{ t('account.addresses.label', { number: index + 1 }) }}
            </p>
            <p class="text-body-lg break-words text-ink">{{ address.address }}</p>
          </div>
          <div class="flex items-center gap-6">
            <button
              type="button"
              class="flex shrink-0 items-center gap-1 text-body-sm text-primary transition-opacity hover:opacity-70"
              :aria-label="
                t('account.addresses.editAddress', {
                  name: t('account.addresses.label', { number: index + 1 }),
                })
              "
              @click="editing = address"
            >
              <EditIcon class="size-4" aria-hidden="true" />
              {{ t('account.edit') }}
            </button>
            <button
              type="button"
              class="flex shrink-0 items-center gap-1 text-body-sm text-error transition-opacity hover:opacity-70"
              :aria-label="
                t('account.addresses.deleteAddress', {
                  name: t('account.addresses.label', { number: index + 1 }),
                })
              "
              @click="removeAddress(address.id)"
            >
              <DeleteIcon class="size-4" aria-hidden="true" />
              {{ t('account.addresses.delete') }}
            </button>
          </div>
        </div>
      </li>
    </ul>
    <p v-else class="py-6 text-center text-body-md text-secondary">
      {{ t('account.addresses.empty') }}
    </p>
  </AccountCard>

  <BaseModal
    v-model:open="isModalOpen"
    labelled-by="address-form-title"
    panel-class="max-w-[822px] px-5 py-8 sm:px-12"
    close-class="top-4 end-4"
  >
    <h2 id="address-form-title" class="mb-[31px] flex items-center gap-2 text-h2 text-ink">
      <LocationIcon class="size-6 shrink-0 text-secondary" aria-hidden="true" />
      {{ editedAddress ? t('account.addresses.editTitle') : t('account.addresses.addTitle') }}
    </h2>
    <AddressForm
      v-if="editing"
      :key="editedAddress?.id ?? 'new'"
      :address="editedAddress"
      :submit-label="editedAddress ? t('account.save') : t('account.addresses.submitAdd')"
      @save="save"
    />
  </BaseModal>
</template>
