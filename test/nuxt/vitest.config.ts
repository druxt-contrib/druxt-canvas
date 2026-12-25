import { fileURLToPath } from 'node:url'
import { defineVitestProject } from '@nuxt/test-utils/config'

// The component tests: a Nuxt app with Druxt 2 and this module, against the
// fake Drupal in test/nuxt/fake-drupal.ts. A project of vitest.config.ts,
// whose coverage settings apply.
export default defineVitestProject({
  test: {
    name: 'nuxt',
    include: ['**/*.test.ts'],
    environment: 'nuxt',
    environmentOptions: {
      nuxt: { rootDir: fileURLToPath(new URL('./app', import.meta.url)) },
    },
    setupFiles: ['./setup.ts'],
    // The environment builds a whole Nuxt app.
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
})
