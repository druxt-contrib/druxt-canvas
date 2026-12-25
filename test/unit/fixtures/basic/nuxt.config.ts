// A site with this module alone, loaded by test/unit/module.test.ts. The test
// adds the module from its source, so that its setup counts toward coverage.
export default defineNuxtConfig({
  compatibilityDate: '2026-10-01',
  druxt: {
    baseUrl: 'https://drupal.test',
  },
})
