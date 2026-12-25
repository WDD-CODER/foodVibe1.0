// Plan 1016: the check of actions, skills, process pages, pending list and index, on temporary trees (`--root`).
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const SCRIPT = path.join(REPO, 'scripts', 'operator-coverage.mjs')

const header = fields => [
  '---',
  ...Object.entries(fields).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${JSON.stringify(v)}`),
  '---',
].join('\n')

const page = (id, fields = {}) => {
  const all = { id, title: `Task ${id}`, area: 'A Area', actions: [], entities: [], routes: [], risk: 'S', skill: null }
  return `${header({ ...all, ...fields })}\n# ${id} Task ${id}\n- text\n`
}
const skill = (actions, processes) => `${header({ id: 'x', actions, processes })}\nBody.\n`

/** Three actions (confirm, auto, off), two skills, three pages, an empty pending list. */
const complete = () => ({
  'server/operator/actions.json': JSON.stringify([
    { id: 'C1', mode: 'confirm' }, { id: 'R1', mode: 'auto' }, { id: 'X1', mode: 'off' },
  ]),
  'server/operator/skills/suppliers.md': skill(['C1'], ['P01']),
  'server/operator/skills/reads.md': skill(['R1'], ['P02']),
  'docs/operator/processes/P01-add.md': page('P01', { actions: ['C1'], skill: 'suppliers' }),
  'docs/operator/processes/P02-read.md': page('P02', { actions: ['R1'], skill: 'reads' }),
  'docs/operator/processes/P03-other.md': page('P03'),
  'docs/operator/processes/README.md': '[P01](P01-add.md) [P02](P02-read.md) [P03](P03-other.md)\n',
  'docs/operator/coverage-pending.json': '{}',
})

/** Writes the tree (`undefined` leaves a file out), runs the script on it and removes it. */
function run(changes = {}, { flags = [], inspect } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'op-coverage-'))
  try {
    for (const [file, text] of Object.entries({ ...complete(), ...changes })) {
      if (text === undefined) continue
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      fs.writeFileSync(path.join(root, file), text)
    }
    const once = () => spawnSync(process.execPath, [SCRIPT, `--root=${root}`, ...flags], { encoding: 'utf8' })
    const result = once()
    inspect?.(root, once)
    return { code: result.status, out: result.stdout }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

function fails(changes, expected) {
  const { code, out } = run(changes)
  assert.equal(code, 1, out)
  assert.match(out, expected)
}

const PENDING = 'docs/operator/coverage-pending.json'
const P01 = 'docs/operator/processes/P01-add.md'
const P03 = 'docs/operator/processes/P03-other.md'
const SUPPLIERS = 'server/operator/skills/suppliers.md'
const noSkill = { [SUPPLIERS]: undefined, [P01]: page('P01', { actions: ['C1'] }) }

test('passes on a complete tree', () => {
  const { code, out } = run()
  assert.equal(code, 0, out)
  assert.match(out, /^COVERAGE: ok \(3 actions, 2 skills, 3 pages, 0 pending\)$/m)
})

test('fails when an action that is on has no skill', () => {
  fails(noSkill, /^COVERAGE: no skill for C1$/m)
})

test('fails when an action that is on has no page', () => {
  fails({ [P01]: page('P01', { actions: [], skill: null }) }, /^COVERAGE: no process page for C1$/m)
})

test('an action that is off needs neither', () => {
  const { code, out } = run()
  assert.equal(code, 0, out)
  assert.doesNotMatch(out, /X1/)
})

test('pending entries must be true', () => {
  const pending = entry => ({ [PENDING]: JSON.stringify(entry) })
  fails(pending({ X1: 'later' }), /^COVERAGE: pending X1 is stale \(off\)$/m)
  fails(pending({ Z9: 'later' }), /^COVERAGE: pending Z9 is stale \(unknown\)$/m)
  fails(pending({ C1: 'later' }), /^COVERAGE: pending C1 is stale \(has skill suppliers\)$/m)
  fails({ ...noSkill, ...pending({ C1: '  ' }) }, /^COVERAGE: pending C1 has no reason$/m)
})

test('a pending action may have a page and no skill', () => {
  const { code, out } = run({ ...noSkill, [PENDING]: JSON.stringify({ C1: 'a later plan' }) })
  assert.equal(code, 0, out)
  assert.match(out, /1 skills, 3 pages, 1 pending/)
})

test('fails on a broken page header', () => {
  const broken = (text, expected) => fails({ [P03]: text }, expected)
  broken(page('P03', { risk: undefined }), /P03-other\.md: missing key risk/)
  broken(page('P04'), /P03-other\.md: id "P04" differs from the file name/)
  fails({ 'docs/operator/processes/P4-x.md': page('P4') }, /P4-x\.md: the file name is not P<two digits>-<slug>\.md/)
  fails({ 'docs/operator/processes/P03-second.md': page('P03') }, /P03-second\.md|P03-other\.md: repeated id P03/)
  broken(page('P03', { actions: ['Q1'] }), /P03-other\.md: unknown action id Q1/)
  broken(page('P03', { risk: 'M' }), /P03-other\.md: risk is not one of R, S, D, N/)
  broken(page('P03').replace('area: "A Area"', 'area: A Area'), /P03-other\.md: a header line is not `key: <JSON>`/)
  broken(page('P03').replace('# P03 ', '# Task '), /P03-other\.md: the body does not start with "# P03 "/)
})

test('skill and page link both ways', () => {
  fails({ [P03]: page('P03', { skill: 'suppliers' }) }, /P03-other\.md: the skill suppliers does not list P03/)
  fails({ [SUPPLIERS]: skill(['C1'], ['P01', 'P09']) }, /suppliers\.md: processes names P09, which has no page/)
  fails({ [SUPPLIERS]: skill(['C1'], ['P01', 'P02']) }, /suppliers\.md: processes lists P02, whose skill is reads/)
  fails({ [P03]: page('P03', { skill: 'gone' }) }, /P03-other\.md: skill gone has no skill file/)
  fails({ [P03]: page('P03', { actions: ['C1'] }) }, /P03-other\.md: skill is null but the skill suppliers/)
})

test('every skill names its pages', () => {
  fails({ [SUPPLIERS]: skill(['C1'], undefined) }, /suppliers\.md: the skill names no pages/)
  fails({ [SUPPLIERS]: skill(['C1'], []) }, /suppliers\.md: the skill names no pages/)
})

test('the index must list every page', () => {
  const README = 'docs/operator/processes/README.md'
  fails({ [README]: '[P01](P01-add.md) [P02](P02-read.md)\n' }, /README\.md: no link to P03-other\.md/)
  const { code, out } = run({ [README]: '# Pages\n' }, {
    flags: ['--write-index'],
    inspect: (root, again) => {
      const first = fs.readFileSync(path.join(root, README), 'utf8')
      assert.ok(first.startsWith('# Pages\n'))
      assert.match(first, /\| Id \| Title \| Area \| Actions \| Skill \| Risk \|/)
      const ids = [...first.matchAll(/^\| \[(P\d\d)\]/gm)].map(found => found[1])
      assert.deepEqual(ids, ['P01', 'P02', 'P03'])
      assert.match(first, /\| Task P01 \| A Area \| C1 \| \[suppliers\]\([^)]+suppliers\.md\) \| S \|/)
      assert.equal(again().status, 0)
      assert.equal(fs.readFileSync(path.join(root, README), 'utf8'), first)
    },
  })
  assert.equal(code, 0, out)
})

test('the npm script is wired', () => {
  const { scripts } = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'))
  assert.equal(scripts['operator:coverage'], 'node scripts/operator-coverage.mjs')
})

test('the real repo is clean', () => {
  const result = spawnSync(process.execPath, [SCRIPT], { cwd: REPO, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stdout)
  const ids = fs.readdirSync(path.join(REPO, 'docs/operator/processes'))
    .filter(name => /^P\d\d-/.test(name)).map(name => name.slice(0, 3)).sort()
  assert.deepEqual(ids, Array.from({ length: 74 }, (_, i) => `P${String(i + 1).padStart(2, '0')}`))
  const dir = path.join(REPO, 'server/operator/skills')
  for (const name of fs.readdirSync(dir)) {
    assert.match(fs.readFileSync(path.join(dir, name), 'utf8'), /^processes: \["P\d\d"/m, name)
  }
})
