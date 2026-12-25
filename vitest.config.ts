import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['test/**/*.test.{js,ts}'],
          exclude: [
            ...configDefaults.exclude,
            // Playwright's, run by `npm run test:e2e`.
            'test/e2e/**',
            // The component tests: the `nuxt` project, below.
            'test/nuxt/**',
          ],
        },
      },
      // The component tests, in a Nuxt app: their own file, as knip loads
      // this one and cannot load @nuxt/test-utils.
      'test/nuxt/vitest.config.ts',
    ],
    // `npm run test:coverage`: the module and its runtime, what the package
    // ships.
    coverage: {
      provider: 'v8',
      include: ['src/module.ts', 'src/runtime/**'],
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      // A floor, not a target: the measured coverage of the sources, never
      // lowered to make a change pass.
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
    // A module test loads a whole Nuxt app.
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
})
