<script setup lang="ts">
// The wrapper for the `js.druxt_card` code component. Its inputs, `title` and
// `body`, arrive as props, and its `content` slot as a Vue slot.
import { druxtCanvasComponentProps } from '@druxt-contrib/canvas/runtime'

defineProps({
  ...druxtCanvasComponentProps,
  body: { type: String, default: '' },
  title: { type: String, default: '' },
})
</script>

<template>
  <div class="druxt-card">
    <h3>{{ title }}</h3>
    <p>{{ body }}</p>
    <slot name="content" />
  </div>
</template>
