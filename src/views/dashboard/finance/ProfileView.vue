<script setup lang="ts">
import { onMounted, ref } from 'vue'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import PinCard from '@/components/dashboard/finance/PinCard.vue'
import ProfileChangeRequests from '@/components/dashboard/finance/ProfileChangeRequests.vue'
import ProfileCompanyCard from '@/components/dashboard/finance/ProfileCompanyCard.vue'
import ProfilePersonalCard from '@/components/dashboard/finance/ProfilePersonalCard.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { fetchSupplierMe, type SupplierMe } from '@/services/api/supplier/account'
import AccountBankView from '@/views/account/AccountBankView.vue'

/**
 * Supplier profile (Figma 800:9646): the same personal, company and bank-account cards as the
 * customer "حسابي" pages, stacked on one page with the dashboard PIN after the personal details.
 * The personal and company details are the supplier's own (`GET supplier/me`); a change is a
 * request to the admin (025 §18), listed under them, after which the page reads both again. The
 * bank accounts are the shared screen on the supplier's endpoints (`supplier/bank-accounts`).
 */
const errorMessage = useApiErrorMessage()
const me = ref<SupplierMe | null>(null)
const error = ref('')
const history = ref<InstanceType<typeof ProfileChangeRequests> | null>(null)

async function loadMe(): Promise<void> {
  try {
    me.value = await fetchSupplierMe()
    error.value = ''
  } catch (caught) {
    error.value = errorMessage(caught)
  }
}

onMounted(loadMe)

/** A request was sent or withdrawn: what waits, and the list, as they stand now. */
function changed(): void {
  void loadMe()
  history.value?.reload()
}
</script>

<template>
  <!-- The dashboard profile uses 20px (H3) section titles; the trader's account pages use H2. -->
  <div class="flex flex-col gap-6 [&_h2]:text-h3">
    <p
      v-if="error"
      class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ error }}
    </p>
    <ProfilePersonalCard :me="me" @changed="changed" />
    <PinCard />
    <ProfileCompanyCard :me="me" @changed="changed" />
    <ProfileChangeRequests ref="history" @changed="changed" />
    <AccountBankView add-layout="drawer" scope="supplier" />
  </div>
</template>
