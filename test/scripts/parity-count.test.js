// scripts/parity-count.mjs, which counts the 0.x test cases against the
// parity file. It ships nowhere, so its coverage is not counted.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { compare, countCases, mask } from '../../scripts/parity-count.mjs'

describe('countCases', () => {
  test('counts each test( and it(', () => {
    expect(
      countCases(`
        describe('a', () => {
          test('one', () => {})
          it('two', () => {})
          test.todo
          expect(/x/.test('y')).toBe(true)
        })
      `)
    ).toBe(2)
  })

  test('counts each row of an array table', () => {
    expect(
      countCases(`
        test.each([
          ['a', [1, 2]],
          ['b', { c: 3 }],
        ])('%s', () => {})
        it.each(['x', 'y', 'z'])('%s', () => {})
        test.each([])('none', () => {})
      `)
    ).toBe(5)
  })

  test('counts the rows of a table held in a variable', () => {
    expect(
      countCases(`
        const pages = { a: { roots: [1, 2] }, b: {}, 'c-d': [] }
        const names = ['x', 'y']
        test.each(Object.entries(pages))('%s', () => {})
        test.each(names)('%s', () => {})
      `)
    ).toBe(5)
  })

  test('reads no case or bracket in a comment, a string or a regular expression', () => {
    expect(
      countCases(`
        // test('commented out (', () => {})
        /* it('also out [', () => {}) */
        test.each([
          ['test(', "it(", \`\${'['}\`, /[(]/],
          [')', 'b'], // ]
        ])('%s', () => {})
      `)
    ).toBe(2)
  })

  test('refuses what it cannot count, rather than answer a wrong number', () => {
    expect(() => countCases("describe.each([1])('%s', () => {})")).toThrow(
      'describe.each'
    )
    expect(() => countCases("test.each(load())('%s', () => {})")).toThrow(
      'Cannot count the rows of .each(load())'
    )
    expect(() => countCases('test.each`a | b`')).toThrow('tagged')
  })
})

test('mask keeps the length and line breaks of what it blanks', () => {
  const source = "a('b\\'c') // d\n/* e\n */ f"
  const masked = mask(source)
  expect(masked).toHaveLength(source.length)
  expect(masked.split('\n')).toHaveLength(3)
  expect(masked).toBe("a('    ')     \n    \n    f")
})

describe('compare', () => {
  /** A repository with a 0.x commit of the test files given. */
  const repository = (files, rows) => {
    const cwd = mkdtempSync(join(tmpdir(), 'parity-'))
    const run = (...args) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' })
    run('init', '-q')
    for (const [file, source] of Object.entries(files)) {
      mkdirSync(join(cwd, file, '..'), { recursive: true })
      writeFileSync(join(cwd, file), source)
    }
    run('add', '.')
    run(
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.com',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-q',
      '-m',
      'test: 0.x'
    )
    const commit = run('rev-parse', 'HEAD').trim()
    mkdirSync(join(cwd, 'test/scripts'), { recursive: true })
    writeFileSync(join(cwd, 'test/scripts/serve.test.js'), '')
    mkdirSync(join(cwd, 'test/parity'))
    writeFileSync(
      join(cwd, 'test/parity/canvas.json'),
      JSON.stringify({ rows: rows.map((x0File) => ({ x0File })) })
    )
    return { cwd, commit }
  }
  const files = {
    'test/a.test.js': "test('one', () => {}); test('two', () => {})",
    'test/serve.test.js': "test('a script', () => {})",
    'test/e2e/canvas.spec.js': "test('e2e', () => {})",
  }

  test('passes when each file has a row for each case', () => {
    const { cwd, commit } = repository(files, [
      'test/a.test.js',
      'test/a.test.js',
    ])

    expect(compare({ cwd, commit })).toEqual({
      ok: true,
      lines: [
        'ok   test/a.test.js: 2 cases, 2 rows',
        `2 cases at ${commit}, 2 rows in test/parity/canvas.json`,
      ],
    })
  })

  test('fails when a file has fewer rows than cases, or rows and no file', () => {
    const { cwd, commit } = repository(files, [
      'test/a.test.js',
      'test/b.test.js',
    ])
    const { ok, lines } = compare({ cwd, commit })

    expect(ok).toBe(false)
    expect(lines).toEqual([
      'DIFF test/a.test.js: 2 cases, 1 rows',
      'DIFF test/b.test.js: 0 cases, 1 rows',
      `2 cases at ${commit}, 2 rows in test/parity/canvas.json`,
    ])
  })

  test('fails, and says to fetch, when the commit is not in the clone', () => {
    const { cwd } = repository(files, [])
    const { ok, lines } = compare({ cwd, commit: '0000000' })

    expect(ok).toBe(false)
    expect(lines[0]).toBe(
      'The 0.x commit 0000000 is not in this clone, so nothing was counted.'
    )
    expect(lines[1]).toMatch(/^Fetch it first/)
  })
})
