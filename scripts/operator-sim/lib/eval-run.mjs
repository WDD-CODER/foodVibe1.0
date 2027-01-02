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

const CARD_READY = 'הכנתי כרטיס. בדקו ואשרו כדי לשמור.'
/** Made-up finished jobs, worded as the widget's history holds them (`op_saved_action`, `op_saved_create`). */
const STALE_JOBS = [
  { skill: 'waste', say: 'זרקתי 7 קילו בצל, התקלקל', saved: 'בוצע: רישום פחת של 7 ק״ג בצל' },
  {
    skill: 'suppliers',
    say: 'תוסיף ספק דגים של מוטי, מספק בימים שני וחמישי, טלפון 052-8887766',
    saved: 'נוסף: דגים של מוטי',
  },
  { skill: 'clients', say: 'תוסיף לקוחה נועה שפירא, טלפון 053-4445566', saved: 'נוסף: נועה שפירא' },
]

/** Two finished jobs that are not of `skill`, as earlier messages. Text only: nothing of them is stored. */
export const staleMessages = skill => STALE_JOBS
  .filter(job => job.skill !== skill)
  .slice(0, 2)
  .flatMap(job => [
    { role: 'user', text: job.say },
    { role: 'assistant', text: CARD_READY },
    { role: 'assistant', text: job.saved },
  ])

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

async function play({ file, evalCase, text }, { baseUrl, db, signToken, proxy, businessId }, { stale }) {
  const token = signToken({ userId: `eval_user_${++users}`, businessId, businessRole: 'owner' })
  const url = `${baseUrl}/api/v1/ai/operator`
  const messages = [...(stale ? staleMessages(file.skill) : []), { role: 'user', text }]
  let turn = await post(`${url}/turn`, token, { messages })
  let earlierSteps = []
  // The member answers the one question; what both turns called is judged together.
  if (evalCase.then && textOnly(turn)) {
    earlierSteps = turn.body.steps ?? []
    messages.push({ role: 'assistant', text: turn.body.reply }, { role: 'user', text: evalCase.then })
    turn = await post(`${url}/turn`, token, { messages })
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
    ? await db.collection('assistantActions').countDocuments({ businessId })
    : null
  const checked = await checkCase({
    evalCase, skill: file.skill, observed, steps, turn, confirmed, db, businessId,
  })
  return {
    ...checked, calls: observed, answers: proxy.answers(), steps, proposal, plan, actionLog, reply, question,
    ...proxy.metrics(), limited: turn.status === 429 || confirmed?.status === 429,
  }
}

/**
 * @param {object} options `files` from `loadEvalFiles`; `ctx` is `{ baseUrl, db, signToken, proxy, buildFixture,
 *   businessId }`; `cassettes` (`{ [skill]: cassette }`) replaces the recorded files in `replay` mode; `repeat` plays
 *   each phrasing that many times; `stale` puts two finished jobs before it.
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
    if (mode === 'replay') {
      recorded[one.file.skill] ??= readCassette(cassetteFile(one.file.skill))
      ctx.proxy.setScript(recorded[one.file.skill].cases[key] ?? [])
    }
    const started = Date.now()
    const { limited: hit, ...played } = await play(one, ctx, { stale })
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
