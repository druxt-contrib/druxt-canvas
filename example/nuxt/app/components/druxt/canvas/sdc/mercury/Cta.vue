<script setup lang="ts">
import { druxtCanvasComponentProps } from '@druxt-contrib/canvas/runtime'

defineProps({
  ...druxtCanvasComponentProps,
  headingText: { type: String, default: '' },
  text: { type: String, default: '' },
})
</script>

<template>
  <div class="cta">
    <h1>{{ headingText }}</h1>
    <p>{{ text }}</p>
    <div class="actions"><slot name="actions" /></div>
  </div>
</template>
