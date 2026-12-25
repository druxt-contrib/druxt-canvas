import { defineComponent, h } from 'vue'
import type { PropType } from 'vue'
import {
  druxtModuleEmits,
  druxtModuleProps,
  useDruxtModule,
} from '@druxt/core/runtime'
import type { DruxtSlots } from '@druxt/core/types'
import type { CanvasNode } from '../types'
import type { DruxtCanvasInstance } from '../props'
import { getComponentParts } from '../utils/tree'

/**
 * The DruxtCanvasComponent component renders one Canvas component instance
 * through a Druxt wrapper component chosen by its Canvas component id.
 *
 * _It is rendered by `<DruxtCanvas />` for each instance in the page's tree,
 * and is not intended to be used directly._
 *
 * - Its module name is `DruxtCanvas`, so a wrapper is named for the Canvas
 *   component it renders: `DruxtCanvasSdcMercuryHeading`.
 * - The instance's inputs are the wrapper's props, in camelCase, and
 *   `canvas` is the instance itself. A wrapper receives only the props it
 *   declares.
 * - Each Canvas slot is a slot of the same name.
 * - The `default` slot is every Canvas slot, in order. A wrapper for a
 *   component with a Canvas slot named `default` gets that slot alone.
 * - Without a wrapper, the `default` slot renders in place, as with any
 *   Druxt module. A component with no slots has none, so Druxt reports the
 *   missing wrapper to its development tools, and nothing renders.
 *
 * @example <caption>DruxtCanvas**Source**[**Provider**][**Name**].vue</caption> @lang vue
 * <script setup lang="ts">
 * import { druxtCanvasComponentProps } from '@druxt-contrib/canvas/runtime'
 *
 * defineProps({
 *   ...druxtCanvasComponentProps,
 *   headingText: { type: String, default: '' },
 * })
 * </script>
 *
 * <template>
 *   <section>
 *     <h2>{{ headingText }}</h2>
 *     <slot name="main_slot" />
 *   </section>
 * </template>
 */
/** The props the module sets, which an input of the same name never replaces. */
const MODULE_PROPS = ['canvas', 'langcode', 'modelValue']

const DruxtCanvasComponent = defineComponent({
  name: 'DruxtCanvas',

  props: {
    ...druxtModuleProps,
    /** The component instance, a node of the tree `buildCanvasTree()` returns. */
    item: { type: Object as PropType<CanvasNode>, required: true },
  },

  emits: [...druxtModuleEmits],

  setup(props) {
    /** Renders the instances of one Canvas slot, each with this component. */
    const renderChildren = (children: CanvasNode[]) => () =>
      children.map((child) =>
        h(DruxtCanvasComponent, {
          key: child.uuid,
          item: child,
          langcode: props.langcode,
        })
      )

    return useDruxtModule(props, {
      /**
       * The wrapper names: the Canvas component id's parts, then `Default`.
       *
       * @example <caption>sdc.mercury.heading</caption> @lang js
       * [
       *   'DruxtCanvasSdcMercuryHeading',
       *   'DruxtCanvasSdcMercury',
       *   'DruxtCanvasSdc',
       *   'DruxtCanvasDefault',
       * ]
       */
      componentOptions: () => [
        getComponentParts(props.item.componentId),
        ['default'],
      ],

      /**
       * The instance's inputs in camelCase, and `canvas`, the instance. An
       * input named `canvas`, `langcode` or `modelValue` is left out, as the
       * module sets those props itself. Its value stays in `canvas.inputs`.
       */
      propsData: () => {
        const { item } = props
        const canvas: DruxtCanvasInstance = {
          componentId: item.componentId,
          componentVersion: item.componentVersion,
          inputs: item.inputs,
          label: item.label,
          slots: Object.keys(item.slots),
          uuid: item.uuid,
        }
        const inputs = Object.fromEntries(
          Object.entries(item.props).filter(
            ([name]) => !MODULE_PROPS.includes(name)
          )
        )
        return { ...inputs, canvas }
      },

      /**
       * A slot per Canvas slot, and `default`: every Canvas slot in order, or
       * for a wrapper, the Canvas slot named `default` when there is one. A
       * component with no Canvas slots has no `default` slot.
       */
      slots: (ctx) => {
        const slots: DruxtSlots = {}
        for (const [name, children] of Object.entries(props.item.slots)) {
          // Defined, not assigned, so a slot named `__proto__` is a slot too.
          Object.defineProperty(slots, name, {
            configurable: true,
            enumerable: true,
            value: renderChildren(children),
            writable: true,
          })
        }

        const names = Object.keys(slots)
        const hasWrapper = ctx.wrapper.value !== 'DruxtWrapper'
        if (names.length && !(hasWrapper && Object.hasOwn(slots, 'default'))) {
          const content = { ...slots }
          slots.default = () => names.flatMap((name) => content[name]!())
        }
        return slots
      },

      /**
       * The data key's inputs: the Canvas component id. The data is the
       * wrapper the id and the language resolve to, so instances of one
       * component share it, and a new id resolves again. A key from Drupal's
       * data, and not a generated id, stays the same when a page wrapper
       * loads data of its own on the server.
       */
      watch: () => [props.item.componentId],
    })
  },
})

export default DruxtCanvasComponent
