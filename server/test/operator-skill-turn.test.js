'use strict';
/**
 * Plan 1013: the two-stage turn, with a scripted model and a fake api object, and through the real route with the model
 * faked by stubbing global fetch.
 */
const request = require('supertest');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { resetForTests } = require('../services/gemini-client');
const { clearCapCache } = require('../services/ai-cap');
const { clearModuleCache } = require('../middleware/require-module');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');
const { runOperatorTurn } = require('../services/operator-turn');
const { OPERATOR_PROMPT_VERSION } = require('../services/operator-prompt');
const { todayBlock } = require('../services/frontdesk-prompt');
const { allSkills, skillIndex, loadSkill } = require('../operator/skills');

const owner = { userId: 'u1', businessId: 'b', businessRole: 'owner' };
const staff = { userId: 'u2', businessId: 'b', businessRole: 'staff' };
const now = new Date('2026-03-10T09:30:00Z');
const suppliersSkill = allSkills().find(skill => skill.id === 'suppliers');

const reply = parts => ({ kind: 'ok', model: 'm1', data: { candidates: [{ content: { role: 'model', parts } }] } });
const callPart = (name, args = {}) => ({ functionCall: { name, args } });
const call = (name, args) => reply([callPart(name, args)]);
const text = value => reply([{ text: value }]);

const writes = { post: vi.fn(), put: vi.fn(), delete: vi.fn() };
const api = { get: vi.fn(async () => ({ status: 200, body: [] })), ...writes };
const log = { info: () => {}, warn: () => {} };

/** A turn whose model answers from the list, then with a text. */
async function turnOf(answers, user = owner) {
  const ask = vi.fn(async () => text('בסדר'));
  for (const answer of answers) ask.mockResolvedValueOnce(answer);
  const messages = [{ role: 'user', text: 'בקשה' }];
  const turn = await runOperatorTurn({ messages, ask, api, log, user, now });
  return { ask, turn };
}

const declaredIn = body => body.tools[0].functionDeclarations.map(d => d.name);
/** What the model was told about its calls of the round before request `at`. */
const heard = (ask, at) => ask.mock.calls[at][0].contents.at(-1).parts.map(p => p.functionResponse.response);

describe('operator skill turn', () => {
  it('stage one has no write tool', async () => {
    const { ask } = await turnOf([]);
    const [body] = ask.mock.calls[0];
    const names = declaredIn(body);
    expect(names).toEqual(expect.arrayContaining(['load_skill', 'find_items', 'get_item', 'count_items', 'my_actions_today']));
    expect(names.filter(name => name.startsWith('propose_'))).toEqual([]);
    const system = body.system_instruction.parts[0].text;
    for (const { id } of skillIndex({ role: 'owner' })) expect(system).toContain(id);
    expect(system).toContain('call load_skill');
    for (const line of todayBlock(now).split('\n')) expect(system).toContain(line);
  });

  it('load_skill narrows the next request', async () => {
    const { ask } = await turnOf([call('load_skill', { id: 'suppliers' })]);
    expect(declaredIn(ask.mock.calls[1][0]).sort()).toEqual([...suppliersSkill.tools, 'load_skill'].sort());
    const [loaded] = heard(ask, 1);
    expect(loaded).toEqual(loadSkill('suppliers', { role: 'owner' }));
    expect(loaded).toMatchObject({ instructions: suppliersSkill.body, tools: suppliersSkill.tools });
    expect(loaded.actions.length).toBeGreaterThan(0);

    const unknown = await turnOf([call('load_skill', { id: 'nope' })]);
    expect(heard(unknown.ask, 1)).toEqual([{ error: 'unknown_skill', skills: skillIndex({ role: 'owner' }).map(s => s.id) }]);
    expect(declaredIn(unknown.ask.mock.calls[1][0])).toEqual(declaredIn(unknown.ask.mock.calls[0][0]));
  });

  it('a tool that is not offered is refused', async () => {
    const create = call('propose_create', { type: 'suppliers', fields: '{"nameHebrew":"א"}' });
    const early = await turnOf([create]);
    expect(heard(early.ask, 1)).toEqual([{ error: 'load_skill_first' }]);
    expect(early.turn).not.toHaveProperty('plan');

    const other = await turnOf([
      call('load_skill', { id: 'reads' }), call('propose_update', { type: 'suppliers', id: 's1', fields: '{}' }),
    ]);
    expect(heard(other.ask, 2)).toEqual([{ error: 'not_in_skill' }]);
    for (const write of Object.values(writes)) expect(write).not.toHaveBeenCalled();
  });

  it('a skill the role may not use is refused', async () => {
    const refused = await turnOf([call('load_skill', { id: 'suppliers' })], staff);
    expect(heard(refused.ask, 1)).toEqual([{ error: 'not_allowed' }]);
    expect(declaredIn(refused.ask.mock.calls[1][0])).toEqual(declaredIn(refused.ask.mock.calls[0][0]));

    const { ask } = await turnOf(['suppliers', 'clients', 'products'].map(id => call('load_skill', { id })));
    expect(heard(ask, 3)).toEqual([{ error: 'too_many_skills' }]);
    expect(declaredIn(ask.mock.calls[3][0])).toEqual(declaredIn(ask.mock.calls[2][0]));
  });

  it('the round budget is six', async () => {
    const ask = vi.fn(async () => call('count_items', { type: 'products' }));
    await runOperatorTurn({ messages: [{ role: 'user', text: 'כמה?' }], ask, api, log, user: owner, now });
    expect(ask.mock.calls.map(([body]) => body.toolConfig.functionCallingConfig.mode))
      .toEqual(['AUTO', 'AUTO', 'AUTO', 'AUTO', 'AUTO', 'AUTO', 'NONE']);
  });
});

describe('operator skill turn through the route', () => {
  let app;
  let server;
  let queue;
  const portBefore = process.env.PORT;

  beforeAll(async () => {
    app = await buildTestApp();
    server = app.listen(0);
    await new Promise(resolve => server.once('listening', resolve));
    process.env.PORT = String(server.address().port);
  }, 60000);

  afterAll(async () => {
    await new Promise(resolve => server.close(resolve));
    if (portBefore === undefined) delete process.env.PORT;
    else process.env.PORT = portBefore;
    await teardownTestApp();
  });

  beforeEach(async () => {
    resetForTests();
    clearCapCache();
    clearModuleCache();
    queue = [];
    vi.stubGlobal('fetch', vi.fn(async () => queue.shift()));
    await _waitForUsageWritesForTests();
    for (const c of ['assistantActions', 'aiUsage', 'GEMINI_USAGE', 'suppliers']) await testDb().collection(c).deleteMany({});
  });

  afterEach(async () => {
    await _waitForUsageWritesForTests();
    vi.unstubAllGlobals();
  });

  const modelParts = parts => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: 'model', parts } }] }) });
  const modelCall = (name, args = {}) => modelParts([callPart(name, args)]);
  const modelText = value => modelParts([{ text: value }]);

  const tokenOf = businessId => signTestToken({ userId: 'u-' + businessId, businessId });
  const post = (url, token, body) => request(app).post('/api/v1/ai/operator' + url)
    .set('Authorization', `Bearer ${token}`)
    .send(body);
  const askTurn = token => post('/turn', token, { messages: [{ role: 'user', text: 'תוסיף ספק' }] });

  /** The calls of the first worked example of the suppliers skill, in order. */
  const workedExample = () => suppliersSkill.body.split('\n\n')
    .find(block => block.startsWith('Example.'))
    .split('\n')
    .filter(line => line.startsWith('call: '))
    .map(line => /^call: (\w+) (\{.*\})$/.exec(line))
    .map(([, name, args]) => modelCall(name, JSON.parse(args)));

  const proposalRows = () => testDb().collection('assistantActions').find({ row: 'proposal' }).toArray();

  it('the log row says which prompt and which skill', async () => {
    const token = tokenOf('bLog');
    queue = [modelCall('load_skill', { id: 'suppliers' }), ...workedExample(), modelText('הכנתי')];
    const res = await askTurn(token);
    expect(res.status).toBe(200);
    const [row] = await proposalRows();
    expect(row.promptVersion).toBe(OPERATOR_PROMPT_VERSION);
    expect(row.skill).toEqual({ id: 'suppliers', version: suppliersSkill.version });

    // A proposal made without a loaded skill: the undo card of the step the member confirmed.
    expect((await post('/confirm', token, { plan: res.body.plan })).status).toBe(200);
    queue = [modelCall('undo_last'), modelText('הכנתי ביטול')];
    const undone = await askTurn(token);
    expect(undone.body.undo).toBeDefined();
    const card = (await proposalRows()).find(one => one.proposalId === undone.body.undo.id);
    expect(card.promptVersion).toBe(OPERATOR_PROMPT_VERSION);
    expect(card).not.toHaveProperty('skill');
  });

  it('the whole supplier example works end to end', async () => {
    queue = [modelCall('load_skill', { id: 'suppliers' }), ...workedExample(), modelText('הכנתי')];
    const res = await askTurn(tokenOf('bExample'));
    expect(res.status).toBe(200);
    expect(res.body.proposal).toMatchObject({
      kind: 'create', type: 'suppliers',
      fields: { deliveryDays: [0, 3], leadTimeDays: 2, minOrderMov: 300, orderCutoffTime: '14:00' },
    });
    expect(await testDb().collection('suppliers').countDocuments({ businessId: 'bExample' })).toBe(0);
  });
});
