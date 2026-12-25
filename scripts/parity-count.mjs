/**
 * Checks that test/parity/canvas.json has a row for every 0.x test case.
 *
 *   node scripts/parity-count.mjs
 *
 * It reads the 0.x test files from git, at the last 0.x commit, and counts
 * their cases: one for each `test(` or `it(`, and one for each row of a
 * `.each` table. It prints the count of each file beside its rows in the
 * parity file, and exits non-zero when any differ.
 *
 * A 0.x test of the repository's own scripts is not counted: it has a
 * counterpart of the same name in test/scripts/, and no parity row.
 *
 * The commit must be in the clone. A shallow clone does not have it, so this
 * is not part of `npm run lint` or CI. Without it, the script exits non-zero
 * and says to fetch it: it never passes without having counted.
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** The last 0.x commit before the port. */
export const COMMIT = '4509a79'

/** The parity file, from the repository root. */
export const PARITY = 'test/parity/canvas.json'

/** Opens a string, a template literal or a regular expression literal. */
const QUOTES = new Set(["'", '"', '`'])

/** A `/` after one of these, or at the start, opens a regular expression. */
const BEFORE_REGEX = new Set([...'(,=:[!&|?{};+-*%<>~^'])

/**
 * Blanks out the comments, strings, template literals and regular
 * expressions of a JavaScript source, keeping its length and line breaks, so
 * that the brackets and names left are code.
 *
 * @param {string} source - The source.
 * @returns {string} The source, with those parts as spaces.
 */
export function mask(source) {
  let out = ''
  let i = 0
  let last = ''
  const blank = (text) => text.replace(/[^\n]/g, ' ')
  while (i < source.length) {
    const char = source[i]
    const next = source[i + 1]
    let end = -1
    let comment = false
    if (char === '/' && next === '/') {
      comment = true
      end = source.indexOf('\n', i)
      if (end === -1) end = source.length
    } else if (char === '/' && next === '*') {
      comment = true
      end = source.indexOf('*/', i + 2) + 2
      if (end === 1) end = source.length
    } else if (QUOTES.has(char) || (char === '/' && BEFORE_REGEX.has(last))) {
      end = i + 1
      while (end < source.length && source[end] !== char) {
        if (source[end] === '\\') end++
        end++
      }
      end++
    }
    if (end === -1) {
      out += char
      if (!/\s/.test(char)) last = char
      i++
    } else {
      const text = source.slice(i, end)
      if (comment) out += blank(text)
      else {
        out += char + blank(text.slice(1, -1)) + text.slice(-1)
        // A string or a regular expression ends an operand.
        last = 'x'
      }
      i = end
    }
  }
  return out
}

/**
 * The index of the bracket that closes the one at `open`.
 *
 * @param {string} code - Masked source.
 * @param {number} open - The index of an opening bracket.
 * @returns {number} The index of its closing bracket.
 */
function closing(code, open) {
  let depth = 0
  for (let i = open; i < code.length; i++) {
    if ('([{'.includes(code[i])) depth++
    else if (')]}'.includes(code[i]) && --depth === 0) return i
  }
  throw new Error(`No closing bracket for the one at ${open}.`)
}

/**
 * The number of entries in the array or object literal opening at `open`.
 *
 * @param {string} code - Masked source.
 * @param {number} open - The index of its `[` or `{`.
 * @returns {number} Its entries.
 */
function entries(code, open) {
  const close = closing(code, open)
  let count = 0
  let depth = 0
  let pending = false
  for (let i = open + 1; i < close; i++) {
    const char = code[i]
    if ('([{'.includes(char)) depth++
    else if (')]}'.includes(char)) depth--
    if (depth === 0 && char === ',') {
      count++
      pending = false
    } else if (!/\s/.test(char)) pending = true
  }
  return count + (pending ? 1 : 0)
}

/**
 * The rows of the table a `.each(` call is given: an array literal, or a
 * variable holding one, or `Object.entries()`, `keys()` or `values()` of a
 * variable holding an object literal.
 *
 * @param {string} code - Masked source.
 * @param {number} open - The index of the call's `(`.
 * @returns {number} The table's rows.
 */
function tableRows(code, open) {
  const close = closing(code, open)
  const arg = code.slice(open + 1, close).trim()
  if (arg.startsWith('[')) return entries(code, code.indexOf('[', open))

  const name = /^(?:Object\.(?:entries|keys|values)\((\w+)\)|(\w+))$/.exec(arg)
  const declared =
    name &&
    new RegExp(
      `\\b(?:const|let|var)\\s+${name[1] || name[2]}\\s*=\\s*[[{]`
    ).exec(code)
  if (!declared) throw new Error(`Cannot count the rows of .each(${arg}).`)
  return entries(code, declared.index + declared[0].length - 1)
}

/**
 * Counts the test cases of a Jest or Vitest file: one for each `test(` or
 * `it(`, and one for each row of a `test.each()` or `it.each()` table.
 *
 * @param {string} source - The test file.
 * @returns {number} Its cases.
 * @throws When the file has a `describe.each()` or a `.each` table it cannot
 *   count, rather than answer a wrong number.
 */
export function countCases(source) {
  const code = mask(source)
  if (/(?<![\w$.])describe\.each\b/.test(code))
    throw new Error('Cannot count the cases of a describe.each().')

  let count = 0
  for (const match of code.matchAll(
    /(?<![\w$.])(?:test|it)(\.each)?\b\s*(\(|`)?/g
  )) {
    if (match[2] === undefined) continue
    if (!match[1]) {
      if (match[2] === '(') count++
      continue
    }
    if (match[2] !== '(')
      throw new Error('Cannot count the rows of a tagged .each table.')
    count += tableRows(code, match.index + match[0].length - 1)
  }
  return count
}

/**
 * Runs git in the repository.
 *
 * @param {string[]} args - Its arguments.
 * @param {string} cwd - The repository.
 * @returns {string} Its output.
 */
const git = (args, cwd) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' })

/**
 * Compares the 0.x cases of each file with the parity file's rows.
 *
 * @param {object} [options] - Where to look.
 * @param {string} [options.cwd] - The repository.
 * @param {string} [options.commit] - The 0.x commit.
 * @returns {{ ok: boolean, lines: string[] }} Whether they match, and a
 *   report of each file.
 */
export function compare({ cwd = ROOT, commit = COMMIT } = {}) {
  try {
    git(['cat-file', '-e', `${commit}^{commit}`], cwd)
  } catch {
    return {
      ok: false,
      lines: [
        `The 0.x commit ${commit} is not in this clone, so nothing was counted.`,
        'Fetch it first, for example with `git fetch --unshallow origin`.',
      ],
    }
  }

  const kept = new Set(fs.readdirSync(path.join(cwd, 'test/scripts')))
  const files = git(['ls-tree', '-r', '--name-only', commit, 'test/'], cwd)
    .split('\n')
    .filter((file) => file.endsWith('.test.js'))
    .filter((file) => !kept.has(path.basename(file)))

  const { rows } = JSON.parse(fs.readFileSync(path.join(cwd, PARITY), 'utf8'))
  const byFile = {}
  for (const row of rows) byFile[row.x0File] = (byFile[row.x0File] ?? 0) + 1

  let ok = true
  const lines = []
  let cases = 0
  for (const file of new Set([...files, ...Object.keys(byFile)])) {
    const counted = files.includes(file)
      ? countCases(git(['show', `${commit}:${file}`], cwd))
      : 0
    const listed = byFile[file] ?? 0
    cases += counted
    if (counted !== listed) ok = false
    lines.push(
      `${counted === listed ? 'ok  ' : 'DIFF'} ${file}: ${counted} cases, ${listed} rows`
    )
  }
  lines.push(`${cases} cases at ${commit}, ${rows.length} rows in ${PARITY}`)
  return { ok, lines }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { ok, lines } = compare()
  for (const line of lines) console.log(line)
  process.exit(ok ? 0 : 1)
}
