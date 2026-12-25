<script setup lang="ts">
// A Canvas page of code components, saved as pages/index.vue's is.
import resource from '../../../../test/fixtures/canvas-page-3.json'

const page = resource.data
</script>

<template>
  <DruxtCanvas :model-value="page" metatags />
</template>
