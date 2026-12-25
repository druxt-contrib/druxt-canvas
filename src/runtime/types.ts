/** The `druxt.canvas` options in `nuxt.config`. None yet. */
export type DruxtCanvasModuleOptions = Record<string, never>

/** One component instance of a Canvas page, with its slots filled. */
export interface CanvasNode {
  /** The component instance uuid. */
  uuid: string
  /** The Canvas component id, such as `sdc.mercury.heading`. */
  componentId: string
  /** The component version hash. */
  componentVersion: string | null
  /** The instance label. */
  label: string | null
  /** The input values, keyed by their Canvas names. */
  inputs: Record<string, unknown>
  /** The input values, keyed in camelCase. */
  props: Record<string, unknown>
  /** The child instances of each slot, in order. */
  slots: Record<string, CanvasNode[]>
}

/** An item of the `components` field that `buildCanvasTree` left out. */
export type CanvasLeftOut = {
  reason: 'orphan' | 'slot' | 'cycle' | 'invalid' | 'duplicate'
  item: unknown
}

/** A head tag: the tag's Drupal attributes, plus the `key` that dedupes it. */
export type CanvasHeadTag = Record<string, unknown> & { key: string }
