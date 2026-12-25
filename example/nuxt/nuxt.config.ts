import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// The Drupal backend this example talks to.
//
// DRUXT_BASE_URL first, so CI can point the example at whatever backend it
// has without editing a tracked file. Then the BASE_URL that
// example/drupal/.devtools/start writes to example/.env, so the Docker-free
// backend is found without copying a URL between terminals. The DDEV host is
// the last resort, and is one of the development domains the private-host
// lint allows.
function readDotenvBaseUrl() {
  try {
    const file = fileURLToPath(new URL('../.env', import.meta.url))
    const match = readFileSync(file, 'utf8').match(
      /^\s*BASE_URL\s*=\s*(.*?)\s*$/m
    )
    return match ? match[1].replace(/^(['"])(.*)\1$/, '$2') : undefined
  } catch {
    return undefined
  }
}

const baseUrl =
  process.env.DRUXT_BASE_URL ||
  readDotenvBaseUrl() ||
  'http://druxt-canvas.ddev.site'

export default defineNuxtConfig({
  compatibilityDate: '2026-10-01',

  // The module installs @druxt/core, @druxt/entity and @druxt/router itself.
  // The router's wildcard route renders a Canvas page by its path, so
  // /canvas-demo is a page on the backend, with no page here.
  modules: ['@druxt-contrib/canvas'],

  druxt: { baseUrl },

  // `nuxt generate` writes the example's pages and the backend's Canvas
  // page. It follows no links: a Canvas page links to paths on the Drupal
  // site, which this example does not serve.
  nitro: { prerender: { crawlLinks: false } },
  hooks: {
    // Called by `nuxt generate` alone, so `nuxt build` renders each page on
    // request. Druxt adds the front page and the backend's nodes itself.
    'druxt:prerender'(routes) {
      for (const route of ['/external', '/backend', '/canvas-demo']) {
        routes.add(route)
      }
    },
  },
})
