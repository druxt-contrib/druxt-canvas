<script setup lang="ts">
import { druxtCanvasComponentProps } from '@druxt-contrib/canvas/runtime'

defineProps({
  ...druxtCanvasComponentProps,
  href: { type: String, default: '' },
  label: { type: String, default: '' },
  variant: { type: String, default: 'primary' },
})
</script>

<template>
  <a :class="`button button--${variant}`" :href="href || undefined">{{
    label
  }}</a>
</template>
