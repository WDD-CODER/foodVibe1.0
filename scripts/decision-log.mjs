/**
 * Decision log — records the decisions the Human graded wrong, finds repeated mistakes, and keeps the short rules file
 * builders read (docs/agent/decision-review.md).
 *
 *   node scripts/decision-log.mjs learn   --reply "<the Human's whole reply>"
 *       prints `LEARNING: record …` when the reply grades something wrong (a `✗` or a `failed:` card), else
 *       `LEARNING: nothing to record`. No model call: this is the gate in front of the learning step.
 *   node scripts/decision-log.mjs add     --reply "<graded reply>" --decisions <list.json|-> [--plan NNN] [--date YYYY-MM-DD]
 *                                         [--kinds D3=slug,D5=slug] [--checker-miss D3=yes,D5=no] [--dir <folder>]
 *       reply: `decisions: ok`, or `D<n> ✗ <what I'd choose>` items (several: comma-separated; `C<n>` for a failed
 *       card). The list file is a JSON array of { id, plan, text }. Only ✗ items are written (one row each) to
 *       docs/brain/decision-log.md; a malformed reply is refused (exit 2) and nothing is written.
 *   node scripts/decision-log.mjs pending --plan <plan file> --out <list.json> [--dir <folder>]
 *       the plan's `- decision:` lines (## Execution Notes) with no `[graded D<n> ok|✗ YYYY-MM-DD]` tag, ordered removes,
 *       behaviour, seen and numbered on from the highest graded D<n>: one `D<n> · <text>` line each, then
 *       `DECISIONS: <n> to grade` or `DECISIONS: none to grade`; the list file is what `grade --decisions` reads (/ship).
 *   node scripts/decision-log.mjs grade   --run <name> --reply "<graded reply>" --decisions <list.json|-> [--date YYYY-MM-DD]
 *                                         [--mark <plan file>] [--dir <folder>]
 *       one JSON line per listed decision (ok ones too) in docs/brain/decision-grades.jsonl — never twice for one run + id;
 *       the seen: items (and a behaviour: item the triage called follow-up) also go to docs/brain/follow-ups.md.
 *       The list is the orchestrator's decisions with their triage fields, or /ship's `pending` list (no triage: `none`);
 *       --mark tags each graded line of the plan `[graded D<n> ok|✗ date]`, never twice. A malformed reply exits 2.
 *   node scripts/decision-log.mjs exception-list --run <name> [--plan <plan file>] [--cap 15] [--out <file>] [--dir <folder>]
 *       one numbered list (labels by exception): the run's own decisions (status.json selfDecided, advisor answers
 *       included, ids S<n>) with their undo line, then the decisions triage marked `ask` (D<n>); `seen:` items never
 *       shown; capped (default 15); with --plan, the plan's ungraded `- decision:` lines (/ship). Writes
 *       exception-list.json (beside status.json; --plan: .claude/sessions/exception-list-<run>.json) for `grade --list`.
 *   node scripts/decision-log.mjs grade   --run <name> --list <exception-list.json> (--reply "ok | <n> <words> · <m> <words>" | --no-reply)
 *       one row per listed item: named numbers ✗ with their words, the other shown items ok, listed but not shown (or
 *       --no-reply: every item) `unshown`, never ok; rows carry `source` (self | advisor | triage-ask). Never waits.
 *   node scripts/decision-log.mjs cards   --plan <plan file> --reply "ok: 1 2 · failed: 3 <what went wrong> · skipped: 4" [--run <name>]  [--slot <slot folder>]
 *       one row per named card (the plan's [human] / [ui] Done-when items, numbered) in docs/brain/card-outcomes.jsonl
 *   node scripts/decision-log.mjs note    --text "<the Human's note>" [--plan NNN] [--run <name>]
 *       the note as given, one row in docs/brain/validation-notes.jsonl
 *   node scripts/decision-log.mjs note    --design --family <id> --text "<the Human's design correction>" [--plan NNN] [--run <name>]
 *       one row in docs/brain/remarks/design.jsonl; a ✗ on an exception-list item tagged `[design:<family-id>]` writes the
 *       same row. From the 2nd remark of a family (defaults.suggestAfter) it prints `DEFAULTS: suggest design-<family> …`
 *       and the line proposed for the family's `when:` guidance — shown only.
 *   node scripts/decision-log.mjs note    --design --family <id> --accept-when "<line>"
 *       after the Human's `default yes design-<family>` (the default is `on`): adds the line to the family's `when:`.
 *   node scripts/decision-log.mjs stats   [--kind K] [--last N] [--dir <folder>]
 *       agreement between the recorded triage verdicts and the Human per kind (printed only)
 *   node scripts/decision-log.mjs follow-ups --open [--files a,b] [--dir <folder>]
 *       the follow-up rows no plan has taken yet (a `follow-up: <run> <id>` line under plans/), for those files
 *   node scripts/decision-log.mjs repeats [--min 2] [--dir <folder>]
 *       kinds that appear in the log at least twice (the learning step proposes a rule for each); a pending rule
 *       (` (pending — seen once)`) of such a kind is promoted — the suffix and its `[kind]` tag are dropped
 *   node scripts/decision-log.mjs rules   --check | --enforce | --add "<one rule line>" [--section builder|checkers|readiness|ui]
 *                                         [--pending --kind <slug>] [--dir <folder>]
 *       docs/brain/agent-rules.md has one section per role (`## builder`, `## checkers`, `## readiness`, `## ui`); each is
 *       capped at 30 lines and 2,400 characters (--check names a section that is over); --add refuses a rule that would
 *       exceed it (default section `builder`). A line that starts with `enforce:` goes to `## enforce candidates` (cap 10
 *       lines, never read by an agent); --enforce lists them.
 *   node scripts/decision-log.mjs lessons --check | --strip-legacy | --add --role <r> --text "<lesson>" --signal <cause key> --why "<w>"
 *                                         [--scope <globs>|"stage <name>"|-] [--source "runs r1,r2"|"grade D4"] [--date YYYY-MM-DD] [--dir <folder>]
 *       docs/brain/agent-lessons/<role>.md: a two-line header, then lesson lines (core/scripts/lib/lesson-rules.mjs)
 *       `- L<n>: <lesson> — role — scope — signal — source — added — why: …`. A lesson is proposed from counts, never one
 *       event; the same signal twice adds nothing; scope `-` lines are capped at 1,600 characters per role (exit 1,
 *       LESSON_CAP). --check also flags a legacy single-event line (`- <date> <run>: …`); --strip-legacy removes them.
 *   node scripts/decision-log.mjs case    --from D<n> --run <name> [--checker orch-check-bugs] [--dir <folder>]
 *       an eval-case scaffold for a checker miss (no model call): docs/agent-evals/cases/<checker>/<date>-<kind>/
 *
 * Node built-ins only. Exit 0 = ok, 1 = a cap or file problem, 2 = usage (malformed reply, bad flag).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { ALWAYS_CAP, formatLesson, parseLesson, isLegacy, addLessonLine, alwaysChars } from './lib/lesson-rules.mjs'

const VERDICTS = ['accept', 'ask', 'follow-up', 'noise']
const MAX_LINES = 30
const MAX_CHARS = 2400
const ENFORCE = 'enforce candidates'
const ENFORCE_LINES = 10
export const RULE_SECTIONS = ['builder', 'checkers', 'readiness', 'ui']
export const PENDING = ' (pending — seen once)'
export const LESSON_ROLES = ['readiness', 'builder', 'check-plan', 'check-bugs', 'check-rules', 'security', 'verify', 'ui', 'gate', 'planner']
const LESSONS_DIR = 'docs/brain/agent-lessons'
const CHECKERS = ['orch-check-plan', 'orch-check-bugs', 'orch-check-rules']
const GRADES = 'docs/brain/decision-grades.jsonl'
const FOLLOWUPS = 'docs/brain/follow-ups.md'
const LOG = 'docs/brain/decision-log.md'
const DESIGN = 'docs/brain/remarks/design.jsonl'
// The settings of the design remarks; the CLI lays the project's own over them (paths and defaults.suggestAfter).
const DESIGN_SETTINGS = { contract: 'docs/project/product-defaults.md', registry: 'docs/brain/component-families.md', suggestAfter: 2 }
const RULES = 'docs/brain/agent-rules.md'
const USAGE = 'usage: decision-log.mjs add --reply "decisions: ok | D<n> ✗ <what I\'d choose>[, D<m> ✗ …]" --decisions <list.json|->  (also: learn, repeats, rules --check|--add)'
const HEADER = [
  '| Date | Plan | Decision | Verdict | Human | Kind | Checker miss |',
  '| --- | --- | --- | --- | --- | --- | --- |',
]

/**
 * Agreement between the triage agent and the Human, from the grade rows (docs/brain/decision-grades.jsonl): a row
 * counts when the triage gave a verdict (not `none`) and the Human graded it; an `ask` agrees with `✗`, every other
 * verdict agrees with `ok`. Returns { kinds: { <kind>: { graded, agree, agreement } }, all: { last, graded, agree,
 * agreement } } — `all` covers the last `last` counted rows; `agreement` is a fraction, null with no rows.
 */
export function agreementStats(rows, { last = 50 } = {}) {
  const counted = (Array.isArray(rows) ? rows : []).filter((r) => r && VERDICTS.includes(r.triageVerdict) && (r.humanVerdict === 'ok' || r.humanVerdict === '✗'))
  const agrees = (r) => (r.triageVerdict === 'ask') === (r.humanVerdict === '✗')
  const tally = (list) => {
    const agree = list.filter(agrees).length
    return { graded: list.length, agree, agreement: list.length ? agree / list.length : null }
  }
  const kinds = {}
  for (const r of counted) (kinds[r.kind && r.kind !== '' ? r.kind : '-'] ??= []).push(r)
  return { kinds: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, tally(v)])), all: { last, ...tally(counted.slice(-last)) } }
}

/** The graded items of a reply, or { error }. `decisions: ok` -> { ok: true, items: [] }. */
export function parseReply(reply, knownIds) {
  const text = String(reply ?? '').trim()
  if (/^decisions:\s*ok\.?$/i.test(text)) return { ok: true, items: [] }
  const re = /([DC]\d+)\s*✗\s*([\s\S]*?)(?=\s*,?\s*[DC]\d+\s*✗|$)/g
  const items = []
  let consumed = ''
  for (const m of text.matchAll(re)) {
    const note = m[2].replace(/[\s,]+$/, '').trim()
    if (!note) return { error: `${m[1]} ✗ needs what you would choose after the mark` }
    if (knownIds && !knownIds.includes(m[1])) return { error: `${m[1]} is not in the list (${knownIds.join(', ')})` }
    items.push({ id: m[1], note })
    consumed += m[0]
  }
  if (!items.length) return { error: 'no `decisions: ok` and no `D<n> ✗ …` item found' }
  if (text.replace(/[\s,]/g, '') !== consumed.replace(/[\s,]/g, '')) return { error: 'text outside the `D<n> ✗ …` items' }
  const ids = items.map((i) => i.id)
  if (new Set(ids).size !== ids.length) return { error: 'a decision is graded twice' }
  return { ok: false, items }
}

// ---- a plan's decisions: the `- decision:` lines of its `## Execution Notes` ---------------------------------
// `unshown`: listed but never seen by the Human (past the cap, a `seen:` item, or no reply) — never listed again.
const GRADED_TAG = /\s*\[graded (D\d+) (ok|✗|unshown) \d{4}-\d{2}-\d{2}\]\s*$/
const TYPE_ORDER = ['removes', 'behaviour', 'seen']
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

/**
 * The `- decision:` items under `## Execution Notes` of a plan's text: { first, last, text, graded: { id, verdict } | null }
 * per item, `first` / `last` its line numbers (0-based; an indented line that does not start a new list item continues
 * it). `text` is the decision without the `- decision:` prefix and without its `[graded D<n> ok|✗ YYYY-MM-DD]` tag.
 */
export function planDecisions(planText) {
  const lines = String(planText ?? '').split(/\r?\n/)
  const out = []
  let inNotes = false
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    if (/^## /.test(l)) {
      inNotes = /^## Execution Notes\s*$/.test(l)
      continue
    }
    if (!inNotes) continue
    const m = /^- decision:\s*(.*)$/.exec(l)
    if (m) {
      out.push({ first: i, last: i, parts: [m[1]] })
      continue
    }
    const cur = out[out.length - 1]
    if (cur && cur.last === i - 1 && /^\s+\S/.test(l) && !/^\s*- /.test(l)) {
      cur.last = i
      cur.parts.push(l.trim())
    }
  }
  return out.map(({ first, last, parts }) => {
    const whole = squash(parts.join(' '))
    const tag = GRADED_TAG.exec(whole)
    return { first, last, text: squash(whole.replace(GRADED_TAG, '')), graded: tag ? { id: tag[1], verdict: tag[2] } : null }
  })
}

/** The ungraded decisions as a grade list, numbered on from the highest graded D<n>: removes, then behaviour, then seen. */
export function pendingDecisions(planText, plan = '') {
  const items = planDecisions(planText)
  let next = Math.max(0, ...items.filter((d) => d.graded).map((d) => Number(d.graded.id.slice(1)))) + 1
  const typeOf = (t) => /^\s*(behaviour|seen|removes):/i.exec(t)?.[1].toLowerCase() ?? 'behaviour'
  return items.filter((d) => !d.graded)
    .map((d, i) => ({ d, i, rank: TYPE_ORDER.indexOf(typeOf(d.text)) }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map(({ d }) => ({ id: `D${next++}`, plan: String(plan), text: d.text }))
}

/** The plan text with `[graded D<n> ok|✗ date]` appended to each ungraded item whose text matches a graded one; never twice. */
export function markGraded(planText, graded, date) {
  const lines = String(planText ?? '').split(/(?<=\n)/)
  // Same text twice in the plan: the items are taken in id order, one per line.
  const left = new Map()
  for (const g of [...graded].sort((a, b) => Number(String(a.id).slice(1)) - Number(String(b.id).slice(1)))) {
    const k = squash(g.text)
    left.set(k, [...(left.get(k) ?? []), g])
  }
  for (const d of planDecisions(planText)) {
    const g = !d.graded && left.get(d.text)?.shift()
    if (!g) continue
    const eol = /\r?\n$/.exec(lines[d.last])?.[0] ?? ''
    lines[d.last] = `${lines[d.last].slice(0, lines[d.last].length - eol.length).replace(/\s+$/, '')} [graded ${g.id} ${g.verdict} ${date}]${eol}`
  }
  return lines.join('')
}

// ---- labels by exception: one numbered list of what a run decided on its own and what triage asked, one reply ------
export const EXCEPTION_CAP = 15
export const EXCEPTION_HEAD = 'DECIDED OR ASKED THIS RUN — reply ok, or the wrong numbers with a few words (3 use formatMoney · 7 keep the old field)'
const decisionTypeOf = (d) => (['removes', 'behaviour', 'seen'].includes(d?.type) ? d.type : /^\s*(behaviour|seen|removes):/i.exec(String(d?.text ?? ''))?.[1].toLowerCase() ?? 'behaviour')

/** The self-decided entries with an id each: `S<n>` kept where given, the others numbered on from the highest, in order. */
export function selfDecidedWithIds(list) {
  const rows = (Array.isArray(list) ? list : []).filter((d) => d && typeof d === 'object')
  let next = Math.max(0, ...rows.map((d) => Number(/^S(\d+)$/.exec(String(d.id ?? ''))?.[1] ?? 0))) + 1
  return rows.map((d) => (/^S\d+$/.test(String(d.id ?? '')) ? { ...d } : { ...d, id: `S${next++}` }))
}

/**
 * The items of the exception list, in order: the run's own decisions (selfDecided, advisor answers included) with their
 * undo line, then the decisions triage marked `ask` (a `seen:` item never). Items already graded for the run (`graded`,
 * a Set of ids) are left out. Each item: { id, source: self | advisor | triage-ask, plan, kind, text, undo, verdict, type, line }.
 */
export function exceptionItems({ selfDecided = [], decisions = [] } = {}, graded = new Set()) {
  const out = []
  for (const d of selfDecidedWithIds(selfDecided)) {
    if (graded.has(d.id)) continue
    const advisor = /^advisor\b/i.test(String(d.kind ?? ''))
    const what = squash(d.what)
    const text = advisor || !String(d.kind ?? '').trim() ? what : `${squash(d.kind)}: ${what}`
    out.push({ id: d.id, source: advisor ? 'advisor' : 'self', plan: String(d.plan ?? ''), kind: String(d.kind ?? ''), text, undo: squash(d.undo), verdict: 'none', type: 'self',
      line: `[${advisor ? 'advisor' : 'decided'}] ${String(d.plan ?? '')} ${text}${squash(d.undo) ? ` — undo: ${squash(d.undo)}` : ''}` })
  }
  for (const d of Array.isArray(decisions) ? decisions : []) {
    if (!d || !/^D\d+$/.test(String(d.id)) || graded.has(d.id) || d.verdict !== 'ask') continue
    const type = decisionTypeOf(d)
    if (type === 'seen') continue
    const text = squash(String(d.text ?? '').replace(/^\s*behaviour:\s*/i, ''))
    out.push({ id: d.id, source: 'triage-ask', plan: String(d.plan ?? ''), kind: String(d.kind ?? '-'), text, undo: '', verdict: 'ask', type, rec: String(d.rec ?? ''), confidence: d.confidence ?? null, line: `[asked]   ${String(d.plan ?? '')} ${text}` })
  }
  return out
}

/**
 * An exception reply: `ok` (every shown item ok), or `<n> <a few words>` items split on `·`, `;`, a new line or a comma
 * before a number (`3 use formatMoney, 7 keep it`). A leading `Y` / `Y,` (the reply rode the commit's Y) is dropped;
 * `Y` alone is ok. Returns { items: [{ n, note }] } (ok → no items) or { error }. `shown` is the list of numbers on the list.
 */
export function parseExceptionReply(reply, shown) {
  const text = String(reply ?? '').trim().replace(/^(?:y|yes)\b[\s,]*/i, '')
  if (!text || /^ok\.?$/i.test(text)) return { items: [] }
  const parts = text.split(/\s*(?:·|;|\r?\n|,(?=\s*\d+\b))\s*/).map((p) => p.trim()).filter(Boolean)
  if (!parts.length) return { error: 'an empty reply: write ok, or the wrong numbers with a few words' }
  const items = []
  for (const p of parts) {
    const m = /^(\d+)\s*[.:)-]?\s*([\s\S]*)$/.exec(p)
    if (!m) return { error: `"${p}" does not start with a list number` }
    const n = Number(m[1])
    if (!shown.includes(n)) return { error: `${n} is not on the list (${shown.length ? `1-${Math.max(...shown)}` : 'nothing was shown'})` }
    if (items.some((i) => i.n === n)) return { error: `${n} is named twice` }
    items.push({ n, note: squash(m[2]) })
  }
  return { items }
}

/** The cards of a plan: its Done-when items that need the Human (`[human]`, `[ui]` or untagged), numbered 1… in order. */
export function planCards(planText) {
  const out = []
  let inSection = false
  for (const line of String(planText ?? '').replace(/\r\n/g, '\n').split('\n')) {
    if (/^#{1,6}\s/.test(line)) {
      inSection = /^#{1,6}\s+(Goals\s*&\s*Success Criteria|Success Criteria|Done when)\b/i.test(line)
      continue
    }
    if (!inSection) continue
    const m = /^[-*]\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(line)
    if (!m) continue
    const tag = /^\[([a-z:]+)\]\s*/.exec(m[1])
    if (tag && /^auto/.test(tag[1])) continue
    out.push({ card: out.length + 1, kind: tag?.[1] === 'ui' ? '[ui]' : '[human]', text: squash(m[1].replace(/^\[[a-z:]+\]\s*/, '')) })
  }
  return out
}

/**
 * A card reply: `done` (all passed) or groups `ok: 1 2 · failed: 3 <what went wrong> · skipped: 4` (`passed:` = `ok:`).
 * Returns { items: [{ card, outcome: passed | failed | skipped, note }] } or { error }.
 */
export function parseCardReply(reply, count) {
  const text = String(reply ?? '').trim()
  if (/^(done|ok)\.?$/i.test(text)) return { items: Array.from({ length: count }, (_, i) => ({ card: i + 1, outcome: 'passed', note: '' })) }
  const items = []
  const add = (card, outcome, note = '') => {
    if (!(card >= 1 && card <= count)) return `card ${card} does not exist (the plan has ${count})`
    if (items.some((i) => i.card === card)) return `card ${card} is named twice`
    items.push({ card, outcome, note })
    return null
  }
  const parts = text.split(/\s*(?:·|;|\r?\n)\s*/).filter(Boolean)
  if (!parts.length) return { error: 'an empty reply' }
  for (const p of parts) {
    const m = /^(ok|passed|failed|skipped)\s*:\s*([\s\S]*)$/i.exec(p)
    if (!m) return { error: `"${p}" does not start with ok:, failed: or skipped:` }
    const outcome = { ok: 'passed', passed: 'passed', failed: 'failed', skipped: 'skipped' }[m[1].toLowerCase()]
    if (outcome === 'failed') {
      // `failed: 3 the total is wrong, 5 no hint` — a number, then its words up to the next `, <number>`.
      if (!/^\s*\d/.test(m[2])) return { error: 'failed: takes a card number, then what went wrong' }
      for (const f of m[2].split(/\s*,\s*(?=\d+\b)/).filter(Boolean)) {
        const g = /^(\d+)\b\s*([\s\S]*)$/.exec(f.trim())
        if (!g) return { error: `"${f}" does not start with a card number` }
        const e = add(Number(g[1]), 'failed', squash(g[2]))
        if (e) return { error: e }
      }
    } else {
      const nums = m[2].split(/[\s,]+/).filter(Boolean)
      if (!nums.length || nums.some((x) => !/^\d+$/.test(x))) return { error: `${m[1]}: takes card numbers only` }
      for (const x of nums) {
        const e = add(Number(x), outcome)
        if (e) return { error: e }
      }
    }
  }
  return { items: items.sort((a, b) => a.card - b.card) }
}

// ---- lessons: docs/brain/agent-lessons/<role>.md  -------------------------------------------------------------
const oneLine = (s) => String(s ?? '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim()

/** The seed of a role's lessons file: a two-line header and nothing else. */
export function lessonSeed(role) {
  return [`# Lessons — ${role}`, `Lessons for the ${role} role in this project, one per line (\`- L<n>: <lesson> — role — scope — signal — source — added — why\`), proposed from counts — the same cause 3 times in 2 runs, or one ✗ grade — never from one event, and added with \`node scripts/decision-log.mjs lessons --add\`. Scope \`-\` is read in every plan (at most ${ALWAYS_CAP.toLocaleString('en-US')} characters); a scoped line only by plans whose files it meets.`].join('\n') + '\n'
}

/** { header: first two lines, body: the non-blank lines after them }. */
export function lessonParts(text) {
  const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n')
  return { header: lines.slice(0, 2), body: lines.slice(2).filter((l) => l.trim() !== '') }
}

/**
 * Adds one lesson line to a role's file text (a missing file starts from the seed): { text, added, line } or { error }.
 * A lesson whose signal the file already watches adds nothing; an always-read line past ALWAYS_CAP is refused (LESSON_CAP).
 */
export function addLesson(existing, role, { text, scope = '-', signal, source = 'manual', date, why }) {
  const base = existing && String(existing).trim() ? String(existing) : lessonSeed(role)
  const { header, body } = lessonParts(base)
  const lessons = body.map(parseLesson).filter(Boolean)
  if (lessons.some((l) => l.signal === signal)) return { text: base, added: false }
  const id = `L${Math.max(0, ...lessons.map((l) => Number(l.id.slice(1)))) + 1}`
  const line = formatLesson({ id, text, role, scope, signal, source, added: date, why })
  const r = addLessonLine(body.filter((l) => !isLegacy(l)), line, role)
  if (r.error) return { error: r.error }
  return { text: `${[...header, ...body, line].join('\n')}\n`, added: true, line }
}

/** A role file without its legacy single-event lines (`- <date> <run>: …`): { text, removed }; the text is unchanged when none. */
export function stripLegacy(text) {
  const { header, body } = lessonParts(text)
  const keep = body.filter((l) => !isLegacy(l))
  const removed = body.length - keep.length
  return { text: removed ? `${[...header, ...keep].join('\n')}\n` : String(text ?? ''), removed }
}

// ---- rules: docs/brain/agent-rules.md, one section per role  ---------------------------------------------------
function ruleLayout(text) {
  const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n')
  const heads = []
  lines.forEach((l, i) => {
    const m = /^##\s+(.+?)\s*$/.exec(l)
    if (m) heads.push({ name: m[1].toLowerCase(), at: i })
  })
  return { lines, heads }
}
// The lines of a section: after its `## name` heading up to the next heading; `builder` without a heading of its own is
// everything before the first heading (the v1.7.0 file had no sections: the whole file is the builder's).
function sectionRange(layout, name) {
  const i = layout.heads.findIndex((h) => h.name === name)
  if (i >= 0) return { start: layout.heads[i].at + 1, end: layout.heads[i + 1]?.at ?? layout.lines.length, head: true }
  if (name === 'builder') return { start: 0, end: layout.heads[0]?.at ?? layout.lines.length, head: false }
  return null
}
const bodySize = (bodyLines) => {
  const t = bodyLines.join('\n').replace(/^\s+|\s+$/g, '')
  return t === '' ? { lines: 0, chars: 0 } : { lines: t.split('\n').length, chars: t.length + 1 }
}
const sectionBody = (text, name) => {
  const l = ruleLayout(text)
  const r = sectionRange(l, name)
  return r ? l.lines.slice(r.start, r.end) : []
}
const capOf = (name) => (name === ENFORCE ? { lines: ENFORCE_LINES, chars: MAX_CHARS } : { lines: MAX_LINES, chars: MAX_CHARS })

/** The rule lines (`- …`) of one section of agent-rules.md text; [] when the section is missing. */
export function ruleLines(text, name = 'builder') {
  const layout = ruleLayout(text)
  const r = sectionRange(layout, name)
  return r ? layout.lines.slice(r.start, r.end).map((l) => l.trim()).filter((l) => l.startsWith('- ')).map((l) => l.replace(/^-\s+/, '')) : []
}

/** Every section over its cap: [{ section, lines, chars, capLines, capChars }]. */
export function rulesOver(text) {
  const layout = ruleLayout(text)
  const names = [...new Set([...(sectionRange(layout, 'builder') ? ['builder'] : []), ...layout.heads.map((h) => h.name)])]
  return names.flatMap((name) => {
    const r = sectionRange(layout, name)
    const s = bodySize(layout.lines.slice(r.start, r.end))
    const cap = capOf(name)
    return s.lines > cap.lines || s.chars > cap.chars ? [{ section: name, ...s, capLines: cap.lines, capChars: cap.chars }] : []
  })
}

/** Appends one rule line to a section (created when missing). Returns the new text. */
export function addRule(text, section, rule) {
  const layout = ruleLayout(text)
  const line = `- ${oneLine(rule).replace(/^-\s*/, '')}`
  const r = sectionRange(layout, section)
  const lines = layout.lines
  if (!r) {
    const base = String(text ?? '').replace(/\s+$/, '')
    return `${base}${base ? '\n\n' : ''}## ${section}\n\n${line}\n`
  }
  let last = -1
  for (let i = r.end - 1; i >= r.start; i--) if (lines[i].trim() !== '') { last = i; break }
  if (last >= 0) lines.splice(last + 1, 0, line)
  else lines.splice(r.start, r.end - r.start, ...(r.head ? ['', line, ''] : [line, '']))
  return `${lines.join('\n').replace(/\s+$/, '')}\n`
}

/** Drops ` (pending — seen once)` and the `[kind] ` tag from every pending rule of the given kinds. Returns { text, promoted }. */
export function promotePending(text, kinds) {
  let promoted = 0
  const out = String(text).split('\n').map((l) => {
    const m = /^(-\s+)\[([a-z0-9][a-z0-9-]*)\]\s+(.*?)\s*\(pending — seen once\)\s*$/.exec(l)
    if (!m || !kinds.includes(m[2])) return l
    promoted++
    return `${m[1]}${m[3]}`
  })
  return { text: out.join('\n'), promoted }
}

const cell = (s) => String(s ?? '').replace(/\r?\n/g, ' ').replace(/\|/g, '/').replace(/\s+/g, ' ').trim()
const today = () => new Date().toISOString().slice(0, 10)
const pairs = (s) => Object.fromEntries(String(s === true ? '' : (s ?? '')).split(',').map((p) => p.trim()).filter(Boolean).map((p) => p.split('=').map((x) => x.trim())))

/** The family of a design item (`[design:<family-id>]` in its text, or kind `design` with a family), else null. */
export function designFamily(item) {
  const m = /\[design[:\s]\s*([a-z0-9][a-z0-9-]*)\]/i.exec(String(item?.text ?? ''))
  if (m) return m[1].toLowerCase()
  return item?.kind === 'design' && /^[a-z0-9][a-z0-9-]*$/.test(String(item.family ?? '')) ? item.family : null
}

/** The proposed layout line an exception item carries (`[layout:<family>:<breakpoint>] <line>`), else null. */
export function layoutOf(item) {
  const m = /\[layout:([a-z0-9][a-z0-9-]*):([a-z][\w-]*)\]\s*(\S.*)$/i.exec(String(item?.text ?? ''))
  return m ? { family: m[1].toLowerCase(), breakpoint: m[2].toLowerCase(), line: m[3].trim() } : null
}

/** The status of the default `id` in the contract text, or null when it has no such entry. */
function defaultStatus(text, id) {
  const part = String(text ?? '').split(/^###\s+/m).slice(1).find((p) => p.split(/\r?\n/)[0].trim() === id)
  return part === undefined ? null : /^[-*]\s+status\s*:\s*(\w+)/m.exec(part)?.[1] ?? ''
}

/** The registry text with `line` added to the family's `when:` guidance, or null when it has no such family. */
export function withWhen(text, family, line) {
  const lines = String(text).split(/(?<=\n)/)
  const head = lines.findIndex((l) => new RegExp(`^### ${family}\\s*[—-]`).test(l))
  if (head < 0) return null
  let end = head + 1
  while (end < lines.length && !/^#{1,3} /.test(lines[end])) end++
  const eol = String(text).includes('\r\n') ? '\r\n' : '\n'
  const at = lines.findIndex((l, i) => i > head && i < end && /^\s*[-*]\s+when\s*:/i.test(l))
  if (at < 0) lines.splice(head + 1, 0, `${eol}- when: ${line}${eol}`)
  else {
    const old = lines[at].replace(/^\s*[-*]\s+when\s*:\s*/i, '').trim()
    if (old.includes(line)) return String(text)
    lines[at] = `- when: ${!old || old === '(fill in)' ? line : `${old}; ${line}`}${eol}`
  }
  return lines.join('')
}

function main(argv, design = DESIGN_SETTINGS) {
  const cmd = argv[0]
  const flags = {}
  // A folder whose checkout is the main branch (origin/HEAD, else main): grade must not write there. Returns the refusal
  // naming the run's merge folder (<repo>-orch-merge-<run>, a worktree on the run branch), or null.
  const mainFolderProblem = (folder, run) => {
    const g = (...a) => spawnSync('git', a, { cwd: folder, encoding: 'utf8' })
    const branch = (g('rev-parse', '--abbrev-ref', 'HEAD').stdout ?? '').trim()
    if (!branch) return null
    const main = ((g('symbolic-ref', '--short', 'refs/remotes/origin/HEAD').stdout ?? '').trim().replace(/^origin\//, '')) || 'main'
    if (branch !== main) return null
    const top = (g('rev-parse', '--show-toplevel').stdout ?? '').trim() || folder
    const merge = join(dirname(top), `${top.split(/[\\/]/).pop()}-orch-merge-${run}`).replace(/\\/g, '/')
    return `grade writes docs/brain on the run branch, never on ${main}: ${folder.replace(/\\/g, '/')} is on ${main}. Run it with --dir ${merge} (the run's merge folder)`
  }
  const usage = (why) => {
    process.stderr.write(`DECISION_LOG: ${why}\n${USAGE}\n`)
    process.exit(2)
  }
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) usage(`unexpected argument "${a}"`)
    const eq = a.indexOf('=')
    if (eq > 0) flags[a.slice(2, eq)] = a.slice(eq + 1)
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) flags[a.slice(2)] = argv[++i]
    else flags[a.slice(2)] = true
  }
  const dir = resolve(typeof flags.dir === 'string' ? flags.dir : process.cwd())
  const readLog = () => (existsSync(join(dir, LOG)) ? readFileSync(join(dir, LOG), 'utf8') : null)

  const rows = (text) => String(text ?? '').split(/\r?\n/).filter((l) => /^\|/.test(l) && !/^\|\s*(Date|-)/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
    .filter((c) => c.length >= 7)
    .map(([date, plan, decision, verdict, human, kind, miss]) => ({ date, plan, decision, verdict, human, kind, miss }))

  const add = () => {
    if (typeof flags.reply !== 'string') usage('--reply is required')
    if (typeof flags.decisions !== 'string') usage('--decisions <list.json|-> is required')
    let list
    try {
      list = JSON.parse(flags.decisions === '-' ? readFileSync(0, 'utf8') : readFileSync(resolve(flags.decisions), 'utf8'))
    } catch (e) {
      usage(`cannot read the decisions list: ${e.message}`)
    }
    if (!Array.isArray(list) || list.some((d) => !d || !/^[DC]\d+$/.test(String(d.id)) || typeof d.text !== 'string')) usage('the decisions list must be a JSON array of { id: "D1", plan, text }')
    const parsed = parseReply(flags.reply, list.map((d) => d.id))
    if (parsed.error) usage(parsed.error)
    if (parsed.ok) {
      process.stdout.write('DECISION_LOG: all ok — nothing written\n')
      return
    }
    const date = typeof flags.date === 'string' ? flags.date : today()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) usage(`--date "${flags.date}" is not YYYY-MM-DD`)
    const kinds = pairs(flags.kinds)
    const miss = pairs(flags['checker-miss'])
    for (const [id, v] of Object.entries(miss)) if (!['yes', 'no'].includes(v)) usage(`--checker-miss ${id}=${v}: use yes or no`)
    const out = []
    // A rule starts at the first ✗ of a kind (pending — seen once); the second row of that kind promotes it (`repeats`).
    const seenKinds = new Set(rows(readLog()).filter((r) => r.verdict === '✗' && r.kind !== '-').map((r) => r.kind))
    const added = parsed.items.map((it) => {
      const d = list.find((x) => x.id === it.id)
      const kind = /^[a-z0-9][a-z0-9-]*$/.test(kinds[it.id] ?? '') ? kinds[it.id] : '-'
      const row = { date, plan: cell(d.plan ?? flags.plan ?? ''), decision: cell(d.text), verdict: '✗', human: cell(it.note), kind, miss: miss[it.id] ?? 'no' }
      out.push(`| ${row.date} | ${row.plan} | ${row.decision} | ${row.verdict} | ${row.human} | ${row.kind} | ${row.miss} |`)
      const ruleState = kind === '-' ? 'none' : seenKinds.has(kind) ? 'repeat' : 'pending'
      if (kind !== '-') seenKinds.add(kind)
      return { id: it.id, ...row, ruleState, sections: row.miss === 'yes' ? ['builder', 'checkers'] : ['builder'] }
    })
    const existing = readLog()
    const body = existing === null
      ? ['# Decision log', '', 'Decisions the Human graded wrong (`docs/agent/decision-review.md`). Builders do not read this file — they read `agent-rules.md`.', '', ...HEADER, ...out, ''].join('\n')
      : `${existing.replace(/\s*$/, '')}\n${out.join('\n')}\n`
    mkdirSync(dirname(join(dir, LOG)), { recursive: true })
    writeFileSync(join(dir, LOG), body)
    const proposals = added.filter((a) => a.ruleState === 'pending').map((a) => `RULE_PROPOSAL ${a.id} ${a.kind} pending — word one rule now: rules --add "<rule>" --pending --kind ${a.kind}${a.miss === 'yes' ? ' (also --section checkers)' : ''}\n`)
    process.stdout.write(`DECISION_LOG: wrote ${added.length} row(s) to ${LOG}\n${proposals.join('')}DECISION_LOG_JSON ${JSON.stringify(added)}\n`)
  }

  const repeats = () => {
    const min = Number(flags.min ?? 2)
    const byKind = new Map()
    for (const r of rows(readLog())) {
      if (r.kind === '-' || r.verdict !== '✗') continue
      byKind.set(r.kind, [...(byKind.get(r.kind) ?? []), r])
    }
    const hits = [...byKind].filter(([, v]) => v.length >= min)
    if (!hits.length) {
      process.stdout.write('REPEATS: none\n')
      return
    }
    for (const [kind, v] of hits) process.stdout.write(`REPEAT ${kind} x${v.length}: ${v.map((r) => `${r.date} ${r.plan} "${r.human}"`).join(' ; ')}\n`)
    // The second row of a kind promotes the rule the first one started: the pending suffix and the kind tag go.
    const file = join(dir, RULES)
    if (!existsSync(file)) return
    const p = promotePending(readFileSync(file, 'utf8'), hits.map(([k]) => k))
    if (p.promoted) {
      writeFileSync(file, p.text)
      process.stdout.write(`DECISION_LOG: promoted ${p.promoted} pending rule(s) in ${RULES}\n`)
    }
  }

  const rulesCmd = () => {
    const file = join(dir, RULES)
    const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
    // The section a problem names: every section over its cap, with its size.
    const overMsg = (t) => rulesOver(t).map((o) => `${RULES} section "${o.section}" would be ${o.lines} lines / ${o.chars} characters — the cap is ${o.capLines} lines / ${o.capChars} characters`)
    if (flags.enforce === true) {
      const lines = ruleLines(text, ENFORCE)
      if (!lines.length) process.stdout.write('ENFORCE: none\n')
      for (const l of lines) process.stdout.write(`ENFORCE ${l}\n`)
      return
    }
    if (flags.add !== undefined) {
      if (typeof flags.add !== 'string' || !flags.add.trim()) usage('rules --add needs the rule text')
      let rule = cell(flags.add).replace(/^-\s*/, '').trim()
      // `enforce: <what would catch it>` is not a rule: it goes to a section no agent reads, and the wrap-up lists it.
      const enforce = /^enforce:\s*/i.test(rule)
      let section = enforce ? ENFORCE : typeof flags.section === 'string' ? flags.section.toLowerCase() : 'builder'
      if (enforce) rule = rule.replace(/^enforce:\s*/i, '')
      if (!enforce && !RULE_SECTIONS.includes(section)) usage(`--section "${section}" — use ${RULE_SECTIONS.join(', ')}`)
      if (flags.pending === true) {
        if (typeof flags.kind !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(flags.kind)) usage('--pending needs --kind <slug>')
        rule = `[${flags.kind}] ${rule}${PENDING}`
      }
      if (!rule) usage('rules --add needs the rule text')
      const next = addRule(text, section, rule)
      const why = overMsg(next).filter((m) => m.includes(`section "${section}"`))
      if (why.length) {
        process.stderr.write(`DECISION_LOG: ${why[0]} — merge or drop an older rule first\n`)
        process.exit(1)
      }
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, next)
      const o = bodySize(sectionBody(next, section))
      process.stdout.write(`DECISION_LOG: ${enforce ? 'enforce candidate' : 'rule'} added to ${section} (${o.lines} lines / ${o.chars} characters)\n`)
      return
    }
    if (!flags.check) usage('rules needs --check, --enforce or --add "<rule>"')
    if (!existsSync(file)) {
      process.stderr.write(`DECISION_LOG: ${RULES} is missing\n`)
      process.exit(1)
    }
    const why = overMsg(text)
    if (why.length) {
      process.stderr.write(`${why.map((m) => `DECISION_LOG: ${m}`).join('\n')}\n`)
      process.exit(1)
    }
    const sizes = ['builder', ...RULE_SECTIONS.slice(1), ENFORCE].filter((n) => sectionBody(text, n).length || n === 'builder').map((n) => `${n} ${bodySize(sectionBody(text, n)).lines}`)
    process.stdout.write(`DECISION_LOG: ${RULES} ok (lines per section: ${sizes.join(', ')}; cap ${MAX_LINES} lines / ${MAX_CHARS} characters each, enforce candidates ${ENFORCE_LINES} lines)\n`)
  }

  // docs/brain/agent-lessons/<role>.md: --check holds every file to its cap; --add appends one lesson, oldest lines out first.
  const lessonsCmd = () => {
    const folder = join(dir, LESSONS_DIR)
    const files = () => (existsSync(folder) ? readdirSync(folder).filter((n) => n.endsWith('.md')).sort() : [])
    if (flags.add === true) {
      const role = String(flags.role ?? '')
      if (!LESSON_ROLES.includes(role)) usage(`--role "${role}" — use ${LESSON_ROLES.join(', ')}`)
      const one = (k) => (typeof flags[k] === 'string' ? oneLine(flags[k]) : '')
      if (!one('text') || !one('signal') || !one('why')) usage('lessons --add needs --text "<the lesson>", --signal <cause key> and --why "<one line>"')
      if (!/^[a-z][a-z-]*:\S/.test(one('signal')) || / — /.test(`${one('text')} ${one('signal')} ${one('why')} ${one('scope')} ${one('source')}`)) usage('--signal is a cause key such as gate-fail:lint:src/app; no field holds " — "')
      const date = typeof flags.date === 'string' ? flags.date : today()
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) usage(`--date "${flags.date}" is not YYYY-MM-DD`)
      const file = join(folder, `${role}.md`)
      const r = addLesson(existsSync(file) ? readFileSync(file, 'utf8') : '', role, { text: one('text').slice(0, 300), scope: one('scope') || '-', signal: one('signal'), source: one('source') || 'manual', date, why: one('why').slice(0, 200) })
      if (r.error) {
        process.stderr.write(`DECISION_LOG: ${r.error}\n`)
        process.exit(1)
      }
      if (!r.added) {
        process.stdout.write(`DECISION_LOG: a lesson with signal ${one('signal')} is already in ${LESSONS_DIR}/${role}.md — nothing written\n`)
        return
      }
      mkdirSync(folder, { recursive: true })
      writeFileSync(file, r.text)
      process.stdout.write(`DECISION_LOG: lesson added to ${LESSONS_DIR}/${role}.md — ${r.line}\n`)
      return
    }
    if (flags['strip-legacy'] === true) {
      let removed = 0
      const touched = []
      for (const f of files()) {
        const r = stripLegacy(readFileSync(join(folder, f), 'utf8'))
        if (!r.removed) continue
        writeFileSync(join(folder, f), r.text)
        removed += r.removed
        touched.push(f.replace(/\.md$/, ''))
      }
      process.stdout.write(`DECISION_LOG: removed ${removed} legacy line(s) from ${LESSONS_DIR}${touched.length ? ` (${touched.join(', ')})` : ''}\n`)
      return
    }
    if (flags.check !== true) usage('lessons needs --check, --strip-legacy or --add --role <r> --text "<lesson>" --signal <key> --why "<w>"')
    const bad = []
    const sizes = []
    for (const f of files()) {
      const lines = readFileSync(join(folder, f), 'utf8').replace(/\r\n/g, '\n').split('\n')
      lines.forEach((l, i) => {
        if (i < 2 || !l.trim()) return
        if (isLegacy(l)) bad.push(`${LESSONS_DIR}/${f} line ${i + 1} is a legacy single-event line — node scripts/decision-log.mjs lessons --strip-legacy removes it`)
        else if (!parseLesson(l)) bad.push(`${LESSONS_DIR}/${f} line ${i + 1} is not "- L<n>: <lesson> — role … — scope … — signal … — source … — added … — why: …"`)
      })
      const chars = alwaysChars(lessonParts(lines.join('\n')).body)
      sizes.push(`${f.replace(/\.md$/, '')} ${chars}`)
      if (chars > ALWAYS_CAP) bad.push(`${LESSONS_DIR}/${f} holds ${chars} characters of always-read lines — the cap is ${ALWAYS_CAP}`)
    }
    if (bad.length) {
      process.stderr.write(`${bad.map((m) => `DECISION_LOG: ${m}`).join('\n')}\n`)
      process.exit(1)
    }
    process.stdout.write(`LESSONS: ok (${sizes.length ? sizes.join(', ') : 'no files yet'}; always-read characters per role, cap ${ALWAYS_CAP})\n`)
  }

  const learn = () => {
    if (typeof flags.reply !== 'string') usage('--reply is required')
    // A ✗, a failed card, or an exception reply that names a list number with words (`3 use formatMoney`, `Y, 2 wrong`).
    const named = /(?:^|[·;\n,])\s*\d+\s*[.:)-]?\s+\p{L}/u.test(flags.reply)
    process.stdout.write(/✗|\bfailed:/i.test(flags.reply) || named ? 'LEARNING: record — follow docs/agent/decision-review.md\n' : 'LEARNING: nothing to record\n')
  }

  const readJsonl = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).flatMap((l) => {
    try {
      return [JSON.parse(l)]
    } catch {
      return []
    }
  }) : [])
  const gradeRows = () => readJsonl(join(dir, GRADES))
  const FOLLOW_HEADER = [
    '# Follow-ups', '',
    'Defects and gaps agents saw outside their job (`docs/agent/decision-review.md` §5). Written by `node scripts/decision-log.mjs grade` — never by hand.', '',
    '| Date | Run | Plan | Id | File:line | Decision | Human |', '| --- | --- | --- | --- | --- | --- | --- |',
  ]
  const followRows = () => String(existsSync(join(dir, FOLLOWUPS)) ? readFileSync(join(dir, FOLLOWUPS), 'utf8') : '').split(/\r?\n/)
    .filter((l) => /^\|/.test(l) && !/^\|\s*(Date|-)/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim())).filter((c) => c.length >= 7)
    .map(([date, run, plan, id, fileLine, decision, human]) => ({ date, run, plan, id, fileLine, decision, human }))
  const fileLineOf = (text) => /[\w./-]+\.\w{1,5}:\d+/.exec(String(text))?.[0] ?? '-'
  const kitVersion = () => {
    try {
      return String(JSON.parse(readFileSync(join(dir, '.kit', 'install.json'), 'utf8'))?.kit?.version ?? 'unknown')
    } catch {
      return 'unknown'
    }
  }

  // Every graded item is one JSON line (ok ones too), so a later step can measure how often the triage agent and the
  // Human agreed; the seen: items (and a behaviour: item the triage called a follow-up) are kept as follow-up rows.
  const grade = () => {
    if (typeof flags.run !== 'string' || !flags.run) usage('--run is required')
    // The grade rows are committed with the run (or the ship), never on the main branch: a folder on it is refused.
    const onMain = mainFolderProblem(dir, flags.run)
    if (onMain) usage(onMain)
    let list = []
    let rowsOut = []
    let followOut = []
    let date = typeof flags.date === 'string' ? flags.date : today()
    let listGraded = null
    let designs = []
    let layouts = []
    if (typeof flags.list === 'string') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) usage(`--date "${flags.date}" is not YYYY-MM-DD`)
      const r = gradeList(date)
      rowsOut = r.rowsOut
      followOut = r.followOut
      listGraded = r.graded
      designs = r.designs
      layouts = r.layouts
    } else {
    if (typeof flags.reply !== 'string') usage('--reply is required')
    if (typeof flags.decisions !== 'string') usage('--decisions <file> is required')
    try {
      list = JSON.parse(flags.decisions === '-' ? readFileSync(0, 'utf8') : readFileSync(resolve(flags.decisions), 'utf8'))
    } catch (e) {
      usage(`cannot read the decisions list: ${e.message}`)
    }
    if (!Array.isArray(list) || list.some((d) => !d || !/^[DC]\d+$/.test(String(d.id)) || typeof d.text !== 'string')) usage('the decisions list must be a JSON array of { id: "D1", plan, text, … }')
    const parsed = parseReply(flags.reply, list.map((d) => d.id))
    if (parsed.error) usage(parsed.error)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) usage(`--date "${flags.date}" is not YYYY-MM-DD`)
    const wrong = new Map(parsed.items.map((i) => [i.id, i.note]))
    const have = new Set(gradeRows().filter((r) => r.run === flags.run).map((r) => r.id))
    const version = kitVersion()
    const haveFollow = new Set(followRows().filter((r) => r.run === flags.run).map((r) => r.id))
    for (const d of list.filter((x) => String(x.id).startsWith('D'))) {
      if (have.has(d.id)) continue
      const type = /^\s*(behaviour|seen|removes):/i.exec(d.text)?.[1].toLowerCase() ?? 'behaviour'
      const verdict = ['accept', 'ask', 'follow-up', 'noise'].includes(d.verdict) ? d.verdict : 'none'
      const bad = wrong.has(d.id)
      rowsOut.push(JSON.stringify({
        date, run: flags.run, plan: String(d.plan ?? ''), id: d.id, type, kind: /^[a-z0-9][a-z0-9-]*$/.test(d.kind ?? '') ? d.kind : '-', text: String(d.text).replace(/\s+/g, ' ').trim().slice(0, 400),
        triageVerdict: verdict, triageRecommendation: String(d.rec ?? d.recommendation ?? ''), confidence: Number.isFinite(d.confidence) ? d.confidence : null,
        humanVerdict: bad ? '✗' : 'ok', humanChoice: bad ? wrong.get(d.id) : '', source: verdict === 'ask' ? 'triage-ask' : 'self', kitVersion: version,
      }))
      const keep = (type === 'seen' && !(verdict === 'noise' && !bad)) || (type === 'behaviour' && verdict === 'follow-up' && !bad)
      if (keep && !haveFollow.has(d.id)) followOut.push(`| ${date} | ${cell(flags.run)} | ${cell(d.plan)} | ${d.id} | ${cell(fileLineOf(d.text))} | ${cell(String(d.text).slice(0, 400))} | ${bad ? `✗ ${cell(wrong.get(d.id))}` : 'ok'} |`)
    }
    }
    if (rowsOut.length) {
      mkdirSync(dirname(join(dir, GRADES)), { recursive: true })
      const old = existsSync(join(dir, GRADES)) ? readFileSync(join(dir, GRADES), 'utf8') : ''
      writeFileSync(join(dir, GRADES), `${old}${old && !old.endsWith('\n') ? '\n' : ''}${rowsOut.join('\n')}\n`)
    }
    if (followOut.length) {
      mkdirSync(dirname(join(dir, FOLLOWUPS)), { recursive: true })
      const old = existsSync(join(dir, FOLLOWUPS)) ? readFileSync(join(dir, FOLLOWUPS), 'utf8') : `${FOLLOW_HEADER.join('\n')}\n`
      writeFileSync(join(dir, FOLLOWUPS), `${old.replace(/\s*$/, '')}\n${followOut.join('\n')}\n`)
    }
    const x = rowsOut.filter((l) => JSON.parse(l).humanVerdict === '✗').length
    const un = rowsOut.filter((l) => JSON.parse(l).humanVerdict === 'unshown').length
    process.stdout.write(`DECISION_LOG: graded ${rowsOut.length} item(s) (${x} ✗${un ? `, ${un} unshown` : ''}) → ${GRADES}; ${followOut.length} follow-up(s) → ${FOLLOWUPS}\n`)
    for (const d of designs) recordDesign({ ...d, date, source: 'grade', run: flags.run })
    for (const lay of layouts) writeLayout(lay)
    // --mark <plan>: the graded lines of the plan get `[graded D<n> ok|✗ date]`, so a later /ship lists only new ones.
    if (typeof flags.mark === 'string') {
      const planFile = resolve(dir, flags.mark)
      if (!existsSync(planFile)) {
        process.stderr.write(`DECISION_LOG: --mark: no plan file ${flags.mark}\n`)
        process.exit(1)
      }
      const stored = new Map(gradeRows().filter((r) => r.run === flags.run).map((r) => [r.id, r.humanVerdict]))
      // An unshown item is not marked: it was never graded, and the plan's next list may show it.
      const graded = listGraded ? listGraded.filter((d) => /^D\d+$/.test(d.id) && d.text) : list.filter((d) => String(d.id).startsWith('D') && stored.has(d.id)).map((d) => ({ id: d.id, text: d.text, verdict: stored.get(d.id) === '✗' ? '✗' : 'ok' }))
      const before = readFileSync(planFile, 'utf8')
      const after = markGraded(before, graded, date)
      if (after !== before) writeFileSync(planFile, after)
      const n = planDecisions(after).filter((d) => d.graded).length - planDecisions(before).filter((d) => d.graded).length
      process.stdout.write(`DECISION_LOG: marked ${n} line(s) graded in ${flags.mark}\n`)
    }
    // The rows just written — ok and ✗ alike, they are the triage calibration data — go to the kit brain
    // (docs/agent/kit-brain.md). A child process killed after 15 s; whatever it does, this command's result is unchanged.
    const brain = join(dirname(fileURLToPath(import.meta.url)), 'brain.mjs')
    if (rowsOut.length && existsSync(brain)) {
      try {
        const kill = Number(process.env.KIT_BRAIN_KILL_MS) > 0 ? Number(process.env.KIT_BRAIN_KILL_MS) : 15000
        const r = spawnSync(process.execPath, [brain, 'send', '--grades', '--run', flags.run, '--root', dir], { encoding: 'utf8', timeout: kill, killSignal: 'SIGKILL' })
        const l = r.error || r.signal ? `BRAIN: queued (the send did not finish within ${Math.round(kill / 1000)} s; its documents wait in the queue)` : (r.stdout ?? '').split(/\r?\n/).find((s) => s.startsWith('BRAIN:'))
        if (l) process.stdout.write(`${l}\n`)
      } catch {
        // never fails the grading
      }
    }
  }

  // Agreement per kind from the grade rows: an ask agrees with ✗, every other verdict with ok (rows the triage left
  // `none` are not counted). Printed only: no triage agent reads a calibration file any more.
  const statsCmd = () => {
    const last = flags.last === undefined ? 50 : Number(flags.last)
    if (!(Number.isInteger(last) && last >= 1)) usage('--last takes a whole number')
    const rows = gradeRows()
    const stats = agreementStats(rows, { last })
    const pct = (v) => (v === null || v === undefined ? 'n/a' : `${Math.round(v * 100)}%`)
    const kinds = Object.entries(stats.kinds).filter(([k]) => typeof flags.kind !== 'string' || k === flags.kind).sort((a, b) => b[1].graded - a[1].graded || (a[0] < b[0] ? -1 : 1))
    for (const [k, v] of kinds) process.stdout.write(`STATS ${k} graded=${v.graded} agreement=${pct(v.agreement)}\n`)
    process.stdout.write(`STATS all last=${last} agreement=${pct(stats.all.agreement)}\n`)
  }

  // Open follow-ups: rows no plan has taken yet (a `follow-up: <run> <id>` line in any file under plans/), for the files given.
  const followUpsCmd = () => {
    if (flags.open !== true) usage('follow-ups needs --open')
    const files = typeof flags.files === 'string' ? flags.files.split(',').map((f) => f.trim().replace(/\\/g, '/')).filter(Boolean) : null
    const taken = new Set()
    const walk = (d) => {
      for (const e of existsSync(d) ? readdirSync(d, { withFileTypes: true }) : []) {
        if (e.isDirectory()) walk(join(d, e.name))
        else if (/\.md$/.test(e.name)) for (const m of readFileSync(join(d, e.name), 'utf8').matchAll(/follow-up:\s*(\S+)\s+(D\d+)/g)) taken.add(`${m[1]} ${m[2]}`)
      }
    }
    walk(join(dir, 'plans'))
    const open = followRows().filter((r) => !taken.has(`${r.run} ${r.id}`) && (!files || files.includes(r.fileLine.replace(/:\d+$/, ''))))
    if (!open.length) {
      process.stdout.write('FOLLOW_UPS: none\n')
      return
    }
    for (const r of open) process.stdout.write(`FOLLOW_UP ${r.run} ${r.id} ${r.fileLine} — ${r.decision}\n`)
  }

  // A graded checker miss becomes an eval case with no model call : docs/agent-evals/cases/<checker>/<date>-<kind>/
  // in the harness shape (docs/agent/agent-evals.md "Case shape"): input/plan.md, input/diff.patch (the hunk around the
  // decision's file:line), the touched file under input/, expected.json (one finding there, a `human-verdict <date>:`
  // note) and a README. The decision comes from the run's status.json (or --decisions), the Human's line from the log row
  // `add` wrote. The case holds project code: it stays in the project's own case set.
  const caseCmd = () => {
    if (!/^D\d+$/.test(String(flags.from ?? ''))) usage('case needs --from D<n>')
    if (typeof flags.run !== 'string' || !flags.run) usage('--run is required')
    const checker = typeof flags.checker === 'string' ? flags.checker : 'orch-check-bugs'
    if (!CHECKERS.includes(checker)) usage(`--checker "${checker}" — use ${CHECKERS.join(', ')}`)
    const die = (why) => {
      process.stderr.write(`DECISION_LOG: case: ${why}\n`)
      process.exit(1)
    }
    let list = []
    if (typeof flags.decisions === 'string') {
      try {
        list = JSON.parse(readFileSync(resolve(flags.decisions), 'utf8'))
      } catch (e) {
        usage(`cannot read the decisions list: ${e.message}`)
      }
    } else {
      const status = [`.claude/orchestrator-runs/${flags.run}/status.json`, `docs/orchestrator/runs/${flags.run}/status.json`].map((r) => join(dir, r)).find((f) => existsSync(f))
      if (status) list = JSON.parse(readFileSync(status, 'utf8')).decisions ?? []
    }
    const d = (Array.isArray(list) ? list : []).find((x) => x?.id === flags.from)
    if (!d) die(`${flags.from} is not among the decisions of run ${flags.run}`)
    const row = rows(readLog()).reverse().find((r) => r.verdict === '✗' && r.decision === cell(d.text))
    if (!row) die(`${flags.from} is not in ${LOG} — run \`add\` for the graded reply first`)
    const fl = /([\w./-]+\.\w{1,5}):(\d+)/.exec(`${d.text} ${row.human}`)
    if (!fl || fl[1].includes('..') || fl[1].startsWith('/')) die(`${flags.from} names no file:line — no case can be built`)
    const [, file, lineStr] = fl
    const line = Number(lineStr)
    const git = (...a) => {
      const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
      return { status: r.status ?? 1, out: (r.stdout ?? '').replace(/\r?\n+$/, '') }
    }
    const plan = String(row.plan || d.plan || '')
    const padded = plan.padStart(3, '0')
    // Where the plan's change lives: the plan branch when it is still unmerged, else the merge commit on this branch.
    const tipRef = git('for-each-ref', '--format=%(refname)', `refs/heads/feat/${padded}-*`, `refs/remotes/origin/feat/${padded}-*`, `refs/heads/feat/${plan}-*`, `refs/remotes/origin/feat/${plan}-*`).out.split('\n').filter(Boolean)[0]
    const mergeCommit = git('log', '--first-parent', '--format=%H', '-n1', '-E', `--grep=\\(plan 0*${plan.replace(/^0+/, '')}\\)`).out
    let base
    let tip
    if (tipRef) {
      const mb = git('merge-base', 'HEAD', tipRef)
      tip = tipRef
      base = mb.status === 0 && mb.out !== git('rev-parse', tipRef).out ? mb.out : null
    }
    if (!base && mergeCommit) {
      base = `${mergeCommit}^1`
      tip = mergeCommit
    }
    if (!base || !tip) die(`no plan branch and no merge commit found for plan ${plan}`)
    const diff = git('diff', '-U3', base, tip, '--', file)
    if (diff.status !== 0 || !diff.out) die(`no change to ${file} between ${base} and ${tip}`)
    const parts = diff.out.split(/\n(?=@@ )/)
    const head = parts[0].startsWith('@@') ? '' : `${parts.shift()}\n`
    const span = (h) => {
      const m = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(h)
      return m ? [Number(m[1]), Number(m[1]) + Number(m[2] ?? 1) - 1] : [0, 0]
    }
    const dist = (h) => {
      const [a, b] = span(h)
      return line >= a && line <= b ? 0 : Math.min(Math.abs(line - a), Math.abs(line - b))
    }
    const hunk = [...parts].sort((x, y) => dist(x) - dist(y))[0]
    const content = git('show', `${tip}:${file}`)
    if (content.status !== 0) die(`cannot read ${file} at ${tip}`)
    const planFile = (() => {
      const walk = (d0) => (existsSync(d0) ? readdirSync(d0, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d0, e.name)) : [join(d0, e.name)])) : [])
      return walk(join(dir, 'plans')).find((f) => new RegExp(`[\\\\/](0*${plan.replace(/^0+/, '')}|${padded})-[^\\\\/]*\\.plan\\.md$`).test(f))
    })()
    const kind = row.kind === '-' ? 'checker-miss' : row.kind
    const folder = join(dir, 'docs', 'agent-evals', 'cases', checker, `${row.date}-${kind}`)
    if (existsSync(join(folder, 'expected.json'))) {
      process.stdout.write(`DECISION_LOG: case exists — ${relPath(folder)}\n`)
      return
    }
    const put = (rel, text) => {
      mkdirSync(dirname(join(folder, rel)), { recursive: true })
      writeFileSync(join(folder, rel), text.endsWith('\n') ? text : `${text}\n`)
    }
    put('input/plan.md', planFile ? readFileSync(planFile, 'utf8') : `# Plan ${plan}\n\n(the plan file was not found in plans/)`)
    put('input/diff.patch', `${head}${hunk}`)
    put(`input/${file}`, content.out)
    put('expected.json', JSON.stringify({
      note: `human-verdict ${row.date}: ${row.human}`,
      findings: [{ file, line, rule: [...new Set([kind, kind.replace(/-/g, ' ')])], severity: 'major' }],
    }, null, 2))
    put('README.md', `# ${row.date}-${kind}\n\nA checker miss the Human graded \`✗\` (run ${flags.run}, plan ${plan}, decision ${flags.from}). The finder that ran: \`${checker}\`.\n\nDecision: ${row.decision}\n\nThe Human's line: ${row.human}\n\nBuilt by \`node scripts/decision-log.mjs case\` from the plan branch; the case holds project code and stays in this project's case set (\`docs/agent/agent-evals.md\`).`)
    process.stdout.write(`DECISION_LOG: case written — ${relPath(folder)}\n`)
  }
  const relPath = (p) => p.slice(dir.length + 1).replace(/\\/g, '/')

  // ---- labels by exception ---------------------------------------------------------------------------------------
  // The list of a run (its status.json) or of a /ship (--plan: the plan's ungraded `- decision:` lines, all the agent's
  // own). Shown once; the reply goes to `grade --list`, no reply to `grade --list … --no-reply`. Nothing here waits.
  const exceptionListCmd = () => {
    if (typeof flags.run !== 'string' || !flags.run) usage('--run is required')
    const cap = flags.cap === undefined ? EXCEPTION_CAP : Number(flags.cap)
    if (!(Number.isInteger(cap) && cap >= 1)) usage('--cap takes a whole number of at least 1')
    const graded = new Set(gradeRows().filter((r) => r.run === flags.run).map((r) => r.id))
    let items
    let seen = []
    let out
    if (typeof flags.plan === 'string') {
      const planFile = resolve(dir, flags.plan)
      if (!existsSync(planFile)) {
        process.stderr.write(`DECISION_LOG: no plan file ${flags.plan}\n`)
        process.exit(1)
      }
      const nnn = /(?:^|[\\/])(\d{3})-[^\\/]*\.plan\.md$/.exec(planFile)?.[1] ?? ''
      const pending = pendingDecisions(readFileSync(planFile, 'utf8'), nnn).filter((d) => !graded.has(d.id))
      items = pending.filter((d) => decisionTypeOf(d) !== 'seen').map((d) => {
        const text = squash(d.text.replace(/^\s*behaviour:\s*/i, ''))
        return { id: d.id, source: 'self', plan: nnn, kind: '-', text, planText: d.text, undo: '', verdict: 'none', type: decisionTypeOf(d), line: `[decided] ${nnn} ${text}` }
      })
      seen = pending.filter((d) => decisionTypeOf(d) === 'seen').map((d) => ({ id: d.id, plan: nnn, text: d.text, verdict: 'none' }))
      out = typeof flags.out === 'string' ? resolve(flags.out) : join(dir, '.claude', 'sessions', `exception-list-${flags.run}.json`)
    } else {
      const statusFile = typeof flags.status === 'string' ? resolve(flags.status) : join(dir, '.claude', 'orchestrator-runs', flags.run, 'status.json')
      let status
      try {
        status = JSON.parse(readFileSync(statusFile, 'utf8'))
      } catch (e) {
        process.stderr.write(`DECISION_LOG: cannot read ${statusFile.replace(/\\/g, '/')}: ${e.message}\n`)
        process.exit(1)
      }
      items = exceptionItems(status, graded)
      seen = (status.decisions ?? []).filter((d) => d && /^D\d+$/.test(String(d.id)) && !graded.has(d.id) && decisionTypeOf(d) === 'seen')
        .map((d) => ({ id: d.id, plan: String(d.plan ?? ''), text: String(d.text ?? ''), verdict: d.verdict ?? 'none' }))
      out = typeof flags.out === 'string' ? resolve(flags.out) : join(dirname(statusFile), 'exception-list.json')
    }
    const number = (list, from) => list.map((it, i) => ({ n: from + i, ...it }))
    const shown = number(items.slice(0, cap), 1)
    const unshown = number(items.slice(cap), shown.length + 1)
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, `${JSON.stringify({ run: flags.run, cap, shown, unshown, seen }, null, 2)}\n`)
    if (shown.length) {
      process.stdout.write(`${EXCEPTION_HEAD}\n`)
      for (const it of shown) process.stdout.write(`${it.n}  ${it.line}\n`)
    }
    process.stdout.write(`EXCEPTION_LIST: ${shown.length} shown, ${unshown.length} not shown (cap ${cap}) → ${out.replace(/\\/g, '/')}\n`)
  }

  // grade --list: one row per listed item — named numbers ✗ with their words, the other shown items ok, listed but not
  // shown `unshown`; --no-reply: every listed item `unshown` (never ok, never ✗). Never twice for one run + id.
  const gradeList = (date) => {
    let list
    try {
      list = JSON.parse(readFileSync(resolve(flags.list), 'utf8'))
    } catch (e) {
      usage(`cannot read the exception list: ${e.message}`)
    }
    if (!list || !Array.isArray(list.shown) || !Array.isArray(list.unshown)) usage('the exception list must be the exception-list.json that exception-list wrote')
    const noReply = flags['no-reply'] === true
    if (!noReply && typeof flags.reply !== 'string') usage('--reply "<the Human\'s reply>" or --no-reply is required')
    const parsed = noReply ? { items: [] } : parseExceptionReply(flags.reply, list.shown.map((i) => i.n))
    if (parsed.error) usage(parsed.error)
    const wrong = new Map(parsed.items.map((i) => [i.n, i.note]))
    const have = new Set(gradeRows().filter((r) => r.run === flags.run).map((r) => r.id))
    const version = kitVersion()
    const verdictOf = (it, isShown) => (noReply || !isShown ? 'unshown' : wrong.has(it.n) ? '✗' : 'ok')
    const rowsOut = []
    const designs = []
    const layouts = []
    for (const [it, isShown] of [...list.shown.map((i) => [i, true]), ...list.unshown.map((i) => [i, false])]) {
      if (have.has(it.id)) continue
      have.add(it.id)
      const v = verdictOf(it, isShown)
      const family = v === '✗' ? designFamily(it) : null
      // A proposed layout line the Human said `ok` to (shown, not yet in the registry) is written once the grade is.
      const lay = v === 'ok' ? layoutOf(it) : null
      if (lay) layouts.push(lay)
      if (family) designs.push({ family, text: wrong.get(it.n) || squash(it.text), plan: String(it.plan ?? '') })
      const kind = String(it.kind ?? '-').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
      rowsOut.push({
        date, run: flags.run, plan: String(it.plan ?? ''), id: it.id, type: it.type ?? 'self', kind: kind || '-', text: squash(it.text).slice(0, 400),
        triageVerdict: ['accept', 'ask', 'follow-up', 'noise'].includes(it.verdict) ? it.verdict : 'none', triageRecommendation: String(it.rec ?? ''), confidence: Number.isFinite(it.confidence) ? it.confidence : null,
        humanVerdict: v, humanChoice: v === '✗' ? wrong.get(it.n) : '', source: it.source ?? 'self', kitVersion: version,
      })
    }
    // The seen: items are never shown; they are kept as follow-up rows (as `grade --decisions` keeps them), once.
    const haveFollow = new Set(followRows().filter((r) => r.run === flags.run).map((r) => r.id))
    const followOut = (Array.isArray(list.seen) ? list.seen : []).filter((d) => d.verdict !== 'noise' && !haveFollow.has(d.id))
      .map((d) => `| ${date} | ${cell(flags.run)} | ${cell(d.plan)} | ${d.id} | ${cell(fileLineOf(d.text))} | ${cell(String(d.text).slice(0, 400))} | - |`)
    return { designs, layouts, rowsOut: rowsOut.map((r) => JSON.stringify(r)), followOut, graded: [...rowsOut.map((r) => { const it = [...list.shown, ...list.unshown].find((i) => i.id === r.id) ?? {}; return { id: r.id, text: it.planText ?? it.text, verdict: r.humanVerdict } }),
      ...(Array.isArray(list.seen) ? list.seen : []).map((d) => ({ id: d.id, text: d.text, verdict: 'unshown' }))] }
  }

  // Card outcomes per card kind ([human] | [ui]) and the Human's free-text notes, recorded as given.
  const CARDS = 'docs/brain/card-outcomes.jsonl'
  const NOTES = 'docs/brain/validation-notes.jsonl'
  const appendJsonl = (rel, rowsOut) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    const old = existsSync(join(dir, rel)) ? readFileSync(join(dir, rel), 'utf8') : ''
    writeFileSync(join(dir, rel), `${old}${old && !old.endsWith('\n') ? '\n' : ''}${rowsOut.map((r) => JSON.stringify(r)).join('\n')}\n`)
  }
  const cardsCmd = () => {
    if (typeof flags.plan !== 'string') usage('--plan <plan file> is required')
    if (typeof flags.reply !== 'string') usage('--reply "ok: 1 2 · failed: 3 <what went wrong> · skipped: 4" is required')
    const planFile = resolve(dir, flags.plan)
    if (!existsSync(planFile)) {
      process.stderr.write(`DECISION_LOG: no plan file ${flags.plan}\n`)
      process.exit(1)
    }
    const text = readFileSync(planFile, 'utf8')
    const plan = /(?:^|[\\/])(\d{3})-[^\\/]*\.plan\.md$/.exec(planFile)?.[1] ?? /^# Plan (\d{1,4})\b/m.exec(text)?.[1] ?? ''
    const cards = planCards(text)
    const parsed = parseCardReply(flags.reply, cards.length)
    if (parsed.error) usage(parsed.error)
    const date = typeof flags.date === 'string' ? flags.date : today()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) usage(`--date "${flags.date}" is not YYYY-MM-DD`)
    const run = typeof flags.run === 'string' ? flags.run : `ship-${plan}`
    const have = new Set(readJsonl(join(dir, CARDS)).filter((r) => r.run === run && r.plan === plan).map((r) => r.card))
    const version = kitVersion()
    const rowsOut = parsed.items.filter((i) => !have.has(i.card)).map((i) => ({ date, run, plan, card: i.card, kind: cards[i.card - 1].kind, outcome: i.outcome, note: i.note, text: cards[i.card - 1].text.slice(0, 400), kitVersion: version }))
    if (rowsOut.length) appendJsonl(CARDS, rowsOut)
    const n = (o) => rowsOut.filter((r) => r.outcome === o).length
    process.stdout.write(`CARDS: ${rowsOut.length} recorded (${n('passed')} passed, ${n('failed')} failed, ${n('skipped')} skipped) → ${CARDS}\n`)
    // --slot <folder>: the cards of that validating slot are answered (and any fix handed off): stop its server and end it.
    // Loaded only here: lib/slot-procs.mjs holds config placeholders, and the kit's tools import this file from core/
    // unrendered, so a top-level import broke every one of them (SyntaxError at slot-procs.mjs:45).
    if (typeof flags.slot === 'string') {
      import('./lib/slot-procs.mjs').then(({ endSlotValidation }) => {
        const ended = endSlotValidation(resolve(flags.slot))
        process.stdout.write(ended.branch ? `CARDS: slot ${flags.slot} stopped (validating ${ended.branch} ended, ${ended.lines.length} action(s))\n` : `CARDS: slot ${flags.slot} was not validating\n`)
      }, (e) => {
        process.stderr.write(`CARDS: slot ${flags.slot} not stopped: ${String(e?.message ?? e).split('\n')[0]}\n`)
        process.exitCode = 1
      })
    }
  }
  // One design correction per family. From the suggestAfter-th one the family's default and its `when:` line are
  // proposed — printed only; the Human's `default yes` writes them. A family that has a default is not asked again.
  function recordDesign({ family, text, date, source, run = '', plan = '' }) {
    const said = oneLine(text).slice(0, 400)
    // `tag` makes the row a product-defaults remark too (the same count, the same default id).
    appendJsonl(DESIGN, [{ date, tag: `design-${family}`, family, text: said, source, run, plan }])
    const rows = readJsonl(join(dir, DESIGN)).filter((r) => r.family === family)
    process.stdout.write(`DESIGN: recorded ${family} (${rows.length}) → ${DESIGN}\n`)
    if (rows.length < design.suggestAfter) return
    const id = `design-${family}`
    const contract = join(dir, design.contract)
    const status = existsSync(contract) ? defaultStatus(readFileSync(contract, 'utf8'), id) : null
    if (status !== null) {
      process.stdout.write(`DEFAULTS: noted ${id} — already a default (${status}); not asked again\n`)
      return
    }
    process.stdout.write(`DEFAULTS: suggest ${id} — ${rows.length} times — reply: default yes ${id} | default no ${id}\n`)
    process.stdout.write(`REGISTRY: proposed for the ${family} when: line — "${said}" (not written; only after default yes ${id})\n`)
  }

  // The Human's `ok` on a proposed layout line: it becomes the family's `layout:` line for that breakpoint.
  function writeLayout({ family, breakpoint, line }) {
    const registry = join(dir, design.registry)
    const next = existsSync(registry) && design.withLayout ? design.withLayout(readFileSync(registry, 'utf8'), family, breakpoint, oneLine(line)) : null
    if (next === null) {
      process.stdout.write(`REGISTRY: layout ${breakpoint} not written — no "### ${family}" family in ${design.registry}\n`)
      return
    }
    writeFileSync(registry, next)
    process.stdout.write(`REGISTRY: layout ${breakpoint} written to the ${family} family → ${design.registry}\n`)
  }

  const noteCmd = () => {
    const date = typeof flags.date === 'string' ? flags.date : today()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) usage(`--date "${flags.date}" is not YYYY-MM-DD`)
    if (flags.layout === true) {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(String(flags.family ?? '')) || !/^[a-z][\w-]*$/.test(String(flags.breakpoint ?? '')) || typeof flags.text !== 'string' || !flags.text.trim()) usage('note --layout needs --family <family-id> --breakpoint <name> --text "<the layout line>"')
      writeLayout({ family: flags.family, breakpoint: String(flags.breakpoint).toLowerCase(), line: flags.text })
      return
    }
    if (flags.design === true) {
      const family = String(flags.family ?? '')
      if (!/^[a-z0-9][a-z0-9-]*$/.test(family)) usage('note --design needs --family <family-id>')
      if (typeof flags['accept-when'] === 'string') {
        const contract = join(dir, design.contract)
        const fail = (why) => {
          process.stderr.write(`DECISION_LOG: ${why}\n`)
          process.exit(1)
        }
        if (!existsSync(contract) || defaultStatus(readFileSync(contract, 'utf8'), `design-${family}`) !== 'on') fail(`design-${family} is not an on default — the when: line is written only after the Human's default yes design-${family}`)
        const registry = join(dir, design.registry)
        const next = existsSync(registry) ? withWhen(readFileSync(registry, 'utf8'), family, oneLine(flags['accept-when'])) : null
        if (next === null) fail(`no "### ${family}" family in ${design.registry}`)
        writeFileSync(registry, next)
        process.stdout.write(`REGISTRY: added to the ${family} when: line → ${design.registry}\n`)
        return
      }
      if (typeof flags.text !== 'string' || !flags.text.trim()) usage('--text "<the Human\'s words>" is required')
      recordDesign({ family, text: flags.text, date, source: 'chat', run: typeof flags.run === 'string' ? flags.run : '', plan: typeof flags.plan === 'string' ? flags.plan : '' })
      return
    }
    if (typeof flags.text !== 'string' || !flags.text.trim()) usage('--text "<the note>" is required')
    appendJsonl(NOTES, [{ date, run: typeof flags.run === 'string' ? flags.run : '', plan: typeof flags.plan === 'string' ? flags.plan : '', text: flags.text, kitVersion: kitVersion() }])
    process.stdout.write(`NOTE: recorded → ${NOTES}\n`)
  }

  // The decisions of a plan not graded yet, numbered on from the highest graded one; the list `grade --decisions` reads.
  const pendingCmd = () => {
    if (typeof flags.plan !== 'string') usage('--plan <plan file> is required')
    if (typeof flags.out !== 'string') usage('--out <list.json> is required')
    const planFile = resolve(dir, flags.plan)
    if (!existsSync(planFile)) {
      process.stderr.write(`DECISION_LOG: no plan file ${flags.plan}\n`)
      process.exit(1)
    }
    const nnn = /(?:^|[\\/])(\d{3})-[^\\/]*\.plan\.md$/.exec(planFile)?.[1] ?? ''
    const list = pendingDecisions(readFileSync(planFile, 'utf8'), nnn)
    const out = resolve(flags.out)
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, `${JSON.stringify(list, null, 2)}\n`)
    for (const d of list) process.stdout.write(`${d.id} · ${d.text}\n`)
    process.stdout.write(list.length ? `DECISIONS: ${list.length} to grade\n` : 'DECISIONS: none to grade\n')
  }

  if (cmd === 'add') add()
  else if (cmd === 'pending') pendingCmd()
  else if (cmd === 'exception-list') exceptionListCmd()
  else if (cmd === 'cards') cardsCmd()
  else if (cmd === 'note') noteCmd()
  else if (cmd === 'grade') grade()
  else if (cmd === 'stats') statsCmd()
  else if (cmd === 'follow-ups') followUpsCmd()
  else if (cmd === 'repeats') repeats()
  else if (cmd === 'rules') rulesCmd()
  else if (cmd === 'lessons') lessonsCmd()
  else if (cmd === 'case') caseCmd()
  else if (cmd === 'learn') learn()
  else usage(cmd ? `unknown command "${cmd}"` : 'a command is required')
}

/** The project's own paths and threshold, where the installed libs load; the kit's defaults otherwise. */
async function designSettings() {
  const out = { ...DESIGN_SETTINGS }
  try {
    const d = await import('./lib/product-defaults.mjs')
    const r = await import('./lib/registry.mjs')
    Object.assign(out, { contract: d.CONTRACT_PATH, suggestAfter: d.SUGGEST_AFTER, registry: r.REGISTRY_PATH, withLayout: r.withLayout })
  } catch { /* scripts/node_modules not installed: the defaults */ }
  return out
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2), await designSettings())
