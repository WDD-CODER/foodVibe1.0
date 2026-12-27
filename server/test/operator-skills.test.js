'use strict';
/** Plan 1013: the skill files of the operator assistant and their loader, over the real seven files. */
const fs = require('node:fs');
const path = require('node:path');
const ACTIONS = require('../operator/actions.json');
const { parseSkillFile, allSkills, skillIndex, skillIndexText, loadSkill } = require('../operator/skills');
const { operatorSkillSchema } = require('../generated/schemas/ai-operator-skill.schema');
const { allDeclarations } = require('../services/operator-prompt');
const { writableFields } = require('../operator/registry');
const { resolveWeekdays, resolveKey, resolveItem } = require('../operator/resolvers');

const IDS = ['clients', 'events-intake', 'products', 'reads', 'sends', 'suppliers', 'waste'];
const DIR = path.join(__dirname, '../operator/skills');
const HEBREW = /[\u0590-\u05FF]/;

const off = (...ids) => ACTIONS.map(row => (ids.includes(row.id) ? { ...row, mode: 'off' } : row));
const toolsOf = loaded => loaded.tools.filter(name => name.startsWith('propose_'));

/** A skill file's text with a header made from `fields`. */
const fileOf = (fields, body = 'Body.') => ['---', ...fields, '---', body].join('\n');
const HEADER = [
  'id: "demo"', 'title: "Demo"', 'version: 1', 'useWhen: ["בדיקה", "a test"]', 'actions: ["R1"]',
  'tools: ["find_items"]', 'slots: []',
];

/** The `call:` lines of a body, each with the `result:` line that follows it. */
function examplesOf(body) {
  const lines = body.split('\n');
  return lines.flatMap((line, at) => {
    if (!line.startsWith('call:')) return [];
    const found = /^call: (\w+) (\{.*\})$/.exec(line);
    expect(found, line).not.toBeNull();
    const result = lines[at + 1]?.startsWith('result: ') ? JSON.parse(lines[at + 1].slice(8)) : undefined;
    return [{ name: found[1], args: JSON.parse(found[2]), result }];
  });
}

describe('operator skills', () => {
  it('loads the seven skill files and nothing else', () => {
    expect(skillIndex({ role: 'owner' }).map(s => s.id).sort()).toEqual(IDS);
    expect(fs.readdirSync(DIR).sort()).toEqual(IDS.map(id => id + '.md'));
  });

  it('every file has a valid header and a short body', () => {
    const actionIds = new Set(ACTIONS.map(row => row.id));
    for (const name of fs.readdirSync(DIR)) {
      const { body, ...header } = parseSkillFile(fs.readFileSync(path.join(DIR, name), 'utf8'), name);
      expect(operatorSkillSchema.safeParse(header).success).toBe(true);
      expect(header.id + '.md').toBe(name);
      expect(header.useWhen.some(p => HEBREW.test(p)) && header.useWhen.some(p => !HEBREW.test(p))).toBe(true);
      for (const phrase of header.useWhen) expect(phrase.length).toBeLessThanOrEqual(90);
      for (const id of header.actions) expect(actionIds.has(id), name + ' ' + id).toBe(true);
      expect(new Set(header.tools).size).toBe(header.tools.length);
      for (const slot of header.slots) {
        if (slot.resolver) expect(header.tools).toContain(slot.resolver);
      }
      expect(body.split('\n').length).toBeLessThanOrEqual(40);
    }
  });

  it('a broken header stops the loader', () => {
    expect(parseSkillFile(fileOf(HEADER), 'demo.md')).toMatchObject({ id: 'demo', body: 'Body.' });
    const without = key => HEADER.filter(line => !line.startsWith(key + ':'));
    const broken = [
      fileOf(without('id')),
      fileOf([...without('id'), 'id: "other"']),
      fileOf([...without('useWhen'), 'useWhen: []']),
      fileOf([...HEADER, 'just text']),
      fileOf([...HEADER, 'title: "Again"']),
      fileOf([...HEADER, 'extra: 1']),
      fileOf(HEADER, Array.from({ length: 41 }, (_, i) => 'line ' + i).join('\n')),
    ];
    for (const text of broken) {
      let error;
      try {
        parseSkillFile(text, 'demo.md');
      } catch (err) {
        error = err;
      }
      expect(error?.code, text).toBe('skill_invalid');
    }
  });

  it('the index shows ids and use-when only', () => {
    const text = skillIndexText({ role: 'owner' });
    for (const skill of allSkills()) {
      expect(text).toContain(skill.id);
      for (const phrase of skill.useWhen) expect(text).toContain(phrase);
      expect(text).not.toContain(skill.body.split('\n')[0]);
    }
    expect(text).not.toContain('propose_');
    expect(text.length).toBeLessThanOrEqual(1800);
  });

  it('the index follows the role and the policy', () => {
    const ids = options => skillIndex(options).map(s => s.id);
    const staff = ids({ role: 'staff' });
    expect(staff).not.toContain('suppliers');
    expect(staff).not.toContain('clients');
    expect(staff).toContain('reads');
    expect(ids({ role: 'owner', actions: off('D1') })).not.toContain('waste');
    expect(ids({ role: 'owner', actions: [] })).toEqual([]);
    expect(skillIndexText({ role: 'owner', actions: [] })).toBe('');
  });

  it('load_skill hands over the text, the tools and only the actions that are on', () => {
    const skill = allSkills().find(s => s.id === 'suppliers');
    const loaded = loadSkill('suppliers', { role: 'owner' });
    expect(loaded.instructions).toBe(skill.body);
    expect(loaded.tools).toEqual(expect.arrayContaining([
      'resolve_weekdays', 'propose_create', 'propose_update', 'propose_trash', 'propose_restore', 'find_items', 'get_item',
    ]));
    expect(loaded.tools).not.toContain('propose_action');
    expect(loaded.actions.map(a => a.id)).toEqual(['C1', 'C2', 'C3.trash', 'C3.restore']);
    for (const action of loaded.actions) expect(Object.keys(action)).toEqual(['id', 'label', 'mode']);
    const noTrash = loadSkill('suppliers', { role: 'owner', actions: off('C3.trash', 'C3.restore') });
    expect(toolsOf(noTrash)).toEqual(['propose_create', 'propose_update']);
    const all = off('C1', 'C2', 'C3.trash', 'C3.restore');
    expect(loadSkill('suppliers', { role: 'owner', actions: all })).toBeNull();
    expect(loadSkill('suppliers', { role: 'staff' })).toBeNull();
    expect(loadSkill('nope', { role: 'owner' })).toBeNull();
  });

  it('every tool a skill names exists', () => {
    const declared = allDeclarations().map(d => d.name);
    for (const skill of allSkills()) {
      for (const tool of skill.tools) expect(declared, skill.id).toContain(tool);
    }
  });

  it('every worked example is true', async () => {
    const declared = new Map(allDeclarations().map(d => [d.name, d.parameters]));
    const api = { get: async url => ({ status: 200, body: url.endsWith('global') ? { items: {} } : [] }) };
    const run = {
      resolve_weekdays: args => resolveWeekdays(args.text),
      resolve_key: args => resolveKey(args, { api, user: { businessRole: 'owner' } }),
      resolve_item: args => resolveItem(args, { api }),
    };
    for (const skill of allSkills()) {
      const examples = examplesOf(skill.body);
      expect(examples.length, skill.id).toBeGreaterThan(0);
      for (const { name, args, result } of examples) {
        expect(skill.tools, skill.id).toContain(name);
        const { properties, required = [] } = declared.get(name);
        for (const key of Object.keys(args)) expect(Object.keys(properties), name).toContain(key);
        for (const key of required) expect(args, name).toHaveProperty(key);
        // propose_action names no type: its fields are a send's own, checked by special-actions.js.
        if (name.startsWith('propose_') && name !== 'propose_action' && args.fields) {
          const writable = Object.keys(writableFields(args.type, 'owner'));
          for (const key of Object.keys(args.fields)) expect(writable, skill.id + ' ' + key).toContain(key);
        }
        if (result) expect(await run[name](args)).toMatchObject(result);
      }
    }
  });

  it('a skill asks for at most three optional details and none of them is internal', () => {
    for (const { id, slots } of allSkills().filter(skill => skill.tools.includes('propose_create'))) {
      const optional = slots.filter(slot => !slot.required).map(slot => slot.name);
      // An event's client is asked for as a must (rule 4 of the skill); a serving type is taken when it is said.
      const asked = optional.filter(name => id !== 'events-intake' || !['clientId', 'servingType'].includes(name));
      expect(asked.length, id).toBeLessThanOrEqual(3);
      for (const name of ['yieldFactor', 'minStockLevel', 'expiryDaysDefault', 'purchaseOptions']) expect(optional, id).not.toContain(name);
    }
  });

  it('the required slots of a skill are the musts of the registry', () => {
    const typeOf = { products: 'products', suppliers: 'suppliers', clients: 'clients', 'events-intake': 'menuEvents' };
    for (const [id, type] of Object.entries(typeOf)) {
      const slots = allSkills().find(skill => skill.id === id).slots.filter(slot => slot.required).map(slot => slot.name);
      const musts = Object.entries(writableFields(type, 'owner')).filter(([, field]) => field.required).map(([name]) => name);
      expect(slots.sort(), id).toEqual(musts.sort());
    }
  });

  it('the skills that delete refuse many at once', () => {
    for (const id of ['suppliers', 'clients', 'products']) {
      expect(allSkills().find(skill => skill.id === id).body).toMatch(/delete all the .* is refused: propose nothing/);
    }
  });

  it('an action belongs to one skill', () => {
    const owned = allSkills().flatMap(skill => skill.actions);
    expect(new Set(owned).size).toBe(owned.length);
  });
});
