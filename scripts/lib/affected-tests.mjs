/**
 * C13: the tests a plan's change can affect — what the per-plan gate runs when orchestrator.gateTests is "affected".
 * Pure file reading, no git: the caller passes the changed files.
 *
 *   affectedTests({ root, changed }) → { files: [test file], empty: boolean }
 *
 * A test is affected when it is itself changed (and still exists), sits beside a changed file (`x.test.mjs` / `x.spec.ts`
 * next to `x.mjs`, or any test in a `__tests__/` folder there), or imports a changed file (a relative import that
 * resolves to it, one level). Empty = the caller runs the full suite. Only node-runnable tests (.mjs/.js/.cjs/.ts) count.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'

const TEST_RE = /(?:\.(?:test|spec)\.[cm]?[jt]s$)|(?:(?:^|\/)__tests__\/[^/]+\.[cm]?[jt]s$)/
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.claude', '.kit'])
const norm = (f) => String(f).replace(/\\/g, '/').replace(/^\.\//, '')
export const isTestFile = (f) => TEST_RE.test(norm(f))

/** Every test file under `root` (repo-relative, forward slashes). */
export function listTests(root, dir = '', out = []) {
  let names = []
  try {
    names = readdirSync(join(root, dir), { withFileTypes: true })
  } catch {
    return out
  }
  for (const d of names) {
    if (SKIP_DIRS.has(d.name)) continue
    const rel = dir ? `${dir}/${d.name}` : d.name
    if (d.isDirectory()) listTests(root, rel, out)
    else if (isTestFile(rel)) out.push(rel)
  }
  return out
}

const IMPORT_RE = /\b(?:from|import|require)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g
/** The repo-relative files a test imports by a relative path (as written, and with an extension tried). */
export function importsOf(root, test) {
  let text = ''
  try {
    text = readFileSync(join(root, test), 'utf8')
  } catch {
    return []
  }
  const out = []
  for (const m of text.matchAll(IMPORT_RE)) {
    const base = posix.normalize(posix.join(posix.dirname(test), m[1]))
    out.push(base)
    for (const ext of ['.mjs', '.js', '.cjs', '.ts', '/index.mjs', '/index.js']) out.push(base + ext)
  }
  return out
}

export function affectedTests({ root, changed = [] }) {
  const files = [...new Set(changed.map(norm))].filter(Boolean)
  const set = new Set(files)
  const tests = listTests(root)
  const hit = new Set()
  for (const t of tests) {
    const dir = posix.dirname(t)
    if (set.has(t)) hit.add(t)
    // beside a changed file: x.test.mjs for x.mjs, or any test of a __tests__ folder whose parent holds the change
    const stem = posix.basename(t).replace(/\.(?:test|spec)(\.[cm]?[jt]s)$/, '$1').replace(/\.[cm]?[jt]s$/, '')
    const base = /(?:^|\/)__tests__$/.test(dir) ? posix.dirname(dir) : dir
    if (files.some((f) => !isTestFile(f) && posix.dirname(f) === base && (posix.basename(f).replace(/\.[cm]?[jt]sx?$/, '') === stem || /(?:^|\/)__tests__\//.test(t)))) hit.add(t)
    if (importsOf(root, t).some((i) => set.has(i))) hit.add(t)
  }
  const found = [...hit].filter((t) => existsSync(join(root, t)) && statSync(join(root, t)).isFile()).sort()
  return { files: found, empty: found.length === 0 }
}

/** The word list of the command an affected set runs: `node --test <files>` (a path with a shell character is left out). */
export function affectedCommand(files) {
  const safe = files.filter((f) => /^[\w./@+-]+$/.test(f) && !f.includes('..'))
  return safe.length ? `node --test ${safe.join(' ')}` : ''
}

/** True when the project's test script is the Node runner (`node --test …`): the only runner an affected set can be given to. */
export const usesNodeRunner = (scriptBody) => /(?:^|[\s&;|])node\s+(?:--[\w-]+\s+)*--test\b/.test(String(scriptBody ?? ''))

