<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import SelectField from '@/components/form/SelectField.vue'
import TextField from '@/components/form/TextField.vue'
import { composeAddressDetails } from '@/components/shop/deliveryAddress'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import type { ShippingAddress } from '@/mocks/account'
import { deliveryCities } from '@/mocks/shop'

import { useFormValidation } from './useFormValidation'
import { minLength, required } from './validators'

export type AddressFormValues = Pick<
  ShippingAddress,
  'city' | 'district' | 'street' | 'building' | 'address'
>

/**
 * Shipping address fields (Figma "اضافة جديد" 1105:10317 / "تعديل" 1105:10456): city, district,
 * street and building, which also fill "عنوانك بالتفصيل" as in the cart.
 */
const props = defineProps<{ address?: ShippingAddress; submitLabel: string }>()
const emit = defineEmits<{ save: [values: AddressFormValues] }>()
const { t } = useI18n()
const localized = useLocalizedText()

const cityOptions = computed(() =>
  deliveryCities.map((city) => ({ value: city.value, label: localized(city.label) })),
)

const { values, errors, check } = useFormValidation(
  {
    city: props.address?.city ?? 'riyadh',
    district: props.address?.district ?? '',
    street: props.address?.street ?? '',
    building: props.address?.building ?? '',
    address: props.address?.address ?? '',
  },
  { city: [required], address: [required, minLength(5)] },
)

const cityLabel = computed(
  () => cityOptions.value.find((option) => option.value === values.city)?.label,
)

watch(
  () => [cityLabel.value, values.district, values.street, values.building],
  (parts) => {
    values.address = composeAddressDetails(parts)
  },
)

function submit(): void {
  if (check()) {
    emit('save', {
      city: values.city,
      district: values.district.trim(),
      street: values.street.trim(),
      building: values.building.trim(),
      address: values.address.trim(),
    })
  }
}
</script>

<template>
  <form class="flex flex-col gap-[31px]" novalidate @submit.prevent="submit">
    <div class="flex flex-col gap-4 py-6">
      <SelectField
        :model-value="values.city || null"
        :options="cityOptions"
        :label="t('shop.address.city')"
        required-mark
        :placeholder="t('shop.address.cityPlaceholder')"
        :error="errors.city"
        @update:model-value="values.city = $event ?? ''"
      />
      <TextField
        v-model="values.district"
        :label="t('shop.address.district')"
        :placeholder="t('shop.address.districtPlaceholder')"
      />
      <TextField
        v-model="values.street"
        :label="t('shop.address.street')"
        :placeholder="t('shop.address.streetPlaceholder')"
        autocomplete="address-line1"
      />
      <TextField
        v-model="values.building"
        :label="t('shop.address.building')"
        :placeholder="t('shop.address.buildingPlaceholder')"
        inputmode="numeric"
      />
      <TextField
        v-model="values.address"
        :label="t('shop.address.details')"
        :placeholder="t('shop.address.detailsPlaceholder')"
        :error="errors.address"
        autocomplete="street-address"
      />
    </div>
    <BaseButton type="submit" class="w-full sm:w-[238px] sm:self-start">
      {{ submitLabel }}
    </BaseButton>
  </form>
</template>
