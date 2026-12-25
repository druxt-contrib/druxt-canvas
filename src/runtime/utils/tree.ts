import type { CanvasLeftOut, CanvasNode } from '../types'

type CanvasItem = Record<string, unknown>

/**
 * Converts a snake_case input name to camelCase.
 *
 * Canvas stores input names as the component defines them, which for most
 * components is snake_case: `heading_text` becomes `headingText`.
 *
 * @param text - The input name.
 * @returns The camelCase name.
 */
export const camelCase = (text: string): string =>
  // The character after a separator run is optional, so a run with no letter
  // or digit after it matches as it is, and is kept. A required one would make
  // the match fail and be retried from every separator in the run.
  String(text).replace(/[_-]+([a-zA-Z0-9]?)/g, (run, c: string) =>
    c ? c.toUpperCase() : run
  )

/**
 * Reads the input values of one component instance.
 *
 * `inputs_resolved` holds the values Canvas resolved for the instance, with
 * markup passed through the component's text format. The stored `inputs` are
 * not read: their markup has not been filtered, and a wrapper may render it.
 *
 * @param item - One item of the `components` field.
 * @returns The input values, keyed by their Canvas names.
 */
export const getInputs = (item: CanvasItem): Record<string, unknown> =>
  item.inputs_resolved && typeof item.inputs_resolved === 'object'
    ? (item.inputs_resolved as Record<string, unknown>)
    : {}

/**
 * Builds the props of one component instance: its inputs with camelCase keys.
 *
 * @param inputs - The input values, keyed by their Canvas names.
 * @returns The props.
 */
export const getProps = (
  inputs?: Record<string, unknown>
): Record<string, unknown> =>
  Object.keys(inputs || {}).reduce<Record<string, unknown>>((props, key) => {
    props[camelCase(key)] = (inputs as Record<string, unknown>)[key]
    return props
  }, {})

/**
 * Builds the component tree of a Canvas page from its flat `components` field.
 *
 * Each item names its parent instance (`parent_uuid`) and the parent's slot it
 * sits in (`slot`); an item without a parent is a root. Order is the order of
 * the list, at every level.
 *
 * Items that cannot be placed are left out and reported through `warn`, never
 * moved to the root, so a page never shows content somewhere Canvas did not
 * put it:
 *
 * - `orphan`: the parent is not in the list.
 * - `slot`: the item has a parent but no slot.
 * - `cycle`: no root reaches the item, because its parents form a loop or an
 *   ancestor was left out.
 * - `invalid`: the item has no uuid or no component id.
 * - `duplicate`: an earlier item has the same uuid; the first one is kept.
 *
 * The function is pure: it neither changes its input nor logs anything.
 *
 * @param items - The `components` field of a `canvas_page` resource.
 * @param warn - Called once for each item left out.
 * @returns The root component instances, with their slots filled.
 */
export const buildCanvasTree = (
  items: unknown,
  warn?: (left: CanvasLeftOut) => void
): CanvasNode[] => {
  const report = typeof warn === 'function' ? warn : () => {}
  const list: unknown[] = Array.isArray(items) ? items : []

  // One node per valid item; a repeated uuid keeps its first item.
  const nodes = new Map<string, CanvasNode>()
  const valid: CanvasItem[] = []
  for (const entry of list) {
    const item = entry as CanvasItem | null
    if (!item || !item.uuid || !item.component_id) {
      report({ reason: 'invalid', item })
      continue
    }
    const uuid = item.uuid as string
    if (nodes.has(uuid)) {
      report({ reason: 'duplicate', item })
      continue
    }

    const inputs = getInputs(item)
    nodes.set(uuid, {
      uuid,
      componentId: item.component_id as string,
      componentVersion: (item.component_version as string) || null,
      label: (item.label as string) || null,
      inputs,
      props: getProps(inputs),
      // No prototype, so a slot named `constructor`, `toString` or
      // `__proto__` is an own key like any other, not what Object provides.
      slots: Object.create(null),
    })
    valid.push(item)
  }

  // Place each node under its parent, in list order.
  const roots: CanvasNode[] = []
  const placed: CanvasItem[] = []
  for (const item of valid) {
    const node = nodes.get(item.uuid as string) as CanvasNode
    if (!item.parent_uuid) {
      roots.push(node)
      continue
    }

    const parent = nodes.get(item.parent_uuid as string)
    if (!parent) {
      report({ reason: 'orphan', item })
      continue
    }
    if (!item.slot) {
      report({ reason: 'slot', item })
      continue
    }

    const slot = item.slot as string
    let children = parent.slots[slot]
    // `__proto__` assigned on a null-prototype object is an own key, but
    // defineProperty states that plainly.
    if (!children) {
      children = []
      Object.defineProperty(parent.slots, slot, {
        configurable: true,
        enumerable: true,
        value: children,
        writable: true,
      })
    }
    children.push(node)
    placed.push(item)
  }

  // A node whose parents form a loop is placed, but no root reaches it.
  const reached = new Set<string>()
  // Every placed node has one parent, so the walk from the roots is a tree
  // and visits each node once.
  const walk = (node: CanvasNode): void => {
    reached.add(node.uuid)
    for (const children of Object.values(node.slots)) children.forEach(walk)
  }
  roots.forEach(walk)

  for (const item of placed) {
    if (!reached.has(item.uuid as string)) report({ reason: 'cycle', item })
  }

  return roots
}

/**
 * Splits a Canvas component id into the parts of its wrapper component name.
 *
 * The id is `<source>.<provider or plugin>.<name>`, so it already reads from
 * the general to the specific, as Druxt's component options do.
 *
 * @example
 * getComponentParts('sdc.mercury.heading')
 * // ['sdc', 'mercury', 'heading']
 * getComponentParts('block.system_menu_block.main')
 * // ['block', 'system_menu_block', 'main']
 *
 * @param componentId - The Canvas component id.
 * @returns The naming parts.
 */
export const getComponentParts = (componentId?: string): string[] =>
  String(componentId || '')
    .split('.')
    .filter((part) => part)
