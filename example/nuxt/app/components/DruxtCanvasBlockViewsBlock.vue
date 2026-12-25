<script setup lang="ts">
// The site's own component for Canvas's views block. It has the name of the
// module's views block wrapper, so it renders in place of that one. This
// example does not install @druxt/views, so it names the view the block
// would show.
import { computed } from 'vue'
import { druxtCanvasComponentProps } from '@druxt-contrib/canvas/runtime'

const props = defineProps(druxtCanvasComponentProps)

// block.views_block.<view>-<display>
const view = computed(
  () => /^block\.views_block\.([^.]+?)-/.exec(props.canvas.componentId)?.[1]
)
</script>

<template>
  <aside class="views-block" :data-canvas-uuid="canvas.uuid">
    <p>The {{ view }} view goes here.</p>
  </aside>
</template>
