<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'

import EditIcon from '@/assets/icons/pencil-edit-02--solid-rounded.svg'
import AddressForm from '@/components/account/AddressForm.vue'
import { useAccountState } from '@/components/account/useAccountState'
import { useLocalizedText } from '@/composables/useLocalizedText'

import { deliveryCityName } from './deliveryAddress'
import ShopCard from './ShopCard.vue'

/**
 * "عنوان التوصيل" card of the cart (Figma 588:16534). The trader has one address: the first time
 * the cart asks for it and saves it to the profile; afterwards it shows the saved address with a
 * link to change it in the profile.
 */
defineProps<{ showError: boolean }>()
const { t } = useI18n()
const localized = useLocalizedText()
const { state, saveAddress } = useAccountState()
</script>

<template>
  <ShopCard
    id="delivery-address"
    :title="t('shop.cart.addressTitle')"
    body-class="flex flex-col gap-4 p-6"
  >
    <div v-if="state.address" class="flex flex-col items-start gap-4">
      <p class="flex flex-col gap-1">
        <span class="text-body-sm text-secondary">
          {{ localized(deliveryCityName(state.address.cityId)) }}
        </span>
        <span class="text-body-lg break-words text-ink">{{ state.address.address }}</span>
      </p>
      <RouterLink
        :to="{ name: 'account-addresses' }"
        class="flex items-center gap-1 text-body-sm text-primary transition-opacity hover:opacity-70"
      >
        <EditIcon class="size-4" aria-hidden="true" />
        {{ t('shop.address.editInProfile') }}
      </RouterLink>
    </div>
    <template v-else>
      <p
        class="text-body-md"
        :class="showError ? 'text-error' : 'text-secondary'"
        :role="showError ? 'alert' : undefined"
      >
        {{ showError ? t('shop.address.missing') : t('shop.address.firstTime') }}
      </p>
      <AddressForm :submit-label="t('shop.address.save')" @save="saveAddress" />
    </template>
  </ShopCard>
</template>
