// Plan 1015: the scenario eval file (server/operator/evals/<skill-id>.yaml): reading, checking and matching values.
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import yaml from 'js-yaml'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
export const EVALS_DIR = join(ROOT, 'server/operator/evals')

const SAY_MIN = 3
const SAY_MAX = 5
const TOOLS_MAX = 4
const HEBREW = /[\u0590-\u05FF]/
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const MATCHERS = ['$contains', '$regex', '$any', '$oneOf']

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const matcherOf = value => (isObject(value) ? Object.keys(value).find(key => key.startsWith('$')) : undefined)

/**
 * @returns `{ ok: true }`, or `{ ok: false, path }` with the dotted path of the first difference ('' = the value itself).
 * An object matches when it holds the expected keys; a list must be equal, item by item in order.
 */
export function matchValue(expected, actual, path = '') {
  const fail = { ok: false, path }
  const matcher = matcherOf(expected)
  if (matcher !== undefined) {
    const wanted = expected[matcher]
    let ok = false
    if (matcher === '$any') ok = actual !== undefined
    else if (matcher === '$contains') ok = typeof actual === 'string' && actual.includes(wanted)
    else if (matcher === '$regex') ok = typeof actual === 'string' && new RegExp(wanted).test(actual)
    else if (matcher === '$oneOf') ok = wanted.some(one => matchValue(one, actual).ok)
    return ok ? { ok: true } : fail
  }
  const at = key => (path ? `${path}.${key}` : String(key))
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) return fail
    for (const [index, item] of expected.entries()) {
      if (!matchValue(item, actual[index], at(index)).ok) return fail
    }
    return { ok: true }
  }
  if (isObject(expected)) {
    if (!isObject(actual)) return fail
    for (const [key, value] of Object.entries(expected)) {
      const found = matchValue(value, actual[key], at(key))
      if (!found.ok) return found
    }
    return { ok: true }
  }
  return isDeepStrictEqual(expected, actual) ? { ok: true } : fail
}

/** Throws unless every `$` key inside `value` is a matcher used on its own with a fitting argument. */
function checkMatchers(value, fail) {
  if (Array.isArray(value)) return value.forEach(inner => checkMatchers(inner, fail))
  if (!isObject(value)) return
  const matcher = matcherOf(value)
  if (matcher === undefined) return Object.values(value).forEach(inner => checkMatchers(inner, fail))
  if (!MATCHERS.includes(matcher)) fail(`unknown matcher ${matcher}`)
  if (Object.keys(value).length !== 1) fail(`the matcher ${matcher} stands alone`)
  const given = value[matcher]
  if ((matcher === '$contains' || matcher === '$regex') && typeof given !== 'string') fail(`${matcher} takes a text`)
  if (matcher === '$oneOf' && !(Array.isArray(given) && given.length > 0)) fail('$oneOf takes a list')
  if (matcher === '$regex') {
    try {
      new RegExp(given)
    } catch {
      fail('$regex is not a pattern')
    }
  }
}

function checkKeys(object, allowed, what, fail) {
  if (!isObject(object)) fail(`${what} is not a map`)
  const unknown = Object.keys(object).find(key => !allowed.includes(key))
  if (unknown !== undefined) fail(`unknown key ${unknown} in ${what}`)
}

function listOf(value, what, fail) {
  if (value === undefined) return []
  if (!Array.isArray(value)) fail(`${what} is not a list`)
  return value
}

/** A `{ name, args? }` entry of `expectTools` or `forbidTools`. */
function toolEntry(entry, what, fail) {
  checkKeys(entry, what === 'expectTools' ? ['name', 'args', 'anyOrder'] : ['name', 'args'], what, fail)
  if (entry.anyOrder !== undefined && typeof entry.anyOrder !== 'boolean') fail('anyOrder is not a boolean')
  if (typeof entry.name !== 'string' || !entry.name) fail(`an entry of ${what} has no name`)
  if (entry.args !== undefined) {
    if (!isObject(entry.args)) fail(`the args of ${what} are not a map`)
    checkMatchers(entry.args, fail)
  }
  return entry
}

function dataRow(row, fail) {
  checkKeys(row, ['collection', 'where', 'has', 'count'], 'expectData', fail)
  if (typeof row.collection !== 'string' || !row.collection) fail('an expectData row has no collection')
  if (!isObject(row.where)) fail('an expectData row has no where')
  if (row.has !== undefined) {
    if (!isObject(row.has)) fail('has is not a map')
    checkMatchers(row.has, fail)
  }
  if (row.count !== undefined && !(Number.isInteger(row.count) && row.count >= 0)) fail('count is a whole number')
  return row
}

/** `after`: one record card; `$saved` elsewhere in the case stands for the id of what it saved. */
function afterCard(card, fail) {
  checkKeys(card, ['action', 'type', 'targetId', 'fields'], 'after', fail)
  const named = ['action', 'type', 'targetId'].every(key => typeof card[key] === 'string' && card[key])
  if (!named || !isObject(card.fields)) fail('after holds an action, a type, a targetId and fields')
}

function parseCase(raw, fileName, seen) {
  const id = isObject(raw) && typeof raw.id === 'string' ? raw.id : undefined
  const fail = reason => { throw new Error(`${fileName}: ${id ?? 'file'}: ${reason}`) }
  const keys = [
    'id', 'say', 'then', 'noSkill', 'holdout', 'expectTools', 'expectData', 'forbidTools', 'expectReply', 'confirm', 'after',
  ]
  checkKeys(raw, keys, 'a case', fail)
  if (!id) fail('a case has no id')
  if (!KEBAB.test(id)) fail('the id is not kebab-case')
  if (seen.has(id)) fail('duplicate id')
  seen.add(id)

  const say = listOf(raw.say, 'say', fail)
  if (say.length < SAY_MIN || say.length > SAY_MAX) fail(`say holds ${SAY_MIN} to ${SAY_MAX} phrasings`)
  if (!say.every(text => typeof text === 'string' && HEBREW.test(text))) fail('every say is a Hebrew text')

  if (raw.then !== undefined && !(typeof raw.then === 'string' && HEBREW.test(raw.then))) fail('then is a Hebrew text')
  if (raw.noSkill !== undefined && typeof raw.noSkill !== 'boolean') fail('noSkill is not a boolean')
  if (raw.holdout !== undefined && typeof raw.holdout !== 'boolean') fail('holdout is not a boolean')

  const expectTools = listOf(raw.expectTools, 'expectTools', fail).map(entry => toolEntry(entry, 'expectTools', fail))
  if (expectTools.length > TOOLS_MAX) fail(`at most ${TOOLS_MAX} expectTools`)

  const forbidTools = listOf(raw.forbidTools, 'forbidTools', fail)
    .map(entry => (typeof entry === 'string' ? { name: entry } : toolEntry(entry, 'forbidTools', fail)))
  const expectData = listOf(raw.expectData, 'expectData', fail).map(row => dataRow(row, fail))

  if (raw.expectReply !== undefined) checkMatchers(raw.expectReply, fail)
  if (raw.confirm !== undefined && typeof raw.confirm !== 'boolean') fail('confirm is not a boolean')

  // Plan 1055: a card that is saved before the phrasing, as the job the member just finished.
  if (raw.after !== undefined) afterCard(raw.after, fail)

  return {
    id, say, expectTools, expectData, forbidTools,
    after: raw.after,
    then: raw.then,
    noSkill: raw.noSkill ?? false,
    holdout: raw.holdout ?? false,
    expectReply: raw.expectReply,
    confirm: raw.confirm ?? expectData.length > 0,
  }
}

/** @returns `{ skill, fixture, fileName, cases }`. Throws an error that names the file and the case id (or `file`). */
export function parseEvalFile(text, fileName, { seen = new Set() } = {}) {
  const fail = reason => { throw new Error(`${fileName}: file: ${reason}`) }
  let doc
  try {
    doc = yaml.load(text)
  } catch (err) {
    fail(`not YAML (${err.reason ?? 'parse error'})`)
  }
  checkKeys(doc, ['skill', 'fixture', 'cases'], 'the file', fail)
  if (typeof doc.skill !== 'string' || !doc.skill) fail('no skill')
  if (typeof doc.fixture !== 'string' || !doc.fixture) fail('no fixture')
  const cases = listOf(doc.cases, 'cases', fail)
  if (cases.length === 0) fail('no cases')
  return { skill: doc.skill, fixture: doc.fixture, fileName, cases: cases.map(one => parseCase(one, fileName, seen)) }
}

/** The skill ids the assistant has (plan 1013), as an owner sees them. */
function knownSkills() {
  const { skillIndex } = createRequire(import.meta.url)(join(ROOT, 'server/operator/skills.js'))
  return skillIndex({ role: 'owner' }).map(skill => skill.id)
}

/** Every `*.yaml` of the folder, by file name; case ids are unique across them. */
export function loadEvalFiles(dir = EVALS_DIR, { skills = knownSkills() } = {}) {
  const seen = new Set()
  return readdirSync(dir)
    .filter(name => name.endsWith('.yaml'))
    .sort()
    .map(name => {
      const file = parseEvalFile(readFileSync(join(dir, name), 'utf8'), name, { seen })
      if (!skills.includes(file.skill)) throw new Error(`${name}: file: unknown skill ${file.skill}`)
      return file
    })
}
