import { defineComponent, h } from 'vue'
import type { Component, PropType } from 'vue'
import DruxtCanvas from './DruxtCanvas'

/** A Canvas page's JSON:API resource, as far as the wrapper reads it. */
interface CanvasPageResource {
  id: string
  type: string
}

/**
 * Renders a Canvas page entity in the `full` view mode as a DruxtCanvas
 * component.
 *
 * DruxtRouter renders an entity route as DruxtEntity in the `full` mode, so a
 * Canvas page reached by its path, the front page included, renders its
 * Canvas tree. The resource DruxtEntity fetched is handed on, so the page is
 * not requested twice.
 *
 * Stock Drupal has no view display for Canvas pages, and DruxtEntity then
 * renders a routed page through this wrapper. Once a site saves a `default`
 * display and no `full` one, DruxtEntity names the wrappers from `default`.
 * `DruxtEntityCanvasPage` then renders a routed page, and hands it on to the
 * component registered under this name: a site's own, or this one.
 *
 * Other view modes, such as a view's rows, render through
 * `DruxtEntityCanvasPage`, as a link, so a page listed by a view it contains
 * does not render itself.
 *
 * To render a Canvas page differently, create a more specific DruxtEntity
 * wrapper. With no display, it is `DruxtEntityCanvasPageCanvasPageFull`. Under
 * a `default` display, it is `DruxtEntityCanvasPageCanvasPageDefault`, which
 * reads the `mode` prop and renders the tree only for `full`.
 *
 * _This component is intended to be rendered by the `<DruxtEntity />` component._
 */
export default defineComponent({
  name: 'DruxtEntityCanvasPageFull',

  // The page is read whole, as on Druxt 0.x, whatever the site's
  // `query.schema`. The `components` field is not display-configurable, so
  // Drupal stores it on no display, and a request limited to a display's fields
  // leaves it out. This setting wins over the site's `druxt.entity`.
  druxt: { query: { schema: false } },

  props: {
    /** The Canvas page JSON:API resource. */
    entity: {
      type: Object as PropType<CanvasPageResource>,
      required: true,
    },
    /** The language DruxtEntity renders in. */
    langcode: { type: String, default: undefined },
  },

  setup: (props) => () =>
    h(DruxtCanvas as Component, {
      langcode: props.langcode,
      modelValue: props.entity,
      type: props.entity.type,
      uuid: props.entity.id,
    }),
})
