import {
  addComponent,
  createResolver,
  defineNuxtModule,
  hasNuxtModule,
  installModule,
  resolvePath,
} from '@nuxt/kit'
import { addPrebundle, corePrebundle } from '@druxt/core/kit'
import type { DruxtCanvasModuleOptions } from './runtime/types'
import { blockMappings } from './runtime/utils/blocks'

export type { DruxtCanvasModuleOptions }

/**
 * The DruxtCanvas Nuxt module.
 *
 * It works standalone: it installs `@druxt/core`, `@druxt/entity` and
 * `@druxt/router` when the site does not list them.
 *
 * @example <caption>nuxt.config.ts</caption> @lang ts
 * export default defineNuxtConfig({
 *   modules: ['@druxt-contrib/canvas'],
 *   druxt: {
 *     baseUrl: 'https://drupal.example.com'
 *   }
 * })
 */
export default defineNuxtModule({
  meta: {
    name: '@druxt-contrib/canvas',
  },

  async setup(_options, nuxt) {
    const { resolve } = createResolver(import.meta.url)

    // Core's CommonJS browser dependencies. They are chained through this
    // module, for an app that does not list core.
    await addPrebundle(nuxt, corePrebundle('@druxt-contrib/canvas'))

    for (const name of ['@druxt/core', '@druxt/entity', '@druxt/router']) {
      if (!hasNuxtModule(name)) await installModule(name)
    }

    // Registered sync, as core registers its own: a Druxt module resolves its
    // wrapper by name. The wrappers rank below a site's own components, so a
    // site's component of the same name replaces the module's.
    const components: [string, number][] = [
      ['DruxtCanvas', 0],
      ['DruxtCanvasComponent', 0],
      ['DruxtEntityCanvasPage', -1],
      ['DruxtEntityCanvasPageFull', -1],
      ...Object.keys(blockMappings).map((name): [string, number] => [
        `blocks/${name}`,
        -1,
      ]),
    ]
    for (const [file, priority] of components) {
      addComponent({
        name: file.replace('blocks/', ''),
        filePath: await resolvePath(resolve(`./runtime/components/${file}`)),
        global: 'sync',
        priority,
      })
    }
  },
})
