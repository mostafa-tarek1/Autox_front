<script setup lang="ts">
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'

import CancelIcon from '@/assets/icons/cancel-circle--stroke-rounded.svg'
import HotPriceIcon from '@/assets/icons/hot-price--stroke-standard.svg'
import CartCheckIcon from '@/assets/icons/shopping-cart-check-01--stroke-standard.svg'
import CouponIcon from '@/assets/icons/coupon-01--stroke-rounded.svg'
import MoneyIcon from '@/assets/icons/money-01--stroke-rounded.svg'
import CartIcon from '@/assets/icons/shopping-cart-01--stroke-rounded.svg'
import PriceTag from '@/components/ui/PriceTag.vue'

import type { NotificationItem, NotificationKind } from './notifications'

/**
 * Bell dropdown (Figma "notifications" 1008:10947). `loading` until the first lines arrive;
 * `error` says why they could not be read.
 */
defineProps<{ notifications: NotificationItem[]; loading?: boolean; error?: string }>()

const kindIcons: Record<NotificationKind, Component> = {
  quoteOffer: HotPriceIcon,
  availabilityConfirmed: CartCheckIcon,
  newOrder: CartIcon,
  quoteRequest: CouponIcon,
  payout: MoneyIcon,
}
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>

<template>
  <div
    role="dialog"
    :aria-label="t('notifications.title')"
    class="flex max-h-[calc(100dvh-100px)] w-auto flex-col gap-[18px] overflow-y-auto rounded-3xl border-[0.6px] border-line bg-white pb-6 shadow-card sm:w-[400px]"
  >
    <header class="flex items-center justify-between gap-2 border-b border-line p-4">
      <h2 class="text-h4 text-ink">{{ t('notifications.title') }}</h2>
      <button
        type="button"
        class="text-ink hover:text-error"
        :aria-label="t('common.close')"
        @click="emit('close')"
      >
        <CancelIcon class="size-6" aria-hidden="true" />
      </button>
    </header>

    <p v-if="error" class="px-4 text-center text-body-sm text-error" role="alert">{{ error }}</p>
    <p
      v-else-if="loading && !notifications.length"
      class="px-4 text-center text-body-sm text-secondary"
      role="status"
    >
      {{ t('notifications.loading') }}
    </p>
    <p v-else-if="!notifications.length" class="px-4 text-center text-body-sm text-secondary">
      {{ t('notifications.empty') }}
    </p>
    <ul v-else class="flex flex-col gap-4 px-3">
      <li
        v-for="notification in notifications"
        :key="notification.id"
        class="flex items-start gap-2 rounded-2xl border-[0.5px] border-line bg-surface p-2"
      >
        <span
          class="grid size-10 shrink-0 place-items-center self-center rounded-xl bg-white p-2 text-ink shadow-card"
        >
          <component :is="kindIcons[notification.kind]" class="size-6" aria-hidden="true" />
        </span>
        <div class="flex min-w-0 flex-1 flex-col items-start gap-1">
          <p class="text-body-sm wrap-anywhere text-ink">{{ notification.title }}</p>
          <template v-if="notification.amount !== undefined">
            <PriceTag :amount="notification.amount" size="md" tone="primary" />
            <p v-if="notification.note" class="text-body-sm text-secondary">
              {{
                notification.note.kind === 'reason'
                  ? t('notifications.withdrawal.reason', { reason: notification.note.text })
                  : t('notifications.withdrawal.reference', { reference: notification.note.text })
              }}
            </p>
          </template>
          <p v-else-if="notification.body" class="text-body-sm wrap-anywhere text-secondary">
            {{ notification.body }}
          </p>
        </div>
        <time class="shrink-0 text-body-sm text-secondary" dir="ltr">{{ notification.time }}</time>
      </li>
    </ul>
  </div>
</template>
