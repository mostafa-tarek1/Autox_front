<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import EditIcon from '@/assets/icons/pencil-edit-02--solid-rounded.svg'
import LocationIcon from '@/assets/icons/location-04--stroke-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import AddressForm from '@/components/account/AddressForm.vue'
import { useAccountState } from '@/components/account/useAccountState'
import { deliveryCityName } from '@/components/shop/deliveryAddress'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import type { TraderAddress } from '@/mocks/account'

/**
 * The trader's delivery address. A trader has one address: one card with an edit action, or an
 * empty state that adds it (the cart also asks for it the first time and saves it here).
 */
const { t } = useI18n()
const localized = useLocalizedText()
const { state, saveAddress } = useAccountState()
const isModalOpen = ref(false)

function save(address: TraderAddress): void {
  saveAddress(address)
  isModalOpen.value = false
}
</script>

<template>
  <AccountCard
    :title="t('account.addresses.title')"
    :icon="LocationIcon"
    heading-id="addresses-title"
  >
    <template v-if="!state.address" #action>
      <BaseButton variant="soft" @click="isModalOpen = true">{{
        t('account.addresses.add')
      }}</BaseButton>
    </template>

    <div
      v-if="state.address"
      class="flex flex-col items-start gap-6 rounded-xl border border-line p-4"
    >
      <dl class="flex min-w-0 flex-col gap-4">
        <div class="flex flex-col gap-1">
          <dt class="text-body-sm text-secondary">{{ t('shop.address.city') }}</dt>
          <dd class="text-body-lg text-ink">
            {{ localized(deliveryCityName(state.address.cityId)) }}
          </dd>
        </div>
        <div class="flex flex-col gap-1">
          <dt class="text-body-sm text-secondary">{{ t('shop.address.details') }}</dt>
          <dd class="text-body-lg break-words text-ink">{{ state.address.address }}</dd>
        </div>
      </dl>
      <button
        type="button"
        class="flex shrink-0 items-center gap-1 text-body-sm text-primary transition-opacity hover:opacity-70"
        :aria-label="t('account.addresses.editTitle')"
        @click="isModalOpen = true"
      >
        <EditIcon class="size-4" aria-hidden="true" />
        {{ t('account.edit') }}
      </button>
    </div>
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
      {{ state.address ? t('account.addresses.editTitle') : t('account.addresses.addTitle') }}
    </h2>
    <AddressForm
      v-if="isModalOpen"
      :address="state.address"
      :submit-label="state.address ? t('account.save') : t('account.addresses.submitAdd')"
      @save="save"
    />
  </BaseModal>
</template>
