<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import BorderIcon from '@/assets/icons/border-full--stroke-rounded.svg'
import CalendarIcon from '@/assets/icons/calendar-02--stroke-rounded.svg'
import HelpIcon from '@/assets/icons/help-circle--stroke-rounded.svg'

import OrderMeta from './OrderMeta.vue'
import ReturnPhoto from './ReturnPhoto.vue'
import OrderStatusChip from './OrderStatusChip.vue'
import type { ReturnRequest } from './types'

defineProps<{ request: ReturnRequest }>()
const { t } = useI18n()
</script>

<template>
  <article class="flex flex-col gap-4 rounded-2xl border border-line bg-white p-4">
    <header
      class="flex flex-col gap-4 rounded-lg bg-surface px-4 py-3 md:flex-row md:items-center md:justify-between"
    >
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <OrderStatusChip kind="return" :status="request.status" :label="request.statusLabel" />
        <OrderMeta :icon="BorderIcon" :label="t('orders.meta.orderNumber')">
          <span dir="ltr">{{ request.orderNumber }}</span>
        </OrderMeta>
        <OrderMeta :icon="CalendarIcon" :label="t('orders.meta.orderDate')">{{
          request.date
        }}</OrderMeta>
      </div>
      <p v-if="request.part" class="text-body-md text-ink">{{ request.part }}</p>
    </header>

    <div
      v-if="request.rejectionReason"
      class="flex items-center gap-3 rounded-2xl bg-error/[0.07] p-3"
    >
      <span class="grid size-14 shrink-0 place-items-center rounded-2xl bg-white p-3">
        <HelpIcon class="size-8 text-error" aria-hidden="true" />
      </span>
      <div class="flex flex-col gap-2">
        <h3 class="text-h4 text-ink">{{ t('returns.rejectionReason') }}</h3>
        <p class="text-body-md text-ink">{{ request.rejectionReason }}</p>
      </div>
    </div>

    <dl class="grid grid-cols-1 gap-8 rounded-2xl border border-line p-3 sm:grid-cols-2">
      <div class="flex flex-col gap-2">
        <dt class="text-h4 text-ink">{{ t('returns.reason') }}</dt>
        <dd class="text-body-md text-secondary">
          {{ request.reasonKey ? t(request.reasonKey) : request.reason }}
        </dd>
      </div>
      <div class="flex flex-col gap-2">
        <dt class="text-h4 text-ink">{{ t('returns.notes') }}</dt>
        <dd class="text-body-md text-secondary">{{ request.notes.trim() || '—' }}</dd>
      </div>
    </dl>

    <section
      v-if="request.photos.length"
      class="flex flex-col gap-2 rounded-2xl border border-line p-3"
    >
      <h3 class="text-h4 text-ink">{{ t('returns.photos') }}</h3>
      <!-- Phones: two photos per row, each filling its column. -->
      <ul class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <li
          v-for="(photo, index) in request.photos"
          :key="index"
          class="aspect-[156/126] overflow-hidden bg-surface sm:h-[126px] sm:w-[156px]"
        >
          <ReturnPhoto
            :url="photo.url"
            :name="photo.name"
            :mime="photo.mime"
            :alt="t('returns.photoAlt', { index: index + 1 })"
          />
        </li>
      </ul>
    </section>
  </article>
</template>
