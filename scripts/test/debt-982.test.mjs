// Plan 982: the event menu, recipe and cook pages stop copying style.
// Run `node scripts/test/debt-982.test.mjs --list` to print every finding instead of asserting.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseBlocks, blockKey, classesOf, fullSelectors } from '../lib/style-blocks.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const walk = (d) =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f)
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.scss') ? [p] : []
  })
const rel = (p) => p.slice(root.length + 1).replace(/\\/g, '/')
const read = (f) => parseBlocks(readFileSync(f, 'utf8'), rel(f))

const all = walk(join(root, 'src/app')).flatMap(read)
// An engine class as a plain rule (`.c-note`); its state variants (`:hover`, `:has(…)`, `&.is-on`) are not copies of it.
const engine = read(join(root, 'src/styles.scss')).filter((b) => /^\.c-[\w-]+$/.test(b.selector))
const mine = all.filter((b) => /^src\/app\/pages\/(menu-intelligence|recipe-builder|recipe-book|cook-view)\//.test(b.file))
const at = (b) => `${b.file}:${b.line} ${b.selector}`
const first = (b) => b.stack.find((p) => !p.startsWith('@')) ?? ''

const engineTwins = mine
  .filter((b) => b.decls.length >= 2 && !b.stack.some((p) => p.startsWith('@media') || p.startsWith('@container')))
  .flatMap((b) => {
    const e = engine.find((x) => blockKey(x) === blockKey(b))
    return e ? [`${at(b)} = ${e.selector}`] : []
  })
const twins4 = mine
  .filter((b) => b.decls.length >= 4)
  .flatMap((b) => {
    const t = all.filter((o) => o.file !== b.file && blockKey(o) === blockKey(b))
    return t.length ? [`${at(b)} <- ${t.map((o) => `${o.file}:${o.line}`).join(' ')}`] : []
  })
const topC = mine.filter((b) => /^\.c-/.test(first(b))).map(at)
const topCustomSelect = mine.filter((b) => /^\.custom-select-/.test(first(b))).map(at)

if (process.argv.includes('--list')) {
  console.log(JSON.stringify({ engineTwins, twins4, topC, topCustomSelect }, null, 1))
  process.exit(0)
}

test('no rule equals an engine class (a rule inside a media or container query is a variant, not a copy)', () =>
  assert.deepEqual(engineTwins, []))
test('no rule of 4+ declarations has a twin in another component stylesheet', () => assert.deepEqual(twins4, []))
test('no top-level .c-* rule in these pages', () => assert.deepEqual(topC, []))
test('no .cv-* class is the subject of a rule in both cook-view stylesheets', () => {
  const subjects = (file) => {
    const set = new Set()
    for (const b of read(join(root, 'src/app/pages/cook-view', file))) {
      for (const sel of fullSelectors(b.stack)) {
        const last = sel.split(/[\s>+~]+/).filter(Boolean).pop() ?? ''
        for (const m of last.matchAll(/\.(cv-[\w-]+)/g)) set.add(m[1])
      }
    }
    return set
  }
  const a = subjects('cook-view.page.scss')
  const b = subjects('cook-view-body.page.scss')
  assert.deepEqual([...a].filter((c) => b.has(c)), [])
})
test('no rule of these pages starts with a .custom-select-* class (it lives in shared/custom-select)', () =>
  assert.deepEqual(topCustomSelect, []))
test('the pages only use classesOf-visible names (sanity)', () => assert.ok(mine.some((b) => classesOf(b).length)))
