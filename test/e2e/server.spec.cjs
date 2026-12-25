const { readFileSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { test, expect } = require('@playwright/test')

/**
 * End-to-end checks against the example's server build, `nuxt build` served
 * by its own Node server, with the example backend up.
 *
 * The generated site answers from files written at build time. These read
 * what a server answers on each request: the Canvas page server-rendered in
 * the first response, a hydration that asks Drupal for nothing, and a client
 * navigation that asks Drupal for the page once.
 *
 * The `server` project in playwright.config.cjs runs this file when
 * PLAYWRIGHT_SERVER_URL is the server build's address. Drupal's address is
 * read as the example reads it.
 */

const uuid = '1e3d2230-6e22-4f9a-83a3-174ec6d69087'
const root = join(__dirname, '../..')

// Drupal's origin, read as the example's nuxt.config.ts reads it:
// DRUXT_BASE_URL, else the BASE_URL that the backend's start script writes to
// example/.env. The file is read only when the variable is unset.
const drupalOrigin = () => {
  const fromEnv = process.env.DRUXT_BASE_URL
  if (fromEnv) return new URL(fromEnv).origin
  const fromFile = /^\s*BASE_URL\s*=\s*['"]?(.*?)['"]?\s*$/m.exec(
    readFileSync(join(root, 'example/.env'), 'utf8')
  )?.[1]
  return new URL(fromFile).origin
}

// The browser's requests to Drupal's origin, whatever their path, from the
// moment this is called, as `<method> <path and query>`.
const recordDrupalRequests = (page) => {
  const origin = drupalOrigin()
  const requests = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.origin === origin) {
      requests.push(
        `${request.method()} ${decodeURIComponent(url.pathname + url.search)}`
      )
    }
  })
  return requests
}

// The console messages that tell of a hydration mismatch.
const recordHydrationWarnings = (page) => {
  const warnings = []
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) warnings.push(message.text())
  })
  return warnings
}

test.describe('the server build', () => {
  test('answers a routed Canvas page with its title and tree in the first response', async ({
    request,
  }) => {
    const response = await request.get('/canvas-demo')
    expect(response.status()).toBe(200)
    const html = await response.text()

    expect(html).toContain('<title>Canvas on the backend</title>')
    expect(html).toMatch(
      /<div class="druxt-card"><h3>From the backend<\/h3>.*<div class="druxt-card"><h3>A nested card<\/h3>/s
    )
    // The menu block, empty: the example does not install @druxt/menu.
    expect(html).toContain(
      '<div data-canvas-uuid="9e8d7c6b-5a49-4c38-8b27-1a0f9e8d7c32"></div>'
    )
    // No development message, such as the one for the missing menu module.
    expect(html).not.toContain('druxt-debug')
    expect(html).not.toContain('@druxt/menu')
  })

  test('hydrates a routed Canvas page with no request to Drupal and no hydration warning', async ({
    page,
  }) => {
    const requests = recordDrupalRequests(page)
    const warnings = recordHydrationWarnings(page)

    await page.goto('/canvas-demo', { waitUntil: 'networkidle' })

    await expect(page.locator('.druxt-card > h3')).toHaveText([
      'From the backend',
      'A nested card',
    ])
    test.info().annotations.push({
      type: 'drupal-requests',
      description: requests.join('\n') || '(none)',
    })
    expect(requests).toEqual([])
    expect(warnings).toEqual([])
  })

  test('asks Drupal for the page once, whole, on a click from another page', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' })
    const requests = recordDrupalRequests(page)

    await page.locator('header a[href="/canvas-demo"]').click()

    await expect(page).toHaveURL(/\/canvas-demo$/)
    await expect(page.locator('.druxt-card > h3')).toHaveText([
      'From the backend',
      'A nested card',
    ])
    await expect(page).toHaveTitle('Canvas on the backend')
    // One request for the page resource. The module's wrapper reads it whole,
    // so the request lists no fields. Beside it, the router looks the path up,
    // and Druxt reads the JSON:API index the first time the browser needs it.
    test.info().annotations.push({
      type: 'drupal-requests',
      description: requests.join('\n'),
    })
    const pageRequest = `GET /jsonapi/canvas_page/canvas_page/${uuid}`
    expect(requests.filter((line) => line.startsWith(pageRequest))).toEqual([
      pageRequest,
    ])
    expect(
      requests.filter(
        (line) =>
          line !== pageRequest &&
          line !== 'GET /jsonapi' &&
          line !== 'GET /router/translate-path?path=/canvas-demo'
      )
    ).toEqual([])
  })

  test('loads the module by its package name, from its built dist', () => {
    // The server bundle's source map names each file it was built from,
    // relative to the map. Every module file is the copy npm installed.
    const map = join(root, 'example/nuxt/.output/server/chunks/virtual')
    const sources = JSON.parse(
      readFileSync(join(map, 'entry.mjs.map'), 'utf8')
    ).sources.map((source) => resolve(map, source))
    const dist = join(
      root,
      'example/nuxt/node_modules/@druxt-contrib/canvas/dist/runtime'
    )

    expect(sources).toContain(join(dist, 'components/DruxtCanvas.js'))
    expect(sources).toContain(
      join(dist, 'components/DruxtEntityCanvasPageFull.js')
    )
    // Nothing from the repository's own src, dist or node_modules.
    expect(
      sources.filter(
        (source) => !source.startsWith(join(root, 'example/nuxt/'))
      )
    ).toEqual([])
  })
})
