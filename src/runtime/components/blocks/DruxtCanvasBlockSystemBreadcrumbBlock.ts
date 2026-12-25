import { defineComponent } from 'vue'
import { druxtCanvasComponentProps } from '../../props'
import { renderCanvasBlock } from '../../utils/blocks'

/**
 * Renders Canvas's breadcrumb block, `block.system_breadcrumb_block`, as a
 * DruxtBreadcrumb component, which builds the trail from the current route.
 *
 * It needs `@druxt/breadcrumb`.
 *
 * _This component is intended to be rendered by the `<DruxtCanvasComponent />` component._
 */
export default defineComponent({
  name: 'DruxtCanvasBlockSystemBreadcrumbBlock',

  props: {
    ...druxtCanvasComponentProps,
    /** The block label. */
    label: { type: String, default: '' },
    /** Canvas's `label_display` input: `visible` shows the label. */
    labelDisplay: { type: String, default: '0' },
    /** The language the trail is built in. */
    langcode: { type: String, default: undefined },
  },

  setup(props) {
    return () =>
      renderCanvasBlock(import.meta.dev, {
        component: 'DruxtBreadcrumb',
        needs: 'The Canvas breadcrumb block needs @druxt/breadcrumb.',
        props: () => ({ langcode: props.langcode }),
        label: props.label,
        labelDisplay: props.labelDisplay,
        uuid: props.canvas.uuid,
      })
  },
})
