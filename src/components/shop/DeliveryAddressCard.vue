<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'

import EditIcon from '@/assets/icons/pencil-edit-02--solid-rounded.svg'
import AddressForm from '@/components/account/AddressForm.vue'
import type { TraderAddressValues } from '@/components/account/types'
import { addAddress, fetchCities } from '@/services/api/account'
import { ApiError } from '@/services/api/client'
import { useAuthStore } from '@/stores/auth'

import ShopCard from './ShopCard.vue'

/**
 * "عنوان التوصيل" card of the cart (Figma 588:16534): the default address of the trader's account
 * (`GET traders/me`). With no address yet the cart asks for one and saves it to the profile
 * (`POST traders/me/addresses`, the first one becomes the default); afterwards it shows it with a
 * link to the profile, where the trader adds others and picks the default.
 */
defineProps<{ showError: boolean }>()
const { t } = useI18n()
const auth = useAuthStore()

const address = computed(() => auth.account?.default_address ?? null)
const cities = ref<Array<{ value: string; label: string }>>([])
const isSaving = ref(false)
const saveError = ref('')

onMounted(async () => {
  if (!auth.account) {
    await auth.loadAccount().catch(() => undefined)
  }
  if (!address.value) {
    const list = await fetchCities().catch(() => [])
    cities.value = list.map((city) => ({ value: String(city.id), label: city.name }))
  }
})

async function save(values: TraderAddressValues): Promise<void> {
  isSaving.value = true
  saveError.value = ''
  try {
    await addAddress({ delivery_city_id: Number(values.cityId), address: values.address })
    await auth.loadAccount()
  } catch (cause) {
    saveError.value = cause instanceof ApiError && cause.status ? cause.message : t('errors.network')
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <ShopCard
    id="delivery-address"
    :title="t('shop.cart.addressTitle')"
    body-class="flex flex-col gap-4 p-6"
  >
    <div v-if="address" class="flex flex-col items-start gap-4">
      <p class="flex flex-col gap-1">
        <span class="text-body-sm text-secondary">{{ address.delivery_city.name }}</span>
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
    <template v-else-if="auth.account">
      <p
        class="text-body-md"
        :class="showError ? 'text-error' : 'text-secondary'"
        :role="showError ? 'alert' : undefined"
      >
        {{ showError ? t('shop.address.missing') : t('shop.address.firstTime') }}
      </p>
      <p v-if="saveError" class="text-body-md text-error" role="alert">{{ saveError }}</p>
      <AddressForm
        :submit-label="t('shop.address.save')"
        :cities="cities"
        :saving="isSaving"
        @save="save"
      />
    </template>
  </ShopCard>
</template>
