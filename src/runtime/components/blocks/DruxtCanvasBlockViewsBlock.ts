import { computed, defineComponent } from 'vue'
import { druxtCanvasComponentProps } from '../../props'
import { renderCanvasBlock } from '../../utils/blocks'

/**
 * Renders Canvas's views block, `block.views_block.<view>-<display>`, as a
 * DruxtView component.
 *
 * The view and display ids come from the component id. The block's
 * `views_label` replaces its label when set. Its `items_per_page` override is
 * not applied: DruxtView reads the display's own pager.
 *
 * It needs `@druxt/views`. To render one view differently, create a more
 * specific wrapper, such as
 * `DruxtCanvasBlockViewsBlockRecentPagesBlockRecentPages`.
 *
 * _This component is intended to be rendered by the `<DruxtCanvasComponent />` component._
 */
export default defineComponent({
  name: 'DruxtCanvasBlockViewsBlock',

  props: {
    ...druxtCanvasComponentProps,
    /** The block label. */
    label: { type: String, default: '' },
    /** Canvas's `label_display` input: `visible` shows the label. */
    labelDisplay: { type: String, default: '0' },
    /** The language the view is read in. */
    langcode: { type: String, default: undefined },
    /** The block's own title for the view, which replaces the label. */
    viewsLabel: { type: String, default: '' },
  },

  setup(props) {
    /** The view and display ids, from the Canvas component id. */
    const ids = computed(() => {
      const match = /^block\.views_block\.([^.]+?)-([^.]+)$/.exec(
        String(props.canvas.componentId || '')
      )
      return match ? { viewId: match[1], displayId: match[2] } : undefined
    })

    return () =>
      renderCanvasBlock(import.meta.dev, {
        component: 'DruxtView',
        needs: 'The Canvas views block needs @druxt/views.',
        problem: ids.value
          ? undefined
          : `The Canvas component id "${props.canvas.componentId || ''}" names no view and display.`,
        props: () => ({ ...ids.value, langcode: props.langcode }),
        label: props.viewsLabel || props.label,
        labelDisplay: props.labelDisplay,
        uuid: props.canvas.uuid,
      })
  },
})
