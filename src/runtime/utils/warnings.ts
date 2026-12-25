import type { CanvasLeftOut } from '../types'

/**
 * The development warnings of a Canvas page. `<DruxtCanvas />` passes
 * `import.meta.dev` as `dev`, so a production build neither formats nor logs
 * them.
 */

/**
 * The `warn` callback of `buildCanvasTree()` in development, which warns about
 * each component instance it leaves out.
 *
 * @param dev - Whether this is development.
 * @param type - The page's JSON:API resource type.
 * @param id - The page's id.
 * @returns The callback, or `undefined` outside development.
 */
export const warnLeftOut = (
  dev: boolean,
  type: string,
  id: string | undefined
): ((left: CanvasLeftOut) => void) | undefined =>
  dev
    ? ({ reason, item }) => {
        const uuid = (item as { uuid?: unknown } | null)?.uuid
        console.warn(
          `[druxt-canvas] Left out component instance ${uuid} (${reason}) of ${type} ${id}.`
        )
      }
    : undefined

/**
 * Warns in development about a page that is not rendered, because a page
 * above it is the same page.
 *
 * @param dev - Whether this is development.
 * @param type - The page's JSON:API resource type.
 * @param id - The page's id.
 */
export const warnRecursion = (dev: boolean, type: string, id: string): void => {
  if (dev)
    console.warn(`[druxt-canvas] Not rendering ${type} ${id} inside itself.`)
}
