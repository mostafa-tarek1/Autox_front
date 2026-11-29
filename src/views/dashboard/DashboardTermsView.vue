<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import LegalDocument from '@/components/public/legal/LegalDocument.vue'
import { termsAndConditions } from '@/mocks/public'
import type { AppLocale } from '@/plugins/i18n'

/** Terms and conditions inside the supplier dashboard (Figma 1314:13662): the site's terms. */
const { locale } = useI18n()
const sections = computed(
  () => termsAndConditions[locale.value as AppLocale] ?? termsAndConditions.ar,
)
</script>

<template>
  <LegalDocument :sections="sections" embedded />
</template>
