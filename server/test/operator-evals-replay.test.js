'use strict';
/**
 * Plan 1015: the six eval files played on their recorded answers against the real app, listening. No model: the door in
 * script mode is the only address GEMINI_BASE_URL names.
 */
const path = require('node:path');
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
let reportOf;
const NAMES = ['PORT', 'GEMINI_BASE_URL', 'CLAUDE_BIN'];
const before = Object.fromEntries(NAMES.map(name => [name, process.env[name]]));

beforeAll(async () => {
  const app = await buildTestApp();
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const [format, runner, cassette, door, check] = await Promise.all(
    ['eval-format.mjs', 'eval-run.mjs', 'cassette.mjs', 'model-proxy.mjs', 'eval-check.mjs'].map(load));
  ({ reportOf } = check);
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

  it('a failure keeps the reply', async () => {
    const answers = [{ text: 'אכין את הכרטיס מיד' }];
    const textOnly = { suppliers: { skill: 'suppliers', source: 'scripted', cases: { 'supplier-create-full#1': answers } } };
    const results = await replay({ cassettes: textOnly, filters: { cases: ['supplier-create-full'], phrasing: 1 } });
    expect(results[0].ok).toBe(false);
    expect(results[0].reasons).toContain('confirm: no proposal in the turn');
    const [row] = reportOf(results, { mode: 'replay' }).phrasings;
    expect(row).toMatchObject({ ok: false, reply: 'אכין את הכרטיס מיד' });
    expect(row).not.toHaveProperty('question');
  });

  it('the answer of the member is sent only after a text', async () => {
    const filters = { cases: [DAYS_CASE], phrasing: 1 };
    const [asked] = await replay({ filters });
    expect(asked).toMatchObject({ ok: true, firstReply: 'יש עוד פרטים?', reply: 'ok' });
    expect(asked.steps.filter(step => step.tool === 'load_skill')).toHaveLength(2);

    const atOnce = changed('suppliers', DAYS_CASE, answers => answers.splice(0, 2));
    const [direct] = await replay({ cassettes: atOnce, filters });
    expect(direct.ok).toBe(true);
    expect(direct).not.toHaveProperty('firstReply');
  });

  it('a case with every detail does not accept a question', async () => {
    for (const id of ['supplier-create-full', 'client-create-full', 'product-create-full', 'event-create', 'event-create-more-words']) {
      const found = files.flatMap(file => file.cases).find(one => one.id === id);
      expect(found, id).not.toHaveProperty('then');
      expect(found.confirm, id).toBe(true);
      expect(found.expectTools.at(-1).name, id).toBe('propose_create');
    }
  });

  it('replay needs no model', async () => {
    expect(process.env.GEMINI_BASE_URL).toBe(proxy.baseUrl);
    const results = await replay({ filters: { skills: ['reads'] } });
    expect(results.length).toBeGreaterThan(0);
    expect(failures(results)).toEqual([]);
  });
});
