// Plan 1015: what a turn did against what the case expects, judged by code only. The reply text is graded only by
// `expectReply`; plan 1022 keeps it in the report so that a failure can be read.
import { matchValue } from './eval-format.mjs'

const COLUMNS = [
  ['skill', 14], ['case', 28], ['#', 2], ['turn', 4], ['skill', 5], ['tools', 5], ['data', 4], ['forbid', 6], ['ms', 7],
  ['result', 7],
]

/** A call's arguments with `fields` as an object: Gemini sends it as the text of a JSON object. */
export function normalizeArgs(args = {}) {
  if (typeof args.fields !== 'string') return args
  try {
    return { ...args, fields: JSON.parse(args.fields) }
  } catch {
    return args
  }
}

const matches = (entry, call) => call.name === entry.name
  && (entry.args === undefined || matchValue(entry.args, normalizeArgs(call.args)).ok)

/**
 * Each expected entry, in order, among the calls; `steps` are lined up with the calls by position. Neighbouring entries
 * marked `anyOrder` (lookups) may come in any order among themselves; the next entry comes after all of them.
 */
function toolReasons(expected, observed, steps) {
  let cursor = 0
  let lookupsEnd = 0
  for (const entry of expected) {
    if (!entry.anyOrder) cursor = Math.max(cursor, lookupsEnd)
    const found = observed.findIndex((call, i) => i >= cursor && matches(entry, call) && steps[i]?.ok === true)
    if (found >= 0) {
      if (entry.anyOrder) lookupsEnd = Math.max(lookupsEnd, found + 1)
      else cursor = found + 1
      continue
    }
    if (observed.some((call, i) => i >= cursor && matches(entry, call))) {
      return [`tools: ${entry.name} was refused (step not ok)`]
    }
    return [observed.some(call => matches(entry, call)) ? 'tools: order' : `tools: missing ${entry.name}`]
  }
  return []
}

/** Every query is filtered by the eval business. */
async function dataReasons(rows, db, businessId) {
  const reasons = []
  for (const { collection, where, has, count = 1 } of rows) {
    const docs = await db.collection(collection).find({ ...where, businessId }).toArray()
    if (docs.length !== count) {
      reasons.push(`data: ${collection} matched ${docs.length}, expected ${count}`)
      continue
    }
    if (!has) continue
    for (const doc of docs) {
      const found = matchValue(has, doc)
      if (!found.ok) {
        reasons.push(`data: ${collection}.${found.path}`)
        break
      }
    }
  }
  return reasons
}

/**
 * @param {object} input `turn` and `confirmed` are `{ status, body }` (`confirmed` null when nothing was confirmed);
 *   `observed` the model's calls in order; `steps` the turn's steps.
 * @returns `{ ok, checks, reasons }`.
 */
export async function checkCase({ evalCase, skill, observed, steps, turn, confirmed, db, businessId }) {
  const loaded = observed.some(call => call.name === 'load_skill' && call.args?.id === skill)
  const replied = evalCase.expectReply === undefined || matchValue(evalCase.expectReply, turn.body?.reply).ok
  const found = {
    turn: turn.status === 200 ? [] : [`turn: status ${turn.status}`],
    skill: loaded || evalCase.noSkill ? [] : [`skill: load_skill ${skill} not called`],
    tools: toolReasons(evalCase.expectTools ?? [], observed, steps),
    forbid: (evalCase.forbidTools ?? [])
      .map(entry => (typeof entry === 'string' ? { name: entry } : entry))
      .filter(entry => observed.some(call => matches(entry, call)))
      .map(entry => `forbid: ${entry.name} called`),
    confirm: [],
    data: await dataReasons(evalCase.expectData ?? [], db, businessId),
    reply: replied ? [] : ['reply: did not match'],
  }
  if (evalCase.confirm) {
    if (!turn.body?.proposal && !turn.body?.plan) found.confirm.push('confirm: no proposal in the turn')
    else if (confirmed?.status !== 200 || confirmed.body?.ok !== true) {
      found.confirm.push(`confirm: status ${confirmed?.status} ${confirmed?.body?.error ?? ''}`.trim())
    }
  }
  const reasons = Object.values(found).flat()
  return {
    ok: reasons.length === 0,
    checks: Object.fromEntries(Object.entries(found).map(([name, list]) => [name, list.length === 0])),
    reasons,
  }
}

const line = cells => cells.map((cell, i) => String(cell).padEnd(COLUMNS[i][1])).join('  ').trimEnd()

const REPLY_SHOWN = 120
const shown = reply => (reply ? ` | reply: ${reply.replace(/\s+/g, ' ').slice(0, REPLY_SHOWN)}` : '')

export const tableHeader = () => line(COLUMNS.map(([name]) => name))

/** One row per phrasing: its number, never its text. */
export function tableRow(result) {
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

/** The reasons of the failed phrasings, then the `EVALS:` line. */
export function tableFooter(results) {
  const { passed, failed, notRun } = totalsOf(results)
  const reasons = results
    .filter(result => !result.notRun && !result.ok)
    .map(result => `FAIL ${result.case} #${result.phrasing}: ${result.reasons.join('; ')}${shown(result.reply)}`)
  const verdict = failed === 0 && notRun === 0 && passed > 0 ? 'pass' : 'FAIL'
  const skipped = notRun > 0 ? `, ${notRun} not run` : ''
  return [...reasons, `EVALS: ${verdict} ${passed}/${passed + failed}${skipped}`]
}

export const renderTable = results => [tableHeader(), ...results.map(tableRow), ...tableFooter(results)].join('\n')

/** The JSON report: arguments, steps, proposals and the assistant's reply, never a phrasing. */
export function reportOf(results, { mode, startedAt }) {
  return {
    mode,
    startedAt,
    totals: totalsOf(results),
    phrasings: results.map(result => ({
      skill: result.skill,
      case: result.case,
      phrasing: result.phrasing,
      ok: result.ok,
      reasons: result.reasons ?? [],
      calls: (result.calls ?? []).map(({ name, args }) => ({ name, args: normalizeArgs(args) })),
      steps: result.steps ?? [],
      reply: result.reply ?? '',
      question: result.question ?? false,
      ...(result.proposal ? { proposal: result.proposal } : result.plan && { plan: result.plan }),
      actionLog: result.actionLog ?? null,
      ms: result.ms ?? 0,
    })),
  }
}
