/**
 * Builds the Druxt 2 packages this module needs, from their source.
 *
 *   node scripts/build-druxt.mjs
 *
 * Druxt 2 is not released on npm yet, so the module builds and tests against
 * one commit of `druxt/druxt.js`. `scripts/druxt-source.json` pins the
 * repository, the commit and the packages. This script fetches that one
 * commit, installs and builds it with the repository's own Yarn through
 * corepack, and packs each listed package to `vendor/druxt/druxt-<name>.tgz`.
 * Each `package.json` that installs Druxt 2 has `overrides` that point every
 * `@druxt/*` at those files, so run this before `npm install`.
 *
 * It works in a temporary directory, removed afterwards. Set `DRUXT_BUILD_DIR`
 * to work in a directory kept for this instead, so a later run can reuse its
 * checkout and Yarn's cache. The directory must be empty, or one this script
 * made: it refuses any other, as it checks out the Druxt source over it.
 *
 * Nothing is built when `vendor/druxt/` already has every listed package from
 * the pinned commit: the commit is written to `vendor/druxt/source.json` beside
 * the tarballs.
 *
 * The pinned commit is the head of a feature branch of `druxt/druxt.js`. When
 * that branch merges, move the pin to the merged commit on the release line.
 *
 * The lock files list the tarballs without an `integrity` hash. A build on
 * another machine does not give the same bytes, and npm reads a tarball with
 * no hash from the file itself rather than from its cache. `npm ci` reads the
 * new tarballs after a change of the pin, but it installs the dependency tree
 * the lock files record, which may no longer match them. After any change of
 * the pin, do this in each directory whose `package.json` points at
 * `vendor/druxt/`: delete `node_modules/@druxt`, run `npm install`, and commit
 * the lock file. `npm install` keeps a package that is already in
 * `node_modules`, which is why the delete comes first.
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** The pin, from the repository root. */
export const PIN = 'scripts/druxt-source.json'

/** Where the tarballs go, from the repository root. */
export const OUT = 'vendor/druxt'

/** The record of what is in OUT, beside the tarballs. */
export const STAMP = 'source.json'

/** Written into the `.git` of each checkout this script makes. */
export const MARK = 'druxt-build'

/** A build failure, with the message to print. */
export class BuildError extends Error {}

/** Reads and checks the pin. */
export function readPin(file) {
  let pin
  try {
    pin = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    throw new BuildError(`cannot read the pin ${file}: ${error.message}`)
  }
  const { repository, commit, packages } = pin ?? {}
  if (typeof repository !== 'string' || !repository) {
    throw new BuildError(`${file} has no repository.`)
  }
  // git would read a value that starts with `-` as an option.
  if (!repository.startsWith('https://')) {
    throw new BuildError(
      `${file} needs a repository URL that starts with https://.`
    )
  }
  if (typeof commit !== 'string' || !/^[0-9a-f]{40}$/.test(commit)) {
    throw new BuildError(`${file} needs the full 40-character commit id.`)
  }
  if (
    !Array.isArray(packages) ||
    !packages.length ||
    !packages.every((name) => /^[a-z][a-z-]*$/.test(name))
  ) {
    throw new BuildError(`${file} needs a list of package names.`)
  }
  return { repository, commit, packages }
}

/** The tarball's file name for a package. */
export const tarball = (name) => `druxt-${name}.tgz`

/** Whether `out` has every package of the pin, built from its commit. */
export function isBuilt(out, pin) {
  let stamp
  try {
    stamp = JSON.parse(fs.readFileSync(path.join(out, STAMP), 'utf8'))
  } catch {
    return false
  }
  return (
    stamp?.commit === pin.commit &&
    pin.packages.every(
      (name) =>
        stamp.packages?.includes(name) &&
        fs.existsSync(path.join(out, tarball(name)))
    )
  )
}

/**
 * Whether `work` is a directory the build may use: empty or missing, or a
 * checkout this script made. Throws for any other.
 */
export function checkWorkDir(work) {
  if (fs.existsSync(path.join(work, '.git', MARK))) return true
  const entries = fs.existsSync(work) ? fs.readdirSync(work) : []
  if (!entries.length) return false
  throw new BuildError(
    `${work} has files this script did not put there, and the build checks out the Druxt source over it. Set DRUXT_BUILD_DIR to an empty directory, or to a directory kept for this.`
  )
}

/** What to say when a command cannot start or fails. */
export function failure(command, result) {
  if (result.error?.code === 'ENOENT') {
    return command === 'corepack'
      ? 'corepack is not available. It comes with Node 22 and 24; install Node from nodejs.org, or corepack with `npm install -g corepack`.'
      : `${command} is not installed, and is needed to fetch the Druxt source.`
  }
  if (result.error) return `${command} could not start: ${result.error.message}`
  return null
}

/** The message for a fetch that failed. */
export const fetchFailure = (pin, stderr) =>
  `could not fetch ${pin.commit} from ${pin.repository}. Check the network connection, and that the commit is still on a branch there.${stderr ? `\n${stderr.trim()}` : ''}`

function run(command, args, cwd, { quiet = false } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    // corepack would otherwise ask before it downloads the pinned Yarn.
    env: { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' },
  })
  const message = failure(command, result)
  if (message) throw new BuildError(message)
  return result
}

function step(label, command, args, cwd, hint = '') {
  console.log(`build-druxt: ${label}`)
  const result = run(command, args, cwd)
  if (result.status !== 0) {
    throw new BuildError(`${label} failed, exit code ${result.status}.${hint}`)
  }
}

/** Fetches, builds and packs the pinned packages into `out`. */
export function build(pin, out, work) {
  run('git', ['--version'], work, { quiet: true })
  run('corepack', ['--version'], work, { quiet: true })

  const ours = checkWorkDir(work)
  const head = ours
    ? run('git', ['rev-parse', 'HEAD'], work, { quiet: true }).stdout?.trim()
    : null
  if (head !== pin.commit) {
    if (!ours) {
      run('git', ['init', '--quiet'], work, { quiet: true })
      fs.writeFileSync(path.join(work, '.git', MARK), `${pin.repository}\n`)
    }
    console.log(`build-druxt: fetching ${pin.repository} at ${pin.commit}`)
    const fetched = run(
      'git',
      ['fetch', '--quiet', '--depth', '1', pin.repository, pin.commit],
      work,
      { quiet: true }
    )
    if (fetched.status !== 0) {
      throw new BuildError(fetchFailure(pin, fetched.stderr))
    }
    const checkout = run(
      'git',
      ['checkout', '--quiet', '--force', 'FETCH_HEAD'],
      work,
      { quiet: true }
    )
    if (checkout.status !== 0) {
      throw new BuildError(`could not check out ${pin.commit}.`)
    }
  }

  step(
    'installing',
    'corepack',
    ['yarn', 'install', '--immutable'],
    work,
    ' Yarn and its dependencies are downloaded, so check the network connection.'
  )
  step('building', 'corepack', ['yarn', 'build'], work)

  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out, { recursive: true })
  for (const name of pin.packages) {
    step(
      `packing @druxt/${name}`,
      'corepack',
      [
        'yarn',
        'workspace',
        `@druxt/${name}`,
        'pack',
        '--out',
        path.join(out, tarball(name)),
      ],
      work
    )
  }
  fs.writeFileSync(
    path.join(out, STAMP),
    `${JSON.stringify({ commit: pin.commit, packages: pin.packages }, null, 2)}\n`
  )
}

/** Builds unless `out` is already up to date. Returns whether it built. */
export function main({ root = ROOT, env = process.env } = {}) {
  const pin = readPin(path.join(root, PIN))
  const out = path.join(root, OUT)
  if (isBuilt(out, pin)) {
    console.log(`build-druxt: ${OUT} is up to date with ${pin.commit}.`)
    return false
  }

  const own = env.DRUXT_BUILD_DIR
  const work = own
    ? path.resolve(own)
    : fs.mkdtempSync(path.join(os.tmpdir(), 'druxt-build-'))
  fs.mkdirSync(work, { recursive: true })
  try {
    build(pin, out, work)
  } finally {
    if (!own) fs.rmSync(work, { recursive: true, force: true })
  }
  console.log(
    `build-druxt: ${pin.packages.length} packages from ${pin.commit} in ${OUT}/`
  )
  return true
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    main()
  } catch (error) {
    if (!(error instanceof BuildError)) throw error
    console.error(`build-druxt: ${error.message}`)
    process.exit(1)
  }
}
