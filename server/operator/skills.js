'use strict';
/**
 * Plan 1013: the skills of the operator assistant, one playbook per task in `skills/<id>.md`: a header of `key: <JSON>`
 * lines between two `---` lines, then a short body the model reads. A skill is text and tool names: it grants nothing.
 * The folder is read once; a broken file stops the first use with `skill_invalid`.
 */
const fs = require('node:fs');
const path = require('node:path');
const { operatorSkillSchema, OPERATOR_SKILL_BODY_MAX_LINES } = require('../generated/schemas/ai-operator-skill.schema');
const defaultPolicy = require('./policy');

const SKILLS_DIR = path.join(__dirname, 'skills');
const HEBREW = /[\u0590-\u05FF]/;
/** The kinds of action each propose tool makes. */
const KIND_OF_TOOL = Object.freeze({
  propose_create: 'create', propose_update: 'update', propose_trash: 'trash', propose_restore: 'restore',
});

function invalid(fileName, reason) {
  return Object.assign(new Error(`skill_invalid: ${fileName}: ${reason}`), { code: 'skill_invalid' });
}

/** @returns the header fields and `body`. Throws `skill_invalid`. */
function parseSkillFile(text, fileName) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const end = lines.indexOf('---', 1);
  if (lines[0] !== '---' || end === -1) throw invalid(fileName, 'no header');
  const header = {};
  for (const line of lines.slice(1, end)) {
    const found = /^([A-Za-z]+): (.+)$/.exec(line);
    if (!found) throw invalid(fileName, 'a header line is not `key: <JSON>`');
    const [, key, json] = found;
    if (Object.hasOwn(header, key)) throw invalid(fileName, 'repeated key ' + key);
    try {
      header[key] = JSON.parse(json);
    } catch {
      throw invalid(fileName, 'the value of ' + key + ' is not JSON');
    }
  }
  const parsed = operatorSkillSchema.safeParse(header);
  if (!parsed.success) throw invalid(fileName, 'bad header ' + String(parsed.error.issues[0]?.path.join('.')));
  if (parsed.data.id + '.md' !== fileName) throw invalid(fileName, 'the id is not the file name');
  const body = lines.slice(end + 1).join('\n').trim();
  if (body.split('\n').length > OPERATOR_SKILL_BODY_MAX_LINES) throw invalid(fileName, 'the body is too long');
  return { ...parsed.data, body };
}

let cache = null;

/** Every skill file of the folder, by file name. */
function allSkills() {
  cache ??= fs.readdirSync(SKILLS_DIR)
    .filter(name => name.endsWith('.md'))
    .sort()
    .map(name => Object.freeze(parseSkillFile(fs.readFileSync(path.join(SKILLS_DIR, name), 'utf8'), name)));
  return cache;
}

/** The rows of the skill's actions that are on for this role. */
const enabledRows = (skill, role, actions) => skill.actions
  .map(id => actions.find(row => row.id === id))
  .filter(row => row && row.mode !== 'off' && row.roles.includes(role));

/** The skills of which at least one action is on for the role. */
function skillIndex({ role, actions = defaultPolicy.enabledActions(role) } = {}) {
  return allSkills().filter(skill => enabledRows(skill, role, actions).length > 0);
}

/** One line per skill: `id — Hebrew phrases · English phrases`. */
function skillIndexText(options) {
  return skillIndex(options)
    .map(({ id, useWhen }) => `${id} — ${useWhen.filter(p => HEBREW.test(p)).join(', ')} · `
      + useWhen.filter(p => !HEBREW.test(p)).join(', '))
    .join('\n');
}

/** What the model gets when it loads a skill, or `null` when none of its actions is on for the role. */
function loadSkill(id, { role, actions = defaultPolicy.enabledActions(role) } = {}) {
  const skill = allSkills().find(one => one.id === id);
  if (!skill) return null;
  const rows = enabledRows(skill, role, actions);
  if (rows.length === 0) return null;
  const tools = skill.tools.filter(tool => !KIND_OF_TOOL[tool] || rows.some(row => row.kind === KIND_OF_TOOL[tool]));
  return {
    id: skill.id,
    version: skill.version,
    title: skill.title,
    instructions: skill.body,
    tools,
    actions: rows.map(({ id: actionId, label, mode }) => ({ id: actionId, label, mode })),
    slots: skill.slots,
  };
}

module.exports = { parseSkillFile, allSkills, skillIndex, skillIndexText, loadSkill };
