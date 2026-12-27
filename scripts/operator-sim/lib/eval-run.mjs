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

async function play({ file, evalCase, text }, { baseUrl, db, signToken, proxy, businessId }) {
  const token = signToken({ userId: `eval_user_${++users}`, businessId, businessRole: 'owner' })
  const url = `${baseUrl}/api/v1/ai/operator`
  const messages = [{ role: 'user', text }]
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
    limited: turn.status === 429 || confirmed?.status === 429,
  }
}

/**
 * @param {object} options `files` from `loadEvalFiles`; `ctx` is `{ baseUrl, db, signToken, proxy, buildFixture,
 *   businessId }`; `cassettes` (`{ [skill]: cassette }`) replaces the recorded files in `replay` mode.
 * @returns one result per phrasing; after a 429 the rest are `notRun` and `limited` is set on the list.
 */
export async function runEvalSet({ files, mode, ctx, filters, cassettes, onRow = () => {} }) {
  const recorded = { ...cassettes }
  const results = []
  let stopped = false

  /** `null` when the model limit stopped this phrasing. */
  async function run(one, key) {
    await resetBusiness(ctx, one.file.fixture)
    ctx.proxy.reset()
    if (mode === 'replay') {
      recorded[one.file.skill] ??= readCassette(cassetteFile(one.file.skill))
      ctx.proxy.setScript(recorded[one.file.skill].cases[key] ?? [])
    }
    const started = Date.now()
    const { limited, ...played } = await play(one, ctx)
    return limited ? null : { ...played, ms: Date.now() - started }
  }

  for (const one of selectPhrasings(files, filters)) {
    const { file, evalCase, phrasing } = one
    const played = stopped ? null : await run(one, `${evalCase.id}#${phrasing}`)
    stopped = !played
    const row = {
      skill: file.skill,
      case: evalCase.id,
      phrasing,
      ...(played ?? { ok: false, notRun: true, reasons: ['not run: the model limit was reached'] }),
    }
    results.push(row)
    onRow(row)
  }
  results.limited = stopped
  return results
}
