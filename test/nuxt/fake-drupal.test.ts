import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from '#imports'
import { useDruxtStore } from '@druxt/core/store'
import { useDruxtRouterStore } from '@druxt/router/runtime'
import page2 from '../fixtures/canvas-page-2.json'
import page3 from '../fixtures/canvas-page-3.json'
import page3Sparse from '../fixtures/canvas-page-3-sparse.json'
import { canvasSite } from './fake-drupal'
import type { CanvasSiteOptions } from './fake-drupal'
import { mountCanvas } from './mount'

const PAGE_TYPE = 'canvas_page--canvas_page'

// The store keeps a resource without Drupal's links, so no backend URL reaches
// the payload.
const withoutLinks = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value, (key, field) => (key === 'links' ? undefined : field))
  )

/** A component that renders a page's title from the Druxt store. */
const PageTitle = defineComponent({
  props: { id: { type: String, required: true } },
  async setup(props) {
    const { data } = await useDruxtStore().getResource({
      type: PAGE_TYPE,
      id: props.id,
      prefix: 'en',
    })
    return () => h('h1', String(data!.attributes?.title))
  },
})

describe('the fake Drupal', () => {
  it('answers a Canvas page through the Druxt store, with one resource request', async () => {
    useDruxtStore().clearCache()
    const site = canvasSite()
    vi.stubGlobal('fetch', site.fetch)

    const resource = await useDruxtStore().getResource({
      type: PAGE_TYPE,
      id: page2.data.id,
      prefix: 'en',
    })

    expect(resource.data).toEqual(withoutLinks(page2.data))
    expect(site.calls).toEqual([
      'GET /en/jsonapi',
      `GET /en/jsonapi/canvas_page/canvas_page/${page2.data.id}`,
    ])
  })

  it('answers a page with only the fields a fieldset names, as Drupal does', async () => {
    const site = canvasSite()
    const fieldset = 'title,components,metatag,path'
    const response = await site.fetch(
      `/jsonapi/canvas_page/canvas_page/${page3.data.id}?fields[${PAGE_TYPE}]=${fieldset}`
    )

    // The resource Drupal gave for the same request.
    const { data } = (await response.json()) as { data: unknown }
    expect(data).toEqual(page3Sparse.data)
  })

  it.each<[string, CanvasSiteOptions, string[]]>([
    ["no view display, as the fixtures' site", {}, []],
    ['a view display', { display: true }, ['canvas_page.canvas_page.default']],
  ])(
    'lists the Canvas page displays of a site with %s',
    async (_, options, ids) => {
      const site = canvasSite(options)
      const response = await site.fetch(
        '/jsonapi/entity_view_display/entity_view_display?filter[targetEntityType]=canvas_page'
      )

      const { data } = (await response.json()) as {
        data: { attributes: { drupal_internal__id: string } }[]
      }
      expect(
        data.map(({ attributes }) => attributes.drupal_internal__id)
      ).toEqual(ids)
      expect(site.display).toBe(!!options.display)
    }
  )

  it('answers every router lookup with the routed page', async () => {
    useDruxtStore().clearCache()
    const site = canvasSite({ routed: 'external' })
    vi.stubGlobal('fetch', site.fetch)

    const route = await useDruxtRouterStore().getRoute('/anywhere')

    expect(route.props).toMatchObject({ uuid: page3.data.id })
    expect(site.calls).toContain('GET /router/translate-path?path=/anywhere')
  })
})

describe('mountCanvas', () => {
  it('mounts against a fresh store and the given site', async () => {
    const site = canvasSite()
    await mountCanvas(PageTitle, { props: { id: page2.data.id }, site })
    const wrapper = await mountCanvas(PageTitle, {
      props: { id: page2.data.id },
      site,
    })

    expect(wrapper.text()).toBe(page2.data.attributes.title)
    // Both mounts requested the page: the second found the store empty.
    expect(
      site.calls.filter((call) => call.includes(page2.data.id))
    ).toHaveLength(2)
  })
})
