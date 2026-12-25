// Runtime exports. They are kept apart from the Nuxt module, so the browser
// bundle never imports @nuxt/kit.

export { blockMappings } from './utils/blocks'
export { getHead } from './utils/head'
export { buildCanvasTree, camelCase, getComponentParts } from './utils/tree'
export { DruxtCanvasComponentMixin, druxtCanvasComponentProps } from './props'
export type { DruxtCanvasInstance } from './props'
export type * from './types'
