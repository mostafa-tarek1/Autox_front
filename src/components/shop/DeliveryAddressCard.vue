<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'

import EditIcon from '@/assets/icons/pencil-edit-02--solid-rounded.svg'
import AddressForm from '@/components/account/AddressForm.vue'
import { defaultAddress, useAccountState } from '@/components/account/useAccountState'
import { useLocalizedText } from '@/composables/useLocalizedText'

import { deliveryCityName } from './deliveryAddress'
import ShopCard from './ShopCard.vue'

/**
 * "عنوان التوصيل" card of the cart (Figma 588:16534). With no address yet the cart asks for one and
 * saves it to the profile as the default; afterwards it shows the default address with a link to
 * the profile, where the trader adds others and picks the default.
 */
defineProps<{ showError: boolean }>()
const { t } = useI18n()
const localized = useLocalizedText()
const { state, saveAddress } = useAccountState()
const address = computed(() => defaultAddress(state.addresses))
</script>

<template>
  <ShopCard
    id="delivery-address"
    :title="t('shop.cart.addressTitle')"
    body-class="flex flex-col gap-4 p-6"
  >
    <div v-if="address" class="flex flex-col items-start gap-4">
      <p class="flex flex-col gap-1">
        <span class="text-body-sm text-secondary">
          {{ localized(deliveryCityName(address.cityId)) }}
        </span>
        <span class="text-body-lg break-words text-ink">{{ address.address }}</span>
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
      <AddressForm :submit-label="t('shop.address.save')" @save="(values) => saveAddress(values)" />
    </template>
  </ShopCard>
</template>
