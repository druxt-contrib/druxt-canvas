module.exports = {
  // root: true stops ESLint walking up past this repository. Without it, a
  // checkout inside another workspace inherits that workspace's rules, which is
  // exactly how a submodule ends up linted by its parent's configuration.
  root: true,
  env: { browser: true, es2022: true, node: true },
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
  extends: [
    'eslint:recommended',
    'plugin:vue/vue3-recommended',
    // Last, so formatting rules that would fight Prettier are turned off.
    'prettier',
  ],
  overrides: [
    {
      files: ['*.ts'],
      parser: '@typescript-eslint/parser',
      // TypeScript checks names, and a type-only name reads as undefined here.
      // The name of a parameter in a function type is documentation, not a
      // variable, so unused arguments are not reported; unused variables are.
      rules: {
        'no-undef': 'off',
        'no-unused-vars': ['error', { args: 'none' }],
      },
    },
    {
      files: ['*.cjs'],
      parserOptions: { sourceType: 'script' },
    },
    {
      // A fixture's nuxt.config uses Nuxt's auto-imported defineNuxtConfig.
      files: ['test/unit/fixtures/**'],
      globals: { defineNuxtConfig: 'readonly' },
    },
    {
      // A test defines the small wrapper components it mounts beside the
      // assertions that read them, so one test file holds several components
      // by design. The module's own sources keep one component to a file.
      files: ['test/**'],
      rules: { 'vue/one-component-per-file': 'off' },
    },
  ],
}
