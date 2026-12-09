<script setup lang="ts">
import type { RichNode, RichTag } from '@/services/api/richHtml'

/**
 * The admin's HTML (`parseRichHtml`) as Vue nodes, with the classes the legal pages' blocks have:
 * built from the parsed tree, never v-html, so the content cannot inject markup. Size and colour
 * come from the parent.
 */
defineProps<{ nodes: RichNode[] }>()

const CLASSES: Partial<Record<RichTag, string>> = {
  h3: 'text-body-sm',
  ul: 'list-disc ps-6 marker:text-[10px]',
  ol: 'list-decimal ps-6',
  strong: 'font-bold',
  a: 'text-primary underline underline-offset-2',
}
</script>

<template>
  <template v-for="(node, index) in nodes" :key="index">
    <template v-if="node.type === 'text'">{{ node.text }}</template>
    <br v-else-if="node.tag === 'br'" />
    <a
      v-else-if="node.tag === 'a'"
      :href="node.href"
      :title="node.title"
      :target="node.external ? '_blank' : undefined"
      :rel="node.external ? 'noopener noreferrer' : undefined"
      :class="CLASSES.a"
    >
      <RichNodes :nodes="node.children" />
    </a>
    <component :is="node.tag" v-else :class="CLASSES[node.tag]">
      <RichNodes :nodes="node.children" />
    </component>
  </template>
</template>
