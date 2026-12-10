<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import DeleteIcon from '@/assets/icons/delete-01--stroke-standard.svg'
import EditIcon from '@/assets/icons/pencil-edit-02--solid-rounded.svg'
import LocationIcon from '@/assets/icons/location-04--stroke-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import AddressForm from '@/components/account/AddressForm.vue'
import DefaultChoice from '@/components/account/DefaultChoice.vue'
import type { TraderAddressValues } from '@/components/account/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import {
  addAddress,
  deleteAddress,
  fetchAddresses,
  fetchCities,
  setDefaultAddress,
  updateAddress,
  type AddressList,
} from '@/services/api/account'
import type { TraderAddress } from '@/services/api/auth'
import type { ApiEnvelope } from '@/services/api/client'
import { useAuthStore } from '@/stores/auth'

/**
 * "عناوين الشحن" (Figma account / addresses, spec 022 §1): every shipping address in its own card,
 * numbered «العنوان N», with the default marked and «تحديد كعنوان افتراضي» on the others. "اضافة
 * جديد" adds one; the first address becomes the default (the cart also asks for it and saves it
 * here). At the API's `max` adding is disabled and the card says why. «حذف» removes an address
 * (C-283) once the trader confirms it (decision 4); a deleted default passes to the newest one
 * left. Every call returns the whole list.
 */
const { t } = useI18n()
const auth = useAuthStore()
const errorMessage = useApiErrorMessage()

const addresses = ref<TraderAddress[]>([])
const max = ref(10)
const cities = ref<Array<{ value: string; label: string }>>([])
const isLoading = ref(true)
const error = ref('')
const busyId = ref<number | null>(null)

/** `null` = closed, `'new'` = adding, otherwise the address being edited. */
const editing = ref<TraderAddress | 'new' | null>(null)
const isSaving = ref(false)
const formError = ref('')

const isModalOpen = computed({
  get: () => editing.value !== null,
  set: (open) => {
    if (!open && !isSaving.value) {
      editing.value = null
    }
  },
})

const isAtLimit = computed(() => addresses.value.length >= max.value)

const editedAddress = computed(() =>
  editing.value && editing.value !== 'new' ? editing.value : undefined,
)
const formAddress = computed<TraderAddressValues | undefined>(() =>
  editedAddress.value
    ? {
        cityId: String(editedAddress.value.delivery_city.id),
        address: editedAddress.value.address,
      }
    : undefined,
)

async function load(): Promise<void> {
  isLoading.value = true
  error.value = ''
  try {
    const [list, cityList] = await Promise.all([fetchAddresses(), fetchCities()])
    apply(list)
    cities.value = cityList.map((city) => ({ value: String(city.id), label: city.name }))
  } catch (caught) {
    error.value = errorMessage(caught)
  } finally {
    isLoading.value = false
  }
}

onMounted(load)

function apply(list: AddressList): void {
  addresses.value = list.addresses
  max.value = list.max
}

/** The cart reads the default address from the account: keep it in step. */
function afterChange(reply: ApiEnvelope<AddressList>): void {
  apply(reply.data)
  void auth.loadAccount().catch(() => undefined)
}

function startAdding(): void {
  formError.value = ''
  editing.value = 'new'
}

function startEditing(address: TraderAddress): void {
  formError.value = ''
  editing.value = address
}

async function save(values: TraderAddressValues): Promise<void> {
  if (isSaving.value) {
    return
  }
  isSaving.value = true
  formError.value = ''
  const body = { delivery_city_id: Number(values.cityId), address: values.address }
  try {
    const id = editedAddress.value?.id
    afterChange(id === undefined ? await addAddress(body) : await updateAddress(id, body))
    editing.value = null
  } catch (caught) {
    formError.value = errorMessage(caught)
  } finally {
    isSaving.value = false
  }
}

/** The address whose «حذف» was pressed: nothing is deleted before the trader confirms. */
const deleting = ref<TraderAddress | null>(null)
const deleteError = ref('')
const isDeleteOpen = computed({
  get: () => deleting.value !== null,
  set: (open) => {
    if (!open && busyId.value === null) {
      deleting.value = null
    }
  },
})

function askDelete(address: TraderAddress): void {
  deleteError.value = ''
  deleting.value = address
}

/** Closes on success; a refusal stays in the dialog with the API's message. */
async function confirmDelete(): Promise<void> {
  const address = deleting.value
  if (!address || busyId.value !== null) {
    return
  }
  busyId.value = address.id
  deleteError.value = ''
  error.value = ''
  try {
    afterChange(await deleteAddress(address.id))
    deleting.value = null
  } catch (caught) {
    deleteError.value = errorMessage(caught)
  } finally {
    busyId.value = null
  }
}

async function run(id: number, action: (id: number) => Promise<ApiEnvelope<AddressList>>) {
  if (busyId.value !== null) {
    return
  }
  busyId.value = id
  error.value = ''
  try {
    afterChange(await action(id))
  } catch (caught) {
    error.value = errorMessage(caught)
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <AccountCard
    :title="t('account.addresses.title')"
    :icon="LocationIcon"
    heading-id="addresses-title"
  >
    <template #action>
      <BaseButton variant="soft" :disabled="isLoading || isAtLimit" @click="startAdding">{{
        t('account.addresses.add')
      }}</BaseButton>
    </template>

    <p
      v-if="error"
      class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ error }}
    </p>
    <p v-if="isAtLimit" class="mb-4 text-body-sm text-secondary" role="status">
      {{ t('account.addresses.limitReached', { max }) }}
    </p>

    <ul v-if="addresses.length" class="flex flex-col gap-3" :aria-busy="busyId !== null">
      <li
        v-for="(address, index) in addresses"
        :key="address.id"
        class="flex flex-col items-start gap-4 rounded-xl border border-line p-4"
      >
        <DefaultChoice
          :selected="address.is_default"
          :selected-label="t('account.addresses.default')"
          :select-label="t('account.addresses.setDefault')"
          @select="run(address.id, setDefaultAddress)"
        />
        <div class="flex w-full flex-col items-start gap-6">
          <div class="flex min-w-0 flex-col gap-1">
            <p class="text-body-sm text-secondary">
              {{ t('account.addresses.label', { number: index + 1 }) }}
            </p>
            <!-- The design's one address line: the API keeps the city apart, so it ends the line. -->
            <p class="text-body-lg break-words text-ink">
              {{ address.address }}، {{ address.delivery_city.name }}
            </p>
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
              @click="startEditing(address)"
            >
              <EditIcon class="size-4" aria-hidden="true" />
              {{ t('account.edit') }}
            </button>
            <button
              type="button"
              class="flex shrink-0 items-center gap-1 text-body-sm text-error transition-opacity hover:opacity-70 disabled:opacity-50"
              :disabled="busyId !== null"
              :aria-label="
                t('account.addresses.deleteAddress', {
                  name: t('account.addresses.label', { number: index + 1 }),
                })
              "
              @click="askDelete(address)"
            >
              <DeleteIcon class="size-4" aria-hidden="true" />
              {{ t('account.addresses.delete') }}
            </button>
          </div>
        </div>
      </li>
    </ul>
    <p v-else-if="isLoading" class="py-6 text-center text-body-md text-secondary" role="status">
      {{ t('account.loading') }}
    </p>
    <p v-else-if="!error" class="py-6 text-center text-body-md text-secondary">
      {{ t('account.addresses.empty') }}
    </p>
  </AccountCard>

  <BaseModal
    v-model:open="isModalOpen"
    labelled-by="address-form-title"
    panel-class="max-w-[822px] px-5 py-8 sm:px-12"
    close-class="top-4 end-4"
    :dismissible="!isSaving"
  >
    <h2 id="address-form-title" class="mb-[31px] flex items-center gap-2 text-h2 text-ink">
      <LocationIcon class="size-6 shrink-0 text-secondary" aria-hidden="true" />
      {{ editedAddress ? t('account.addresses.editTitle') : t('account.addresses.addTitle') }}
    </h2>
    <p
      v-if="formError"
      class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ formError }}
    </p>
    <AddressForm
      v-if="editing"
      :key="editedAddress?.id ?? 'new'"
      :address="formAddress"
      :cities="cities"
      :saving="isSaving"
      :submit-label="editedAddress ? t('account.edit') : t('account.addresses.submitAdd')"
      @save="save"
    />
  </BaseModal>

  <ConfirmDialog
    v-model:open="isDeleteOpen"
    :title="t('account.addresses.deleteConfirm.title')"
    :hint="t('account.addresses.deleteConfirm.hint')"
    :confirm-label="t('account.addresses.deleteConfirm.yes')"
    :cancel-label="t('account.addresses.deleteConfirm.no')"
    :loading="deleting !== null && busyId === deleting.id"
    :error="deleteError"
    @confirm="confirmDelete"
  />
</template>
