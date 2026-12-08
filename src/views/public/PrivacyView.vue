<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import LegalPage from '@/components/public/legal/LegalPage.vue'

const { t } = useI18n()
</script>

<template>
  <LegalPage page="privacy_policy" :title="t('pageTitles.privacy')" />
</template>
