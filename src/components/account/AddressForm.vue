<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import SelectField from '@/components/form/SelectField.vue'
import TextField from '@/components/form/TextField.vue'
import { nextAddressDetails } from '@/components/shop/deliveryAddress'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useLocalizedText, type LocalizedText } from '@/composables/useLocalizedText'
import type { TraderAddressValues } from '@/mocks/account'
import { deliveryCities } from '@/mocks/shop'

import { useFormValidation } from './useFormValidation'
import { minLength, required } from './validators'

/**
 * The trader's delivery address (Figma "اضافة جديد" 1105:10317 / "تعديل" 1105:10456): city,
 * district, street and building are fields, and they compose "عنوانك بالتفصيل", which is what is
 * saved with the city id. Editing a saved address starts from its text, which stays until the
 * trader fills district, street or building again; a text typed by hand is never overwritten.
 */
const props = defineProps<{
  address?: TraderAddressValues | null
  submitLabel: string
  /** Delivery cities to pick from (the API's `GET cities`); the mock list otherwise. */
  cities?: Array<{ value: string; label: LocalizedText }>
  /** Disables the button while the address is being saved. */
  saving?: boolean
}>()
const emit = defineEmits<{ save: [address: TraderAddressValues] }>()
const { t } = useI18n()
const localized = useLocalizedText()

const cityOptions = computed(() =>
  (props.cities ?? deliveryCities).map((city) => ({
    value: city.value,
    label: localized(city.label),
  })),
)

const { values, errors, check } = useFormValidation(
  {
    city: props.address?.cityId ?? '',
    district: '',
    street: '',
    building: '',
    address: props.address?.address ?? '',
  },
  { city: [required], address: [required, minLength(5)] },
)

const cityLabel = computed(
  () => cityOptions.value.find((option) => option.value === values.city)?.label,
)

/** Set once the trader types in "عنوانك بالتفصيل" themselves. */
const detailsWrittenByHand = ref(false)

watch(
  () => [cityLabel.value, values.district, values.street, values.building] as const,
  ([city, district, street, building]) => {
    values.address = nextAddressDetails(
      values.address,
      city,
      [district, street, building],
      detailsWrittenByHand.value,
    )
  },
)

function onDetailsInput(value: string): void {
  values.address = value
  detailsWrittenByHand.value = true
}

function submit(): void {
  if (check()) {
    emit('save', { cityId: values.city, address: values.address.trim() })
  }
}
</script>

<template>
  <form class="flex flex-col gap-[31px]" novalidate @submit.prevent="submit">
    <div class="flex flex-col gap-4">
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
        :model-value="values.address"
        :label="t('shop.address.details')"
        :placeholder="t('shop.address.detailsPlaceholder')"
        :error="errors.address"
        autocomplete="street-address"
        @update:model-value="onDetailsInput"
      />
    </div>
    <BaseButton type="submit" class="w-full sm:w-[238px] sm:self-start" :loading="saving">
      {{ submitLabel }}
    </BaseButton>
  </form>
</template>
