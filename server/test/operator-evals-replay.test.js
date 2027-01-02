'use strict';
/**
 * Plan 1015: the six eval files played on their recorded answers against the real app, listening. No model: the door in
 * script mode is the only address GEMINI_BASE_URL names.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { pathToFileURL } = require('node:url');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { buildFixture } = require('../operator/evals/fixtures');

const LIB = path.join(__dirname, '../../scripts/operator-sim/lib');
const load = name => import(pathToFileURL(path.join(LIB, name)).href);
const BUSINESS = 'eval_business';
const DAYS_CASE = 'supplier-create-days';

let server;
let proxy;
let files;
let ctx;
let runEvalSet;
let readCassette;
let cassetteFile;
const NAMES = ['PORT', 'GEMINI_BASE_URL', 'CLAUDE_BIN'];
const before = Object.fromEntries(NAMES.map(name => [name, process.env[name]]));

beforeAll(async () => {
  const app = await buildTestApp();
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const [format, runner, cassette, door] = await Promise.all(
    ['eval-format.mjs', 'eval-run.mjs', 'cassette.mjs', 'model-proxy.mjs'].map(load));
  ({ runEvalSet, cassetteFile } = runner);
  ({ readCassette } = cassette);
  proxy = await door.startModelProxy({ mode: 'script' });
  process.env.PORT = String(server.address().port);
  process.env.GEMINI_BASE_URL = proxy.baseUrl;
  process.env.CLAUDE_BIN = path.join(__dirname, 'no-such-claude');
  files = format.loadEvalFiles();
  ctx = {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    db: testDb(),
    signToken: signTestToken,
    proxy,
    buildFixture,
    businessId: BUSINESS,
  };
}, 60000);

afterAll(async () => {
  await proxy?.close();
  await new Promise(resolve => server.close(resolve));
  for (const name of NAMES) {
    if (before[name] === undefined) delete process.env[name];
    else process.env[name] = before[name];
  }
  await teardownTestApp();
});

const replay = (extra = {}) => runEvalSet({ files, mode: 'replay', ctx, ...extra });
const failures = results => results.filter(result => !result.ok)
  .map(result => `${result.case}#${result.phrasing}: ${result.reasons.join('; ')}`);
const galilee = () => testDb().collection('suppliers')
  .find({ businessId: BUSINESS, nameHebrew: 'ירקות הגליל' }).toArray();

/** A copy of one skill's recorded answers with the answers of `caseId#1` changed; the file stays as it is. */
function changed(skill, caseId, change) {
  const copy = structuredClone(readCassette(cassetteFile(skill)));
  change(copy.cases[`${caseId}#1`]);
  return { [skill]: copy };
}

describe('plan 1015: the evals on their recorded answers', () => {
  it('every first case passes on its recorded answers', async () => {
    const expected = files.flatMap(file => file.cases.flatMap(one => one.say)).length;
    const results = await replay();
    expect(failures(results)).toEqual([]);
    expect(results).toHaveLength(expected);
  }, 120000);

  it('a write case ends in the stored document', async () => {
    const filters = { cases: [DAYS_CASE], phrasing: 1 };
    const turnOnly = files.map(file => ({
      ...file, cases: file.cases.map(one => ({ ...one, confirm: false, expectData: [] })),
    }));
    const [turned] = await replay({ files: turnOnly, filters });
    expect(turned.proposal).toBeDefined();
    expect(await galilee()).toEqual([]);

    const [confirmed] = await replay({ filters });
    expect(confirmed.ok).toBe(true);
    const docs = await galilee();
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ nameHebrew: 'ירקות הגליל', deliveryDays: [0, 3] });
  });

  it('every phrasing starts from the fixture', async () => {
    const filters = { cases: [DAYS_CASE], phrasing: 1 };
    const [first] = await replay({ filters });
    await testDb().collection('assistantActions').insertOne({ _id: 'first-run', businessId: BUSINESS });
    await testDb().collection('aiUsage').insertOne({ _id: 'first-run', businessId: BUSINESS });
    const [second] = await replay({ filters });
    expect([first.ok, second.ok]).toEqual([true, true]);
    for (const name of ['assistantActions', 'aiUsage']) {
      expect(await testDb().collection(name).countDocuments({ _id: 'first-run' })).toBe(0);
    }
  });

  it('a refusal stays a refusal', async () => {
    const results = await replay({ filters: { cases: ['client-no-phone'] } });
    expect(failures(results)).toEqual([]);
    for (const result of results) {
      expect(result.calls.filter(call => call.name.startsWith('propose_'))).toEqual([]);
    }
    expect(await testDb().collection('clients').countDocuments({ businessId: BUSINESS })).toBe(2);
  });

  it('a wrong recorded answer fails with its reason', async () => {
    const wrongDays = changed('suppliers', DAYS_CASE, answers => {
      const create = answers.flatMap(answer => answer.calls ?? []).find(call => call.name === 'propose_create');
      create.args.fields.deliveryDays = [0, 4];
    });
    const [days] = await replay({ cassettes: wrongDays, filters: { cases: [DAYS_CASE], phrasing: 1 } });
    expect(days.ok).toBe(false);
    expect(days.reasons).toEqual(['tools: missing propose_create', 'data: suppliers.deliveryDays']);

    const trashes = changed('clients', 'client-no-phone', answers => {
      answers.splice(1, 0, { calls: [{ name: 'propose_trash', args: { type: 'clients', id: 'eval_cli_ronit' } }] });
    });
    const [trash] = await replay({ cassettes: trashes, filters: { cases: ['client-no-phone'], phrasing: 1 } });
    expect(trash.reasons).toEqual(['forbid: propose_trash called']);
  });

  it('replay needs no model', async () => {
    expect(process.env.GEMINI_BASE_URL).toBe(proxy.baseUrl);
    const results = await replay({ filters: { skills: ['reads'] } });
    expect(results.length).toBeGreaterThan(0);
    expect(failures(results)).toEqual([]);
  });
});

describe('plan 1023: the report and the one question', () => {
  it('a failure keeps the reply', async () => {
    const textOnly = changed('suppliers', 'supplier-trash', answers => {
      answers.splice(0, answers.length, { text: 'מה למחוק?' });
    });
    const results = await replay({ cassettes: textOnly, filters: { cases: ['supplier-trash'], phrasing: 1 } });
    expect(results[0].ok).toBe(false);
    expect(results[0].reasons).toContain('tools: missing find_items');
    const { reportOf, tableFooter } = await load('eval-check.mjs');
    const [row] = reportOf(results, { mode: 'replay', startedAt: 'now' }).phrasings;
    expect(row).toMatchObject({ reply: 'מה למחוק?', question: true });
    expect(tableFooter(results)[0]).toContain('| reply: מה למחוק?');
  });

  it('a case answers the one question', async () => {
    const filters = { cases: [DAYS_CASE], phrasing: 1 };
    const answers = readCassette(cassetteFile('suppliers')).cases[`${DAYS_CASE}#1`];
    expect(answers[0].text).toMatch(/\?$/);

    const [answered] = await replay({ filters });
    expect(failures([answered])).toEqual([]);
    expect(answered.proposal).toBeDefined();

    const unanswered = files.map(file => ({
      ...file, cases: file.cases.map(one => ({ ...one, then: undefined })),
    }));
    const [silent] = await replay({ files: unanswered, filters });
    expect(silent.ok).toBe(false);
    expect(silent.reasons).toContain('tools: missing resolve_weekdays');
    expect(silent.reasons).toContain('confirm: no proposal in the turn');
    expect(silent.question).toBe(true);
  });
});

describe('plan 1054: repeats, leftovers and the verdict', () => {
  const one = { cases: [DAYS_CASE], phrasing: 1 };
  const answersOf = () => readCassette(cassetteFile('suppliers')).cases[`${DAYS_CASE}#1`];
  const sumOf = async results => (await load('eval-check.mjs')).scoreOf(results).tuning;

  it('plays a phrasing several times', async () => {
    const results = await replay({ filters: one, repeat: 3 });
    expect(results.map(result => result.run)).toEqual([1, 2, 3]);
    expect(failures(results)).toEqual([]);
    for (const result of results) {
      expect(result).toMatchObject({ modelCalls: answersOf().length, tokensIn: null, tokensOut: null });
    }
    expect(await sumOf(results)).toMatchObject({ runs: 3, phrasings: 1, steady: 1 });
  });

  it('a phrasing that failed once is not steady', async () => {
    let scripts = 0;
    const setScript = given => proxy.setScript(++scripts === 2 ? [{ text: 'בסדר' }] : given);
    const results = await runEvalSet({
      files, mode: 'replay', filters: one, repeat: 3, ctx: { ...ctx, proxy: { ...proxy, setScript } },
    });
    expect(results.map(result => result.ok)).toEqual([true, false, true]);
    expect(await sumOf(results)).toMatchObject({ passed: 2, steady: 0 });
  });

  it('stores one finished job of another skill and names it in the turn', async () => {
    const { staleJob } = await load('eval-run.mjs');
    for (const { skill } of files) expect(staleJob(skill).skill).not.toBe(skill);
    const seen = [];
    const setScript = given => {
      seen.push(testDb().collection('assistantActions').find({ businessId: BUSINESS }).toArray());
      proxy.setScript(given);
    };
    const [result] = await runEvalSet({
      files, mode: 'replay', filters: one, stale: true, ctx: { ...ctx, proxy: { ...proxy, setScript } },
    });
    const rows = await seen[0];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ row: 'step', ok: true, type: 'wasteEntries' });
    // The case's own count leaves the stored job out: one proposal and one confirmed step.
    expect(result.actionLog).toBe(2);
  });

  it("names the stand-in's own error code of a phrasing that failed", async () => {
    const ctxBroken = { ...ctx, proxy: { ...proxy, setScript: () => proxy.setScript([]) } };
    const [result] = await runEvalSet({ files, mode: 'replay', filters: one, ctx: ctxBroken });
    expect(result.reasons).toContain('turn: status 502 (script_exhausted)');
  });

  it('the whole replay set passes with leftovers', async () => {
    const results = await replay({ stale: true });
    expect(failures(results)).toEqual([]);
  }, 120000);

  it('stops after three errors in a row', async () => {
    const broken = { ...ctx, proxy: { ...proxy, setScript: () => proxy.setScript([]) } };
    const results = await runEvalSet({ files, mode: 'replay', filters: { skills: ['reads'] }, ctx: broken });
    expect(results.broken).toBe(true);
    expect(results.limited).toBe(false);
    expect(results.slice(0, 3).map(result => result.kind)).toEqual(['error', 'error', 'error']);
    expect(results.slice(3).every(result => result.notRun)).toBe(true);
    expect(results[3].reasons).toEqual(['not run: the model failed three times in a row']);
  });

  const command = (args, env = {}) => new Promise(resolve => {
    const file = path.join(__dirname, '../../scripts/operator-sim/run-evals.mjs');
    execFile(process.execPath, [file, ...args], { env: { ...process.env, ...env } }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, lines: stdout.trim().split(/\r?\n/), stderr });
    });
  });

  it('the command with a minimum fails while no case is hidden', async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'evals-min-'));
    const report = path.join(out, 'report.json');
    const { code, lines } = await command(
      ['--model', 'replay', '--skill', 'reads', '--min-pass', '75', '--out', report]);
    expect(code).toBe(1);
    expect(lines).toContain('UNSAFE: 0');
    expect(lines.at(-2)).toBe('MIN_PASS: not reached (holdout: no phrasings)');
    expect(lines.at(-1)).toMatch(/^EVALS: pass /);
    expect(fs.readdirSync(out)).toEqual(['report.json']);
    fs.rmSync(out, { recursive: true, force: true });
  }, 120000);

  it('the command refuses a bad flag', async () => {
    const bad = [
      ['--repeat', '11'], ['--min-pass', '0'], ['--repeat', '2', '--write-scripted'], ['--stale', '--write-scripted'],
    ];
    for (const flags of bad) {
      const { code, stderr } = await command(['--model', 'replay', ...flags]);
      expect(code).toBe(2);
      expect(stderr).toContain('EVALS: setup problem');
    }
    const cached = await command(['--model', 'standin', '--repeat', '2'], { OPERATOR_SIM_CACHE: 'record' });
    expect(cached.code).toBe(2);
    expect(cached.stderr).toContain('OPERATOR_SIM_CACHE=off');
  }, 120000);
});
