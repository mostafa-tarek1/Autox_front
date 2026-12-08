<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import CallingIcon from '@/assets/icons/calling-02--stroke-rounded.svg'
import MailIcon from '@/assets/icons/mail-02--stroke-rounded.svg'
import { usePublicContacts } from '@/composables/usePublicContacts'

/**
 * "اتصل بنا" / "راسلنا" tiles shown when an account is rejected or suspended.
 * - `glass`: on the frosted auth card (Figma 1292:12466), white text on a 10% white tile.
 * - `light`: on the supplier dashboard card (Figma 1292:12640), surface tile with a white icon box.
 *
 * Both are the admin's, read once mounted from `GET structures/contact` (spec 022, its email since
 * spec 023), the footer's (`GET structures/footer`) standing in for an empty one. A tile waits for
 * its value.
 */
withDefaults(defineProps<{ tone?: 'glass' | 'light' }>(), { tone: 'glass' })
const { t } = useI18n()

const { phone, phoneHref, email } = usePublicContacts()

/** Email first (inline start), then the phone, as in both frames. */
const items = computed(() => [
  ...(email.value
    ? [{ key: 'email', icon: MailIcon, value: email.value, href: `mailto:${email.value}` }]
    : []),
  ...(phone.value
    ? [
        {
          key: 'call',
          icon: CallingIcon,
          value: phone.value,
          href: phoneHref.value,
        },
      ]
    : []),
])
</script>

<template>
  <ul class="grid w-full grid-cols-1 gap-2 sm:grid-cols-2" :class="tone === 'light' && 'sm:gap-4'">
    <li v-for="item in items" :key="item.key">
      <a
        :href="item.href"
        class="flex items-center gap-3 rounded-2xl p-3 transition-colors"
        :class="tone === 'glass' ? 'bg-white/10 hover:bg-white/15' : 'bg-surface hover:bg-line/60'"
      >
        <span
          class="grid size-9 shrink-0 place-items-center rounded-xl text-primary"
          :class="tone === 'glass' ? 'bg-surface' : 'bg-white shadow-card'"
        >
          <component :is="item.icon" class="size-5" aria-hidden="true" />
        </span>
        <span class="flex min-w-0 flex-1 flex-col items-start gap-1">
          <span class="text-body-sm" :class="tone === 'glass' ? 'text-white' : 'text-ink'">
            {{ t(`support.${item.key}`) }}
          </span>
          <bdi
            dir="ltr"
            class="max-w-full truncate text-button"
            :class="tone === 'glass' ? 'text-white' : 'text-primary'"
          >
            {{ item.value }}
          </bdi>
        </span>
      </a>
    </li>
  </ul>
</template>
