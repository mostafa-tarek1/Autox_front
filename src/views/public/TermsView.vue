<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import LegalPage from '@/components/public/legal/LegalPage.vue'

const { t } = useI18n()
</script>

<template>
  <LegalPage page="terms_and_conditions" :title="t('pageTitles.terms')" />
</template>
