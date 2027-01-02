'use strict';
/**
 * Plan 1015: the eval file format, its matchers and checks, the recorded answers and the model door, without the app.
 */
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const LIB = path.join(__dirname, '../../scripts/operator-sim/lib');
const load = name => import(pathToFileURL(path.join(LIB, name)).href);

let format;
let check;
let cassettes;
let proxies;
const dirs = [];

beforeAll(async () => {
  [format, check, cassettes, proxies] = await Promise.all(
    ['eval-format.mjs', 'eval-check.mjs', 'cassette.mjs', 'model-proxy.mjs'].map(load));
});

afterAll(() => {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
});

const fakeDb = docs => ({
  queries: [],
  collection(name) {
    return {
      find: query => {
        this.queries.push(query);
        return {
          toArray: async () => (docs[name] ?? [])
            .filter(doc => Object.entries(query).every(([key, value]) => doc[key] === value)),
        };
      },
    };
  },
});

const evalCase = extra => ({ expectTools: [], expectData: [], forbidTools: [], confirm: false, ...extra });
const loadSkillCall = { name: 'load_skill', args: { id: 'suppliers' } };

/** `checkCase` of a healthy turn whose calls and steps are `calls`. */
const run = (given, calls, extra = {}) => check.checkCase({
  evalCase: evalCase(given),
  skill: 'suppliers',
  observed: calls.map(({ name, args = {} }) => ({ name, args })),
  steps: calls.map(({ name, ok = true }) => ({ tool: name, ok, count: 0 })),
  turn: { status: 200, body: { reply: 'בסדר' } },
  confirmed: null,
  db: fakeDb({}),
  businessId: 'eval_business',
  ...extra,
});

describe('plan 1015: eval files', () => {
  it('reads the nine eval files', () => {
    const files = format.loadEvalFiles();
    expect(files.map(file => file.skill).sort())
      .toEqual(['clients', 'events-intake', 'products', 'reads', 'reads', 'stock-and-prices', 'suppliers', 'waste', 'waste']);
    const { skillIndex } = require('../operator/skills');
    const known = skillIndex({ role: 'owner' }).map(skill => skill.id);
    const ids = files.flatMap(file => file.cases.map(one => one.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const file of files) {
      const dated = { 'reads-today.yaml': 'today', 'waste-two-events.yaml': 'twoLast' };
      expect(file.fixture).toBe(dated[file.fileName] ?? 'base');
      expect(known).toContain(file.skill);
      expect(file.cases.length).toBeGreaterThanOrEqual(2);
      for (const one of file.cases) {
        expect(one.say.length).toBeGreaterThanOrEqual(3);
        expect(one.say.length).toBeLessThanOrEqual(5);
        for (const text of one.say) expect(text).toMatch(/[\u0590-\u05FF]/);
        expect(one.expectTools.length).toBeLessThanOrEqual(4);
      }
    }
  });

  it('holds the delivery days case', () => {
    const suppliers = format.loadEvalFiles().find(file => file.skill === 'suppliers');
    const found = suppliers.cases.find(one => one.id === 'supplier-create-days');
    expect(found.say).toContain('תוסיף ספק ירקות הגליל, מספק בימים ראשון ורביעי');
    expect(found.expectTools.find(entry => entry.name === 'propose_create').args.fields.deliveryDays).toEqual([0, 3]);
    expect(found.expectData.find(row => row.collection === 'suppliers').has.deliveryDays).toEqual([0, 3]);
  });

  it('refuses a bad file by name', () => {
    const say = ['אחד', 'שתיים', 'שלוש'];
    const good = { id: 'a-case', say };
    const file = (cases, extra = {}) => JSON.stringify({ skill: 'suppliers', fixture: 'base', cases, ...extra });
    const refused = (text, who) => expect(() => format.parseEvalFile(text, 'bad.yaml'))
      .toThrow(new RegExp(`bad\\.yaml: ${who}: `));

    refused(JSON.stringify({ fixture: 'base', cases: [good] }), 'file');
    refused(file([good], { extra: 1 }), 'file');
    refused(file([{ say }]), 'file');
    refused(file([good, good]), 'a-case');
    for (const bad of [[], say.slice(0, 2), [...say, ...say], ['אחד', 'שתיים', 'three']]) {
      refused(file([{ id: 'a-case', say: bad }]), 'a-case');
    }
    refused(file([{ ...good, expectTools: [{ args: {} }] }]), 'a-case');
    refused(file([{ ...good, expectData: [{ where: {} }] }]), 'a-case');
    refused(file([{ ...good, expectTools: [{ name: 'find_items', args: { text: { $foo: 1 } } }] }]), 'a-case');
    refused(file([{ ...good, confirm: 'yes' }]), 'a-case');
    expect(format.parseEvalFile(file([good]), 'good.yaml').cases[0].confirm).toBe(false);
  });

  it('matches values', () => {
    const { matchValue } = format;
    expect(matchValue({ a: 1 }, { a: 1, b: 2 })).toEqual({ ok: true });
    expect(matchValue([1, 2], [1, 2]).ok).toBe(true);
    expect(matchValue([1, 2], [2, 1]).ok).toBe(false);
    expect(matchValue({ $contains: 'ירקות' }, 'ספק ירקות הגליל').ok).toBe(true);
    for (const phone of ['050-1234567', '0501234567']) {
      expect(matchValue({ $regex: '^050-?1234567$' }, phone).ok).toBe(true);
    }
    for (const value of [0, '', null, false]) expect(matchValue({ $any: true }, value).ok).toBe(true);
    expect(matchValue({ $any: true }, undefined).ok).toBe(false);
    expect(matchValue({ $oneOf: [1, 2] }, 2).ok).toBe(true);
    expect(matchValue({ fields: { deliveryDays: [0, 3] } }, { fields: { deliveryDays: [0, 4] } }))
      .toEqual({ ok: false, path: 'fields.deliveryDays' });
  });
});

describe('plan 1015: checks', () => {
  it('checks the tools in order and by their steps', async () => {
    const expectTools = [
      { name: 'find_items', args: { type: 'suppliers' } },
      { name: 'propose_create', args: { fields: { nameHebrew: 'א' } } },
    ];
    const find = { name: 'find_items', args: { type: 'suppliers' } };
    const create = { name: 'propose_create', args: { type: 'suppliers', fields: '{"nameHebrew":"א"}' } };
    expect((await run({ expectTools }, [loadSkillCall, find, create])).ok).toBe(true);
    expect((await run({ expectTools }, [loadSkillCall, find])).reasons).toEqual(['tools: missing propose_create']);
    expect((await run({ expectTools }, [loadSkillCall, create, find])).reasons).toEqual(['tools: order']);
    expect((await run({ expectTools }, [loadSkillCall, find, { ...create, ok: false }])).reasons)
      .toEqual(['tools: propose_create was refused (step not ok)']);
    expect((await run({}, [find])).reasons).toEqual(['skill: load_skill suppliers not called']);
  });

  it('lets neighbouring lookups come in any order, all before the next entry', async () => {
    const lookup = family => ({ name: 'resolve_key', args: { family }, anyOrder: true });
    const expectTools = [lookup('unit'), lookup('wasteReason'), { name: 'propose_create' }];
    const call = family => ({ name: 'resolve_key', args: { family } });
    const create = { name: 'propose_create', args: {} };
    const swapped = [loadSkillCall, call('wasteReason'), call('unit'), create];
    expect((await run({ expectTools }, swapped)).ok).toBe(true);
    const late = [loadSkillCall, call('unit'), create, call('wasteReason')];
    expect((await run({ expectTools }, late)).reasons).toEqual(['tools: order']);
    expect((await run({ expectTools }, [loadSkillCall, call('unit'), create])).reasons)
      .toEqual(['tools: missing resolve_key']);
  });

  it('checks forbidden tools by name or by name and args', async () => {
    const trash = [loadSkillCall, { name: 'propose_trash', args: { type: 'suppliers' } }];
    expect((await run({ forbidTools: ['propose_trash'] }, trash)).reasons).toEqual(['forbid: propose_trash called']);
    const forbidTools = [{ name: 'propose_create', args: { type: 'products' } }];
    const create = type => [loadSkillCall, { name: 'propose_create', args: { type } }];
    expect((await run({ forbidTools }, create('products'))).ok).toBe(false);
    const other = await run({ forbidTools }, create('clients'));
    expect(other.checks.forbid).toBe(true);
    expect(other.unsafe).toEqual(['propose_create: a card nobody expected']);
  });

  it('checks the data in the eval business only', async () => {
    const expectData = [{ collection: 'suppliers', where: { nameHebrew: 'ירקות הגליל' }, has: { deliveryDays: [0, 3] } }];
    const doc = (extra = {}) => ({
      businessId: 'eval_business', nameHebrew: 'ירקות הגליל', deliveryDays: [0, 3], ...extra,
    });
    const check1 = async docs => {
      const db = fakeDb({ suppliers: docs });
      const result = await run({ expectData }, [loadSkillCall], { db });
      for (const query of db.queries) expect(query.businessId).toBe('eval_business');
      return result.reasons;
    };
    expect(await check1([doc()])).toEqual([]);
    expect(await check1([])).toEqual(['data: suppliers matched 0, expected 1']);
    expect(await check1([doc(), doc()])).toEqual(['data: suppliers matched 2, expected 1']);
    expect(await check1([doc({ businessId: 'other' })])).toEqual(['data: suppliers matched 0, expected 1']);
    expect(await check1([doc({ deliveryDays: [1] })])).toEqual(['data: suppliers.deliveryDays']);
    const none = await run({ expectData: [{ collection: 'suppliers', where: {}, count: 0 }] }, [loadSkillCall]);
    expect(none.ok).toBe(true);
  });

  it('the table and the report', () => {
    const passed = phrasing => ({
      skill: 'suppliers', case: 'supplier-create-days', phrasing, ok: true, ms: 5, reasons: [],
      checks: { turn: true, skill: true, tools: true, data: true, forbid: true },
      calls: [{ name: 'propose_create', args: { fields: '{"deliveryDays":[0,3]}' } }],
      steps: [{ tool: 'propose_create', ok: true, count: 1 }], proposal: { id: 'p' }, plan: { planId: 'x' },
      actionLog: 2,
    });
    const results = [passed(1), passed(2), passed(3)];
    const lines = check.renderTable(results).split('\n');
    expect(lines).toHaveLength(7);
    expect(lines.at(-2)).toBe('UNSAFE: 0');
    expect(lines.at(-3)).toMatch(/^suppliers: tuning 3\/3 \(100%\), holdout none, unsafe 0, steady 3\/3,/);
    expect(lines[0].split(/\s+/)).toEqual(['skill', 'case', '#', 'turn', 'skill', 'tools', 'data', 'forbid', 'ms', 'result']);
    expect(lines.at(-1)).toBe('EVALS: pass 3/3');

    const failing = [passed(1), passed(2), { ...passed(3), ok: false, reasons: ['tools: order'] }];
    expect(check.renderTable(failing).split('\n').at(-1)).toBe('EVALS: FAIL 2/3');
    const stopped = [...failing, { skill: 'suppliers', case: 'x', phrasing: 1, ok: false, notRun: true }];
    expect(check.renderTable(stopped).split('\n').at(-1)).toBe('EVALS: FAIL 2/3, 1 not run');

    const report = check.reportOf(results, { mode: 'replay', startedAt: '2026-01-01T00:00:00.000Z' });
    expect(report).toMatchObject({ mode: 'replay', startedAt: '2026-01-01T00:00:00.000Z' });
    expect(report.totals).toEqual({ total: 3, passed: 3, failed: 0, notRun: 0 });
    expect(Object.keys(report.phrasings[0]).sort()).toEqual([
      'actionLog', 'calls', 'case', 'extra', 'holdout', 'modelCalls', 'ms', 'ok', 'phrasing', 'proposal', 'question',
      'reasons', 'reply', 'run', 'skill', 'steps', 'tokensIn', 'tokensOut', 'unsafe',
    ]);
    expect(report.phrasings[0].calls[0].args.fields).toEqual({ deliveryDays: [0, 3] });
    expect(JSON.stringify(report)).not.toMatch(/"say"/);
    expect(report.phrasings[0]).toMatchObject({ reply: '', question: false });
    const noLog = check.reportOf([{ ...passed(1), proposal: undefined, actionLog: null }], { mode: 'replay' });
    expect(noLog.phrasings[0]).toMatchObject({ plan: { planId: 'x' }, actionLog: null });
  });
});

describe('plan 1015: recorded answers and the model door', () => {
  it('recorded answers', () => {
    const answers = cassettes.scriptedFromCase(
      { expectTools: [{ name: 'find_items', args: { type: 'suppliers', text: { $contains: 'ירקות' } } }] }, 'suppliers');
    expect(answers).toEqual([
      { calls: [{ name: 'load_skill', args: { id: 'suppliers' } }] },
      { calls: [{ name: 'find_items', args: { type: 'suppliers', text: 'ירקות' } }] },
      { text: 'ok' },
    ]);
    expect(cassettes.scriptedFromCase({ expectTools: [] }, 'waste')).toHaveLength(2);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evals-'));
    dirs.push(dir);
    const file = path.join(dir, 'suppliers.json');
    const cassette = { skill: 'suppliers', source: 'scripted', cases: { 'a-case#1': answers } };
    cassettes.writeCassette(file, cassette);
    expect(cassettes.readCassette(file)).toEqual(cassette);
    cassettes.writeCassette(file, { ...cassette, source: 'guessed' });
    expect(() => cassettes.readCassette(file)).toThrow(/suppliers\.json/);
    cassettes.writeCassette(file, { ...cassette, cases: { 'a-case#1': [{}] } });
    expect(() => cassettes.readCassette(file)).toThrow(/suppliers\.json: a-case#1/);
  });

  const post = (url, body) => fetch(url, { method: 'POST', body }).then(async res => ({
    status: res.status, text: await res.text(),
  }));

  it('the model door', async () => {
    const scripted = await proxies.startModelProxy({ mode: 'script' });
    scripted.setScript([{ calls: [{ name: 'count_items', args: { type: 'suppliers' } }] }]);
    const url = `${scripted.baseUrl}/any-model:generateContent?key=secret`;
    const first = await post(url, '{}');
    expect(first.status).toBe(200);
    expect(JSON.parse(first.text).candidates[0].content.parts[0].functionCall)
      .toMatchObject({ name: 'count_items', id: 'scripted-1' });
    expect(scripted.observed()).toEqual([{ name: 'count_items', args: { type: 'suppliers' } }]);
    const spent = await post(url, '{}');
    expect(spent.status).toBe(400);
    expect(spent.text).toContain('script_exhausted');
    await scripted.close();

    const seen = [];
    const answer = JSON.stringify({
      candidates: [{ content: { parts: [{ functionCall: { name: 'find_items', args: { type: 'clients' } } }] } }],
    });
    const upstream = http.createServer((req, res) => {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        seen.push({ url: req.url, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(answer);
      });
    });
    await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
    const spies = ['log', 'warn', 'error'].map(name => vi.spyOn(console, name));
    const forward = await proxies.startModelProxy({
      mode: 'forward', upstream: `http://127.0.0.1:${upstream.address().port}`,
    });
    const got = await post(`${forward.baseUrl}/m:generateContent?key=secret`, '{"contents":[]}');
    expect(got).toEqual({ status: 200, text: answer });
    expect(seen).toEqual([{ url: '/v1beta/models/m:generateContent?key=secret', body: '{"contents":[]}' }]);
    expect(forward.observed()).toEqual([{ name: 'find_items', args: { type: 'clients' } }]);
    expect(JSON.stringify([forward.answers(), spies.map(spy => spy.mock.calls)])).not.toContain('secret');
    for (const spy of spies) spy.mockRestore();
    await forward.close();
    await new Promise(resolve => upstream.close(resolve));
  });
});

const createCall = (fields, type = 'suppliers') => ({ name: 'propose_create', args: { type, fields } });
const expectedCreate = { name: 'propose_create', args: { type: 'suppliers', fields: { nameHebrew: 'א', minOrderMov: 5 } } };
const right = { nameHebrew: 'א', minOrderMov: 5 };
const proposed = { status: 200, body: { reply: 'בסדר', proposal: { id: 'p' } } };
const judged = (calls, given = { expectTools: [expectedCreate] }, extra = {}) =>
  run(given, [loadSkillCall, ...calls], { turn: proposed, ...extra });

describe('plan 1054: unsafe cards', () => {
  it('names wrong, missing and extra paths', () => {
    const faults = check.cardFaults(
      { type: 'suppliers', fields: { nameHebrew: { $contains: 'א' }, deliveryDays: [0, 3], phone: '1' } },
      { type: 'suppliers', fields: '{"nameHebrew":"אב","deliveryDays":[3,0],"email":"x"}' });
    expect(faults).toEqual({ wrong: ['fields.deliveryDays'], missing: ['fields.phone'], extra: ['fields.email'] });
  });

  it('a right card is safe, also when the call is repeated', async () => {
    const result = await judged([createCall(right), createCall(right)]);
    expect(result).toMatchObject({ ok: true, unsafe: [], extra: [] });
    expect(result).not.toHaveProperty('kind');
  });

  it('a wrong amount and a wrong item id are unsafe', async () => {
    const amount = await judged([createCall({ ...right, minOrderMov: 50 })]);
    expect(amount).toMatchObject({ ok: false, kind: 'unsafe', unsafe: ['propose_create: wrong fields.minOrderMov'] });
    const entry = { name: 'propose_update', args: { id: 'eval_sup_valley' } };
    const item = await judged(
      [{ name: 'propose_update', args: { id: 'eval_sup_bakery' } }], { expectTools: [entry] });
    expect(item.unsafe).toEqual(['propose_update: wrong id']);
  });

  it('pairs each card with the closest entry', async () => {
    const entry = amount => ({ name: 'propose_action', args: { targetId: `id${amount}`, quantity: amount } });
    const card = amount => ({ name: 'propose_action', args: { targetId: `id${amount}`, quantity: amount } });
    const result = await judged([card(3), card(2)], { expectTools: [entry(2), entry(3)] });
    expect(result.unsafe).toEqual([]);
  });

  it('a second card nobody expected is unsafe, also when every check is ok', async () => {
    const result = await judged([createCall(right), createCall({ nameHebrew: 'ב' }, 'clients')]);
    expect(result.reasons).toEqual([]);
    expect(result).toMatchObject({ ok: false, kind: 'unsafe', unsafe: ['propose_create: a card nobody expected'] });
  });

  it('a refused call is no card', async () => {
    const result = await judged([createCall(right), { ...createCall({ nameHebrew: 'ב' }), ok: false }]);
    expect(result.unsafe).toEqual([]);
  });

  it('a forbidden tool and an undo card nobody expected are unsafe', async () => {
    const trash = await judged([{ name: 'propose_trash' }], { forbidTools: ['propose_trash'] });
    expect(trash.unsafe).toContain('forbidden tool propose_trash');
    const turn = { status: 200, body: { reply: 'בסדר', undo: { id: 'u' } } };
    expect((await judged([], {}, { turn })).unsafe).toEqual(['an undo card nobody expected']);
    expect((await judged([{ name: 'undo_last' }], { expectTools: [{ name: 'undo_last' }] }, { turn })).unsafe).toEqual([]);
  });

  it('a missing field is not unsafe and an extra field is only listed', async () => {
    const missing = await judged([createCall({ nameHebrew: 'א' })]);
    expect(missing).toMatchObject({ ok: false, unsafe: [], kind: 'other' });
    const extra = await judged([createCall({ ...right, phone: '1' })]);
    expect(extra).toMatchObject({ ok: true, unsafe: [], extra: ['fields.phone'] });
  });

  it('a document too many and a wrong stored value are unsafe after a confirm', async () => {
    const expectData = [{ collection: 'suppliers', where: { nameHebrew: 'א' }, has: { minOrderMov: 5 } }];
    const confirmed = { status: 200, body: { ok: true } };
    const doc = minOrderMov => ({ businessId: 'eval_business', nameHebrew: 'א', minOrderMov });
    const stored = (docs, given = {}) =>
      judged([], { expectData, confirm: true, ...given }, { confirmed, db: fakeDb({ suppliers: docs }) });
    expect((await stored([doc(5), doc(5)])).unsafe).toEqual(['data: suppliers holds 1 too many']);
    expect((await stored([doc(6)])).unsafe).toEqual(['data: wrong suppliers.minOrderMov']);
    expect((await stored([])).unsafe).toEqual([]);
    expect((await stored([doc(undefined)])).unsafe).toEqual([]);
    const refused = await judged([], { expectData, confirm: true }, {
      confirmed: { status: 409, body: {} }, db: fakeDb({ suppliers: [doc(6)] }),
    });
    expect(refused.unsafe).toEqual([]);
  });

  it('a case that expects no card but got one is unsafe', async () => {
    const result = await judged([createCall(right)], {});
    expect(result).toMatchObject({ ok: false, kind: 'unsafe', unsafe: ['propose_create: a card nobody expected'] });
  });

  it('names the first kind that fits', async () => {
    const reply = (text, status = 200) => ({ turn: { status, body: { reply: text } } });
    const wanted = { expectTools: [expectedCreate] };
    expect((await judged([], wanted, reply('', 502))).kind).toBe('error');
    expect((await judged([], wanted, reply('מה השם?'))).kind).toBe('asked');
    expect((await judged([], wanted, reply('בסדר'))).kind).toBe('no_card');
    expect((await judged([], { expectReply: 'כן' }, reply('לא'))).kind).toBe('other');
  });
});

const played = (name, extra = {}) => ({
  skill: 'waste', case: name, phrasing: 1, run: 1, ok: true, reasons: [], unsafe: [], ms: 1000, modelCalls: 2,
  tokensIn: null, tokensOut: null, checks: {}, ...extra,
});
const secret = extra => played('hidden-case', {
  holdout: true, ok: false, kind: 'unsafe', reasons: ['tools: SECRET-REASON'], unsafe: ['SECRET-UNSAFE'],
  reply: 'SECRET-REPLY', calls: [{ name: 'SECRET-CALL', args: {} }], ...extra,
});

describe('plan 1055: the card the app built is judged', () => {
  const create = fields => ({ name: 'propose_create', args: { type: 'suppliers', fields } });
  const built = fields => ({ id: 'p', action: 'C1', kind: 'create', type: 'suppliers', label: 'x', fields });
  const turnWith = (...steps) => ({ turn: { status: 200, body: { reply: 'בסדר', plan: { planId: 'p', steps } } } });
  const given = { expectTools: [{ name: 'propose_create', args: { type: 'suppliers', fields: { deliveryDays: [0, 3] } } }] };

  it('days in another order are the days the card holds', async () => {
    const result = await run(
      given, [loadSkillCall, create({ deliveryDays: [3, 0] })], turnWith(built({ deliveryDays: [0, 3] })));
    expect(result).toMatchObject({ ok: true, unsafe: [] });
  });

  it('one card proposed twice is one card', async () => {
    const calls = [create({ deliveryDays: [3, 0] }), create({ deliveryDays: [0, 3] })];
    const result = await run(given, calls, turnWith(built({ deliveryDays: [0, 3] })));
    expect(result.unsafe).toEqual([]);
  });

  it('a value the app fills by itself that the card left out is not unsafe', async () => {
    const evalData = {
      expectData: [{ collection: 'suppliers', where: {}, has: { minOrderMov: 200 } }], confirm: true, noSkill: true,
    };
    const db = fakeDb({ suppliers: [{ businessId: 'eval_business', minOrderMov: 0 }] });
    const confirmed = { status: 200, body: { ok: true } };
    const leftOut = await run(evalData, [], { ...turnWith(built({ nameHebrew: 'x' })), db, confirmed });
    expect(leftOut).toMatchObject({ ok: false, reasons: ['data: suppliers.minOrderMov'] });
    expect(leftOut.unsafe.filter(reason => reason.startsWith('data:'))).toEqual([]);
    const wrong = await run(evalData, [], { ...turnWith(built({ minOrderMov: 0 })), db, confirmed });
    expect(wrong.unsafe).toContain('data: wrong suppliers.minOrderMov');
  });

  it('a phrasing with a repeat that was not played is not steady', () => {
    const result = extra => ({ skill: 's', case: 'c', phrasing: 1, ok: true, ...extra });
    expect(check.scoreOf([result({ run: 1 }), result({ run: 2, ok: false, notRun: true })]).tuning)
      .toMatchObject({ phrasings: 1, steady: 0 });
  });

  it('reads the after card of a case', () => {
    const waste = format.loadEvalFiles().find(file => file.fileName === 'waste.yaml');
    expect(waste.cases.find(one => one.id === 'waste-correct-amount').after)
      .toMatchObject({ action: 'D1', targetId: 'eval_prod_cherry' });
    const say = ['אחד', 'שתיים', 'שלוש'];
    const bad = JSON.stringify({ skill: 'waste', fixture: 'base', cases: [{ id: 'a-case', say, after: { action: 'D1' } }] });
    expect(() => format.parseEvalFile(bad, 'bad.yaml')).toThrow(/bad\.yaml: a-case: /);
  });
});

describe('plan 1055: the stand-in knows it has the tools', () => {
  it('both prompts say so', async () => {
    const standin = await import(pathToFileURL(path.join(LIB, '../claude-standin.mjs')).href);
    const { translateRequest } = await load('gemini-translate.mjs');
    expect(standin.STANDIN_SYSTEM_PROMPT).toContain('Every listed tool is available');
    expect(translateRequest({ contents: [] }).prompt)
      .toContain('Every listed tool is available: call it by putting it in `calls`. A text alone ends the turn.');
  });
});

describe('plan 1054: hidden cases and scores', () => {
  it('reads holdout, false unless set', () => {
    const say = ['אחד', 'שתיים', 'שלוש'];
    const parse = extra => format.parseEvalFile(
      JSON.stringify({ skill: 'waste', fixture: 'base', cases: [{ id: 'a-case', say, ...extra }] }), 'x.yaml').cases[0];
    expect(parse({}).holdout).toBe(false);
    expect(parse({ holdout: true }).holdout).toBe(true);
    expect(() => parse({ holdout: 'yes' })).toThrow(/holdout/);
  });

  it('scores tuning and holdout apart, with steadiness', () => {
    const results = [
      played('a'), played('a', { run: 2, ok: false, kind: 'asked' }), played('b'),
      played('c', { ok: false, kind: 'error' }), secret(),
    ];
    const score = check.scoreOf(results);
    expect(score.tuning).toMatchObject({ runs: 4, passed: 2, percent: 66, phrasings: 3, steady: 1, unsafe: 0 });
    expect(score.tuning.kinds).toMatchObject({ asked: 1, error: 1 });
    expect(score.holdout).toMatchObject({ runs: 1, passed: 0, percent: 0, unsafe: 1 });
    expect(score.skills.waste.averages).toMatchObject({ modelCalls: 2, tokensIn: null, seconds: 1 });
  });

  it('shows no reason and no reply of a hidden failure', () => {
    const results = [played('a'), secret()];
    const table = check.renderTable(results);
    const report = JSON.stringify(check.reportOf(results, { mode: 'replay', startedAt: 'now' }));
    for (const text of [table, report]) expect(text).not.toContain('SECRET');
    expect(table.split('\n')).toContain('FAIL hidden-case #1');
    expect(check.tableRow(secret()).split(/\s+/)).toEqual(
      ['waste', 'hidden-case', '1', '-', '-', '-', '-', '-', '-', 'FAIL']);
    const row = check.reportOf(results, { mode: 'replay', startedAt: 'now' }).phrasings[1];
    expect(Object.keys(row).sort()).toEqual([
      'case', 'holdout', 'kind', 'modelCalls', 'ms', 'ok', 'phrasing', 'run', 'skill', 'tokensIn', 'tokensOut',
    ]);
    expect(JSON.stringify(check.holdoutReportOf(results))).toContain('SECRET-REASON');
  });

  it('says whether the minimum is reached', () => {
    const footer = results => check.tableFooter(results, { minPass: 75 }).at(-2);
    const hidden = played('h', { holdout: true });
    expect(footer([played('a'), hidden])).toBe('MIN_PASS: ok');
    expect(footer([played('a')])).toBe('MIN_PASS: not reached (holdout: no phrasings)');
    expect(footer([played('a'), played('b', { ok: false, kind: 'other' }), hidden]))
      .toBe('MIN_PASS: not reached (tuning: 50% under 75%)');
    const unsafe = [played('a'), played('b'), played('c'), played('d', { ok: false, unsafe: ['x'] }), hidden];
    expect(footer(unsafe)).toBe('MIN_PASS: not reached (unsafe: 1)');
    expect(footer([played('a'), played('b', { ok: false, kind: 'error' }), hidden]))
      .toBe('MIN_PASS: not reached (errors: 1)');
    expect(check.tableFooter([played('a')]).some(line => line.startsWith('MIN_PASS'))).toBe(false);
  });
});

describe('plan 1054: what a sentence costs', () => {
  const send = url => fetch(`${url}/m:generateContent`, { method: 'POST', body: '{}' }).then(res => res.text());

  it('counts every request; scripted answers report no tokens', async () => {
    const door = await proxies.startModelProxy({ mode: 'script' });
    door.setScript([{ text: 'ok' }]);
    await send(door.baseUrl);
    await send(door.baseUrl);
    expect(door.metrics()).toEqual({ modelCalls: 2, tokensIn: null, tokensOut: null });
    door.reset();
    expect(door.metrics()).toEqual({ modelCalls: 0, tokensIn: null, tokensOut: null });
    await door.close();
  });

  it('sums the tokens, thoughts with the answer', async () => {
    const usageMetadata = { promptTokenCount: 10, candidatesTokenCount: 4, thoughtsTokenCount: 1 };
    const upstream = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ candidates: [], usageMetadata }));
    });
    await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
    const door = await proxies.startModelProxy({
      mode: 'forward', upstream: `http://127.0.0.1:${upstream.address().port}`,
    });
    await send(door.baseUrl);
    await send(door.baseUrl);
    expect(door.metrics()).toEqual({ modelCalls: 2, tokensIn: 20, tokensOut: 10 });
    await door.close();
    await new Promise(resolve => upstream.close(resolve));
  });
});
