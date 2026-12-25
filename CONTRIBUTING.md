# Contributing

Thanks for helping. DruxtCanvas follows the Druxt repository standard, so the
checks here are the same ones every Druxt module runs.

## Getting set up

```bash
node scripts/build-druxt.mjs
npm install
```

Druxt 2 is not on npm yet, so the first line builds the Druxt packages the
module needs from a pinned commit of `druxt/druxt.js`, with git and corepack.
The second installs dependencies and enables the git hooks. If you skipped install
scripts, run `npm run hooks:install` by hand, or the hooks stay on disk doing
nothing.

The pin in `scripts/druxt-source.json` is the head of a feature branch of
`druxt/druxt.js`. When that branch merges, move the pin to the merged commit on
the release line. After any change of the pin, do this in each directory whose
`package.json` points at `vendor/druxt/`: delete `node_modules/@druxt`, run
`npm install`, and commit the lock file. `npm ci` reads the new tarballs, but it
installs the dependency tree the lock file records.

The toolchain is pinned in `.mise.toml`. With [mise](https://mise.jdx.dev)
installed, `mise install` gives you the same Node the pipeline uses.

## Branches

Each major version has a release branch named `<major>.x`, and `0.x` is the
current one. Branch from it and open your pull request against it. A fix for an
older minor branches from a `<major>.<minor>.x` branch, cut from the release tag
when one is needed.

## Before you push

```bash
npm run lint     # every check below except prose, which needs Vale installed
npm run test:coverage  # build, vitest, with the coverage floor enforced
npm run typecheck  # TypeScript over the sources and the tests
```

The pre-commit hook runs the lint and the tests, so those are usually already
done. The type check is not in the hook. Run it yourself before you push, and
the pipeline runs it as well. The end-to-end and visual suites are not in the
hook either, because they need the example application built and served.

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org). The commit-msg
hook checks them, and the pipeline checks the whole merge-request range.

This matters more than it looks: these repositories squash-merge, so the pull
request or merge request **title** becomes the commit subject. A prose title
passes the commit check and then breaks the next push to the target branch for
everyone. Title your pull request the same way you would title a commit.

## Changesets

A change that a user of the package would notice needs a changeset. Run
`npm run changeset`, pick the bump, and write one or two plain sentences about
the change. Commit the file it writes in `.changeset/` with your change. The
release turns the changesets into `CHANGELOG.md`, so do not edit that file by
hand.

## Coverage

`vitest.config.ts` carries a coverage floor measured from the current tests. It
is a floor. Raise it when coverage improves. Do not
lower it to make a change pass: if a change drops coverage, the change needs a
test.

## Visual baselines

Visual regression baselines are committed. Regenerate them with the manual
`visual:update` pipeline job, never locally.

Chromium renders differently on ARM, so a baseline generated on an Apple
silicon machine is a permanent false diff for everyone else. The manual job
runs on the reference architecture and hands back the PNGs to commit.

## What not to put in a file

This repository is public. Nothing that only resolves on a private network may
reach a tracked file, whether as a URL, in a comment or in a patch description.
`npm run lint:private` checks this and runs in the pipeline. When you need to
cite something internal, describe it without the URL or point at a public
equivalent.

## Badges

The badge row sits straight after the title in `README.md`, in this order: npm,
npm dev, CI, codecov, Snyk, Discord. Keep both npm badges before the first
release: shields.io draws a badge for a package npm does not have yet and
badgen does not, so a badgen badge shows as a broken image until the first
publish. The URLs are absolute, so the row renders on npm too.
