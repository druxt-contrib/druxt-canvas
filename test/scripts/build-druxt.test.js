// scripts/build-druxt.mjs, which builds the Druxt 2 packages from a pinned
// commit. The build needs the network, so these cover what does not: the pin,
// the decision to skip, the build directory and the messages. It ships
// nowhere, so its coverage is not counted.
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  BuildError,
  MARK,
  OUT,
  PIN,
  STAMP,
  checkWorkDir,
  failure,
  fetchFailure,
  isBuilt,
  main,
  readPin,
  tarball,
} from '../../scripts/build-druxt.mjs'

const COMMIT = 'a'.repeat(40)
const pin = {
  repository: 'https://example.com/druxt.js',
  commit: COMMIT,
  packages: ['core', 'entity'],
}

// Each test's temporary directories, removed after it.
const made = []
const tmp = () => {
  const dir = mkdtempSync(join(tmpdir(), 'build-druxt-'))
  made.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of made.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

const writePin = (dir, value) => {
  const file = join(dir, 'pin.json')
  writeFileSync(file, JSON.stringify(value))
  return file
}

/** A vendor/druxt/ with the given tarballs and stamp. */
const vendor = (packages, stamp) => {
  const out = tmp()
  for (const name of packages) writeFileSync(join(out, tarball(name)), '')
  if (stamp) writeFileSync(join(out, STAMP), JSON.stringify(stamp))
  return out
}

describe('readPin', () => {
  test('reads the repository, the commit and the packages', () => {
    expect(readPin(writePin(tmp(), pin))).toEqual(pin)
  })

  test("reads the repository's own pin", () => {
    const own = readPin(PIN)
    expect(own.repository).toBe('https://github.com/druxt/druxt.js')
    expect(own.packages).toEqual([
      'client',
      'core',
      'schema',
      'router',
      'entity',
    ])
  })

  test('says which file it cannot read', () => {
    const file = join(tmp(), 'missing.json')
    expect(() => readPin(file)).toThrow(BuildError)
    expect(() => readPin(file)).toThrow(`cannot read the pin ${file}`)
  })

  test('refuses a pin with no repository', () => {
    const file = writePin(tmp(), { ...pin, repository: '' })
    expect(() => readPin(file)).toThrow('has no repository')
  })

  test.each([['git@github.com:druxt/druxt.js'], ['--upload-pack=x']])(
    'refuses the repository %s, which does not start with https://',
    (repository) => {
      const file = writePin(tmp(), { ...pin, repository })
      expect(() => readPin(file)).toThrow(
        'needs a repository URL that starts with https://'
      )
    }
  )

  test('refuses a short commit id, which git cannot fetch', () => {
    const file = writePin(tmp(), { ...pin, commit: 'a64aa2f3' })
    expect(() => readPin(file)).toThrow('full 40-character commit id')
  })

  test.each([[undefined], [[]], [['Core']], [['../core']]])(
    'refuses the package list %j',
    (packages) => {
      const file = writePin(tmp(), { ...pin, packages })
      expect(() => readPin(file)).toThrow('needs a list of package names')
    }
  )
})

describe('isBuilt', () => {
  test('is true with every package from the pinned commit', () => {
    const out = vendor(pin.packages, { commit: COMMIT, packages: pin.packages })
    expect(isBuilt(out, pin)).toBe(true)
  })

  test('is false with no record of the commit', () => {
    expect(isBuilt(vendor(pin.packages), pin)).toBe(false)
  })

  test('is false for tarballs from another commit', () => {
    const out = vendor(pin.packages, {
      commit: 'b'.repeat(40),
      packages: pin.packages,
    })
    expect(isBuilt(out, pin)).toBe(false)
  })

  test('is false when a listed tarball is missing', () => {
    const out = vendor(['core'], { commit: COMMIT, packages: pin.packages })
    expect(isBuilt(out, pin)).toBe(false)
  })

  test('is false when the pin lists a package the build did not', () => {
    const out = vendor(pin.packages, { commit: COMMIT, packages: ['core'] })
    expect(isBuilt(out, pin)).toBe(false)
  })

  test('is false with no output directory', () => {
    expect(isBuilt(join(tmp(), 'missing'), pin)).toBe(false)
  })
})

describe('checkWorkDir', () => {
  test('takes an empty directory, which the build has yet to fill', () => {
    expect(checkWorkDir(tmp())).toBe(false)
  })

  test('takes a directory that does not exist yet', () => {
    expect(checkWorkDir(join(tmp(), 'missing'))).toBe(false)
  })

  test('takes a checkout it made, to reuse', () => {
    const work = tmp()
    mkdirSync(join(work, '.git'))
    writeFileSync(join(work, '.git', MARK), '')
    expect(checkWorkDir(work)).toBe(true)
  })

  test('refuses a repository it did not make', () => {
    const work = tmp()
    mkdirSync(join(work, '.git'))
    expect(() => checkWorkDir(work)).toThrow(BuildError)
    expect(() => checkWorkDir(work)).toThrow(
      `${work} has files this script did not put there`
    )
  })

  test('refuses a directory with files in it', () => {
    const work = tmp()
    writeFileSync(join(work, 'notes.txt'), '')
    expect(() => checkWorkDir(work)).toThrow(
      'Set DRUXT_BUILD_DIR to an empty directory, or to a directory kept for this.'
    )
  })
})

describe('messages', () => {
  const missing = {
    error: Object.assign(new Error('spawn'), { code: 'ENOENT' }),
  }

  test('says git is missing', () => {
    expect(failure('git', missing)).toBe(
      'git is not installed, and is needed to fetch the Druxt source.'
    )
  })

  test('says corepack is missing, and where it comes from', () => {
    expect(failure('corepack', missing)).toMatch(
      /^corepack is not available\. It comes with Node 22 and 24/
    )
  })

  test('says a command could not start', () => {
    expect(failure('git', { error: new Error('EACCES') })).toBe(
      'git could not start: EACCES'
    )
  })

  test('says nothing for a command that ran', () => {
    expect(failure('git', { status: 1 })).toBeNull()
  })

  test('names the commit and the repository of a failed fetch', () => {
    expect(fetchFailure(pin, 'fatal: unable to access\n')).toBe(
      `could not fetch ${COMMIT} from ${pin.repository}. Check the network connection, and that the commit is still on a branch there.\nfatal: unable to access`
    )
    expect(fetchFailure(pin, '')).not.toContain('\n')
  })
})

describe('main', () => {
  test('builds nothing when vendor/druxt is up to date', () => {
    const root = tmp()
    mkdirSync(join(root, 'scripts'))
    writeFileSync(join(root, PIN), JSON.stringify(pin))
    mkdirSync(join(root, OUT), { recursive: true })
    for (const name of pin.packages) {
      writeFileSync(join(root, OUT, tarball(name)), '')
    }
    writeFileSync(
      join(root, OUT, STAMP),
      JSON.stringify({ commit: COMMIT, packages: pin.packages })
    )
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      expect(main({ root, env: {} })).toBe(false)
      expect(log).toHaveBeenCalledWith(
        `build-druxt: ${OUT} is up to date with ${COMMIT}.`
      )
    } finally {
      log.mockRestore()
    }
  })
})

// npm reads a `file:` tarball with no hash from the file itself. With a hash,
// it installs whatever its cache holds under that hash, which is an earlier
// build after a change of the pin, and a build on another machine never
// matches it.
describe('the lock files', () => {
  test.each([['package-lock.json'], ['example/nuxt/package-lock.json']])(
    '%s lists the vendor/druxt tarballs without a hash',
    (file) => {
      const { packages } = JSON.parse(readFileSync(file, 'utf8'))
      const vendored = Object.values(packages).filter((entry) =>
        String(entry.resolved).includes('vendor/druxt/')
      )
      expect(vendored.length).toBeGreaterThan(0)
      for (const entry of vendored) expect(entry.integrity).toBeUndefined()
    }
  )
})
