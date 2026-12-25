import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, useNuxtApp } from '#imports'
import type { Component } from 'vue'
import page2Json from '../fixtures/canvas-page-2.json'
import DruxtCanvasComponent from '../../src/runtime/components/DruxtCanvasComponent'
import DruxtCanvasBlockSystemBreadcrumbBlock from '../../src/runtime/components/blocks/DruxtCanvasBlockSystemBreadcrumbBlock'
import DruxtCanvasBlockSystemMenuBlock from '../../src/runtime/components/blocks/DruxtCanvasBlockSystemMenuBlock'
import DruxtCanvasBlockViewsBlock from '../../src/runtime/components/blocks/DruxtCanvasBlockViewsBlock'
import { blockMappings } from '../../src/runtime/utils/blocks'
import { buildCanvasTree } from '../../src/runtime/utils/tree'
import type { CanvasNode } from '../../src/runtime/types'
import { mountCanvas } from './mount'

// The test app is built for production: `import.meta.dev` is false, so a block
// wrapper renders no message. The wrappers pass `import.meta.dev` to
// renderCanvasBlock(), and this stands in for it when `mode.dev` is set, so a
// test can read the message a wrapper gives in development. DruxtDebug itself
// renders nothing in this build, so the message is read from its props.
const mode = vi.hoisted(() => ({ dev: false }))
vi.mock('../../src/runtime/utils/blocks', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../src/runtime/utils/blocks')>()
  return {
    ...actual,
    renderCanvasBlock: (
      dev: boolean,
      ...rest: Parameters<typeof actual.renderCanvasBlock> extends [
        boolean,
        ...infer R,
      ]
        ? R
        : never
    ) => actual.renderCanvasBlock(mode.dev || dev, ...rest),
  }
})

const page2 = buildCanvasTree(page2Json.data.attributes.components)
const find = (id: string): CanvasNode =>
  page2.find((node) => node.componentId === id)!

/** An instance with the props given, and no slots. */
const instance = (
  componentId: string,
  props: Record<string, unknown> = {},
  uuid = 'u'
): CanvasNode => ({
  uuid,
  componentId,
  componentVersion: null,
  label: null,
  inputs: {},
  props,
  slots: {},
})

/**
 * A stand-in for a Druxt module's component, such as DruxtMenu: a `nav` with
 * the props it was given, as JSON in `data-props`.
 */
const standIn = (name: string) =>
  defineComponent({
    name,
    inheritAttrs: false,
    setup:
      (_, { attrs }) =>
      () =>
        h('nav', { class: name, 'data-props': JSON.stringify(attrs) }),
  })
const DruxtBreadcrumb = standIn('DruxtBreadcrumb')
const DruxtMenu = standIn('DruxtMenu')
const DruxtView = standIn('DruxtView')

/** Waits for the module to read its wrapper, and the wrapper to render. */
const settle = async () => {
  for (let tick = 0; tick < 4; tick++) {
    await new Promise((resolve) => setTimeout(resolve))
    await nextTick()
  }
}

/**
 * Mounts one instance, with the components given, by the names they are
 * registered as, and waits for it to render.
 *
 * @param item - The instance.
 * @param components - Components, by name.
 * @param options - The language, and whether to render as in development.
 */
const mountItem = async (
  item: CanvasNode,
  components: Record<string, Component> = {},
  { langcode, dev = false }: { langcode?: string; dev?: boolean } = {}
) => {
  mode.dev = dev
  // Mounted inside a host: mountSuspended() renames the component it mounts,
  // and a module's wrapper names are built from its name.
  const host = defineComponent({
    setup: () => () => h(DruxtCanvasComponent, { item, langcode }),
  })
  const wrapper = await mountCanvas(host, { global: { components } })
  await settle()
  mode.dev = false
  return wrapper
}

/** The wrapper the one module mounted resolved, from the data it handed Nuxt. */
const resolvedWrapper = () => {
  const data = useNuxtApp().payload.data as Record<
    string,
    { is: string } | undefined
  >
  const keys = Object.keys(data).filter(
    (key) => key.startsWith('druxt:DruxtCanvas:') && data[key]
  )
  expect(keys).toHaveLength(1)
  return data[keys[0]!]!.is
}

type Mounted = Awaited<ReturnType<typeof mountItem>>

/** The props a stand-in received. */
const propsOf = (wrapper: Mounted, selector: string) =>
  JSON.parse(wrapper.find(selector).attributes('data-props')!)

/**
 * The summary of the DruxtDebug message rendered. DruxtDebug is a lazy
 * component, so this waits for it to load.
 */
const summaryOf = async (wrapper: Mounted) => {
  const debug = () => wrapper.findComponent({ name: 'DruxtDebug' })
  await vi.waitFor(() => expect(debug().exists()).toBe(true), {
    timeout: 5000,
  })
  return debug().props('summary')
}

describe('Canvas block mappings', () => {
  it('blockMappings names the Druxt component each block wrapper renders', () => {
    expect(blockMappings).toEqual({
      DruxtCanvasBlockSystemBreadcrumbBlock: 'DruxtBreadcrumb',
      DruxtCanvasBlockSystemMenuBlock: 'DruxtMenu',
      DruxtCanvasBlockViewsBlock: 'DruxtView',
    })
  })

  describe('menu block', () => {
    const item = find('block.system_menu_block.main')

    it('renders DruxtMenu through wrapper resolution, with the block settings as props', async () => {
      const wrapper = await mountItem(
        item,
        { DruxtCanvasBlockSystemMenuBlock, DruxtMenu },
        { langcode: 'en' }
      )

      expect(resolvedWrapper()).toBe('DruxtCanvasBlockSystemMenuBlock')
      expect(propsOf(wrapper, 'nav.DruxtMenu')).toStrictEqual({
        depth: 2,
        langcode: 'en',
        name: 'main',
      })
      expect(
        wrapper.find('[data-canvas-uuid]').attributes('data-canvas-uuid')
      ).toBe(item.uuid)
      // label_display "0": no heading.
      expect(wrapper.find('h2').exists()).toBe(false)
    })

    it('a site wrapper for one menu wins', async () => {
      const DruxtCanvasBlockSystemMenuBlockMain = defineComponent({
        setup: () => () => h('p', 'site menu'),
      })
      const wrapper = await mountItem(item, {
        DruxtCanvasBlockSystemMenuBlock,
        DruxtCanvasBlockSystemMenuBlockMain,
        DruxtMenu,
      })

      expect(resolvedWrapper()).toBe('DruxtCanvasBlockSystemMenuBlockMain')
      expect(wrapper.text()).toBe('site menu')
    })

    it('the mapping wins over DruxtCanvasDefault', async () => {
      const DruxtCanvasDefault = defineComponent({
        setup: () => () => h('p', 'default'),
      })
      const wrapper = await mountItem(item, {
        DruxtCanvasBlockSystemMenuBlock,
        DruxtCanvasDefault,
        DruxtMenu,
      })

      expect(resolvedWrapper()).toBe('DruxtCanvasBlockSystemMenuBlock')
      expect(wrapper.find('nav.DruxtMenu').exists()).toBe(true)
    })

    it('shows the label when the block displays it', async () => {
      const wrapper = await mountItem(
        instance('block.system_menu_block.footer', {
          label: 'Footer',
          labelDisplay: 'visible',
          depth: 0,
        }),
        { DruxtCanvasBlockSystemMenuBlock, DruxtMenu }
      )

      expect(wrapper.find('[data-canvas-uuid="u"] > h2').text()).toBe('Footer')
      expect(propsOf(wrapper, 'nav.DruxtMenu')).toMatchObject({
        name: 'footer',
        depth: 0,
      })
    })

    it('does not render a block that starts below the first level', async () => {
      const below = instance('block.system_menu_block.main', { level: 2 })
      const components = { DruxtCanvasBlockSystemMenuBlock, DruxtMenu }

      const dev = await mountItem(below, components, { dev: true })
      expect(dev.find('nav').exists()).toBe(false)
      expect(await summaryOf(dev)).toBe(
        'The Canvas menu block "main" starts at level 2, which DruxtMenu cannot render. Create a wrapper component for it.'
      )
      // Marked like a rendered block, so the instance can still be found.
      expect(dev.find('[data-canvas-uuid="u"]').exists()).toBe(true)

      // An empty element in production, with no DruxtDebug in it.
      const production = await mountItem(below, components)
      expect(production.html()).toBe('<div data-canvas-uuid="u"></div>')
    })

    it('without @druxt/menu, says so in development', async () => {
      const wrapper = await mountItem(
        item,
        { DruxtCanvasBlockSystemMenuBlock },
        { dev: true }
      )

      expect(await summaryOf(wrapper)).toBe(
        'The Canvas menu block "main" needs @druxt/menu.'
      )
    })

    it('with no component id, names no menu', async () => {
      // No instance has no component id, so the wrapper is mounted alone.
      mode.dev = true
      const wrapper = await mountCanvas(DruxtCanvasBlockSystemMenuBlock)
      mode.dev = false

      expect(await summaryOf(wrapper)).toBe(
        'The Canvas menu block "" needs @druxt/menu.'
      )
    })
  })

  describe('views block', () => {
    const item = find('block.views_block.recent_pages-block_recent_pages')
    const components = { DruxtCanvasBlockViewsBlock, DruxtView }

    it('renders DruxtView through wrapper resolution, with the view and display ids', async () => {
      const wrapper = await mountItem(item, components, { langcode: 'en' })

      expect(resolvedWrapper()).toBe('DruxtCanvasBlockViewsBlock')
      expect(propsOf(wrapper, 'nav.DruxtView')).toStrictEqual({
        displayId: 'block_recent_pages',
        langcode: 'en',
        viewId: 'recent_pages',
      })
      expect(
        wrapper.find('[data-canvas-uuid]').attributes('data-canvas-uuid')
      ).toBe(item.uuid)
      expect(wrapper.find('h2').exists()).toBe(false)
    })

    it('the views label replaces the label', async () => {
      const wrapper = await mountItem(
        instance('block.views_block.content_recent-block_1', {
          label: 'Recent',
          viewsLabel: 'Latest',
          labelDisplay: 'visible',
        }),
        components
      )

      expect(wrapper.find('h2').text()).toBe('Latest')
      expect(propsOf(wrapper, 'nav.DruxtView')).toMatchObject({
        viewId: 'content_recent',
        displayId: 'block_1',
      })
    })

    it('shows the block label when there is no views label', async () => {
      const wrapper = await mountItem(
        instance('block.views_block.content_recent-block_1', {
          label: 'Recent',
          labelDisplay: 'visible',
        }),
        components
      )

      expect(wrapper.find('h2').text()).toBe('Recent')
    })

    it('shows no heading for a visible label that is empty', async () => {
      const wrapper = await mountItem(
        instance('block.views_block.content_recent-block_1', {
          labelDisplay: 'visible',
        }),
        components
      )

      expect(wrapper.find('h2').exists()).toBe(false)
      expect(wrapper.find('nav.DruxtView').exists()).toBe(true)
    })

    it('says so when there is no component id', async () => {
      // No instance has no component id, so the wrapper is mounted alone.
      mode.dev = true
      const wrapper = await mountCanvas(DruxtCanvasBlockViewsBlock, {
        global: { components: { DruxtView } },
      })
      mode.dev = false

      expect(wrapper.find('nav').exists()).toBe(false)
      expect(await summaryOf(wrapper)).toBe(
        'The Canvas component id "" names no view and display.'
      )
    })

    it('says so when the component id names no view', async () => {
      const wrapper = await mountItem(
        instance('block.views_block.broken'),
        components,
        { dev: true }
      )

      expect(wrapper.find('nav').exists()).toBe(false)
      expect(await summaryOf(wrapper)).toBe(
        'The Canvas component id "block.views_block.broken" names no view and display.'
      )
    })

    it('without @druxt/views, says so in development', async () => {
      const wrapper = await mountItem(
        item,
        { DruxtCanvasBlockViewsBlock },
        { dev: true }
      )

      expect(await summaryOf(wrapper)).toBe(
        'The Canvas views block needs @druxt/views.'
      )
    })
  })

  describe('breadcrumb block', () => {
    const item = instance('block.system_breadcrumb_block', {
      label: 'Breadcrumbs',
      labelDisplay: '0',
    })

    it('renders DruxtBreadcrumb through wrapper resolution', async () => {
      const wrapper = await mountItem(
        item,
        { DruxtCanvasBlockSystemBreadcrumbBlock, DruxtBreadcrumb },
        { langcode: 'en' }
      )

      expect(resolvedWrapper()).toBe('DruxtCanvasBlockSystemBreadcrumbBlock')
      expect(propsOf(wrapper, 'nav.DruxtBreadcrumb')).toStrictEqual({
        langcode: 'en',
      })
      expect(wrapper.find('[data-canvas-uuid="u"]').exists()).toBe(true)
      expect(wrapper.find('h2').exists()).toBe(false)
    })

    it('without @druxt/breadcrumb, says so in development', async () => {
      const wrapper = await mountItem(
        item,
        { DruxtCanvasBlockSystemBreadcrumbBlock },
        { dev: true }
      )

      expect(await summaryOf(wrapper)).toBe(
        'The Canvas breadcrumb block needs @druxt/breadcrumb.'
      )
    })
  })

  // Each block, by its wrapper, the Druxt component it renders and a stand-in.
  const blocks: [string, CanvasNode, string, Component, Component][] = [
    [
      'menu',
      find('block.system_menu_block.main'),
      'DruxtCanvasBlockSystemMenuBlock',
      DruxtCanvasBlockSystemMenuBlock,
      DruxtMenu,
    ],
    [
      'views',
      find('block.views_block.recent_pages-block_recent_pages'),
      'DruxtCanvasBlockViewsBlock',
      DruxtCanvasBlockViewsBlock,
      DruxtView,
    ],
    [
      'breadcrumb',
      instance('block.system_breadcrumb_block'),
      'DruxtCanvasBlockSystemBreadcrumbBlock',
      DruxtCanvasBlockSystemBreadcrumbBlock,
      DruxtBreadcrumb,
    ],
  ]

  it('covers each block mapping, by the name its wrapper is registered as', () => {
    expect(blocks.map(([, , name]) => name).sort()).toEqual(
      Object.keys(blockMappings).sort()
    )
    for (const [, , name, block] of blocks) {
      expect((block as { name?: string }).name).toBe(name)
    }
  })

  describe.each(blocks)(
    'the %s block, without its Druxt module',
    (_, item, name, block, druxtComponent) => {
      const druxtName = blockMappings[name as keyof typeof blockMappings]

      it('renders an empty element with data-canvas-uuid, in production', async () => {
        const wrapper = await mountItem(item, { [name]: block })

        expect(resolvedWrapper()).toBe(name)
        expect(wrapper.html()).toBe(
          `<div data-canvas-uuid="${item.uuid}"></div>`
        )
      })

      // A site's `modules` can list the Druxt module after Canvas. The wrapper
      // resolves the Druxt component each time it renders, so the order does
      // not matter: here the component is registered with the app after the
      // wrapper is defined, mounted and rendered once without it.
      it('renders the Druxt component registered after the wrapper rendered', async () => {
        const wrapper = await mountItem(item, { [name]: block })
        expect(wrapper.find('nav').exists()).toBe(false)

        const rendered = wrapper.findComponent(block)
        rendered.vm.$.appContext.app.component(druxtName, druxtComponent)
        rendered.vm.$forceUpdate()
        await nextTick()

        expect(
          wrapper.find(`[data-canvas-uuid="${item.uuid}"] > nav`).classes()
        ).toEqual([druxtName])
      })
    }
  )
})
