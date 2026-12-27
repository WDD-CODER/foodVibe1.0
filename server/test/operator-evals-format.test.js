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
  it('reads the six eval files', () => {
    const files = format.loadEvalFiles();
    expect(files.map(file => file.skill).sort())
      .toEqual(['clients', 'events-intake', 'products', 'reads', 'suppliers', 'waste']);
    const { skillIndex } = require('../operator/skills');
    const known = skillIndex({ role: 'owner' }).map(skill => skill.id);
    const ids = files.flatMap(file => file.cases.map(one => one.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const file of files) {
      expect(file.fixture).toBe('base');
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
    for (const then of ['yes', '', 1]) refused(file([{ ...good, then }]), 'a-case');
    refused(file([good], { loadSkill: 'no' }), 'file');
    refused(file([{ ...good, loadSkill: 'no' }]), 'a-case');
    expect(format.parseEvalFile(file([{ ...good, loadSkill: false }]), 'good.yaml').cases[0].loadSkill).toBe(false);
    expect(format.parseEvalFile(file([good]), 'good.yaml').cases[0].loadSkill).toBe(true);
    expect(format.parseEvalFile(file([{ ...good, then: 'כן' }], { loadSkill: false }), 'good.yaml').cases[0])
      .toMatchObject({ then: 'כן', loadSkill: false });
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
    expect((await run({ loadSkill: false }, [find])).ok).toBe(true);
  });

  it('takes lookups in any order and a proposal after them', async () => {
    const [find, days, create, trash] = ['find_items', 'resolve_weekdays', 'propose_create', 'propose_trash'].map(name => ({ name }));
    const expectTools = [find, days, create, trash];
    expect((await run({ expectTools }, [loadSkillCall, days, find, create, trash])).ok).toBe(true);
    expect((await run({ expectTools }, [loadSkillCall, find, create, days, trash])).reasons).toEqual(['tools: order']);
    expect((await run({ expectTools }, [loadSkillCall, find, days, trash, create])).reasons).toEqual(['tools: order']);
    // A lookup that follows a proposal comes after it.
    expect((await run({ expectTools: [create, find] }, [loadSkillCall, find, create])).reasons).toEqual(['tools: order']);
  });

  it('checks forbidden tools by name or by name and args', async () => {
    const trash = [loadSkillCall, { name: 'propose_trash', args: { type: 'suppliers' } }];
    expect((await run({ forbidTools: ['propose_trash'] }, trash)).reasons).toEqual(['forbid: propose_trash called']);
    const forbidTools = [{ name: 'propose_create', args: { type: 'products' } }];
    const create = type => [loadSkillCall, { name: 'propose_create', args: { type } }];
    expect((await run({ forbidTools }, create('products'))).ok).toBe(false);
    expect((await run({ forbidTools }, create('clients'))).ok).toBe(true);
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
      actionLog: 2, reply: 'הכנתי כרטיס',
    });
    const results = [passed(1), passed(2), passed(3)];
    const lines = check.renderTable(results).split('\n');
    expect(lines).toHaveLength(5);
    expect(lines[0].split(/\s+/)).toEqual(['skill', 'case', '#', 'turn', 'skill', 'tools', 'data', 'forbid', 'ms', 'result']);
    expect(lines.at(-1)).toBe('EVALS: pass 3/3');

    const failing = [passed(1), passed(2), { ...passed(3), ok: false, reasons: ['tools: order'] }];
    expect(check.renderTable(failing).split('\n').at(-1)).toBe('EVALS: FAIL 2/3');
    const asked = { ...failing[2], reply: 'באילו ימים?\n' + 'א'.repeat(200), firstReply: 'מה השם?' };
    const [footer] = check.tableFooter([asked]);
    expect(footer).toBe('FAIL supplier-create-days #3: tools: order | reply: באילו ימים? ' + 'א'.repeat(108));
    const stopped = [...failing, { skill: 'suppliers', case: 'x', phrasing: 1, ok: false, notRun: true }];
    expect(check.renderTable(stopped).split('\n').at(-1)).toBe('EVALS: FAIL 2/3, 1 not run');

    const report = check.reportOf(results, { mode: 'replay', startedAt: '2026-01-01T00:00:00.000Z' });
    expect(report).toMatchObject({ mode: 'replay', startedAt: '2026-01-01T00:00:00.000Z' });
    expect(report.totals).toEqual({ total: 3, passed: 3, failed: 0, notRun: 0 });
    expect(Object.keys(report.phrasings[0]).sort()).toEqual(
      ['actionLog', 'calls', 'case', 'ms', 'ok', 'phrasing', 'proposal', 'reasons', 'reply', 'skill', 'steps']);
    // Plan 1022: the reply is kept, so a failure says why; the member's own words still are not.
    expect(report.phrasings[0].reply).toBe('הכנתי כרטיס');
    const questions = check.reportOf([{ ...asked, reply: 'באילו ימים? ' }], { mode: 'standin' });
    expect(questions.phrasings[0]).toMatchObject({ reply: 'באילו ימים? ', question: true, firstReply: 'מה השם?' });
    expect(report.phrasings[0].calls[0].args.fields).toEqual({ deliveryDays: [0, 3] });
    expect(JSON.stringify(report)).not.toMatch(/"say"/);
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
    expect(cassettes.scriptedFromCase({ expectTools: [], loadSkill: false }, 'reads')).toEqual([{ text: 'ok' }]);
    // With an answer of the member: a turn that ends in a question, then the turn of the card.
    expect(cassettes.scriptedFromCase({ expectTools: [], then: 'כן' }, 'waste').map(answer => Object.keys(answer)[0]))
      .toEqual(['calls', 'text', 'calls', 'text']);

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
