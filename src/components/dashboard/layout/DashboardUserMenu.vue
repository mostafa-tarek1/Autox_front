<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import ArrowDownIcon from '@/assets/icons/arrow-down-01--stroke-standard.svg'
import LogoutIcon from '@/assets/icons/logout-03--stroke-rounded.svg'
import AccountIcon from '@/assets/icons/user-account--stroke-rounded.svg'
import UserIcon from '@/assets/icons/user--duotone-rounded.svg'
import BaseDropdown from '@/components/ui/BaseDropdown.vue'
import DropdownItem from '@/components/ui/DropdownItem.vue'
import { readStoredSupplierToken, useSupplierSessionStore } from '@/stores/supplierSession'

/**
 * The supplier's menu in every dashboard header: its name (`contact_name` from `GET supplier/me`,
 * read once mounted since the pages are pre-rendered signed out), the profile and sign-out.
 */
const { t } = useI18n()
const router = useRouter()
const session = useSupplierSessionStore()
const open = ref(false)

const name = computed(() => session.me?.contact_name ?? '')

onMounted(() => {
  if (readStoredSupplierToken() && !session.me) {
    session.loadMe().catch(() => {
      // A 401/403 is handled by the API plugin; the name simply stays empty otherwise.
    })
  }
})

/** `POST supplier/auth/sign-out`; the session ends here whatever the server answers. */
async function signOut(): Promise<void> {
  open.value = false
  await session.signOut()
  await router.push({ name: 'supplier-login' })
}
</script>

<template>
  <BaseDropdown v-model:open="open" align="end" width="w-[194px]">
    <template #trigger="{ toggle, menuId }">
      <button
        type="button"
        class="flex h-10 items-center gap-2 rounded-full border-[0.5px] border-line bg-surface p-1 sm:pe-2"
        :aria-label="t('nav.userMenu')"
        aria-haspopup="menu"
        :aria-expanded="open"
        :aria-controls="menuId"
        @click="toggle"
      >
        <span class="grid size-8 place-items-center rounded-full bg-white p-2 text-primary">
          <UserIcon class="size-4" aria-hidden="true" />
        </span>
        <span class="flex items-center gap-1">
          <span class="hidden max-w-32 truncate text-body-md text-secondary sm:inline">{{
            name
          }}</span>
          <ArrowDownIcon class="hidden size-4 text-secondary sm:block" aria-hidden="true" />
        </span>
      </button>
    </template>
    <DropdownItem :to="{ name: 'dashboard-profile' }">
      <template #icon><AccountIcon class="size-5" aria-hidden="true" /></template>
      {{ t('dashboard.profile') }}
    </DropdownItem>
    <DropdownItem class="text-error! hover:text-error!" @select="signOut">
      <template #icon><LogoutIcon class="size-5" aria-hidden="true" /></template>
      {{ t('nav.logout') }}
    </DropdownItem>
  </BaseDropdown>
</template>
