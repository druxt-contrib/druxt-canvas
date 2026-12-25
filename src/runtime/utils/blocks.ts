import { h, resolveComponent, resolveDynamicComponent } from 'vue'
import type { Component, VNode } from 'vue'

/**
 * The Druxt component each bundled block wrapper renders, by the wrapper's
 * name. The Druxt module that provides it is an optional peer of this one.
 */
export const blockMappings = {
  DruxtCanvasBlockSystemBreadcrumbBlock: 'DruxtBreadcrumb',
  DruxtCanvasBlockSystemMenuBlock: 'DruxtMenu',
  DruxtCanvasBlockViewsBlock: 'DruxtView',
} as const

/** What a block wrapper renders, for renderCanvasBlock(). */
export interface CanvasBlockOptions {
  /** The Druxt component that renders the block, such as `DruxtMenu`. */
  component: string
  /** The message when that component is not registered. */
  needs: string
  /** Why the block cannot be rendered, when it cannot. */
  problem?: string
  /** The Druxt component's props. Read only when the block renders. */
  props: () => Record<string, unknown>
  /** The block label. */
  label?: string
  /** Canvas's `label_display` input: `visible` shows the label. */
  labelDisplay?: string
  /** The component instance uuid. */
  uuid?: string
}

/**
 * Renders a Canvas block through the Druxt component that knows it, in an
 * element with the instance's `data-canvas-uuid`, under its label as an `h2`
 * when the block shows its label.
 *
 * The Druxt component is resolved by name each time the block renders, as
 * `@druxt/blocks` does, so its module can be installed in any order. When it
 * is not registered, or the block cannot be rendered, the element is empty.
 * In development it holds a DruxtDebug message that says why.
 *
 * @param dev - Whether this is development. Wrappers pass `import.meta.dev`.
 * @param options - The block.
 * @returns The block's VNode.
 */
export const renderCanvasBlock = (
  dev: boolean,
  options: CanvasBlockOptions
): VNode => {
  const { label, labelDisplay, uuid } = options
  const attrs = { 'data-canvas-uuid': uuid }
  const component = resolveDynamicComponent(options.component)
  const message =
    typeof component === 'string' ? options.needs : options.problem
  if (message !== undefined) {
    return h(
      'div',
      attrs,
      dev
        ? [h(resolveComponent('DruxtDebug') as Component, { summary: message })]
        : []
    )
  }

  return h('div', attrs, [
    labelDisplay === 'visible' && label ? h('h2', label) : null,
    h(component as Component, options.props()),
  ])
}
