<script setup lang="ts">
import { druxtCanvasComponentProps } from '@druxt-contrib/canvas/runtime'

defineProps({
  ...druxtCanvasComponentProps,
  headingText: { type: String, default: '' },
  text: { type: String, default: '' },
  url: { type: String, default: '' },
})
</script>

<template>
  <article class="card">
    <h3>{{ headingText }}</h3>
    <p>{{ text }}</p>
    <NuxtLink v-if="url" :to="url">Read more</NuxtLink>
  </article>
</template>
