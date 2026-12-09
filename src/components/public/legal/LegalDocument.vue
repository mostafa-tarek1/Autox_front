<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import RichNodes from '@/components/ui/RichNodes.vue'
import type { RichNode } from '@/services/api/richHtml'

import LegalBlocks from './LegalBlocks.vue'
import type { LegalSection } from './types'

/**
 * `embedded`: inside the supplier dashboard, which already pads its content (Figma 1314:13662).
 * `intro`: text above the first section, when the page has one.
 */
const props = withDefaults(
  defineProps<{ sections: LegalSection[]; intro?: RichNode[]; embedded?: boolean }>(),
  { intro: () => [], embedded: false },
)
const { t } = useI18n()

const activeId = ref(props.sections[0]?.id ?? '')
let observer: IntersectionObserver | null = null

/** Highlights the table-of-contents entry for the section currently at the top of the viewport. */
function observe(): void {
  observer?.disconnect()
  if (typeof IntersectionObserver === 'undefined') {
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting)
      const first = visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (first) {
        activeId.value = first.target.id
      }
    },
    { rootMargin: '-96px 0px -60% 0px' },
  )
  for (const section of props.sections) {
    const element = document.getElementById(section.id)
    if (element) {
      observer.observe(element)
    }
  }
}

onMounted(observe)
watch(
  () => props.sections,
  (sections) => {
    if (!sections.some((section) => section.id === activeId.value)) {
      activeId.value = sections[0]?.id ?? ''
    }
    requestAnimationFrame(observe)
  },
)
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div
    class="flex flex-col gap-8 lg:flex-row lg:items-start"
    :class="embedded ? 'w-full' : 'page-container pt-10'"
  >
    <nav
      v-if="sections.length"
      :aria-label="t('public.legal.contents')"
      class="rounded-2xl bg-white py-2 shadow-card lg:sticky lg:top-24 lg:w-[282px] lg:shrink-0"
    >
      <ol>
        <li v-for="(section, index) in sections" :key="section.id">
          <a
            :href="`#${section.id}`"
            class="flex min-h-11 items-center p-3 transition-colors hover:text-primary"
            :class="
              activeId === section.id ? 'text-button text-ink' : 'text-body-sm text-secondary'
            "
            :aria-current="activeId === section.id ? 'true' : undefined"
            @click="activeId = section.id"
          >
            {{ index + 1 }}. {{ section.title }}
          </a>
        </li>
      </ol>
    </nav>

    <article class="flex min-w-0 flex-1 flex-col gap-8">
      <div v-if="intro.length" class="text-body-sm text-ink"><RichNodes :nodes="intro" /></div>
      <section
        v-for="(section, index) in sections"
        :id="section.id"
        :key="section.id"
        class="flex scroll-mt-24 flex-col gap-4"
        :aria-labelledby="`${section.id}-title`"
      >
        <h2 :id="`${section.id}-title`" class="text-h2 text-ink">
          {{ index + 1 }}. {{ section.title }}
        </h2>
        <div v-if="'nodes' in section" class="text-body-sm text-ink">
          <RichNodes :nodes="section.nodes" />
        </div>
        <LegalBlocks v-else :blocks="section.blocks" />
      </section>
    </article>
  </div>
</template>
