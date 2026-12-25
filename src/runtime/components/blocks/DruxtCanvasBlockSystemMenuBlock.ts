import { computed, defineComponent } from 'vue'
import { druxtCanvasComponentProps } from '../../props'
import { renderCanvasBlock } from '../../utils/blocks'

/**
 * Renders Canvas's menu block, `block.system_menu_block.<menu>`, as a
 * DruxtMenu component.
 *
 * The block's settings map to DruxtMenu props: the menu name comes from the
 * component id and `depth` is passed on (0 is every level, as in Drupal). A
 * block that starts below the first level (`level` above 1) is not rendered.
 *
 * It needs `@druxt/menu`. To render one menu differently, create
 * `DruxtCanvasBlockSystemMenuBlock<Menu>`, such as
 * `DruxtCanvasBlockSystemMenuBlockMain`.
 *
 * _This component is intended to be rendered by the `<DruxtCanvasComponent />` component._
 */
export default defineComponent({
  name: 'DruxtCanvasBlockSystemMenuBlock',

  props: {
    ...druxtCanvasComponentProps,
    /** How many levels to render. 0 renders every level. */
    depth: { type: Number, default: 0 },
    /** The block label. */
    label: { type: String, default: '' },
    /** Canvas's `label_display` input: `visible` shows the label. */
    labelDisplay: { type: String, default: '0' },
    /** The language the menu is read in. */
    langcode: { type: String, default: undefined },
    /** The first level the block renders, 1 for the top. */
    level: { type: Number, default: 1 },
  },

  setup(props) {
    /** The menu machine name, from the Canvas component id. */
    const name = computed(() =>
      String(props.canvas.componentId || '')
        .split('.')
        .slice(2)
        .join('.')
    )

    return () =>
      renderCanvasBlock(import.meta.dev, {
        component: 'DruxtMenu',
        needs: `The Canvas menu block "${name.value}" needs @druxt/menu.`,
        problem:
          props.level > 1
            ? `The Canvas menu block "${name.value}" starts at level ${props.level}, which DruxtMenu cannot render. Create a wrapper component for it.`
            : undefined,
        props: () => ({
          depth: props.depth,
          langcode: props.langcode,
          name: name.value,
        }),
        label: props.label,
        labelDisplay: props.labelDisplay,
        uuid: props.canvas.uuid,
      })
  },
})
