import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  defineComponent,
  h,
  injectHead,
  nextTick,
  resolveComponent,
  useNuxtApp,
  useState,
} from '#imports'
import { toValue } from 'vue'
import type { Component, PropType } from 'vue'
import { useDruxtStore } from '@druxt/core/store'
import { DRUXT_LANGUAGES_STATE } from '@druxt/core/runtime'
import { setDrupalSettings, useDruxtSettingsTiers } from '@druxt/core/settings'
import type { DruxtSiteLanguage } from '@druxt/core/runtime'
import page1Json from '../fixtures/canvas-page-1-home-include.json'
import page3Json from '../fixtures/canvas-page-3.json'
import DruxtCanvas from '../../src/runtime/components/DruxtCanvas'
import DruxtEntityCanvasPage from '../../src/runtime/components/DruxtEntityCanvasPage'
import DruxtEntityCanvasPageFull from '../../src/runtime/components/DruxtEntityCanvasPageFull'
import { druxtCanvasComponentProps } from '../../src/runtime/props'
import { canvasSite, pageWithoutAlias } from './fake-drupal'
import type { CanvasSite } from './fake-drupal'
import { mountCanvas } from './mount'

type Page = typeof page3Json.data
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const page1 = page1Json.data
const page3 = page3Json.data
const PAGE_TYPE = 'canvas_page--canvas_page'
const pageUrl = (id: string) => `/jsonapi/canvas_page/canvas_page/${id}`
// Wrappers a site might write for the Mercury components the pages use.
const DruxtCanvasSdcMercuryCta = defineComponent({
  props: {
    ...druxtCanvasComponentProps,
    headingText: { type: String, default: '' },
  },
  setup:
    (props, { slots }) =>
    () =>
      h('div', { class: 'cta' }, [
        h('h1', props.headingText),
        h('div', { class: 'actions' }, slots.actions?.()),
      ]),
})

const DruxtCanvasSdcMercuryButton = defineComponent({
  props: { ...druxtCanvasComponentProps, label: { type: String, default: '' } },
  setup: (props) => () => h('a', props.label),
})

const DruxtCanvasSdcMercuryHeading = defineComponent({
  props: {
    ...druxtCanvasComponentProps,
    headingText: { type: String, default: '' },
  },
  setup: (props) => () => h('h1', props.headingText),
})

// The two wrappers, under the names DruxtEntity resolves.
const components: Record<string, Component> = {
  DruxtCanvasSdcMercuryButton,
  DruxtCanvasSdcMercuryCta,
  DruxtCanvasSdcMercuryHeading,
  DruxtEntityCanvasPage,
  DruxtEntityCanvasPageFull,
}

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

/**
 * Mounts a component inside a host, with the props given, and waits for the
 * whole tree to render. A name is resolved as the app registers it, such as
 * `DruxtEntity`.
 *
 * @param component - The component, or its registered name.
 * @param props - Its props.
 * @param options - The wrapper components, the fake Drupal and the route.
 */
const mountIn = async (
  component: string | Component,
  props: Record<string, unknown>,
  {
    components: registered = components,
    route,
    site = canvasSite(),
  }: {
    components?: Record<string, Component>
    route?: string
    site?: CanvasSite
  } = {}
) => {
  // Mounted inside a host: mountSuspended() renames the component it mounts,
  // and a module's wrapper names are built from its name.
  const host = defineComponent({
    setup: () => () =>
      h(
        typeof component === 'string'
          ? (resolveComponent(component) as Component)
          : component,
        props
      ),
  })
  const wrapper = await mountCanvas(host, {
    global: { components: registered },
    site,
    ...(route ? { route } : {}),
  })
  await settle()
  return wrapper
}

/** What each DruxtEntity resolved: `is`, the wrapper, and `options`. */
const resolvedEntities = () => {
  const data = useNuxtApp().payload.data as Record<
    string,
    { is?: string; options?: string[] } | undefined
  >
  return Object.entries(data)
    .filter(([key, value]) => key.startsWith('druxt:DruxtEntity:') && value)
    .map(([, value]) => value!)
}

/** The titles the mounted components set in the head. */
const headTitles = () =>
  [...injectHead().entries.values()]
    .map(
      (entry) => (toValue(entry.input as never) as { title?: string })?.title
    )
    .filter(Boolean)

/** The `title` meta tag of a page's `metatag` field. */
const metatagTitle = (page: Page | typeof page1) =>
  page.attributes.metatag.find((tag) => tag.attributes.name === 'title')
    ?.attributes.content

/** Sets the site's languages for one test. */
const languages = (list: DruxtSiteLanguage[]) => {
  const state = useState<DruxtSiteLanguage[]>(DRUXT_LANGUAGES_STATE)
  const before = state.value
  state.value = list
  restore.push(() => {
    state.value = before
  })
}
const restore: (() => void)[] = []

/**
 * Sets the site's `druxt.entity.query.schema` for one test, through the
 * settings tier a site's Drupal publishes, which every DruxtEntity reads.
 */
const siteQuerySchema = (schema: boolean) => {
  const tier = useDruxtSettingsTiers().drupal
  const before = tier.value
  setDrupalSettings('default', { public: { entity: { query: { schema } } } })
  restore.push(() => {
    tier.value = before
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  while (restore.length) restore.pop()!()
})

describe('the data path', () => {
  it('DruxtEntity fetches a Canvas page with its components, in one request', async () => {
    const site = canvasSite()
    const getResource = vi.spyOn(useDruxtStore(), 'getResource')
    const seen: Page[] = []
    const Recorder = defineComponent({
      props: { entity: { type: Object as PropType<Page>, required: true } },
      setup: (props) => () => {
        seen.push(props.entity)
        return h('main')
      },
    })

    await mountIn(
      'DruxtEntity',
      { type: PAGE_TYPE, uuid: page3.id, mode: 'full' },
      { components: { DruxtEntityCanvasPageFull: Recorder }, site }
    )

    // One request for the page, with no fieldset, and no display request.
    expect(site.calls).toEqual(['GET /jsonapi', `GET ${pageUrl(page3.id)}`])
    expect(getResource).toHaveBeenCalledTimes(1)
    expect(seen.at(-1)?.id).toBe(page3.id)
    expect(seen.at(-1)?.attributes.components).toEqual(
      page3.attributes.components
    )
  })
})

describe("a Canvas page is read whole, whatever the site's query.schema", () => {
  // The fake's display lists the title, and the components with `type: null`,
  // so a request the display limited would leave the components out. The
  // wrappers set `query.schema: false`, which wins over the site's
  // `druxt.entity` settings, so the page is read whole.
  it.each([
    ['no view display', 'auto', false],
    ['no view display', 'query.schema: true', false],
    ['a view display', 'auto', true],
    ['a view display', 'query.schema: true', true],
  ])(
    'DruxtEntity reads the page with no fieldset, on a site with %s, under %s',
    async (_, mode, display) => {
      if (mode !== 'auto') siteQuerySchema(true)
      const site = canvasSite({ display })
      const getResource = vi.spyOn(useDruxtStore(), 'getResource')
      const wrapper = await mountIn(
        'DruxtEntity',
        { type: PAGE_TYPE, uuid: page3.id, mode: 'full' },
        { site }
      )
      // Over a display, DruxtEntity loads its schema before the request, which
      // can take longer than settle() waits on a busy machine.
      await vi.waitFor(() => expect(wrapper.find('h1').exists()).toBe(true), {
        timeout: 5000,
      })

      expect(site.calls).toEqual(['GET /jsonapi', `GET ${pageUrl(page3.id)}`])
      expect(getResource).toHaveBeenCalledTimes(1)
      const { data } = await getResource.mock.results[0]!.value
      expect(data.attributes).toEqual(page3.attributes)
      // The Canvas tree renders, and no link. Over a `default` display,
      // DruxtEntity names the full mode's wrappers from `default`, and the
      // listed wrapper renders the tree because it was asked for `full`.
      expect(wrapper.find('h1').text()).toBe('App-owned components')
      expect(wrapper.find('article h2').exists()).toBe(false)
    }
  )

  it.each(['default', 'teaser'])(
    'a page asked for in the %s mode renders as a link, on a site with a view display',
    async (mode) => {
      const site = canvasSite({ display: true })
      const wrapper = await mountIn(
        'DruxtEntity',
        { type: PAGE_TYPE, uuid: page3.id, mode },
        { site }
      )
      await vi.waitFor(
        () => expect(wrapper.find('article h2 a').exists()).toBe(true),
        { timeout: 5000 }
      )

      expect(resolvedEntities()[0]?.is).toBe('DruxtEntityCanvasPage')
      expect(wrapper.find('article h2 a').attributes('href')).toBe(
        '/demo-external'
      )
      expect(wrapper.findComponent(DruxtCanvas).exists()).toBe(false)
      expect(wrapper.find('h1').exists()).toBe(false)
    }
  )

  it('the listed wrapper links to the page, on a site with a view display and query.schema: true', async () => {
    siteQuerySchema(true)
    const site = canvasSite({ display: true })
    const wrapper = await mountIn(
      'DruxtEntity',
      { type: PAGE_TYPE, uuid: page3.id, mode: 'teaser' },
      { site }
    )

    expect(site.calls).toEqual(['GET /jsonapi', `GET ${pageUrl(page3.id)}`])
    expect(wrapper.find('article h2 a').attributes('href')).toBe(
      '/demo-external'
    )
  })

  it('the listed wrapper links a page with no alias to its Drupal path', async () => {
    const site = canvasSite()
    const wrapper = await mountIn(
      'DruxtEntity',
      { type: PAGE_TYPE, uuid: pageWithoutAlias.data.id, mode: 'teaser' },
      { site }
    )

    expect(site.calls).toEqual([
      'GET /jsonapi',
      `GET ${pageUrl(pageWithoutAlias.data.id)}`,
    ])
    expect(wrapper.find('article h2 a').attributes('href')).toBe('/page/4')
    expect(wrapper.find('article h2').text()).toBe('A page with no alias')
  })
})

describe('DruxtEntityCanvasPageFull', () => {
  it('DruxtEntity renders a canvas_page resource through it in the full view mode', async () => {
    await mountIn('DruxtEntity', {
      type: PAGE_TYPE,
      uuid: page3.id,
      mode: 'full',
    })

    const [resolved] = resolvedEntities()
    expect(resolved?.is).toBe('DruxtEntityCanvasPageFull')
    // More specific names stay available to a site.
    expect(resolved?.options).toEqual([
      'DruxtEntityCanvasPageCanvasPageFullView',
      'DruxtEntityCanvasPageFullView',
      'DruxtEntityCanvasPageCanvasPageFull',
      'DruxtEntityCanvasPageFull',
      'DruxtEntityCanvasPageCanvasPage',
      'DruxtEntityCanvasPage',
      'DruxtEntityFull',
    ])
  })

  it('hands the fetched resource to DruxtCanvas, so it is fetched once', async () => {
    const site = canvasSite()
    const getResource = vi.spyOn(useDruxtStore(), 'getResource')
    const wrapper = await mountIn(
      'DruxtEntity',
      { type: PAGE_TYPE, uuid: page3.id, mode: 'full' },
      { site }
    )

    expect(resolvedEntities()[0]?.is).toBe('DruxtEntityCanvasPageFull')
    expect(getResource).toHaveBeenCalledTimes(1)
    expect(
      site.calls.filter((call) => call.includes(pageUrl(page3.id)))
    ).toHaveLength(1)
    const canvas = wrapper.findComponent(DruxtCanvas)
    expect(canvas.props()).toMatchObject({
      type: PAGE_TYPE,
      uuid: page3.id,
      modelValue: { id: page3.id },
    })
    // The page's heading renders through its wrapper. The other four roots
    // have no wrapper and render nothing in production.
    expect(wrapper.find('h1').text()).toBe('App-owned components')
    expect(wrapper.find('details').exists()).toBe(false)
  })

  it.each([
    ['the front page', '/', page1],
    ['a page by its alias', '/demo-external', page3],
  ])('a DruxtRouter route reaches DruxtCanvas: %s', async (_, route, page) => {
    const site = canvasSite()
    const wrapper = await mountIn('DruxtRouter', {}, { route, site })

    expect(site.calls).toContain(`GET /router/translate-path?path=${route}`)
    expect(resolvedEntities()[0]?.is).toBe('DruxtEntityCanvasPageFull')
    const canvas = wrapper.findComponent(DruxtCanvas)
    expect(canvas.exists()).toBe(true)
    expect(canvas.props('uuid')).toBe(page.id)
    // DruxtCanvas sets the title from the page's metatag field, which is
    // not the route's label.
    expect(headTitles()).toContain(metatagTitle(page))
  })

  it('renders the front page tree with its nested slot', async () => {
    const wrapper = await mountIn('DruxtRouter', {}, { route: '/' })

    expect(wrapper.find('.cta h1').text()).toBe('Your hero content goes here')
    expect(wrapper.find('.cta .actions a').text()).toBe('Call to action')
    // Inside the element DruxtEntity renders, with its classes.
    expect(
      wrapper
        .find(
          'div.druxt-entity.druxt-entity--full.druxt-entity--canvas-page--canvas-page > .cta'
        )
        .exists()
    ).toBe(true)
  })
})

describe('DruxtEntityCanvasPage', () => {
  it.each(['default', 'teaser'])(
    'DruxtEntity renders a canvas_page resource in the %s view mode as a link',
    async (mode) => {
      const wrapper = await mountIn('DruxtEntity', {
        type: PAGE_TYPE,
        uuid: page3.id,
        mode,
      })

      expect(resolvedEntities()[0]?.is).toBe('DruxtEntityCanvasPage')
      expect(wrapper.find('article').attributes('data-canvas-page')).toBe(
        page3.id
      )
      expect(wrapper.find('article h2 a').attributes('href')).toBe(
        '/demo-external'
      )
      expect(wrapper.find('article h2').text()).toBe(
        'Canvas external components'
      )
      expect(wrapper.findComponent(DruxtCanvas).exists()).toBe(false)
    }
  )

  it('links to the Drupal path without an alias, and renders the title alone without either', async () => {
    let wrapper = await mountIn(DruxtEntityCanvasPage, {
      entity: {
        id: 'u',
        attributes: {
          title: 'Page',
          drupal_internal__id: 7,
          path: { alias: null },
        },
      },
    })
    expect(wrapper.find('a').attributes('href')).toBe('/page/7')
    expect(wrapper.find('a').text()).toBe('Page')

    wrapper = await mountIn(DruxtEntityCanvasPage, { entity: { id: 'u' } })
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.html()).toBe(
      '<article data-canvas-page="u">\n  <h2></h2>\n</article>'
    )
  })

  it('percent-encodes each segment of the alias', async () => {
    const wrapper = await mountIn(DruxtEntityCanvasPage, {
      entity: {
        id: 'u',
        attributes: { title: 'Café', path: { alias: '/menu/café au lait' } },
      },
    })
    expect(wrapper.find('a').attributes('href')).toBe(
      '/menu/caf%C3%A9%20au%20lait'
    )
  })

  describe('the language prefix', () => {
    const spanish = (alias: { alias: string; langcode: string }) => ({
      id: 'u',
      attributes: { title: 'Spanish page', langcode: 'es', path: alias },
    })

    it.each([
      [
        "the alias's language",
        { entity: spanish({ alias: '/spanish-page', langcode: 'es' }) },
        '/es/spanish-page',
      ],
      [
        "the wrapper's langcode for an alias in no language",
        {
          entity: spanish({ alias: '/spanish-page', langcode: 'und' }),
          langcode: 'fr',
        },
        '/fr/spanish-page',
      ],
      [
        "the entity's language without either",
        { entity: spanish({ alias: '/spanish-page', langcode: 'und' }) },
        '/es/spanish-page',
      ],
      [
        "the alias's language over the wrapper's",
        {
          entity: spanish({ alias: '/spanish-page', langcode: 'es' }),
          langcode: 'fr',
        },
        '/es/spanish-page',
      ],
      [
        'no prefix for the language served with none',
        {
          entity: {
            id: 'u',
            attributes: {
              title: 'Page',
              langcode: 'en',
              path: { alias: '/page', langcode: 'en' },
            },
          },
        },
        '/page',
      ],
      [
        'no prefix for a language the site does not list',
        { entity: spanish({ alias: '/spanish-page', langcode: 'de' }) },
        '/spanish-page',
      ],
      [
        "the Drupal path, with the entity's language",
        {
          entity: {
            id: 'u',
            attributes: {
              title: 'Spanish page',
              langcode: 'es',
              drupal_internal__id: 7,
            },
          },
        },
        '/es/page/7',
      ],
    ])('links with %s', async (_, props, href) => {
      languages([
        { langcode: 'en', prefix: '' },
        { langcode: 'es', prefix: 'es' },
        { langcode: 'fr', prefix: 'fr' },
      ])
      const wrapper = await mountIn(DruxtEntityCanvasPage, props)
      expect(wrapper.find('a').attributes('href')).toBe(href)
    })

    it('adds a prefixed default language once, through DruxtEntity', async () => {
      // Every language is prefixed, the default one included.
      languages([
        { langcode: 'en', prefix: 'en' },
        { langcode: 'es', prefix: 'es' },
      ])
      const wrapper = await mountIn('DruxtEntity', {
        type: PAGE_TYPE,
        uuid: page3.id,
        mode: 'teaser',
      })

      expect(wrapper.find('article h2 a').attributes('href')).toBe(
        '/en/demo-external'
      )
    })

    it('uses the prefix the site gives a language, not its langcode', async () => {
      languages([{ langcode: 'pt-br', prefix: 'br' }])
      const wrapper = await mountIn(DruxtEntityCanvasPage, {
        entity: {
          id: 'u',
          attributes: {
            title: 'Spanish page',
            path: { alias: '/spanish-page', langcode: 'pt-br' },
          },
        },
      })
      expect(wrapper.find('a').attributes('href')).toBe('/br/spanish-page')
    })
  })
})

describe('the listed wrapper asked for the full mode', () => {
  it("renders a site's own DruxtEntityCanvasPageFull, by its name", async () => {
    const SiteFull = defineComponent({
      props: { entity: { type: Object, required: true } },
      setup: (props) => () =>
        h('main', { class: 'site-full' }, (props.entity as Page).id),
    })
    const wrapper = await mountIn(
      DruxtEntityCanvasPage,
      { entity: clone(page3), mode: 'full' },
      { components: { ...components, DruxtEntityCanvasPageFull: SiteFull } }
    )

    expect(wrapper.find('.site-full').text()).toBe(page3.id)
    expect(wrapper.findComponent(DruxtCanvas).exists()).toBe(false)
  })

  it("renders the module's own when no component has the name", async () => {
    const registry = useNuxtApp().vueApp._context.components
    const registered = registry.DruxtEntityCanvasPageFull
    delete registry.DruxtEntityCanvasPageFull
    restore.push(() => {
      registry.DruxtEntityCanvasPageFull = registered!
    })
    const others = { ...components }
    delete others.DruxtEntityCanvasPageFull
    const wrapper = await mountIn(
      DruxtEntityCanvasPage,
      { entity: clone(page3), mode: 'full' },
      { components: others }
    )

    expect(wrapper.findComponent(DruxtEntityCanvasPageFull).exists()).toBe(true)
    expect(wrapper.find('h1').text()).toBe('App-owned components')
  })
})

describe('the wrappers handed a page directly', () => {
  it('the full wrapper hands DruxtCanvas the page and the langcode, and requests nothing', async () => {
    const site = canvasSite()
    const wrapper = await mountIn(
      DruxtEntityCanvasPageFull,
      { entity: clone(page3), langcode: 'en' },
      { site }
    )

    expect(site.calls).toEqual([])
    expect(wrapper.findComponent(DruxtCanvas).props()).toMatchObject({
      langcode: 'en',
      type: PAGE_TYPE,
      uuid: page3.id,
    })
    expect(wrapper.find('h1').text()).toBe('App-owned components')
  })
})
