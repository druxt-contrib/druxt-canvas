import page1 from '../fixtures/canvas-page-1-home-include.json'
import page2 from '../fixtures/canvas-page-2.json'
import page3 from '../fixtures/canvas-page-3.json'
import collection from '../fixtures/canvas-pages-collection.json'
import routerExternal from '../fixtures/router-demo-external.json'
import routerFront from '../fixtures/router-front.json'
import noViewDisplays from '../fixtures/view-display-canvas-page.json'

/** The site the fixtures were saved from, and the test app's `druxt.baseUrl`. */
export const BASE_URL = 'http://127.0.0.1:8890'

/** The options of `canvasSite()`. */
export interface CanvasSiteOptions {
  /**
   * The router fixture that answers every `/router/translate-path` lookup,
   * whatever its path. Without it, each answers its own path only.
   */
  routed?: 'front' | 'external'
  /**
   * Whether Drupal has a view display for Canvas pages: `canvasPageDisplay`.
   * The site the fixtures were saved from has none, the default.
   */
  display?: boolean
}

/** A fake Drupal, and the requests it received. */
export interface CanvasSite {
  fetch: typeof fetch
  /** Each request as `METHOD path?query`, under the base URL and decoded. */
  calls: string[]
  /** Whether Drupal has a view display for Canvas pages. */
  display: boolean
}

const PAGE_TYPE = 'canvas_page--canvas_page'
const PAGES = `/jsonapi/${PAGE_TYPE.replace('--', '/')}`
const DISPLAY_TYPE = 'entity_view_display--entity_view_display'

/**
 * A view display for Canvas pages. It shows the title through a formatter, and
 * the components with none, so the schema build gives that field `type: null`.
 *
 * Drupal stores no field on this display, as the `components` field is not
 * display-configurable. The fake lists two so that a request the display
 * limited has a fieldset: a display with no field limits nothing. The tests can
 * then show that the wrappers' `query.schema: false` wins.
 */
export const canvasPageDisplay = {
  data: [
    {
      type: DISPLAY_TYPE,
      id: 'canvas-page-canvas-page-default',
      attributes: {
        targetEntityType: 'canvas_page',
        bundle: 'canvas_page',
        mode: 'default',
        status: true,
        drupal_internal__id: 'canvas_page.canvas_page.default',
        content: {
          title: {
            type: 'string',
            label: 'hidden',
            weight: 0,
            region: 'content',
            settings: { link_to_entity: false },
            third_party_settings: {},
          },
          components: {
            label: 'hidden',
            weight: 1,
            region: 'content',
            settings: {},
            third_party_settings: {},
          },
        },
      },
    },
  ],
}

type Resource = {
  attributes: Record<string, unknown>
  relationships?: Record<string, unknown>
}

/** The fields of a resource a fieldset names, as Drupal leaves the rest out. */
const sparse = <T extends { data: Resource }>(page: T, fieldset: string): T => {
  const names = fieldset.split(',')
  const pick = (fields: Record<string, unknown> = {}) =>
    Object.fromEntries(
      Object.entries(fields).filter(([name]) => names.includes(name))
    )
  const { relationships, ...data } = page.data
  const related = pick(relationships)
  return {
    ...page,
    data: {
      ...data,
      attributes: pick(data.attributes),
      ...(Object.keys(related).length ? { relationships: related } : {}),
    },
  }
}

/**
 * Page 2 as a page with no URL alias, under an id and a Drupal id of its own,
 * for a link that falls back to `/page/<id>`.
 */
export const pageWithoutAlias = {
  ...page2,
  data: {
    ...page2.data,
    id: '7d7c2f0e-2b1e-4c55-9d43-0e5b1f3a8c21',
    attributes: {
      ...page2.data.attributes,
      drupal_internal__id: 4,
      title: 'A page with no alias',
      path: { alias: null, pid: null, langcode: 'en' },
    },
  },
}

// Each page is answered with and without its language's prefix, with only the
// fields a fieldset for its type names.
const pages = [page1, page2, page3, pageWithoutAlias].map((page) => ({
  id: page.data.id,
  langcode: page.data.attributes.langcode,
  answer: (query: URLSearchParams) => {
    const fieldset = query.get(`fields[${PAGE_TYPE}]`)
    return fieldset === null ? page : sparse(page, fieldset)
  },
}))
const routers = { front: routerFront, external: routerExternal }

/** Drupal's JSON:API index under a prefix: the Canvas pages and the view displays. */
const index = (prefix: string) => ({
  data: [],
  links: {
    self: { href: `${BASE_URL}${prefix}/jsonapi` },
    [PAGE_TYPE]: { href: `${BASE_URL}${prefix}${PAGES}` },
    [DISPLAY_TYPE]: {
      href: `${BASE_URL}${prefix}/jsonapi/${DISPLAY_TYPE.replace('--', '/')}`,
    },
  },
})

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/vnd.api+json' },
  })

const notFound = (url: string): Response =>
  json(
    {
      errors: [
        { status: '404', title: 'Not Found', detail: `No route for ${url}.` },
      ],
    },
    404
  )

/** The document for a GET, or `undefined` when the site has none. */
const answer = (
  path: string,
  query: URLSearchParams,
  { routed, display }: CanvasSiteOptions
): unknown => {
  if (path === '/router/translate-path') {
    if (routed) return routers[routed]
    const lookup = query.get('path')
    if (lookup === '/') return routerFront
    if (lookup === '/demo-external') return routerExternal
    return undefined
  }
  const prefix = path.match(/^\/[^/]+(?=\/jsonapi(?:\/|$))/)?.[0] ?? ''
  const rest = path.slice(prefix.length)
  if (rest === '/jsonapi') return index(prefix)
  if (rest === PAGES) return collection
  if (
    rest === `/jsonapi/${DISPLAY_TYPE.replace('--', '/')}` &&
    query.get('filter[targetEntityType]') === 'canvas_page'
  )
    return display ? canvasPageDisplay : noViewDisplays
  const page = pages.find(({ id }) => rest === `${PAGES}/${id}`)
  if (page && (prefix === '' || prefix === `/${page.langcode}`))
    return page.answer(query)
  return undefined
}

/**
 * A fake Drupal that answers from the saved fixtures: the JSON:API index, each
 * Canvas page by its id with or without its language prefix, the collection,
 * the view displays and Decoupled Router's `translate-path`. Anything else is
 * a JSON:API 404.
 *
 * A page asked for with a fieldset for its type has only the fields it names.
 *
 * @param options - Which router fixture answers every lookup, and whether
 * Drupal has a view display for Canvas pages.
 */
export const canvasSite = (options: CanvasSiteOptions = {}): CanvasSite => {
  const calls: string[] = []
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const href =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url
    const method = (
      init?.method || (input instanceof Request ? input.method : 'GET')
    ).toUpperCase()
    const url = new URL(href, BASE_URL)
    calls.push(
      `${method} ${decodeURIComponent(
        url.origin === BASE_URL ? url.pathname + url.search : url.href
      )}`
    )
    const body =
      method === 'GET' && url.origin === BASE_URL
        ? answer(url.pathname, url.searchParams, options)
        : undefined
    return body === undefined ? notFound(href) : json(body)
  }
  return { fetch, calls, display: !!options.display }
}
