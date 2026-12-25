import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  defineComponent,
  h,
  inject,
  injectHead,
  nextTick,
  ref,
  useHead,
  useNuxtApp,
  useState,
} from '#imports'
import { toValue } from 'vue'
import type { Component, PropType, Ref } from 'vue'
import { useDruxtStore } from '@druxt/core/store'
import { DRUXT_SETTINGS_DRUPAL_KEY } from '@druxt/core/settings'
import { useDruxtRouterStore } from '@druxt/router/runtime'
import page1Json from '../fixtures/canvas-page-1-home-include.json'
import page2Json from '../fixtures/canvas-page-2.json'
import page3Json from '../fixtures/canvas-page-3.json'
import DruxtCanvas, {
  DRUXT_CANVAS_PAGES,
} from '../../src/runtime/components/DruxtCanvas'
import { druxtCanvasComponentProps } from '../../src/runtime/props'
import { warnLeftOut, warnRecursion } from '../../src/runtime/utils/warnings'
import { canvasSite } from './fake-drupal'
import type { CanvasSite } from './fake-drupal'
import { mountCanvas } from './mount'

/** A Canvas page resource, as far as the tests read one, for any fixture. */
type Page = {
  id: string
  type: string
  attributes: { title: string; components?: unknown }
}
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const page1 = page1Json.data
const page2 = page2Json.data
const page3 = page3Json.data
const uuid = page2.id
const PAGE_TYPE = 'canvas_page--canvas_page'
const pageUrl = (id: string, prefix = '') =>
  `GET ${prefix}/jsonapi/canvas_page/canvas_page/${id}`

// Wrapper components a site might write.
const DruxtCanvasSdcMercuryHeading = defineComponent({
  props: {
    ...druxtCanvasComponentProps,
    headingText: { type: String, default: '' },
    level: { type: Number, default: 2 },
  },
  setup: (props) => () =>
    h(`h${props.level}`, { 'data-uuid': props.canvas.uuid }, props.headingText),
})

const DruxtCanvasSdcMercurySection = defineComponent({
  props: druxtCanvasComponentProps,
  setup:
    (_, { slots }) =>
    () =>
      h('section', [
        h('header', slots.header_slot?.()),
        h('div', { class: 'main' }, slots.main_slot?.()),
      ]),
})

const DruxtCanvasSdcMercuryCard = defineComponent({
  props: {
    ...druxtCanvasComponentProps,
    headingText: { type: String, default: '' },
  },
  setup: (props) => () => h('article', { class: 'card' }, props.headingText),
})

const DruxtCanvasBlockSystemMenuBlock = defineComponent({
  props: druxtCanvasComponentProps,
  setup: () => () => h('nav', { class: 'menu' }),
})

const DruxtCanvasBlockViewsBlock = defineComponent({
  props: druxtCanvasComponentProps,
  setup: () => () => h('nav', { class: 'view' }),
})

const components: Record<string, Component> = {
  DruxtCanvasBlockSystemMenuBlock,
  DruxtCanvasBlockViewsBlock,
  DruxtCanvasSdcMercuryCard,
  DruxtCanvasSdcMercuryHeading,
  DruxtCanvasSdcMercurySection,
}

/** What a page wrapper received, at its last render. */
type Seen = { id?: string; roots?: number; slots: string[] }

/**
 * A page wrapper that records what it receives, and renders the page's title,
 * its number of roots and its default slot.
 */
const pageWrapper = (seen: Seen[] = []) =>
  defineComponent({
    props: {
      entity: { type: Object as PropType<Page>, default: undefined },
      tree: { type: Array, default: undefined },
    },
    setup:
      (props, { slots }) =>
      () => {
        seen.push({
          id: props.entity?.id,
          roots: props.tree?.length,
          slots: Object.keys(slots),
        })
        return h('main', { 'data-id': props.entity?.id }, [
          h('p', { class: 'title' }, props.entity?.attributes?.title),
          h('p', { class: 'roots' }, String(props.tree?.length)),
          slots.default?.(),
        ])
      },
  })

/**
 * Waits for each level of the tree: a module reads its data after it is set
 * up, and its children are set up once it renders.
 */
const settle = async () => {
  for (let level = 0; level < 10; level++) {
    await new Promise((resolve) => setTimeout(resolve))
    await nextTick()
  }
}

type PageProps = Record<string, unknown>

/**
 * Mounts DruxtCanvas inside a host, with the props given, and waits for the
 * whole tree to render. The host reads the props at each render, so a ref's
 * change reaches the page.
 *
 * @param props - The props, or a ref of them.
 * @param options - Wrapper components, the fake Drupal, the route, and what
 *   the host does before it renders, such as resolving the route.
 */
const mountPage = async (
  props: PageProps | Ref<PageProps>,
  {
    components: registered = components,
    route,
    setup,
    site = canvasSite(),
  }: {
    components?: Record<string, Component>
    route?: string | { path: string; meta: Record<string, unknown> }
    setup?: () => Promise<unknown>
    site?: CanvasSite
  } = {}
) => {
  // Mounted inside a host: mountSuspended() renames the component it mounts,
  // and a module's wrapper names are built from its name.
  const host = defineComponent({
    async setup() {
      await setup?.()
      return () => h(DruxtCanvas, toValue(props))
    },
  })
  const wrapper = await mountCanvas(host, {
    global: { components: registered },
    site,
    ...(route ? { route } : {}),
  })
  await settle()
  return wrapper
}

// The page modules' data keys: `druxt:DruxtCanvas:[<inputs>]`, with the
// language before the inputs. The inputs start with the resource type. An
// instance's inputs are its Canvas component id alone.
const isPageKey = (key: string) =>
  /^druxt:DruxtCanvas:(\w+:)?\["[^"]*--/.test(key)

/** What the one page module resolved: `is`, the wrapper, and `options`. */
const resolvedPage = () => {
  const data = useNuxtApp().payload.data as Record<
    string,
    { is: string; options: string[] } | undefined
  >
  const keys = Object.keys(data).filter((key) => isPageKey(key) && data[key])
  expect(keys).toHaveLength(1)
  return data[keys[0]!]!
}

/** The page module's error, if its pipeline failed. */
const pageError = () => {
  const entries = Object.entries(useNuxtApp()._asyncData).filter(
    ([key, entry]) => isPageKey(key) && entry?.error.value
  )
  expect(entries.length).toBeLessThanOrEqual(1)
  return entries[0]?.[1]?.error.value as
    | { message: string; statusCode: number }
    | undefined
}

type HeadTag = Record<string, unknown>
type HeadInput = { title?: string; meta?: HeadTag[]; link?: HeadTag[] }

/** The head inputs the mounted components registered, with refs read. */
const headInputs = (): HeadInput[] =>
  [...injectHead().entries.values()].map(
    (entry) => (toValue(entry.input as never) as HeadInput) || {}
  )

/**
 * The head the mounted components set, merged. Each tag from a `metatag` field
 * has a `key`, which the app's own tags, such as its viewport, have not.
 */
const head = () => {
  const inputs = headInputs()
  const keyed = (tags: HeadTag[] = []) => tags.filter((tag) => 'key' in tag)
  return {
    title: inputs.map((input) => input.title).find(Boolean),
    meta: inputs.flatMap((input) => keyed(input.meta)),
    link: inputs.flatMap((input) => keyed(input.link)),
  }
}

/** Makes `/demo-external`, page 3, the router store's route. */
const routeToPage3 = () => useDruxtRouterStore().get('/demo-external')

/**
 * A fake Drupal whose answers for one page wait until `release()` is called.
 *
 * @param id - The page whose answers wait.
 */
const heldSite = (id: string) => {
  const site = canvasSite()
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const href =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url
    if (href.includes(id)) await held
    return site.fetch(input, init)
  }
  return { site: { ...site, fetch }, release: () => release() }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('DruxtCanvas', () => {
  it('fetches the page through the Druxt store and renders its tree', async () => {
    const site = canvasSite()
    const getResource = vi.spyOn(useDruxtStore(), 'getResource')
    const wrapper = await mountPage({ uuid }, { site })

    expect(getResource).toHaveBeenCalledWith({
      id: uuid,
      prefix: undefined,
      type: PAGE_TYPE,
    })
    expect(site.calls).toContain(pageUrl(uuid))

    // The roots, in order: heading, text (no wrapper, no slots, nothing in
    // production), section, button (the same as text), menu, view.
    const html = wrapper.html()
    const positions = ['<h1', '<section', 'class="menu"', 'class="view"'].map(
      (needle) => html.indexOf(needle)
    )
    expect(positions.every((position) => position >= 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)

    // Nested slots.
    expect(wrapper.find('section header h2').text()).toBe('Two cards')
    expect(
      wrapper.findAll('section .main article.card').map((node) => node.text())
    ).toEqual(['First card', 'Second card'])

    // The page has no page wrapper: its default output is its tree, in place.
    expect(resolvedPage().is).toBe('DruxtWrapper')
    expect(html.startsWith('<h1')).toBe(true)
  })

  it('shows no debug message in production', async () => {
    const wrapper = await mountPage({ uuid })

    expect(wrapper.find('details').exists()).toBe(false)
    expect(wrapper.find('h1').text()).toBe('Druxt meets Canvas')
    expect(wrapper.html()).not.toContain('sdc.mercury.text')
  })

  it('renders the children of a component without a wrapper, in production', async () => {
    const { DruxtCanvasSdcMercurySection: section, ...others } = components
    expect(section).toBeDefined()
    const wrapper = await mountPage(
      { modelValue: clone(page2) },
      { components: others }
    )

    expect(wrapper.find('section').exists()).toBe(false)
    expect(
      wrapper.findAll('h2, article.card').map((node) => node.text())
    ).toEqual(['Two cards', 'First card', 'Second card'])
  })

  it('accepts an already fetched resource', async () => {
    const site = canvasSite()
    const getResource = vi.spyOn(useDruxtStore(), 'getResource')
    const wrapper = await mountPage({ modelValue: clone(page2) }, { site })

    expect(getResource).not.toHaveBeenCalled()
    expect(site.calls).toEqual([])
    expect(wrapper.find('h1').text()).toBe('Druxt meets Canvas')
  })

  it('renders nothing without a uuid or a resource', async () => {
    const getResource = vi.spyOn(useDruxtStore(), 'getResource')
    const wrapper = await mountPage({})

    expect(getResource).not.toHaveBeenCalled()
    expect(wrapper.html()).toBe('')
    expect(pageError()).toBeUndefined()
  })

  it('shows the fetch error', async () => {
    const wrapper = await mountPage({ uuid: 'missing' })

    // In production, a failed module renders nothing. In development,
    // useDruxtModule() renders DruxtDebug with the error's message.
    expect(wrapper.html()).toBe('<!--druxt-->')
    expect(pageError()).toMatchObject({ statusCode: 404 })
  })

  it('offers page wrappers by entity type and bundle', async () => {
    const seen: Seen[] = []
    const wrapper = await mountPage(
      { modelValue: clone(page2) },
      {
        components: { ...components, DruxtCanvasCanvasPage: pageWrapper(seen) },
      }
    )

    expect(resolvedPage()).toMatchObject({
      is: 'DruxtCanvasCanvasPage',
      options: ['DruxtCanvasCanvasPageCanvasPage', 'DruxtCanvasCanvasPage'],
    })
    expect(wrapper.find('main .title').text()).toBe('Canvas demo page')
    expect(wrapper.find('main .roots').text()).toBe('6')
    expect(wrapper.find('main h1').text()).toBe('Druxt meets Canvas')
  })

  it('gives one slot per root instance', async () => {
    const seen: Seen[] = []
    await mountPage(
      { modelValue: clone(page2) },
      {
        components: { ...components, DruxtCanvasCanvasPage: pageWrapper(seen) },
      }
    )

    const roots = page2.attributes.components
      .filter((item) => !item.parent_uuid)
      .map((item) => item.uuid)
    expect(seen.at(-1)!.slots).toEqual([...roots, 'default'])
  })

  it('leaves out an orphaned instance, and warns nothing in production', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const modelValue = clone(page2)
    ;(modelValue.attributes.components as unknown[]).push({
      uuid: 'orphan',
      component_id: 'sdc.a.b',
      parent_uuid: 'gone',
      slot: 's',
    })
    const seen: Seen[] = []
    await mountPage(
      { modelValue },
      {
        components: { ...components, DruxtCanvasCanvasPage: pageWrapper(seen) },
      }
    )

    expect(seen.at(-1)!.roots).toBe(6)
    expect(warn).not.toHaveBeenCalled()
  })

  it('fetches the page in its language', async () => {
    const site = canvasSite()
    const getResource = vi.spyOn(useDruxtStore(), 'getResource')
    await mountPage({ uuid, langcode: 'es' }, { site })

    expect(getResource).toHaveBeenCalledWith({
      id: uuid,
      prefix: 'es',
      type: PAGE_TYPE,
    })
    expect(site.calls).toContain(pageUrl(uuid, '/es'))
  })

  it("fetches the page in the route's language without a langcode", async () => {
    const getResource = vi.spyOn(useDruxtStore(), 'getResource')
    // The test app has no pages, so Nuxt's own small router takes the route's
    // meta as given, as a language route of DruxtRouter's would carry it.
    await mountPage(
      { uuid },
      { route: { path: '/es/demo', meta: { langcode: 'es' } } }
    )

    expect(getResource).toHaveBeenCalledWith({
      id: uuid,
      prefix: 'es',
      type: PAGE_TYPE,
    })
  })

  it('refetches when the uuid or the type changes', async () => {
    const getResource = vi.spyOn(useDruxtStore(), 'getResource')
    const props = ref<PageProps>({ uuid })
    const wrapper = await mountPage(props, {
      components: { ...components, DruxtCanvasCanvasPage: pageWrapper() },
    })
    expect(wrapper.find('main .title').text()).toBe('Canvas demo page')

    props.value = { uuid: page3.id }
    await settle()
    expect(wrapper.find('main .title').text()).toBe(
      'Canvas external components'
    )

    props.value = { uuid: page3.id, type: 'canvas_page--canvas_page_other' }
    await settle()
    expect(getResource).toHaveBeenLastCalledWith({
      id: page3.id,
      prefix: undefined,
      type: 'canvas_page--canvas_page_other',
    })
  })

  // The store answers a failed request without rejecting, with an empty
  // object or with an `error`.
  it.each([
    ['nothing', undefined, `The Canvas page ${uuid} could not be loaded.`, 500],
    [
      'an empty object',
      {},
      `The Canvas page ${uuid} could not be loaded.`,
      500,
    ],
    [
      'an error',
      { error: { statusCode: 404, message: 'Not Found' } },
      'Not Found',
      404,
    ],
  ])(
    'fails the fetch when the store answers with %s',
    async (_, answer, message, statusCode) => {
      vi.spyOn(useDruxtStore(), 'getResource').mockResolvedValue(
        answer as never
      )
      const seen: Seen[] = []
      const wrapper = await mountPage(
        { uuid },
        {
          components: {
            ...components,
            DruxtCanvasCanvasPage: pageWrapper(seen),
          },
        }
      )

      expect(pageError()).toMatchObject({ message, statusCode })
      expect(wrapper.html()).toBe('<!--druxt-->')
      expect(seen).toEqual([])
    }
  )

  describe('a response that arrives late', () => {
    it('is dropped when the uuid has changed since', async () => {
      const { site, release } = heldSite(uuid)
      const props = ref<PageProps>({ uuid })
      const wrapper = await mountPage(props, {
        site,
        components: { ...components, DruxtCanvasCanvasPage: pageWrapper() },
      })

      props.value = { uuid: page3.id }
      await settle()
      release()
      await settle()

      expect(wrapper.find('main').attributes('data-id')).toBe(page3.id)
      expect(site.calls).toContain(pageUrl(uuid))
    })

    it('is dropped when the type has changed since', async () => {
      const store = useDruxtStore()
      const getResource = store.getResource.bind(store)
      let release = () => {}
      const held = new Promise<void>((resolve) => {
        release = resolve
      })
      const other = 'canvas_page--canvas_page_other'
      const spy = vi
        .spyOn(store, 'getResource')
        .mockImplementation(async (request) => {
          if (request.type === other)
            return {
              data: {
                ...clone(page2),
                attributes: { ...clone(page2.attributes), title: 'Other' },
              },
            } as never
          await held
          return getResource(request)
        })
      const props = ref<PageProps>({ uuid })
      const wrapper = await mountPage(props, {
        components: { ...components, DruxtCanvasCanvasPage: pageWrapper() },
      })

      props.value = { uuid, type: other }
      await settle()
      release()
      await settle()

      expect(spy.mock.calls.map(([request]) => request.type)).toEqual([
        PAGE_TYPE,
        other,
      ])
      expect(wrapper.find('main .title').text()).toBe('Other')
    })

    it('is dropped when it fails after the uuid has changed', async () => {
      const store = useDruxtStore()
      const getResource = store.getResource.bind(store)
      let release = () => {}
      const held = new Promise<void>((resolve) => {
        release = resolve
      })
      vi.spyOn(store, 'getResource').mockImplementation(async (request) => {
        if (request.id !== uuid) return getResource(request)
        await held
        throw new Error('500')
      })
      const props = ref<PageProps>({ uuid })
      const wrapper = await mountPage(props, {
        components: { ...components, DruxtCanvasCanvasPage: pageWrapper() },
      })

      props.value = { uuid: page3.id }
      await settle()
      release()
      await settle()

      expect(wrapper.find('main').attributes('data-id')).toBe(page3.id)
      expect(pageError()).toBeUndefined()
    })

    it('fails the fetch when it fails for the current uuid', async () => {
      vi.spyOn(useDruxtStore(), 'getResource').mockRejectedValue(
        new Error('500')
      )
      const wrapper = await mountPage({ uuid })

      expect(pageError()).toMatchObject({ message: '500' })
      expect(wrapper.html()).toBe('<!--druxt-->')
    })

    it('is dropped when a resource has been given since', async () => {
      const { site, release } = heldSite(uuid)
      const props = ref<PageProps>({ uuid })
      const wrapper = await mountPage(props, {
        site,
        components: { ...components, DruxtCanvasCanvasPage: pageWrapper() },
      })

      props.value = { uuid, modelValue: clone(page3) }
      await settle()
      release()
      await settle()

      expect(wrapper.find('main').attributes('data-id')).toBe(page3.id)
    })
  })

  describe('head', () => {
    it('is set from metatag when the page is the current route', async () => {
      await mountPage(
        { modelValue: clone(page3) },
        { site: canvasSite({ routed: 'external' }), setup: routeToPage3 }
      )

      const { title, meta, link } = head()
      expect(title).toBe('Canvas external components | Canvas demo')
      expect(meta).toContainEqual({
        key: 'description',
        name: 'description',
        content: 'Druxt components placed in Canvas.',
      })
      expect(meta).toContainEqual({
        key: 'og:title',
        property: 'og:title',
        content: 'Canvas external components',
      })
      expect(link).toContainEqual({
        key: 'shortlink',
        rel: 'shortlink',
        href: `http://127.0.0.1:8890/jsonapi/canvas_page/canvas_page/${page3.id}`,
      })
    })

    it('is not set for a page that is not the current route', async () => {
      await mountPage(
        { modelValue: clone(page2) },
        { site: canvasSite({ routed: 'external' }), setup: routeToPage3 }
      )

      expect(head()).toEqual({ title: undefined, meta: [], link: [] })
    })

    it('follows the metatags prop', async () => {
      await mountPage({ modelValue: clone(page2), metatags: true })
      expect(head().title).toBe('Canvas demo page | Canvas demo')

      await mountPage(
        { modelValue: clone(page3), metatags: false },
        { site: canvasSite({ routed: 'external' }), setup: routeToPage3 }
      )
      expect(head()).toEqual({ title: undefined, meta: [], link: [] })
    })

    it('is not set without a route in the router store', async () => {
      await mountPage({ modelValue: clone(page3) })

      expect(useDruxtRouterStore().route).toEqual({})
      expect(head()).toEqual({ title: undefined, meta: [], link: [] })
    })

    it('is not set before the page has loaded', async () => {
      const { site, release } = heldSite(page3.id)
      await mountPage({ uuid: page3.id }, { site, setup: routeToPage3 })
      expect(head()).toEqual({ title: undefined, meta: [], link: [] })

      release()
      await settle()
      expect(head().title).toBe('Canvas external components | Canvas demo')
    })

    it("leaves out the metatag canonical when the router sets one, and keeps it when the router doesn't", async () => {
      const canonical = (href: string) => ({
        key: 'canonical',
        rel: 'canonical',
        href,
      })
      const routed = {
        site: canvasSite({ routed: 'external' }),
        setup: routeToPage3,
      }

      // The router's canonical is on by default, and the route is the page's.
      await mountPage({ modelValue: clone(page3) }, routed)
      expect(head().title).toBe('Canvas external components | Canvas demo')
      expect(head().link.filter((tag) => tag.rel === 'canonical')).toEqual([])
      expect(head().link).toContainEqual(
        expect.objectContaining({ rel: 'shortlink' })
      )

      // With no route, the router sets none.
      await mountPage({ modelValue: clone(page2), metatags: true })
      expect(head().link).toContainEqual(canonical('/demo'))

      // With router.canonical false, the router sets none.
      const tier = useState<Record<string, unknown>>(
        DRUXT_SETTINGS_DRUPAL_KEY('default')
      )
      tier.value = { router: { canonical: false } }
      try {
        await mountPage({ modelValue: clone(page3) }, routed)
        expect(head().link).toContainEqual(canonical('/demo-external'))
      } finally {
        tier.value = {}
      }
    })
  })

  describe('the title, under a title template', () => {
    // A template that appends the site's name, as DruxtSite sets one.
    const titleTemplate = (title?: string | null) =>
      title ? `${title} | Site` : 'Site'

    /**
     * Waits for the document's title, as Nuxt renders the head into the
     * document after an update.
     *
     * @param title - The title expected.
     */
    const expectTitle = (title: string) =>
      vi.waitFor(() => expect(document.title).toBe(title), { timeout: 5000 })

    /**
     * Mounts a page under the title template, as the route given.
     *
     * @param page - The page resource.
     * @param route - The router fixture and the path the router store gets.
     */
    const mountRouted = (
      page: unknown,
      [routed, path]: ['front' | 'external', string]
    ) =>
      mountPage(
        { modelValue: page },
        {
          site: canvasSite({ routed }),
          setup: async () => {
            useHead({ titleTemplate })
            await useDruxtRouterStore().get(path)
          },
        }
      )

    it("is a routed page's Metatag title, as Drupal wrote it", async () => {
      await mountRouted(clone(page3), ['external', '/demo-external'])

      await expectTitle('Canvas external components | Canvas demo')
    })

    it("is the template's on the home path", async () => {
      await mountRouted(clone(page1), ['front', '/'])

      expect(useDruxtRouterStore().route.isHomePath).toBe(true)
      await expectTitle('Home | Canvas demo | Site')
    })

    it("is the template's for a page with no Metatag title", async () => {
      const page = clone(page3)
      page.attributes.metatag = page.attributes.metatag.filter(
        (tag) => tag.attributes.name !== 'title'
      )
      await mountRouted(page, ['external', '/demo-external'])

      expect(head().meta).not.toEqual([])
      await expectTitle('Site')
    })
  })

  describe('a page inside itself', () => {
    /** A code component that renders a page, as a view listing it would. */
    const listing = (page: Page, pages: string[][]) =>
      defineComponent({
        props: druxtCanvasComponentProps,
        setup: () => {
          pages.push([...inject(DRUXT_CANVAS_PAGES, new Set<string>())])
          return () =>
            h('div', { class: 'view' }, [
              h(DruxtCanvas as Component, { modelValue: clone(page) }),
            ])
        },
      })

    it('is not rendered', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const seen: Seen[] = []
      const pages: string[][] = []
      const wrapper = await mountPage(
        { modelValue: clone(page3) },
        {
          components: {
            ...components,
            DruxtCanvasCanvasPage: pageWrapper(seen),
            DruxtCanvasJsDruxtView: listing(page3, pages),
          },
          site: canvasSite({ routed: 'external' }),
          setup: routeToPage3,
        }
      )

      // The view knows the page above it.
      expect(pages).toEqual([[page3.id]])
      // The instances' module is named DruxtCanvas too, so the pages are found
      // by their definition.
      expect(
        wrapper
          .findAllComponents({ name: 'DruxtCanvas' })
          .filter((node) => node.vm.$.type === DruxtCanvas)
      ).toHaveLength(2)
      // The page inside renders its wrapper with no tree.
      expect(
        wrapper.findAll('main').map((node) => node.find('.roots').text())
      ).toEqual(['4', '0'])
      expect(
        wrapper.findAll(`[data-uuid="${page3.attributes.components[0]!.uuid}"]`)
      ).toHaveLength(1)
      // Only the page outside sets the head.
      expect(headInputs().filter((input) => input.title)).toHaveLength(1)
      // The warning is development's only.
      expect(warn).not.toHaveBeenCalled()
    })

    it('another page inside a page is rendered', async () => {
      const pages: string[][] = []
      const wrapper = await mountPage(
        { modelValue: clone(page2) },
        {
          components: {
            ...components,
            DruxtCanvasCanvasPage: pageWrapper(),
            DruxtCanvasBlockViewsBlock: listing(page3, pages),
          },
        }
      )

      expect(pages).toEqual([[uuid]])
      expect(
        wrapper.findAll('main').map((node) => node.find('.roots').text())
      ).toEqual(['6', '4'])
    })
  })

  it.each([
    ['missing', undefined],
    ['null', null],
    ['a string', 'components'],
    ['an object', { uuid: 'x' }],
  ])(
    'renders no tree for a page whose components is %s',
    async (_, components) => {
      const modelValue = clone(page2) as Page & {
        attributes: Record<string, unknown>
      }
      if (components === undefined) delete modelValue.attributes.components
      else modelValue.attributes.components = components
      const seen: Seen[] = []
      const wrapper = await mountPage(
        { modelValue },
        { components: { DruxtCanvasCanvasPage: pageWrapper(seen) } }
      )

      expect(wrapper.find('main .title').text()).toBe('Canvas demo page')
      expect(seen.at(-1)).toEqual({ id: uuid, roots: 0, slots: ['default'] })
      expect(pageError()).toBeUndefined()
    }
  )

  it('renders two of the same page side by side, with one request', async () => {
    const site = canvasSite()
    const host = defineComponent({
      setup: () => () => [h(DruxtCanvas, { uuid }), h(DruxtCanvas, { uuid })],
    })
    const wrapper = await mountCanvas(host, {
      global: {
        components: { ...components, DruxtCanvasCanvasPage: pageWrapper() },
      },
      site,
    })
    await settle()

    expect(
      wrapper.findAll('main').map((node) => node.attributes('data-id'))
    ).toEqual([uuid, uuid])
    expect(wrapper.findAll('main h1').map((node) => node.text())).toEqual([
      'Druxt meets Canvas',
      'Druxt meets Canvas',
    ])
    expect(site.calls.filter((call) => call === pageUrl(uuid))).toHaveLength(1)
  })
})

// DruxtCanvas calls these with `import.meta.dev`. The test app is built for
// production, where it is false, so each is tested here with both values.
describe('development warnings', () => {
  it('warnLeftOut names the instance, the reason and the page', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const callback = warnLeftOut(true, PAGE_TYPE, uuid)!

    callback({ reason: 'orphan', item: { uuid: 'orphan' } })
    callback({ reason: 'invalid', item: null })

    expect(warn.mock.calls).toEqual([
      [
        `[druxt-canvas] Left out component instance orphan (orphan) of canvas_page--canvas_page ${uuid}.`,
      ],
      [
        `[druxt-canvas] Left out component instance undefined (invalid) of canvas_page--canvas_page ${uuid}.`,
      ],
    ])
  })

  it('warnLeftOut gives no callback outside development', () => {
    expect(warnLeftOut(false, PAGE_TYPE, uuid)).toBeUndefined()
  })

  it('warnRecursion names the page, in development only', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    warnRecursion(false, PAGE_TYPE, uuid)
    expect(warn).not.toHaveBeenCalled()

    warnRecursion(true, PAGE_TYPE, uuid)
    expect(warn.mock.calls).toEqual([
      [
        `[druxt-canvas] Not rendering canvas_page--canvas_page ${uuid} inside itself.`,
      ],
    ])
  })
})
