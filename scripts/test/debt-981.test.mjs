// Plan 981: the shared pieces and the app frame stop copying style.
// Run `node scripts/test/debt-981.test.mjs --list` to print every finding instead of asserting.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseBlocks, blockKey, classesOf } from '../lib/style-blocks.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const walk = (d) =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f)
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.scss') ? [p] : []
  })
const rel = (p) => p.slice(root.length + 1).replace(/\\/g, '/')
const read = (f) => parseBlocks(readFileSync(f, 'utf8'), rel(f))

const all = walk(join(root, 'src/app')).flatMap(read)
const engine = read(join(root, 'src/styles.scss')).filter((b) => classesOf(b).some((c) => c.startsWith('c-')))
const mine = all.filter((b) => /^src\/app\/(shared|core\/components)\//.test(b.file))
const at = (b) => `${b.file}:${b.line} ${b.selector}`

const engineTwins = mine
  .filter((b) => b.decls.length >= 2)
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
const topC = mine.filter((b) => /^\.c-/.test(b.stack.find((p) => !p.startsWith('@')) ?? '')).map(at)

if (process.argv.includes('--list')) {
  console.log(JSON.stringify({ engineTwins, twins4, topC }, null, 1))
  process.exit(0)
}

test('no rule equals an engine class', () => assert.deepEqual(engineTwins, []))
test('no rule of 4+ declarations has a twin in another component stylesheet', () => assert.deepEqual(twins4, []))
test('no top-level .c-* rule in shared or core components', () => assert.deepEqual(topC, []))
test('date and time fields share one hidden-picker partial', () => {
  const d = readFileSync(join(root, 'src/app/shared/date-field/date-field.component.scss'), 'utf8')
  const t = readFileSync(join(root, 'src/app/shared/time-field/time-field.component.scss'), 'utf8')
  const use = (s) => [...s.matchAll(/@use\s+['"]([^'"]*hidden-picker)['"]/g)].map((m) => m[1].split('/').pop())
  assert.ok(use(d).length && use(t).length, 'both @use the partial')
  assert.deepEqual(use(d), use(t))
  assert.ok(existsSync(join(root, 'src/app/shared/date-field/_hidden-picker.scss')))
})
