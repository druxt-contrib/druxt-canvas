import { computed, defineComponent, h, resolveDynamicComponent } from 'vue'
import type { Component, PropType } from 'vue'
import { NuxtLink } from '#components'
import { useDruxtLanguages } from '@druxt/core/runtime'
import DruxtEntityCanvasPageFull from './DruxtEntityCanvasPageFull'

/** A Canvas page's JSON:API resource, as far as the wrapper reads it. */
interface CanvasPageResource {
  id?: string
  attributes?: {
    drupal_internal__id?: number
    langcode?: string
    path?: { alias?: string | null; langcode?: string }
    title?: string
  }
}

/**
 * Renders a Canvas page entity in any view mode but `full` as its title,
 * linked to the page.
 *
 * A view or a reference that lists Canvas pages gets this. Asked for the `full`
 * mode, it renders the component registered as `DruxtEntityCanvasPageFull`: a
 * site's own, else the module's. That happens when a site has a `default` view
 * display for Canvas pages and no `full` one, as DruxtEntity then names the
 * wrappers from `default`, and a routed page reaches this wrapper.
 *
 * The link is the page's alias, else its Drupal path, `/page/<id>`, under the
 * URL prefix of the alias's language. For an alias in no language, it is the
 * language DruxtEntity renders in, else the page's.
 *
 * To render a listed Canvas page differently, create a more specific
 * DruxtEntity wrapper, such as `DruxtEntityCanvasPageCanvasPageTeaser`. A
 * wrapper named for `default`, such as `DruxtEntityCanvasPageCanvasPageDefault`,
 * gets routed pages too under a `default` display. It reads the `mode` prop
 * and renders the tree only for `full`.
 *
 * _This component is intended to be rendered by the `<DruxtEntity />` component._
 */
export default defineComponent({
  name: 'DruxtEntityCanvasPage',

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
    /** The view mode DruxtEntity was asked for, before any fallback. */
    mode: { type: String, default: undefined },
  },

  setup(props) {
    const { languages } = useDruxtLanguages()

    const attributes = computed(() => props.entity.attributes || {})

    /** The page's path, each segment percent-encoded, or `undefined`. */
    const path = computed(() => {
      const { drupal_internal__id: id, path: alias } = attributes.value
      if (alias?.alias)
        return alias.alias.split('/').map(encodeURIComponent).join('/')
      return id ? `/page/${id}` : undefined
    })

    /** The URL prefix of the link's language, such as `/es`, or `''`. */
    const prefix = computed(() => {
      const aliasLang = attributes.value.path?.langcode
      const lang =
        aliasLang && aliasLang !== 'und'
          ? aliasLang
          : props.langcode || attributes.value.langcode
      const found = languages.value.find(
        (language) => language.langcode === lang
      )?.prefix
      return found ? `/${found}` : ''
    })

    return () => {
      if (props.mode === 'full') {
        // Found by name as it renders, so a site's own wrapper of that name
        // wins. The module's own is the fallback when none is registered.
        const full = resolveDynamicComponent('DruxtEntityCanvasPageFull')
        return h(
          typeof full === 'string'
            ? DruxtEntityCanvasPageFull
            : (full as Component),
          {
            entity: props.entity as { id: string; type: string },
            langcode: props.langcode,
          }
        )
      }
      const title = attributes.value.title || ''
      return h('article', { 'data-canvas-page': props.entity.id }, [
        h('h2', [
          path.value
            ? h(NuxtLink, { to: prefix.value + path.value }, () => title)
            : title,
        ]),
      ])
    }
  },
})
