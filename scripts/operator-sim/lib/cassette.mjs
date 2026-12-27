// Plan 1015: the recorded model answers of one eval file, by case and phrasing number and in order (not by a hash of
// the request, so a change of the prompt never makes them stale).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname } from 'node:path'

const SOURCES = ['scripted', 'standin', 'gemini']

/** A value that a matcher accepts, for an answer made from the expectations. */
function concrete(expected) {
  if (Array.isArray(expected)) return expected.map(concrete)
  if (expected === null || typeof expected !== 'object') return expected
  if ('$contains' in expected) return expected.$contains
  if ('$oneOf' in expected) return concrete(expected.$oneOf[0])
  if ('$any' in expected) return 'x'
  if ('$regex' in expected) throw new Error('a scripted answer cannot be made from $regex; use $contains or $oneOf')
  return Object.fromEntries(Object.entries(expected).map(([key, value]) => [key, concrete(value)]))
}

/** `load_skill` of the skill, one answer per expected tool, then a text; with `then` a question of its own turn first. */
export function scriptedFromCase(evalCase, skill) {
  const load = evalCase.loadSkill === false ? [] : [{ calls: [{ name: 'load_skill', args: { id: skill } }] }]
  return [
    ...(evalCase.then === undefined ? [] : [...load, { text: 'יש עוד פרטים?' }]),
    ...load,
    ...(evalCase.expectTools ?? []).map(({ name, args }) => ({ calls: [{ name, args: concrete(args ?? {}) }] })),
    { text: evalCase.expectReply === undefined ? 'ok' : String(concrete(evalCase.expectReply)) },
  ]
}

const isAnswer = answer => (Array.isArray(answer?.calls)
  ? answer.calls.length > 0 && answer.calls.every(call => typeof call?.name === 'string')
  : typeof answer?.text === 'string')

/** @returns `{ skill, source, cases: { '<caseId>#<n>': [answer…] } }`; throws an error that names the file. */
export function readCassette(file) {
  const name = basename(file)
  let cassette
  try {
    cassette = JSON.parse(readFileSync(file, 'utf8'))
  } catch (err) {
    throw new Error(`${name}: ${err.code === 'ENOENT' ? 'no recorded answers' : 'not JSON'}`)
  }
  if (!SOURCES.includes(cassette?.source)) throw new Error(`${name}: unknown source`)
  const bad = Object.entries(cassette.cases ?? {})
    .find(([, answers]) => !Array.isArray(answers) || !answers.every(isAnswer))
  if (bad) throw new Error(`${name}: ${bad[0]}: an answer holds calls or a text`)
  return cassette
}

export function writeCassette(file, cassette) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(cassette, null, 2) + '\n')
}
