/**
 * Plan 774: the committed list of every free Google font that writes Hebrew
 * (shared/schemas/menu-design/google-hebrew-fonts.json) and its TypeScript copy beside it
 * (google-hebrew-fonts.generated.ts, which the app and the server compile: the shared build reads no JSON). Run by hand
 * to refresh them; no run of the app or the server calls Google for the list and no key is needed.
 *
 *   node scripts/menu-fonts-catalog.mjs           fetch Google Fonts' public metadata and rewrite both files
 *   node scripts/menu-fonts-catalog.mjs --check   check the committed files (no network)
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DESIGN_DIR = join(ROOT, 'shared', 'schemas', 'menu-design')
export const CATALOG_FILE = join(DESIGN_DIR, 'google-hebrew-fonts.json')
export const MODULE_FILE = join(DESIGN_DIR, 'google-hebrew-fonts.generated.ts')
export const CURATED_FILE =join(DESIGN_DIR, 'menu-fonts.ts')
export const METADATA_URL = 'https://fonts.google.com/metadata/fonts'

export const CATEGORIES = ['Display', 'Handwriting', 'Monospace', 'Sans Serif', 'Serif']
/** A family name goes into a font address and into CSS: letters, digits and single spaces only. */
const FAMILY = /^[A-Za-z0-9]+( [A-Za-z0-9]+)*$/

const byFamily = (a, b) => (a.family < b.family ? -1 : a.family > b.family ? 1 : 0)

/** The upright weights of a family, ascending. Google keys them "400", and "400i" for italic. */
function uprightWeights(fonts) {
  return Object.keys(fonts ?? {})
    .filter((key) => /^[1-9]00$/.test(key))
    .map(Number)
    .sort((a, b) => a - b)
}

/** The families of Google's metadata that have the Hebrew subset, as the catalog stores them. */
export function hebrewFamilies(metadata) {
  const list = metadata?.familyMetadataList
  if (!Array.isArray(list)) throw new Error('the metadata has no familyMetadataList')
  return list
    .filter((entry) => entry.subsets?.includes('hebrew'))
    .map((entry) => ({ family: entry.family, category: entry.category, weights: uprightWeights(entry.fonts) }))
    .filter((entry) => entry.weights.length > 0)
    .sort(byFamily)
}

/** The family names of the curated list, read from its source so the check needs no build. */
export function curatedFamilies(source) {
  return [...source.matchAll(/\bfamily: '([^']+)'/g)].map((match) => match[1])
}

/** What is wrong with a catalog; an empty list when nothing is. */
export function catalogProblems(catalog, curated) {
  const problems = []
  if (!/^\d{4}-\d{2}-\d{2}$/.test(catalog?.asOf ?? '')) problems.push('asOf is not a YYYY-MM-DD date')
  const fonts = Array.isArray(catalog?.fonts) ? catalog.fonts : []
  if (!fonts.length) problems.push('fonts is not a list with entries')
  const names = new Set()
  fonts.forEach((font, i) => {
    const name = typeof font?.family === 'string' ? font.family : `entry ${i}`
    if (!FAMILY.test(font?.family ?? '')) problems.push(`${name}: not a family name`)
    if (names.has(name.toLowerCase())) problems.push(`${name}: listed twice`)
    names.add(name.toLowerCase())
    if (i > 0 && byFamily(fonts[i - 1], font) > 0) problems.push(`${name}: not sorted by family`)
    if (!CATEGORIES.includes(font?.category)) problems.push(`${name}: unknown category ${font?.category}`)
    const weights = Array.isArray(font?.weights) ? font.weights : []
    const ascending = weights.every((w, at) => /^[1-9]00$/.test(String(w)) && (at === 0 || w > weights[at - 1]))
    if (!weights.length || !ascending) problems.push(`${name}: weights must be ascending hundreds`)
  })
  if (!curated.length) problems.push('no curated family was read')
  for (const family of curated) {
    if (!fonts.some((font) => font.family === family)) problems.push(`${family}: a curated font the catalog lacks`)
  }
  return problems
}

/** The file's text: one font per line, so a refresh reads well in a diff. */
export function catalogText({ asOf, fonts }) {
  const rows = fonts.map((font) => `    ${JSON.stringify(font)}`).join(',\n')
  return `{\n  "asOf": ${JSON.stringify(asOf)},\n  "fonts": [\n${rows}\n  ]\n}\n`
}

/** The TypeScript copy of a catalog that has no problems (so no name holds a quote). */
export function moduleText({ asOf, fonts }) {
  const rows = fonts.map(
    (f) => `  { family: '${f.family}', category: '${f.category}', weights: [${f.weights.join(', ')}] }`
  )
  return [
    '/** Written by scripts/menu-fonts-catalog.mjs beside google-hebrew-fonts.json. Do not edit by hand. */',
    '',
    `export const GOOGLE_HEBREW_FONTS_AS_OF = '${asOf}'`,
    '',
    'export const GOOGLE_HEBREW_FONTS: readonly { family: string; category: string; weights: readonly number[] }[] = [',
    rows.join(',\n'),
    ']',
    ''
  ].join('\n')
}

async function fetchMetadata() {
  const res = await fetch(METADATA_URL, { signal: AbortSignal.timeout(30000) })
  if (!res.ok) throw new Error(`${METADATA_URL} answered ${res.status}`)
  // The answer may start with the ")]}'" guard line.
  return JSON.parse((await res.text()).replace(/^\)\]\}'/, ''))
}

async function main(args) {
  const curated = curatedFamilies(readFileSync(CURATED_FILE, 'utf8'))
  const isCheck = args.includes('--check')
  const catalog = isCheck
    ? JSON.parse(readFileSync(CATALOG_FILE, 'utf8'))
    : { asOf: new Date().toISOString().slice(0, 10), fonts: hebrewFamilies(await fetchMetadata()) }
  const problems = catalogProblems(catalog, curated)
  if (problems.length) throw new Error(`menu font catalog:\n  ${problems.join('\n  ')}`)
  if (!isCheck) {
    writeFileSync(CATALOG_FILE, catalogText(catalog), 'utf8')
    writeFileSync(MODULE_FILE, moduleText(catalog), 'utf8')
  } else if (readFileSync(MODULE_FILE, 'utf8').replace(/\r\n/g, '\n') !== moduleText(catalog)) {
    throw new Error('google-hebrew-fonts.generated.ts does not match the JSON file: run the refresh')
  }
  console.log(`menu font catalog ${isCheck ? 'ok' : 'written'}: ${catalog.fonts.length} families, as of ${catalog.asOf}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.message)
    process.exitCode = 1
  })
}
