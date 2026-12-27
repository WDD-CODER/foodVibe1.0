#!/usr/bin/env node
// Plan 1015: plays the Hebrew cases of server/operator/evals/ against the real operator route on an in-memory database.
// Exit codes: 0 all passed, 1 a check failed, 2 a setup problem, 3 the Gemini limit.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { qaCredential } from '../qa/lib/qa-login.mjs'
import { readCassette, scriptedFromCase, writeCassette } from './lib/cassette.mjs'
import { reportOf, tableFooter, tableHeader, tableRow, totalsOf } from './lib/eval-check.mjs'
import { EVALS_DIR, ROOT, loadEvalFiles } from './lib/eval-format.mjs'
import { cassetteFile, runEvalSet, selectPhrasings } from './lib/eval-run.mjs'
import { startModelProxy } from './lib/model-proxy.mjs'

const require = createRequire(import.meta.url)
const MODES = ['standin', 'replay', 'gemini']
const GOOGLE = 'https://generativelanguage.googleapis.com'
const BUSINESS_ID = 'eval_business'

const list = value => value?.split(',').map(one => one.trim()).filter(Boolean)

function readFlags(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      model: { type: 'string' },
      skill: { type: 'string' },
      case: { type: 'string' },
      phrasing: { type: 'string' },
      out: { type: 'string' },
      'confirm-spend': { type: 'boolean' },
      'save-cassette': { type: 'boolean' },
      'write-scripted': { type: 'boolean' },
      list: { type: 'boolean' },
    },
  })
  if (values.list) return values
  if (!MODES.includes(values.model)) throw new Error(`--model is required: ${MODES.join(', ')}`)
  if (values['save-cassette'] && values.model === 'replay') {
    throw new Error('--save-cassette needs --model standin or gemini')
  }
  if (values.phrasing !== undefined && !/^[1-9]\d*$/.test(values.phrasing)) {
    throw new Error('--phrasing is a number from 1')
  }
  return values
}

/** Keeps the recorded answers of the phrasings that did not run. */
function saveCassette(skill, source, cases) {
  let kept = {}
  try {
    kept = readCassette(cassetteFile(skill)).cases
  } catch {
    // No file yet, or a broken one: written anew.
  }
  writeCassette(cassetteFile(skill), { skill, source, cases: { ...kept, ...cases } })
}

function writeScripted(chosen) {
  const bySkill = new Map()
  for (const { file, evalCase, phrasing } of chosen) {
    const cases = bySkill.get(file.skill) ?? {}
    cases[`${evalCase.id}#${phrasing}`] = scriptedFromCase(evalCase, file.skill)
    bySkill.set(file.skill, cases)
  }
  for (const [skill, cases] of bySkill) {
    saveCassette(skill, 'scripted', cases)
    console.log(`written ${cassetteFile(skill)} (${Object.keys(cases).length} phrasings)`)
  }
}

/** The key and the spend rules of `gemini` mode. The key is never printed. */
function geminiKey(flags, chosen) {
  const { OPERATOR_TOOL_ROUNDS } = require(join(ROOT, 'server/generated/schemas/ai-operator.schema.js'))
  // A case with `then` may take two turns.
  const turns = chosen.reduce((sum, { evalCase }) => sum + (evalCase.then === undefined ? 1 : 2), 0)
  const calls = turns * (OPERATOR_TOOL_ROUNDS + 1)
  console.log(`gemini: ${chosen.length} phrasings, at most ${calls} model calls`)
  const key = qaCredential('GEMINI_API_KEY', ROOT)
  if (!key) throw new Error('GEMINI_API_KEY is not set (environment or server/.env)')
  if (!flags['confirm-spend']) throw new Error('gemini mode spends your quota: add --confirm-spend')
  return key
}

/** The stand-in of plan 1010 in this process. */
async function startStandin() {
  const { createStandinServer, runClaude } = await import('./claude-standin.mjs')
  const timeoutMs = Number(process.env.OPERATOR_SIM_CLAUDE_TIMEOUT_MS) || undefined
  const server = createStandinServer({
    run: input => runClaude({ ...input, ...(timeoutMs && { timeoutMs }) }),
    cacheMode: process.env.OPERATOR_SIM_CACHE || 'record',
    ...(process.env.OPERATOR_SIM_CACHE_DIR && { cacheDir: process.env.OPERATOR_SIM_CACHE_DIR }),
    ...(process.env.OPERATOR_SIM_MODEL && { claudeModel: process.env.OPERATOR_SIM_MODEL }),
    log: () => {},
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  return server
}

function writeReport(results, { mode, startedAt, out }) {
  const name = `${mode}-${startedAt.replace(/[:.]/g, '-')}.json`
  const file = resolve(out ?? join(tmpdir(), 'foodvibe-operator-evals', name))
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(reportOf(results, { mode, startedAt }), null, 2) + '\n')
  console.log(`report: ${file}`)
}

function saveRecorded(results, mode) {
  const ran = results.filter(result => !result.notRun)
  for (const skill of new Set(ran.map(result => result.skill))) {
    const cases = Object.fromEntries(ran
      .filter(result => result.skill === skill)
      .map(result => [`${result.case}#${result.phrasing}`, result.answers]))
    saveCassette(skill, mode, cases)
    console.log(`recorded ${cassetteFile(skill)}`)
  }
}

async function main(argv) {
  const flags = readFlags(argv)
  const files = loadEvalFiles()
  if (flags.list) {
    for (const file of files) {
      for (const one of file.cases) console.log(`${file.skill}  ${one.id}  ${one.say.length} phrasings`)
    }
    return 0
  }
  const filters = {
    skills: list(flags.skill), cases: list(flags.case), phrasing: flags.phrasing && Number(flags.phrasing),
  }
  const chosen = selectPhrasings(files, filters)
  if (chosen.length === 0) throw new Error('no phrasing matches --skill, --case and --phrasing')
  if (flags['write-scripted']) {
    writeScripted(chosen)
    return 0
  }

  const mode = flags.model
  const key = mode === 'gemini' ? geminiKey(flags, chosen) : 'eval-no-key'
  const startedAt = new Date().toISOString()
  let standin
  let proxy
  let server
  let helpers
  try {
    if (mode === 'standin') standin = await startStandin()
    proxy = await startModelProxy(mode === 'replay'
      ? { mode: 'script' }
      : { mode: 'forward', upstream: standin ? `http://127.0.0.1:${standin.address().port}` : GOOGLE })

    // Before the app is required. `local` keeps the in-memory database whatever the shell says.
    Object.assign(process.env, {
      DB_TARGET: 'local', NODE_ENV: 'development', GEMINI_API_KEY: key, GEMINI_BASE_URL: proxy.baseUrl,
    })
    process.env.LOG_LEVEL ||= 'silent'
    if (mode !== 'replay') process.env.OPERATOR_MODEL_TIMEOUT_MS = '120000'
    helpers = require(join(ROOT, 'server/test/helpers/app.js'))
    const app = await helpers.buildTestApp()
    server = app.listen(0, '127.0.0.1')
    await new Promise(done => server.once('listening', done))
    process.env.PORT = String(server.address().port)

    console.log(tableHeader())
    const results = await runEvalSet({
      files,
      mode,
      filters,
      ctx: {
        baseUrl: `http://127.0.0.1:${server.address().port}`,
        db: helpers.testDb(),
        signToken: helpers.signTestToken,
        proxy,
        buildFixture: require(join(EVALS_DIR, 'fixtures.js')).buildFixture,
        businessId: BUSINESS_ID,
      },
      onRow: row => console.log(tableRow(row)),
    })

    if (flags['save-cassette']) saveRecorded(results, mode)
    writeReport(results, { mode, startedAt, out: flags.out })
    if (results.limited) {
      const skipped = results.filter(result => result.notRun).map(result => `${result.case} #${result.phrasing}`)
      console.log(`model limit reached; not run: ${skipped.join(', ')}`)
    }
    for (const text of tableFooter(results)) console.log(text)
    if (results.limited) return 3
    return totalsOf(results).failed === 0 ? 0 : 1
  } finally {
    if (server) {
      await new Promise(done => server.close(done))
      await helpers.teardownTestApp()
    }
    await proxy?.close()
    if (standin) await new Promise(done => standin.close(done))
  }
}

main(process.argv.slice(2)).then(
  code => process.exit(code),
  err => {
    console.error(`EVALS: setup problem: ${err.message}`)
    process.exit(2)
  },
)
