<script setup lang="ts">
import RichText from './RichText.vue'
import type { LegalBlock } from './types'

/** A section's paragraphs, subheadings and lists (one level of nesting). */
defineProps<{ blocks: LegalBlock[] }>()
</script>

<template>
  <div class="text-body-sm text-ink">
    <template v-for="(block, blockIndex) in blocks" :key="blockIndex">
      <p v-if="block.type === 'paragraph'"><RichText :text="block.text" /></p>
      <h3 v-else-if="block.type === 'subheading'" class="text-body-sm">{{ block.text }}</h3>
      <component
        :is="block.ordered ? 'ol' : 'ul'"
        v-else
        class="ps-6"
        :class="block.ordered ? 'list-decimal' : 'list-disc marker:text-[10px]'"
      >
        <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
          <RichText v-if="typeof item === 'string'" :text="item" />
          <template v-else>
            <RichText :text="item.text" />
            <ul class="list-disc ps-6 marker:text-[10px]">
              <li v-for="(child, childIndex) in item.items" :key="childIndex">
                <RichText :text="child" />
              </li>
            </ul>
          </template>
        </li>
      </component>
    </template>
  </div>
</template>
