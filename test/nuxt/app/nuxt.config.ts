import { fileURLToPath } from 'node:url'
import { BASE_URL, canvasPageDisplay, canvasSite } from '../fake-drupal'

// The schema module reads Drupal's displays when the app is built, before any
// test runs, and fails on a site with none. The build is given one article
// display and the Canvas page display of `canvasSite({ display: true })`, and
// the rest from the fake Drupal. A test mounted against a site with no display
// does not see the Canvas page's schema: test/nuxt/mount.ts hides it.
// test/nuxt/setup.ts gives the tests a fake Drupal of their own.
const article = {
  data: [
    {
      type: 'entity_view_display--entity_view_display',
      id: 'node-article-default',
      attributes: {
        targetEntityType: 'node',
        bundle: 'article',
        mode: 'default',
        status: true,
        drupal_internal__id: 'node.article.default',
        content: {},
      },
    },
  ],
}
const displays = '/jsonapi/entity_view_display/entity_view_display'
const link = (type: string) => ({
  href: `${BASE_URL}/jsonapi/${type.replace('--', '/')}`,
})
const build: Record<string, object> = {
  '/jsonapi': {
    data: [],
    links: Object.fromEntries(
      [
        'canvas_page--canvas_page',
        'entity_view_display--entity_view_display',
        'field_config--field_config',
        'node--article',
      ].map((type) => [type, link(type)])
    ),
  },
  [`${displays}?sort=drupal_internal__id`]: {
    data: [...article.data, ...canvasPageDisplay.data],
  },
  [`${displays}?filter[drupal_internal__id]=node.article.default`]: article,
  [`${displays}?filter[drupal_internal__id]=canvas_page.canvas_page.default`]:
    canvasPageDisplay,
  '/jsonapi/field_config/field_config?filter[entity_type]=node&filter[bundle]=article':
    { data: [] },
  '/jsonapi/field_config/field_config?filter[entity_type]=canvas_page&filter[bundle]=canvas_page':
    { data: [] },
}
const site = canvasSite()
globalThis.fetch = async (input, init) => {
  const url = new URL(String(input))
  const body = build[decodeURIComponent(url.pathname + url.search)]
  return body ? Response.json(body) : site.fetch(input, init)
}

// The component tests' app: this module from its source, so the components a
// test mounts count toward coverage, with the Druxt modules it installs.
export default defineNuxtConfig({
  compatibilityDate: '2026-10-01',
  // No app manifest: the test environment never builds one.
  experimental: { appManifest: false },
  modules: [fileURLToPath(new URL('../../../src/module', import.meta.url))],
  druxt: {
    // The site the fixtures were saved from.
    baseUrl: BASE_URL,
    // No wildcard pages: their route middleware would resolve every test's
    // navigation against the fake Drupal.
    router: { wildcard: false },
  },
})
