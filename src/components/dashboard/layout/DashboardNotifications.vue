<script setup lang="ts">
import { onClickOutside } from '@vueuse/core'
import { onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import NotificationIcon from '@/assets/icons/notification-02--stroke-rounded.svg'
import NavIconButton from '@/components/layout/NavIconButton.vue'
import NotificationsMenu from '@/components/layout/NotificationsMenu.vue'
import { useSupplierNotifications } from '@/composables/useTraderNotifications'
import { readStoredSupplierToken } from '@/stores/supplierSession'

/**
 * The supplier's bell in every dashboard header (spec 018 §2): the badge is
 * `GET supplier/notifications/unread-count`, read once mounted and on each page change; opening it
 * lists the latest (the server's own title and text, in the UI language) and reads them all. A
 * withdrawal executed or refused shows its amount under the title, with its reference or the
 * reason (`data.amount`, spec 025 §2).
 */
const { t, locale } = useI18n()
const route = useRoute()
const notifications = useSupplierNotifications()

const isOpen = ref(false)
const root = useTemplateRef<HTMLElement>('root')
onClickOutside(root, () => (isOpen.value = false))

function refreshCount(): void {
  if (readStoredSupplierToken()) {
    void notifications.refreshCount()
  }
}

watch(
  () => route.fullPath,
  () => {
    isOpen.value = false
    refreshCount()
  },
)
watch([isOpen, locale], ([open]) => {
  if (open) {
    void notifications.load()
  }
})
onMounted(refreshCount)
</script>

<template>
  <div ref="root" class="relative">
    <NavIconButton
      :label="t('nav.notifications')"
      :count="notifications.unread.value"
      aria-haspopup="dialog"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      <NotificationIcon class="size-6 text-primary" aria-hidden="true" />
    </NavIconButton>
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 -translate-y-1"
      leave-active-class="transition duration-100 ease-in"
      leave-to-class="opacity-0 -translate-y-1"
    >
      <NotificationsMenu
        v-if="isOpen"
        :notifications="notifications.items.value"
        :loading="notifications.loading.value"
        :error="notifications.error.value"
        class="fixed inset-x-4 top-[84px] z-40 sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-3"
        @close="isOpen = false"
      />
    </Transition>
  </div>
</template>
