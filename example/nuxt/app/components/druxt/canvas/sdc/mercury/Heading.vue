<script setup lang="ts">
import { druxtCanvasComponentProps } from '@druxt-contrib/canvas/runtime'

defineProps({
  ...druxtCanvasComponentProps,
  align: { type: String, default: 'left' },
  headingText: { type: String, default: '' },
  level: { type: Number, default: 2 },
})
</script>

<template>
  <component :is="`h${level}`" :class="`text-${align}`">{{
    headingText
  }}</component>
</template>
