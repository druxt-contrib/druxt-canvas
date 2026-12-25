import {
  computed,
  defineComponent,
  h,
  inject,
  provide,
  reactive,
  shallowRef,
  useId,
  watchSyncEffect,
} from 'vue'
import type { InjectionKey, PropType } from 'vue'
import { createError, useHead } from '#imports'
import {
  druxtModuleEmits,
  druxtModuleProps,
  useDruxtModule,
} from '@druxt/core/runtime'
import { useDruxtSettings } from '@druxt/core/settings'
import type { DruxtSlots } from '@druxt/core/types'
import { useDruxtRouterStore } from '@druxt/router/runtime'
import type { CanvasNode } from '../types'
import { getHead } from '../utils/head'
import { buildCanvasTree } from '../utils/tree'
import { warnLeftOut, warnRecursion } from '../utils/warnings'
import DruxtCanvasComponent from './DruxtCanvasComponent'

/** A Canvas page's JSON:API resource, as far as DruxtCanvas reads it. */
interface CanvasPageResource {
  id?: string
  type?: string
  attributes?: { components?: unknown; metatag?: unknown }
}

/**
 * The ids of the Canvas pages being rendered above, provided by each
 * `<DruxtCanvas />` to the components below it.
 */
export const DRUXT_CANVAS_PAGES: InjectionKey<Set<string>> =
  Symbol('DruxtCanvasPages')

/**
 * The DruxtCanvas component renders a Drupal Canvas page from its JSON:API
 * resource.
 *
 * The page's `components` field is built into a tree, and each root component
 * instance is rendered by `<DruxtCanvasComponent />` through a wrapper
 * component named after its Canvas component id.
 *
 * - The page wrapper is named for the page's type and bundle:
 *   `DruxtCanvasCanvasPageCanvasPage`, then `DruxtCanvasCanvasPage`. It gets
 *   `entity`, the resource, and `tree`, the root instances.
 * - Its slots are one per root instance, named by its uuid, then `default`,
 *   every root in order. Without a page wrapper, the roots render in place.
 * - The page's title and meta tags come from its `metatag` field when the
 *   page is the router's current route, or when `metatags` is `true`. The
 *   field's canonical link is left out when the router sets one.
 * - The current route's title is used whole, with no title template, except
 *   on the home path, where the site's title template still applies.
 * - A page inside a page with the same id, as when a page holds a view that
 *   lists it, renders no tree.
 *
 * @example @lang vue
 * <DruxtCanvas uuid="efff9394-e546-4d64-98e8-295c92367d52" />
 *
 * @example <caption>With an already fetched resource</caption> @lang vue
 * <DruxtCanvas :model-value="resource" />
 *
 * @example <caption>DruxtCanvasCanvasPage.vue</caption> @lang vue
 * <script setup lang="ts">
 * defineProps({
 *   entity: { type: Object, required: true },
 *   tree: { type: Array, default: () => [] },
 * })
 * </script>
 *
 * <template>
 *   <main>
 *     <h1>{{ entity.attributes.title }}</h1>
 *     <slot />
 *   </main>
 * </template>
 */
export default defineComponent({
  name: 'DruxtCanvas',

  props: {
    ...druxtModuleProps,
    /**
     * Whether to set the page title and meta tags from the `metatag` field.
     * By default they are set only when the page is the router's current
     * route.
     */
    metatags: { type: Boolean, default: undefined },
    /** The JSON:API resource type. */
    type: { type: String, default: 'canvas_page--canvas_page' },
    /** The page uuid. Not needed when the resource is given as `modelValue`. */
    uuid: { type: String as PropType<string>, default: undefined },
  },

  emits: [...druxtModuleEmits],

  setup(props) {
    const id = useId()
    const fetched = shallowRef<CanvasPageResource>()
    const given = () => props.modelValue as CanvasPageResource | undefined
    const entity = computed<CanvasPageResource>(
      () => given() || fetched.value || {}
    )
    const pageType = () => given()?.type || props.type

    // The guard: the pages above, and this one, for the components below. The
    // effect is synchronous, so it runs in a server render too, where the page
    // arrives after setup and before the components below are set up.
    const above = inject(DRUXT_CANVAS_PAGES, new Set<string>())
    const pages = reactive(new Set<string>())
    watchSyncEffect(() => {
      pages.clear()
      for (const page of above) pages.add(page)
      if (entity.value.id) pages.add(entity.value.id)
    })
    provide(DRUXT_CANVAS_PAGES, pages)
    const isRecursive = computed(
      () => !!entity.value.id && above.has(entity.value.id)
    )

    const tree = computed<CanvasNode[]>(() => {
      const { id: pageId, attributes } = entity.value
      if (isRecursive.value) {
        warnRecursion(import.meta.dev, pageType(), pageId!)
        return []
      }
      return buildCanvasTree(
        attributes?.components,
        warnLeftOut(import.meta.dev, pageType(), pageId)
      )
    })

    // The head, from the `metatag` field.
    const routerStore = useDruxtRouterStore()
    const settings = useDruxtSettings()
    const route = () =>
      routerStore.route as { isHomePath?: boolean; props?: { uuid?: string } }
    const isRoute = computed(
      () => !!entity.value.id && route().props?.uuid === entity.value.id
    )
    const setsHead = computed(() => {
      if (isRecursive.value) return false
      if (typeof props.metatags === 'boolean') return props.metatags
      return isRoute.value
    })
    // DruxtRouter sets a canonical link for a resolved route, unless
    // `druxt.router.canonical` is false. The field's would replace it.
    const routerCanonical = computed(
      () =>
        (settings.router as { canonical?: boolean } | undefined)?.canonical !==
          false && !!routerStore.route.resolvedPath
    )
    useHead(
      computed(() => {
        if (!setsHead.value) return {}
        const { title, meta, link } = getHead(entity.value.attributes?.metatag)
        // The Metatag title is Drupal's whole title, the site's name included.
        // A routed page's goes out as it is, past a site's title template.
        // The front page's is left to the template, as DruxtSite titles it
        // with the site's name and slogan.
        const whole = !!title && isRoute.value && !route().isHomePath
        return {
          title,
          ...(whole ? { titleTemplate: null } : {}),
          meta,
          link: routerCanonical.value
            ? link.filter((tag) => tag.rel !== 'canonical')
            : link,
        }
      })
    )

    return useDruxtModule(props, {
      /**
       * The page wrapper names, from the resource type.
       *
       * @example <caption>canvas_page--canvas_page</caption> @lang js
       * ['DruxtCanvasCanvasPageCanvasPage', 'DruxtCanvasCanvasPage']
       */
      componentOptions: () => [pageType().split('--')],

      /**
       * Loads the page through the Druxt store, unless it was given as
       * `modelValue`. A run that a newer one took over from sets nothing and
       * fails nothing.
       *
       * The store answers a failed request without rejecting, with an empty
       * object or an `error`, so an answer without the page's data fails here.
       */
      async fetchData(ctx, _settings, run) {
        if (given() || !props.uuid) {
          fetched.value = undefined
          return
        }
        const request = {
          type: props.type,
          id: props.uuid,
          prefix: ctx.lang.value,
        }
        let resource: Awaited<ReturnType<typeof ctx.store.getResource>>
        try {
          resource = await ctx.store.getResource(request)
        } catch (error) {
          if (!run.current()) return
          throw error
        }
        if (!run.current()) return
        if (!resource?.data) {
          throw createError({
            statusCode: resource?.error?.statusCode,
            message:
              resource?.error?.message ||
              `The Canvas page ${request.id} could not be loaded.`,
          })
        }
        fetched.value = JSON.parse(JSON.stringify(resource.data))
      },

      /** The page wrapper's props: the resource and its root instances. */
      propsData: () => ({ entity: entity.value, tree: tree.value }),

      /** One slot per root instance, by its uuid, then `default`, every root. */
      slots: () => {
        const slots: DruxtSlots = {}
        for (const node of tree.value) {
          slots[node.uuid] = () =>
            h(DruxtCanvasComponent, {
              key: node.uuid,
              item: node,
              langcode: props.langcode,
            })
        }
        const roots = { ...slots }
        slots.default = () => tree.value.map((node) => roots[node.uuid]!())
        return slots
      },

      /** The page, so another instance with the same key renders it too. */
      state: { page: fetched },

      /**
       * The inputs that load the page again. A given page adds the instance's
       * id, so it never shares the data of a loaded one.
       */
      watch: () => [props.type, props.uuid, given() ? id : null],
    })
  },
})
