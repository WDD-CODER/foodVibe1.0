// Plan 774: the committed Google Hebrew font catalog and the script that writes and checks it. No network.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  CATALOG_FILE,
  CURATED_FILE,
  MODULE_FILE,
  catalogProblems,
  catalogText,
  curatedFamilies,
  hebrewFamilies,
  moduleText
} from '../menu-fonts-catalog.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')

const metadata = {
  familyMetadataList: [
    { family: 'Rubik Dirt', category: 'Display', subsets: ['hebrew', 'latin'], fonts: { 400: {} } },
    { family: 'Roboto', category: 'Sans Serif', subsets: ['latin'], fonts: { 400: {} } },
    { family: 'Alef', category: 'Sans Serif', subsets: ['hebrew'], fonts: { 700: {}, '400i': {}, 400: {} } }
  ]
}
const catalog = { asOf: '2026-11-28', fonts: hebrewFamilies(metadata) }

test('keeps the families with the hebrew subset, sorted, with their upright weights', () => {
  assert.deepEqual(catalog.fonts, [
    { family: 'Alef', category: 'Sans Serif', weights: [400, 700] },
    { family: 'Rubik Dirt', category: 'Display', weights: [400] }
  ])
  assert.throws(() => hebrewFamilies({}), /familyMetadataList/)
})

test('writes text that reads back as the same catalog', () => {
  assert.deepEqual(JSON.parse(catalogText(catalog)), catalog)
  assert.match(moduleText(catalog), /\{ family: 'Rubik Dirt', category: 'Display', weights: \[400\] \}/)
})

test('accepts a good catalog and names what is wrong with a bad one', () => {
  assert.deepEqual(catalogProblems(catalog, ['Alef']), [])
  assert.match(catalogProblems(catalog, ['Heebo']).join(), /Heebo: a curated font the catalog lacks/)
  const bad = {
    asOf: 'today',
    fonts: [
      { family: 'Zed', category: 'Sans Serif', weights: [700, 400] },
      { family: "Bad'&family", category: 'Comic', weights: [] }
    ]
  }
  const problems = catalogProblems(bad, ['Zed']).join('\n')
  for (const wanted of [/asOf/, /ascending/, /not a family name/, /not sorted/, /unknown category/]) {
    assert.match(problems, wanted)
  }
  assert.match(catalogProblems({ asOf: '2026-11-28', fonts: [] }, []).join(), /fonts is not a list/)
})

test('the committed files hold every curated font and agree with each other', () => {
  const committed = JSON.parse(read(CATALOG_FILE))
  const curated = curatedFamilies(read(CURATED_FILE))
  assert.equal(curated.length, 14)
  assert.deepEqual(catalogProblems(committed, curated), [])
  assert.equal(read(MODULE_FILE), moduleText(committed))
})

test('--check exits 0 on the committed files', () => {
  const run = spawnSync(process.execPath, [join(ROOT, 'scripts', 'menu-fonts-catalog.mjs'), '--check'], {
    encoding: 'utf8'
  })
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, /menu font catalog ok/)
})
