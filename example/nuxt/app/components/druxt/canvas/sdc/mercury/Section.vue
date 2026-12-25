<script setup lang="ts">
import { druxtCanvasComponentProps } from '@druxt-contrib/canvas/runtime'

defineProps(druxtCanvasComponentProps)
</script>

<template>
  <section class="section">
    <header><slot name="header_slot" /></header>
    <div class="columns"><slot name="main_slot" /></div>
  </section>
</template>
