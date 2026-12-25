import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadNuxt } from 'nuxt/kit'
import type { Component, Nuxt } from 'nuxt/schema'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { corePrebundle } from '@druxt/core/kit'
import canvas from '../../src/module'
import * as runtime from '../../src/runtime'
import { blockMappings } from '../../src/runtime/utils/blocks'

const src = fileURLToPath(
  new URL('../../src/runtime/components', import.meta.url)
)

let nuxt: Nuxt
beforeAll(async () => {
  // `_prepare` skips the build's reads of Drupal.
  nuxt = await loadNuxt({
    cwd: fileURLToPath(new URL('./fixtures/basic', import.meta.url)),
    ready: true,
    overrides: { _prepare: true, modules: [canvas] },
  })
}, 120_000)
afterAll(async () => {
  await nuxt?.close()
})

/**
 * The components the modules register, after the components given, as Nuxt
 * gathers them for the app.
 *
 * @param components - The components found before the modules add theirs,
 *   such as a site's own.
 */
const extend = async (components: Component[] = []) => {
  await nuxt.callHook('components:extend', components)
  return components
}

/** A component of the site's own, as Nuxt scans it from `components/`. */
const siteComponent = (name: string): Component => ({
  pascalName: name,
  kebabName: name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase(),
  filePath: `/site/components/${name}.vue`,
  shortPath: `components/${name}.vue`,
  chunkName: `components/${name}`,
  export: 'default',
  global: false,
  prefetch: false,
  preload: false,
  mode: 'all',
  // Nuxt scans a site's own components at priority 1.
  priority: 1,
})

const wrappers = [
  'DruxtEntityCanvasPage',
  'DruxtEntityCanvasPageFull',
  ...Object.keys(blockMappings),
]

describe('the canvas module', () => {
  it('installs core, the entity module and the router when the site does not list them', () => {
    const names = nuxt.options._installedModules.map(
      (module) => module.meta?.name
    )
    expect(names).toEqual(
      expect.arrayContaining([
        '@druxt/core',
        '@druxt/entity',
        '@druxt/router',
        '@druxt-contrib/canvas',
      ])
    )
  })

  it('sets no top-level config key, as a Druxt module reads druxt', async () => {
    const meta = await canvas.getMeta!()

    // Nuxt's default: the module's name, as every Druxt module's.
    expect(meta.configKey).toBe('@druxt-contrib/canvas')
    expect(nuxt.options).not.toHaveProperty('canvas')
  })

  it("adds core's CommonJS dependencies to the pre-bundle, through itself", () => {
    expect(nuxt.options.vite.optimizeDeps?.include).toEqual(
      expect.arrayContaining(corePrebundle('@druxt-contrib/canvas'))
    )
  })

  it('registers its seven components, sync and global', async () => {
    const registered = (await extend()).filter(
      (component) =>
        component.pascalName.startsWith('DruxtCanvas') ||
        component.pascalName.startsWith('DruxtEntityCanvasPage')
    )

    expect(
      registered.map(({ pascalName, global, priority }) => ({
        pascalName,
        global,
        priority,
      }))
    ).toEqual(
      expect.arrayContaining([
        { pascalName: 'DruxtCanvas', global: 'sync', priority: 0 },
        { pascalName: 'DruxtCanvasComponent', global: 'sync', priority: 0 },
        ...wrappers.map((pascalName) => ({
          pascalName,
          global: 'sync',
          priority: -1,
        })),
      ])
    )
    expect(registered).toHaveLength(7)
    for (const { pascalName, filePath } of registered) {
      expect(filePath).toMatch(new RegExp(`/${pascalName}\\.ts$`))
      expect(existsSync(filePath)).toBe(true)
    }
  })

  it('registers a block wrapper for each block mapping, from its own file', async () => {
    const registered = await extend()
    for (const name of Object.keys(blockMappings)) {
      const component = registered.find((c) => c.pascalName === name)
      expect(component?.filePath).toBe(`${src}/blocks/${name}.ts`)
    }
  })

  it.each(wrappers)("a site's own %s wins over the module's", async (name) => {
    const own = siteComponent(name)
    const registered = await extend([own])

    expect(registered.filter((c) => c.pascalName === name)).toEqual([own])
  })
})

describe('the runtime entry', () => {
  it('exports the tree, head and block helpers and the wrapper props', () => {
    expect(Object.keys(runtime).sort()).toEqual([
      'DruxtCanvasComponentMixin',
      'blockMappings',
      'buildCanvasTree',
      'camelCase',
      'druxtCanvasComponentProps',
      'getComponentParts',
      'getHead',
    ])
  })

  it('every export resolves', () => {
    for (const value of Object.values(runtime)) expect(value).toBeDefined()
  })
})
