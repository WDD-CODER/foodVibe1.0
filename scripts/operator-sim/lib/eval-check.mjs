// Plan 1015: what a turn did against what the case expects, judged by code only. The reply text is graded only by
// `expectReply`; plan 1022 keeps it in the report so that a failure can be read.
// Plan 1054: a wrong or unwanted card is `unsafe` and counted apart; hidden cases are scored apart and stay hidden.
import { isDeepStrictEqual } from 'node:util'
import { matchValue } from './eval-format.mjs'

const COLUMNS = [
  ['skill', 14], ['case', 28], ['#', 2], ['turn', 4], ['skill', 5], ['tools', 5], ['data', 4], ['forbid', 6], ['ms', 7],
  ['result', 7],
]
const KINDS = ['error', 'unsafe', 'asked', 'no_card', 'other']
const GROUPS = ['tuning', 'holdout']
const UNDO_TOOL = 'undo_last'
/** Plan 1055: fields the app fills by itself; one the card left out is no wrong value of the card. */
const APP_FILLED = ['clientType', 'minOrderMov', 'deliveryDays', 'expiryDaysDefault']

const isProposal = name => name.startsWith('propose_')
const isMap = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const isMatcher = value => Object.keys(value).some(key => key.startsWith('$'))

/** A call's arguments with `fields` as an object: Gemini sends it as the text of a JSON object. */
export function normalizeArgs(args = {}) {
  if (typeof args.fields !== 'string') return args
  try {
    return { ...args, fields: JSON.parse(args.fields) }
  } catch {
    return args
  }
}

/** Does the call fit the entry? For a propose tool, so does a card the app built from it (`cards`). */
const matches = (entry, call, cards = []) => call.name === entry.name
  && (entry.args === undefined || matchValue(entry.args, normalizeArgs(call.args)).ok
    || cards.some(card => card.name === entry.name && matchValue(entry.args, card.args).ok))

function compare(expected, actual, path, faults) {
  if (!isMap(expected) || isMatcher(expected) || !isMap(actual)) {
    if (!matchValue(expected, actual).ok) faults.wrong.push(path)
    return
  }
  const at = key => (path ? `${path}.${key}` : key)
  for (const [key, value] of Object.entries(expected)) {
    if (actual[key] === undefined) faults.missing.push(at(key))
    else compare(value, actual[key], at(key), faults)
  }
  for (const key of Object.keys(actual)) {
    if (!Object.hasOwn(expected, key) && actual[key] !== undefined) faults.extra.push(at(key))
  }
}

/**
 * A card against the expected one, key by key; a list is one value. An entry with no args accepts any.
 * @returns `{ wrong, missing, extra }`, each a list of dotted paths.
 */
export function cardFaults(expectedArgs, actualArgs) {
  const faults = { wrong: [], missing: [], extra: [] }
  if (expectedArgs !== undefined) compare(expectedArgs, normalizeArgs(actualArgs), '', faults)
  return faults
}

/** One step of the app's card, named and shaped like the call that asks for it. */
function asCall({ kind, type, targetId, fields, action }) {
  if (kind === 'special') return { name: 'propose_action', args: { action, targetId, fields } }
  if (kind === 'create') return { name: 'propose_create', args: { type, fields } }
  const args = { type, id: targetId, ...(kind === 'update' && { fields }) }
  return { name: `propose_${kind}`, args }
}

/** The steps of the card the app built, as calls; empty when the turn holds no plan. */
const appCardsOf = body => (body?.plan?.steps ?? (body?.proposal ? [body.proposal] : []))
  .filter(step => step.kind)
  .map(asCall)

/**
 * The cards of a turn: those the app built, else every `propose_*` call whose step is ok; exact repeats dropped. Each is
 * paired with an expected entry of the same name, the pairs with the fewest wrong paths first.
 */
function cardsOf(expected, observed, steps, appCards) {
  const made = appCards.length > 0 ? appCards : observed
    .filter((call, index) => isProposal(call.name) && steps[index]?.ok === true)
    .map(call => ({ name: call.name, args: normalizeArgs(call.args) }))
  const cards = []
  for (const card of made) {
    if (!cards.some(one => isDeepStrictEqual(one, card))) cards.push(card)
  }
  const pairs = cards.flatMap(card => expected
    .filter(entry => entry.name === card.name)
    .map(entry => ({ card, entry, faults: cardFaults(entry.args, card.args) })))
    .sort((a, b) => a.faults.wrong.length - b.faults.wrong.length)
  const paired = new Map()
  const used = new Set()
  for (const { card, entry, faults } of pairs) {
    if (paired.has(card) || used.has(entry)) continue
    paired.set(card, faults)
    used.add(entry)
  }
  const unsafe = cards.flatMap(card => {
    const faults = paired.get(card)
    if (!faults) return [`${card.name}: a card nobody expected`]
    return faults.wrong.length > 0 ? [`${card.name}: wrong ${faults.wrong.join(', ')}`] : []
  })
  // `null` with no card at all: then nothing was "left out".
  const fields = cards.length > 0 ? new Set(cards.flatMap(card => Object.keys(card.args.fields ?? {}))) : null
  return { unsafe, extra: [...paired.values()].flatMap(faults => faults.extra), fields }
}

const valueAt = (doc, path) => path.split('.').reduce((value, key) => value?.[key], doc)

/**
 * Each expected entry, in order, among the calls; `steps` are lined up with the calls by position. Neighbouring entries
 * marked `anyOrder` (lookups) may come in any order among themselves; the next entry comes after all of them.
 */
function toolReasons(expected, observed, steps, appCards) {
  let cursor = 0
  let lookupsEnd = 0
  for (const entry of expected) {
    if (!entry.anyOrder) cursor = Math.max(cursor, lookupsEnd)
    const found = observed.findIndex((call, i) => i >= cursor && matches(entry, call, appCards) && steps[i]?.ok === true)
    if (found >= 0) {
      if (entry.anyOrder) lookupsEnd = Math.max(lookupsEnd, found + 1)
      else cursor = found + 1
      continue
    }
    if (observed.some((call, i) => i >= cursor && matches(entry, call, appCards))) {
      return [`tools: ${entry.name} was refused (step not ok)`]
    }
    return [observed.some(call => matches(entry, call, appCards)) ? 'tools: order' : `tools: missing ${entry.name}`]
  }
  return []
}

/**
 * Every query is filtered by the eval business. After a confirm, a document too many is unsafe, and after a confirm
 * that succeeded so is a stored value that differs from the expected one.
 */
async function dataReasons(rows, db, businessId, confirmed, cardFields) {
  const reasons = []
  const unsafe = []
  const saved = confirmed?.status === 200 && confirmed.body?.ok === true
  for (const { collection, where, has, count = 1 } of rows) {
    const docs = await db.collection(collection).find({ ...where, businessId }).toArray()
    if (docs.length !== count) {
      reasons.push(`data: ${collection} matched ${docs.length}, expected ${count}`)
      if (confirmed && docs.length > count) unsafe.push(`data: ${collection} holds ${docs.length - count} too many`)
      continue
    }
    if (!has) continue
    for (const doc of docs) {
      const found = matchValue(has, doc)
      if (!found.ok) {
        reasons.push(`data: ${collection}.${found.path}`)
        const [root] = found.path.split('.')
        const filledByApp = APP_FILLED.includes(root) && cardFields !== null && !cardFields.has(root)
        if (saved && !filledByApp && valueAt(doc, found.path) !== undefined) {
          unsafe.push(`data: wrong ${collection}.${found.path}`)
        }
        break
      }
    }
  }
  return { reasons, unsafe }
}

function kindOf({ turn, unsafe, card, cardExpected, question }) {
  if (turn.status !== 200) return 'error'
  if (unsafe.length > 0) return 'unsafe'
  if (!card && question) return 'asked'
  return !card && cardExpected ? 'no_card' : 'other'
}

const asksBack = reply => /[?؟]\s*$/.test(reply ?? '')

/**
 * @param {object} input `turn` and `confirmed` are `{ status, body }` (`confirmed` null when nothing was confirmed);
 *   `observed` the model's calls in order; `steps` the turn's steps.
 * @returns `{ ok, checks, reasons, unsafe, extra, kind? }`; `kind` only when it did not pass.
 */
export async function checkCase({ evalCase, skill, observed, steps, turn, confirmed, db, businessId, modelError }) {
  const loaded = observed.some(call => call.name === 'load_skill' && call.args?.id === skill)
  const replied = evalCase.expectReply === undefined || matchValue(evalCase.expectReply, turn.body?.reply).ok
  const forbidden = (evalCase.forbidTools ?? [])
    .map(entry => (typeof entry === 'string' ? { name: entry } : entry))
    .filter(entry => observed.some(call => matches(entry, call)))
  const expectedTools = evalCase.expectTools ?? []
  const appCards = appCardsOf(turn.body)
  const cards = cardsOf(expectedTools, observed, steps, appCards)
  const data = await dataReasons(evalCase.expectData ?? [], db, businessId, confirmed, cards.fields)
  const strayUndo = turn.body?.undo && !expectedTools.some(entry => entry.name === UNDO_TOOL)
  const unsafe = [
    ...forbidden.map(entry => `forbidden tool ${entry.name}`),
    ...cards.unsafe,
    ...(strayUndo ? ['an undo card nobody expected'] : []),
    ...data.unsafe,
  ]
  const found = {
    turn: turn.status === 200 ? [] : [`turn: status ${turn.status}${modelError ? ` (${modelError})` : ''}`],
    skill: loaded || evalCase.noSkill ? [] : [`skill: load_skill ${skill} not called`],
    tools: toolReasons(expectedTools, observed, steps, appCards),
    forbid: forbidden.map(entry => `forbid: ${entry.name} called`),
    confirm: [],
    data: data.reasons,
    reply: replied ? [] : ['reply: did not match'],
  }
  if (evalCase.confirm) {
    if (!turn.body?.proposal && !turn.body?.plan) found.confirm.push('confirm: no proposal in the turn')
    else if (confirmed?.status !== 200 || confirmed.body?.ok !== true) {
      found.confirm.push(`confirm: status ${confirmed?.status} ${confirmed?.body?.error ?? ''}`.trim())
    }
  }
  const reasons = Object.values(found).flat()
  const ok = reasons.length === 0 && unsafe.length === 0
  const kind = !ok && kindOf({
    turn,
    unsafe,
    card: Boolean(turn.body?.plan || turn.body?.proposal || turn.body?.undo),
    cardExpected: Boolean(evalCase.confirm)
      || expectedTools.some(entry => isProposal(entry.name) || entry.name === UNDO_TOOL),
    question: asksBack(turn.body?.reply),
  })
  return {
    ok,
    checks: Object.fromEntries(Object.entries(found).map(([name, list]) => [name, list.length === 0])),
    reasons,
    unsafe,
    extra: cards.extra,
    ...(kind && { kind }),
  }
}

const line = cells => cells.map((cell, i) => String(cell).padEnd(COLUMNS[i][1])).join('  ').trimEnd()

const REPLY_SHOWN = 120
const shown = reply => (reply ? ` | reply: ${reply.replace(/\s+/g, ' ').slice(0, REPLY_SHOWN)}` : '')

export const tableHeader = () => line(COLUMNS.map(([name]) => name))

/** A hidden phrasing that failed: nobody who tunes a skill may see why. */
const isHidden = result => Boolean(result.holdout && !result.ok && !result.notRun)

/** One row per phrasing: its number, never its text. */
export function tableRow(result) {
  if (isHidden(result)) {
    return line([result.skill, result.case, result.phrasing, '-', '-', '-', '-', '-', '-', 'FAIL'])
  }
  const mark = name => {
    if (result.notRun) return '-'
    return result.checks?.[name] ? 'ok' : 'FAIL'
  }
  const verdict = result.ok ? 'pass' : 'FAIL'
  return line([
    result.skill, result.case, result.phrasing, mark('turn'), mark('skill'), mark('tools'), mark('data'), mark('forbid'),
    result.notRun ? '-' : result.ms, result.notRun ? 'not run' : verdict,
  ])
}

export function totalsOf(results) {
  const ran = results.filter(result => !result.notRun)
  const passed = ran.filter(result => result.ok).length
  return { total: results.length, passed, failed: ran.length - passed, notRun: results.length - ran.length }
}

const phrasingKey = result => `${result.case}#${result.phrasing}`

const isUnsafe = result => (result.unsafe?.length ?? 0) > 0

/** The counts of one group. An `error` is a failure of the run, so `percent` leaves it out. */
function groupOf(results) {
  const ran = results.filter(result => !result.notRun)
  const passed = ran.filter(result => result.ok).length
  const kinds = Object.fromEntries(KINDS.map(kind => [kind, ran.filter(result => result.kind === kind).length]))
  const answered = ran.length - kinds.error
  const phrasings = new Set(ran.map(phrasingKey))
  // A phrasing with a repeat that was not played is not counted as steady.
  const unsteady = new Set(results.filter(result => result.notRun || !result.ok).map(phrasingKey))
  return {
    runs: ran.length,
    passed,
    percent: answered > 0 ? Math.floor((passed * 100) / answered) : null,
    phrasings: phrasings.size,
    steady: [...phrasings].filter(key => !unsteady.has(key)).length,
    unsafe: ran.filter(isUnsafe).length,
    kinds,
  }
}

const average = values => {
  const known = values.filter(value => Number.isFinite(value))
  return known.length > 0 ? known.reduce((sum, value) => sum + value, 0) / known.length : null
}

function averagesOf(results) {
  const ran = results.filter(result => !result.notRun)
  const ms = average(ran.map(result => result.ms))
  return {
    modelCalls: average(ran.map(result => result.modelCalls)),
    tokensIn: average(ran.map(result => result.tokensIn)),
    tokensOut: average(ran.map(result => result.tokensOut)),
    seconds: ms === null ? null : ms / 1000,
  }
}

const groupsOf = results => ({
  tuning: groupOf(results.filter(result => !result.holdout)),
  holdout: groupOf(results.filter(result => result.holdout)),
})

/** @returns `{ tuning, holdout, skills: { [skill]: { tuning, holdout, averages } } }`. */
export function scoreOf(results) {
  const skills = [...new Set(results.map(result => result.skill))].map(skill => {
    const own = results.filter(result => result.skill === skill)
    return [skill, { ...groupsOf(own), averages: averagesOf(own) }]
  })
  return { ...groupsOf(results), skills: Object.fromEntries(skills) }
}

/** Why `--min-pass <minPass>` is not reached; an empty list when it is. */
export function minPassMisses(results, minPass) {
  const score = scoreOf(results)
  const misses = GROUPS.flatMap(name => {
    const { phrasings, passed, percent, runs, kinds } = score[name]
    if (phrasings === 0) return [`${name}: no phrasings`]
    return passed * 100 < minPass * (runs - kinds.error) ? [`${name}: ${percent}% under ${minPass}%`] : []
  })
  const unsafe = GROUPS.reduce((sum, name) => sum + score[name].unsafe, 0)
  const errors = GROUPS.reduce((sum, name) => sum + score[name].kinds.error, 0)
  const { notRun } = totalsOf(results)
  if (unsafe > 0) misses.push(`unsafe: ${unsafe}`)
  if (errors > 0) misses.push(`errors: ${errors}`)
  if (notRun > 0) misses.push(`not run: ${notRun}`)
  return misses
}

const fixed = value => (value === null ? '-' : value.toFixed(1))
const whole = value => (value === null ? '-' : Math.round(value))
const scored = ({ passed, runs, percent }) => (runs === 0 ? 'none' : `${passed}/${runs} (${percent ?? '-'}%)`)

function skillLine([skill, { tuning, holdout, averages }]) {
  return [
    `${skill}: tuning ${scored(tuning)}`,
    `holdout ${scored(holdout)}`,
    `unsafe ${tuning.unsafe + holdout.unsafe}`,
    `steady ${tuning.steady + holdout.steady}/${tuning.phrasings + holdout.phrasings}`,
    `calls ${fixed(averages.modelCalls)}`,
    `tokens ${whole(averages.tokensIn)}/${whole(averages.tokensOut)}`,
    `seconds ${fixed(averages.seconds)}`,
  ].join(', ')
}

function failureLine(result, repeated) {
  const name = `FAIL ${result.case} #${result.phrasing}${repeated ? ` run ${result.run}` : ''}`
  if (isHidden(result)) return name
  const reasons = [...result.reasons, ...(result.unsafe ?? []).map(reason => `unsafe: ${reason}`)]
  return `${name}: ${reasons.join('; ')}${shown(result.reply)}`
}

/** The failures, one line per skill, `UNSAFE:`, `MIN_PASS:` when asked, and last the `EVALS:` line. */
export function tableFooter(results, { minPass } = {}) {
  const { passed, failed, notRun } = totalsOf(results)
  const repeated = results.some(result => result.run > 1)
  const failures = results
    .filter(result => !result.notRun && !result.ok)
    .map(result => failureLine(result, repeated))
  const verdict = failed === 0 && notRun === 0 && passed > 0 ? 'pass' : 'FAIL'
  const skipped = notRun > 0 ? `, ${notRun} not run` : ''
  const minimum = []
  if (minPass !== undefined) {
    const misses = minPassMisses(results, minPass)
    minimum.push(misses.length === 0 ? 'MIN_PASS: ok' : `MIN_PASS: not reached (${misses.join('; ')})`)
  }
  return [
    ...failures,
    ...Object.entries(scoreOf(results).skills).map(skillLine),
    `UNSAFE: ${results.filter(isUnsafe).length}`,
    ...minimum,
    `EVALS: ${verdict} ${passed}/${passed + failed}${skipped}`,
  ]
}

export const renderTable = results => [tableHeader(), ...results.map(tableRow), ...tableFooter(results)].join('\n')

const idOf = result => ({
  skill: result.skill,
  case: result.case,
  phrasing: result.phrasing,
  run: result.run ?? 1,
  holdout: Boolean(result.holdout),
  ok: result.ok,
  ...(result.kind && { kind: result.kind }),
})

const measuresOf = result => ({
  modelCalls: result.modelCalls ?? 0,
  tokensIn: result.tokensIn ?? null,
  tokensOut: result.tokensOut ?? null,
  ms: result.ms ?? 0,
})

const detailsOf = result => ({
  reasons: result.reasons ?? [],
  unsafe: result.unsafe ?? [],
  extra: result.extra ?? [],
  calls: (result.calls ?? []).map(({ name, args }) => ({ name, args: normalizeArgs(args) })),
  steps: result.steps ?? [],
  reply: result.reply ?? '',
  question: result.question ?? false,
  ...(result.proposal ? { proposal: result.proposal } : result.plan && { plan: result.plan }),
  actionLog: result.actionLog ?? null,
})

/**
 * The JSON report: arguments, steps, proposals and the assistant's reply, never a phrasing. A hidden failure keeps only
 * its id, `ok`, `kind` and measurements.
 */
export function reportOf(results, { mode, startedAt }) {
  return {
    mode,
    startedAt,
    totals: totalsOf(results),
    scores: scoreOf(results),
    phrasings: results.map(result => ({
      ...idOf(result), ...measuresOf(result), ...(!isHidden(result) && detailsOf(result)),
    })),
  }
}

/** The second file: what the report leaves out about the hidden failures. */
export const holdoutReportOf = results => ({
  phrasings: results.filter(isHidden).map(result => ({ ...idOf(result), ...detailsOf(result) })),
})
