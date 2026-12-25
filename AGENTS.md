# Agent instructions

DruxtCanvas renders Drupal Canvas pages in a Druxt site. The repository
follows the Druxt repository standard, so its tooling and rules are the same
as every other Druxt module's.

## Rules

- **This repository is public.** Nothing that resolves only on a private
  network may reach a tracked file: no internal URLs, hostnames, repository
  names or issue links, in any file including comments and patch descriptions.
  `npm run lint:private` enforces the URL-shaped half of this and runs in the
  pipeline. It cannot catch an internal name written as prose, so that part is
  on you.
- **Conventional Commits**, and the same for pull request and merge request
  titles. These repositories squash-merge, so the title becomes the commit
  subject, and a prose title breaks the next push to the target branch.
- **The default branch is `0.x`.** There is no `main` or `develop`. A release
  line is a `*.x` branch, and the pipelines run on pushes to those.
- **Releases go through Changesets.** A change that a user of the package
  would notice carries a changeset (`npm run changeset`). Do not write
  `CHANGELOG.md` by hand: the release writes it from `.changeset/`.
- **The coverage floor in `vitest.config.ts` goes up, never down.** If a
  change drops coverage, the change needs a test. `npm run test:coverage`
  checks it.
- **No AI tool is credited.** No co-author trailer naming an assistant, no
  generated-with footer, no session link, in commits, merge request
  descriptions or tracked files. The work is the author's. The commit-msg hook
  rejects it locally, and `npm run lint:attribution` and the pipeline check
  the rest.
- **Prose is linted with Vale.** The ai-tells style is the minimum, and it
  covers the markdown a change touches, its commit messages and the merge
  request description. `npm run lint:prose:install` once, then
  `npm run lint:prose`.
- **Never regenerate visual baselines locally.** Use the manual `visual:update`
  job. Chromium renders differently on ARM and a locally generated baseline is
  a permanent false diff for everyone else.

## Druxt docs

Read the Druxt docs rather than relying on memory. The MCP server at
`https://druxtjs.org/mcp` is configured here for Claude Code, VS Code, Cursor
and OpenCode. Where a tool has no MCP support, use
`https://druxtjs.org/llms.txt`.

## Layout

| Path               | Purpose                                                                  |
| ------------------ | ------------------------------------------------------------------------ |
| `src/`             | The module. `module.ts` is the Nuxt module, `runtime/` what a site loads |
| `test/`            | Unit tests. `test/e2e/` is Playwright, and is not run by `npm test`      |
| `example/`         | A Nuxt application rendering saved Canvas pages, and a Drupal 11 backend |
| `docs/`            | User documentation beyond the README, such as Drupal setup and theming   |
| `.changeset/`      | Pending release notes, written with `npm run changeset`                  |
| `scripts/`         | Repository tooling, excluded from the package                            |
| `.githooks/`       | Committed hooks, enabled by `npm install`                                |
| `.gitlab/scripts/` | Content checks and merge-request automation, shared by Druxt modules     |

## Commands

```bash
node scripts/build-druxt.mjs  # the Druxt 2 packages, before npm install
npm install          # dependencies, and enables the git hooks
npm run build        # nuxt-module-build
npm test             # builds, then vitest
npm run test:coverage  # the same, with the coverage floor enforced
npm run typecheck    # TypeScript over the sources and the tests
npm run lint         # every linter except prose
npm run lint:prose   # Vale, after `npm run lint:prose:install`
npm run example:setup  # Drupal 11 backend on SQLite, then the example's dependencies
npm run example:dev    # the example on http://localhost:3000
npm run test:e2e       # Playwright against the generated example, backend up
```

## Toolchain

Pinned in `.mise.toml` and `.nvmrc`. Node 24, for Nuxt 4. Bumping it is a
deliberate, coordinated change, not a routine dependency update, so Renovate
is configured not to offer it.

The Druxt 2 packages are not on npm yet. `scripts/druxt-source.json` pins a
commit of `druxt/druxt.js` and the packages the module needs, and
`node scripts/build-druxt.mjs` builds them from that commit with git and
corepack. It writes them to `vendor/druxt/`, which the `overrides` in
`package.json` point at, and skips the build when they are already there.
