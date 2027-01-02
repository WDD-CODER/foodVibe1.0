// Plan 1015: plays each phrasing against the real route of a listening app, on a fresh copy of the fixture. The app,
// the database and the token signer come in, so the command and the server test share it.
import { request } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { checkCase } from './eval-check.mjs'
import { EVALS_DIR, ROOT } from './eval-format.mjs'
import { readCassette } from './cassette.mjs'

const require = createRequire(import.meta.url)
const OWNER = 'eval_owner'
/** Each phrasing has its own user, so the operator limiter (per user) never stops a run. */
let users = 0
/** Plan 1054: this many `error` results in a row stop the run. */
const ERRORS_IN_A_ROW = 3
const BROKEN_REASON = 'not run: the model failed three times in a row'
const LIMIT_REASON = 'not run: the model limit was reached'

/** Made-up finished jobs, as the rows of the action log hold them. */
const STALE_JOBS = [
  {
    skill: 'waste', action: 'D1', kind: 'special', type: 'wasteEntries', label: 'בצל',
    after: { kind: 'product', quantity: 7, unit: 'kg', reason: 'spoiled' },
  },
  {
    skill: 'suppliers', action: 'C1', kind: 'create', type: 'suppliers', label: 'דגים של מוטי',
    after: { nameHebrew: 'דגים של מוטי', phone: '052-8887766', deliveryDays: [1, 4] },
  },
  {
    skill: 'clients', action: 'F1', kind: 'create', type: 'clients', label: 'נועה שפירא',
    after: { name: 'נועה שפירא', phone: '053-4445566' },
  },
]

/** The finished job put before a phrasing of `skill`: one of another skill. */
export const staleJob = skill => STALE_JOBS.find(job => job.skill !== skill)

/** Plan 1055: stores that job in the member's log, as a confirmed step. @returns its proposal id. */
async function storeStaleJob(db, { skill, businessId, userId }) {
  const { skill: _own, ...job } = staleJob(skill)
  const proposalId = `eval-stale-${userId}`
  const now = Date.now()
  await db.collection('assistantActions').insertOne({
    _id: proposalId, businessId, userId, row: 'step', planId: proposalId, proposalId, stepIndex: 0,
    targetId: 'eval_stale_item', ok: true, status: 201, createdAt: now, expiresAt: new Date(now + 86400000), ...job,
  })
  return proposalId
}

/** `$saved` inside a case or a script is the id of what the case's `after` card saved. */
function withSaved(value, id) {
  if (value === '$saved') return id
  if (Array.isArray(value)) return value.map(one => withSaved(one, id))
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, withSaved(one, id)]))
}

export const cassetteFile = skill => join(EVALS_DIR, 'recorded', `${skill}.json`)

/** The phrasings the filters leave: `[{ file, evalCase, phrasing, text }]`. */
export function selectPhrasings(files, { skills, cases, phrasing } = {}) {
  return files
    .filter(file => !skills || skills.includes(file.skill))
    .flatMap(file => file.cases
      .filter(evalCase => !cases || cases.includes(evalCase.id))
      .flatMap(evalCase => evalCase.say
        .map((text, index) => ({ file, evalCase, phrasing: index + 1, text }))
        .filter(one => !phrasing || one.phrasing === phrasing)))
}

/** `node:http` with no limit of its own: a turn through the stand-in may take minutes. */
function post(url, token, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body)
    const req = request(url, {
      method: 'POST',
      agent: false,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
      },
    }, res => {
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('error', reject)
      res.on('end', () => {
        let parsed = null
        try {
          parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        } catch {
          // Not JSON: the status says enough.
        }
        resolve({ status: res.statusCode, body: parsed })
      })
    })
    req.on('error', reject)
    req.end(payload)
  })
}

const collectionNames = async db => (await db.listCollections({}, { nameOnly: true }).toArray()).map(c => c.name)

/** Removes what the eval business holds (with its log and usage rows) and inserts the fixture again. */
async function resetBusiness({ db, businessId, buildFixture }, fixture) {
  // Usage rows are written after the answer: wait, or they would land after the delete.
  await require(join(ROOT, 'server/services/ai-usage.js'))._waitForUsageWritesForTests()
  for (const name of await collectionNames(db)) {
    await db.collection(name).deleteMany(name === 'businesses' ? { _id: businessId } : { businessId })
  }
  const docs = buildFixture(fixture, { businessId, userId: OWNER })
  for (const [name, list] of Object.entries(docs)) await db.collection(name).insertMany(list)
}

/** A turn that only answered in words: no card of any kind. */
const textOnly = turn => turn.status === 200 && !turn.body?.plan && !turn.body?.proposal && !turn.body?.undo

async function play({ file, evalCase: given, text }, { baseUrl, db, signToken, proxy, businessId }, { stale, script }) {
  const userId = `eval_user_${++users}`
  const token = signToken({ userId, businessId, businessRole: 'owner' })
  const url = `${baseUrl}/api/v1/ai/operator`
  /** The confirmed proposal the turn is told about, and the id of what it saved. */
  let lastStepId
  let savedId
  if (given.after) {
    lastStepId = `eval-after-${userId}`
    const proposal = { id: lastStepId, kind: 'special', label: '', ...given.after }
    const first = await post(`${url}/confirm`, token, { proposal })
    if (first.status !== 200) throw new Error(`${given.id}: the \`after\` card was refused (${first.body?.error})`)
    savedId = first.body.steps[0].targetId
  } else if (stale) {
    lastStepId = await storeStaleJob(db, { skill: file.skill, businessId, userId })
  }
  const evalCase = given.after
    ? { ...given, expectTools: withSaved(given.expectTools, savedId), expectData: withSaved(given.expectData, savedId) }
    : given
  if (script) proxy.setScript(given.after ? withSaved(script, savedId) : script)
  const messages = [{ role: 'user', text }]
  const ask = () => post(`${url}/turn`, token, { messages, ...(lastStepId && { lastStepId }) })
  let turn = await ask()
  let earlierSteps = []
  // The member answers the one question; what both turns called is judged together.
  if (evalCase.then && textOnly(turn)) {
    earlierSteps = turn.body.steps ?? []
    messages.push({ role: 'assistant', text: turn.body.reply }, { role: 'user', text: evalCase.then })
    turn = await ask()
  }
  const { plan, proposal } = turn.body ?? {}
  const confirmed = evalCase.confirm && turn.status === 200 && (plan || proposal)
    ? await post(`${url}/confirm`, token, plan ? { plan } : { proposal })
    : null
  const observed = proxy.observed()
  const steps = [...earlierSteps, ...(turn.body?.steps ?? [])]
  const reply = turn.body?.reply ?? ''
  const question = /[?؟]\s*$/.test(reply)
  const actionLog = (await collectionNames(db)).includes('assistantActions')
    // The case's own counts leave out the job that was put there before the phrasing.
    ? await db.collection('assistantActions').countDocuments({ businessId, proposalId: { $ne: lastStepId ?? '' } })
    : null
  const checked = await checkCase({
    evalCase, skill: file.skill, observed, steps, turn, confirmed, db, businessId, modelError: proxy.modelError?.(),
  })
  return {
    ...checked, calls: observed, answers: proxy.answers(), steps, proposal, plan, actionLog, reply, question,
    ...proxy.metrics(), limited: turn.status === 429 || confirmed?.status === 429,
  }
}

/**
 * @param {object} options `files` from `loadEvalFiles`; `ctx` is `{ baseUrl, db, signToken, proxy, buildFixture,
 *   businessId }`; `cassettes` (`{ [skill]: cassette }`) replaces the recorded files in `replay` mode; `repeat` plays
 *   each phrasing that many times; `stale` stores one finished job of the member before it and names it in the turn.
 * @returns one result per run of a phrasing. After a 429 the rest are `notRun` and `limited` is set on the list; after
 *   three `error` results in a row the rest are `notRun` and `broken` is set.
 */
export async function runEvalSet({
  files, mode, ctx, filters, cassettes, repeat = 1, stale = false, onRow = () => {},
}) {
  const recorded = { ...cassettes }
  const results = []
  let limited = false
  let errors = 0

  /** `null` when the model limit stopped this phrasing. */
  async function run(one, key) {
    await resetBusiness(ctx, one.file.fixture)
    ctx.proxy.reset()
    let script
    if (mode === 'replay') {
      recorded[one.file.skill] ??= readCassette(cassetteFile(one.file.skill))
      script = recorded[one.file.skill].cases[key] ?? []
    }
    const started = Date.now()
    const { limited: hit, ...played } = await play(one, ctx, { stale, script })
    return hit ? null : { ...played, ms: Date.now() - started }
  }

  const runs = selectPhrasings(files, filters)
    .flatMap(one => Array.from({ length: repeat }, (_, index) => ({ ...one, run: index + 1 })))
  for (const one of runs) {
    const { file, evalCase, phrasing } = one
    const broken = errors >= ERRORS_IN_A_ROW
    const played = limited || broken ? null : await run(one, `${evalCase.id}#${phrasing}`)
    if (!broken) limited ||= !played
    if (played) errors = played.kind === 'error' ? errors + 1 : 0
    const row = {
      skill: file.skill,
      case: evalCase.id,
      phrasing,
      run: one.run,
      holdout: evalCase.holdout,
      ...(played ?? { ok: false, notRun: true, reasons: [broken ? BROKEN_REASON : LIMIT_REASON] }),
    }
    results.push(row)
    onRow(row)
  }
  results.limited = limited
  results.broken = !limited && errors >= ERRORS_IN_A_ROW
  return results
}
