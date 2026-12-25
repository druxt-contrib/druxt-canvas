import { vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { clearNuxtData, useNuxtApp } from '#imports'
import { useDruxtStore } from '@druxt/core/store'
import { useDruxtRouterStore } from '@druxt/router/runtime'
import { canvasSite } from './fake-drupal'
import type { CanvasSite } from './fake-drupal'

/** mountSuspended()'s options, and the fake Drupal to answer from. */
export type MountCanvasOptions<T> = NonNullable<
  Parameters<typeof mountSuspended<T>>[1]
> & {
  /** The fake Drupal. A new `canvasSite()` when not given. */
  site?: CanvasSite
}

/** The last mount, unmounted by the next. */
let previous: { unmount: () => void } | undefined

/** The schema service's own `import()`, before any mount hid a schema. */
let importSchema:
  | ReturnType<typeof useNuxtApp>['$druxtSchema']['import']
  | undefined

/**
 * Gives the app the Canvas page schemas the site has. The build generated one
 * for `canvasSite({ display: true })`'s display. A site with no display has
 * none, so its ids are absent, as the schema service reports a display Drupal
 * does not have. It is set after `clearCache()` emptied the schema store, so
 * the mount loads each schema through it.
 *
 * @param site - The fake Drupal.
 */
const canvasSchemas = ({ display }: CanvasSite) => {
  const service = useNuxtApp().$druxtSchema
  importSchema ??= service.import
  const own = importSchema
  service.import = display
    ? own
    : async (id, prefix) => {
        if (id.startsWith('canvas_page--canvas_page--'))
          throw Object.assign(new Error(`No Druxt schema: ${id}`), {
            absent: true,
          })
        return own(id, prefix)
      }
}

/**
 * mountSuspended(), against the fixtures' Drupal. So that nothing carries over
 * from another mount, it unmounts the one before, and empties the Druxt stores,
 * the router store's active route, the client's caches and Nuxt's async data. It stubs `fetch` with the site
 * before mounting, and gives the app a Canvas page schema only when the site
 * has a display. Pass a `site` to read its `calls` afterwards.
 *
 * Each mount is a new Vue app, which numbers its `useId()` from the start, so a
 * Druxt module's data key repeats from one mount to the next. A module still
 * mounted under that key would answer for the new one.
 *
 * @param component - The component to mount.
 * @param options - mountSuspended()'s options, and the site.
 */
export const mountCanvas = async <T extends object>(
  component: T,
  { site = canvasSite(), ...options }: MountCanvasOptions<T> = {}
) => {
  previous?.unmount()
  previous = undefined
  useDruxtStore().clearCache()
  // clearCache() empties the routes cache, but keeps the active route.
  useDruxtRouterStore().$patch((state) => {
    state.route = {}
    state.redirect = undefined
  })
  clearNuxtData()
  canvasSchemas(site)
  vi.stubGlobal('fetch', site.fetch)
  const wrapper = await mountSuspended(component, options)
  previous = wrapper
  return wrapper
}
