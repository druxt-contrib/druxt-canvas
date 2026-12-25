import type { PropType } from 'vue'

/**
 * The Canvas component instance a wrapper renders, as its `canvas` prop.
 *
 * @example <caption>sdc.mercury.heading</caption> @lang js
 * {
 *   componentId: 'sdc.mercury.heading',
 *   componentVersion: '9ba4baa1476e5856',
 *   inputs: { heading_text: 'Druxt meets Canvas', level: 1 },
 *   label: null,
 *   slots: [],
 *   uuid: '9fa5f3f0-1958-4f20-81b5-e5b708cb3f7e',
 * }
 */
export interface DruxtCanvasInstance {
  /** The Canvas component id, such as `sdc.mercury.heading`. */
  componentId: string
  /** The component version hash. */
  componentVersion: string | null
  /** The input values, keyed by their Canvas names. */
  inputs: Record<string, unknown>
  /** The instance label. */
  label: string | null
  /** The names of the instance's slots, in order. */
  slots: string[]
  /** The component instance uuid. */
  uuid: string
}

/**
 * The props of a DruxtCanvas wrapper component, which renders one Canvas
 * component instance.
 *
 * Declare the inputs you use as props too, in camelCase. A wrapper receives
 * only the props it declares, so an input it does not declare never reaches
 * its markup.
 *
 * @example @lang vue
 * <script setup lang="ts">
 * import { druxtCanvasComponentProps } from '@druxt-contrib/canvas/runtime'
 *
 * defineProps({
 *   ...druxtCanvasComponentProps,
 *   headingText: { type: String, default: '' },
 *   level: { type: Number, default: 2 },
 * })
 * </script>
 */
export const druxtCanvasComponentProps = {
  /** The component instance. */
  canvas: {
    type: Object as PropType<DruxtCanvasInstance>,
    default: () => ({}),
  },
}

/**
 * The props of a DruxtCanvas wrapper component, as a mixin, for a wrapper
 * written with the Options API.
 *
 * @example @lang js
 * export default {
 *   mixins: [DruxtCanvasComponentMixin],
 *   props: { headingText: { type: String, default: '' } },
 * }
 */
export const DruxtCanvasComponentMixin = { props: druxtCanvasComponentProps }
