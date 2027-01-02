'use strict';
/**
 * Plan 1006: one turn of the operator assistant. The model call comes in as `ask`; this file does not call the model
 * itself. The calls of the model go back with their `providerData` unchanged (`ai/neutral.js`).
 * Plan 1011: the proposals of a turn become one plan, in call order.
 * Plan 1012: a turn holds either a plan or one undo card, never both.
 * Plan 1013: two stages. The model first sees the skill index and reading tools; after `load_skill` it gets the tools of
 * that skill only, and a call to a tool it was not offered runs nothing.
 * Plan 1059: `onStep` hears the code of each tool as it starts, so the member sees what is being looked up.
 * Plan 1026: a turn never mixes two AI providers. When the main one fails, the whole turn starts again on the fallback.
 */
const { assistantMessage, toolResultPart } = require('./ai/neutral');
const { isUnserved, mayFallBack } = require('./ai/failover');
const { OPERATOR_TOOL_ROUNDS } = require('../generated/schemas/ai-operator.schema');
const {
  OPERATOR_MAX_SKILLS_PER_TURN, loadSkillArgsSchema,
} = require('../generated/schemas/ai-operator-skill.schema');
const { isDeepStrictEqual } = require('node:util');
const { newId } = require('../utils/id');
const defaultPolicy = require('../operator/policy');
const { LOG_META } = require('../operator/action-log');
const { skillIndex, skillIndexText, loadSkill, allSkills } = require('../operator/skills');
const { STAGE_ONE_TOOLS, RESOLVER_NAMES, runSkillTool } = require('../operator/skill-tools');
const { buildOperatorBody, jobFacts, OPERATOR_PROMPT_VERSION } = require('./operator-prompt');
const { runTool } = require('./operator-tools');
const { WRITE_TOOLS, runWriteTool } = require('./operator-write-tools');
const { UNDO_TOOLS, runUndoTool } = require('./operator-undo');
const { ACTION_TOOLS, runActionTool } = require('./operator-action-tools');
const { isSend } = require('../operator/special-actions');

const WRITE_NAMES = new Set(WRITE_TOOLS.map(tool => tool.name));
const UNDO_NAMES = new Set(UNDO_TOOLS.map(tool => tool.name));
const ACTION_NAMES = new Set(ACTION_TOOLS.map(tool => tool.name));

const PENDING_UNDO = Object.freeze({
  pending: true,
  note: 'A card to undo this is shown to the member. Nothing is undone until the member confirms.',
});

/** Plan 1059: which working step a tool is; a tool without a row tells nothing. */
const TOOL_STEPS = Object.freeze({
  find_event: 'event',
  event_facts: 'ordered',
  resolve_item: 'item',
  find_items: 'item',
  get_item: 'item',
  stock_status: 'stock',
  price_info: 'price',
  propose_create: 'card',
  propose_update: 'card',
  propose_trash: 'card',
  propose_restore: 'card',
  propose_action: 'card',
  undo_last: 'card',
});

const pendingStep = step => ({
  pending: true,
  step,
  note: 'A card with this change is shown to the member. Nothing is saved until the member confirms.',
});

const pendingSend = step => ({
  pending: true,
  step,
  note: 'A card with this message is shown to the member. Nothing is sent until the member confirms.',
});

/** The same change proposed twice in a turn is one step: the second would fail at the confirm. */
const sameStep = (a, b) => ['kind', 'type', 'targetId', 'fields', 'action']
  .every(key => isDeepStrictEqual(a[key], b[key]));

const isTrash = step => step.kind === 'trash';

/** Plan 1055: a correction writes the new entry first, so a refused one leaves the old entry as it was. */
const cancelsLast = (a, b) => (a.action === 'D1.void') - (b.action === 'D1.void');

/** The turn's plan, and its only proposal when there is one (what the one-change card reads). */
function planOf(made) {
  if (made.length === 0) return {};
  const proposals = [...made].sort(cancelsLast);
  return {
    plan: { planId: newId(), steps: proposals },
    ...(proposals.length === 1 && { proposal: proposals[0] }),
  };
}

/**
 * `load_skill`: the skill's text and tools, or why not.
 * @returns `{ result }`, with `loaded` when the skill is now the turn's skill.
 */
function loadForTurn(args, { loads, role, actions }) {
  const parsed = loadSkillArgsSchema.safeParse(args ?? {});
  if (!parsed.success) return { result: { error: 'bad_args' } };
  const { id } = parsed.data;
  if (!allSkills().some(skill => skill.id === id)) {
    return { result: { error: 'unknown_skill', skills: skillIndex({ role, actions }).map(skill => skill.id) } };
  }
  const loaded = loadSkill(id, { role, actions });
  if (!loaded) return { result: { error: 'not_allowed' } };
  if (loads >= OPERATOR_MAX_SKILLS_PER_TURN) return { result: { error: 'too_many_skills' } };
  return { result: loaded, loaded };
}

/** One provider's turn. @returns `{ ok: true, reply, steps, model, plan?, proposal?, undo?, undoTargetStepId? }` or `{ ok: false, failure }`. */
async function runOneTurn({
  messages, ask, api, log, now = new Date(), user, policy = defaultPolicy, image, saved, openItem, onStep,
}) {
  const role = user?.businessRole;
  const actions = policy.enabledActions(role);
  const index = skillIndexText({ role, actions });
  let skill = null;
  let loads = 0;
  const facts = jobFacts(saved);
  const offered = () => (skill ? [...skill.tools, 'load_skill'] : STAGE_ONE_TOOLS);
  const requestOf = toolsAllowed => buildOperatorBody({
    messages, now, toolsAllowed, user, policy, toolNames: offered(), skillIndexText: index, image, facts, openItem,
  });
  const conversation = [...requestOf(true).messages];
  const steps = [];
  const proposals = [];
  let held = null;
  /** Set when the turn tried a bulk delete: it then holds no card at all. */
  let bulk = false;

  const load = args => {
    const { result, loaded } = loadForTurn(args, { loads, role, actions });
    if (loaded) {
      skill = loaded;
      loads += 1;
      log.info({ event: 'operator.tool.ok', tool: 'load_skill', status: null, ms: 0 });
    } else {
      log.warn({ event: 'operator.tool.failed', tool: 'load_skill', status: result.error, ms: 0 });
    }
    return result;
  };
  /** The step is help, never a condition: a listener that fails does not stop the turn. */
  const tell = name => {
    if (!onStep || !Object.hasOwn(TOOL_STEPS, name)) return;
    try {
      onStep(TOOL_STEPS[name]);
    } catch (err) {
      log.warn({ event: 'operator.step.failed', error: String(err?.name ?? 'unknown') });
    }
  };
  /** `names` are the tools of the request the model answered, not of a skill it loads in the same answer. */
  const run = async (name, args, names) => {
    if (!names.includes(name)) {
      const error = skill ? 'not_in_skill' : 'load_skill_first';
      // The name comes from the model: it does not reach the log.
      log.warn({ event: 'operator.tool.failed', tool: 'not_offered', status: error, ms: 0 });
      return { error };
    }
    tell(name);
    if (name === 'load_skill') return load(args);
    if (RESOLVER_NAMES.has(name)) return runSkillTool(name, args, { api, user, log });
    if (UNDO_NAMES.has(name)) {
      if (held && name === 'undo_last') return { error: 'undo_pending' };
      return runUndoTool(name, args, { api, log, user, policy, now, planMade: proposals.length > 0 });
    }
    const hasSend = proposals.some(isSend);
    if (ACTION_NAMES.has(name)) {
      if (held && name === 'propose_action') return { error: 'undo_pending' };
      return runActionTool(name, args, { api, log, user, policy, stepsMade: proposals.length, hasSend });
    }
    if (!WRITE_NAMES.has(name)) return runTool(name, args, { api, log, user, policy, now });
    if (held) return { error: 'undo_pending' };
    // A send is alone on its card; a waste entry or a stage move may stand with other steps.
    if (hasSend) return { error: 'send_alone' };
    if (bulk) return { ...defaultPolicy.BULK_TRASH_REFUSAL };
    return runWriteTool(name, args, { api, log, user, policy, stepsMade: proposals.length });
  };
  /** Adds a proposal to the card. @returns what the model hears. */
  const take = proposal => {
    const at = proposals.findIndex(step => sameStep(step, proposal));
    if (at >= 0) return pendingStep(at + 1);
    if (isTrash(proposal) && proposals.filter(isTrash).length >= defaultPolicy.BULK_TRASH_MAX) {
      bulk = true;
      proposals.length = 0;
      log.warn({ event: 'operator.tool.failed', tool: 'propose_trash', status: 'bulk_delete', ms: 0 });
      return { ...defaultPolicy.BULK_TRASH_REFUSAL };
    }
    proposals.push(proposal);
    return isSend(proposal) ? pendingSend(proposals.length) : pendingStep(proposals.length);
  };
  const answer = call => {
    const reply = call.answer.text.trim();
    if (!reply) return { ok: false, failure: { kind: 'empty_answer' } };
    const undo = held && { undo: held.proposal, undoTargetStepId: held.targetStepId };
    return { ok: true, reply, steps, model: call.model, ...planOf(proposals), ...undo };
  };

  for (let round = 1; round <= OPERATOR_TOOL_ROUNDS; round++) {
    const names = offered();
    const call = await ask({ ...requestOf(true), messages: [...conversation] });
    if (call.kind !== 'ok') return { ok: false, failure: call };
    const { toolCalls } = call.answer;
    if (toolCalls.length === 0) return answer(call);

    conversation.push(assistantMessage(call.answer));
    const responses = [];
    for (const toolCall of toolCalls) {
      const { name, args } = toolCall;
      const result = await run(name, args, names);
      // What the action log keeps about a proposal; a symbol key, so it never leaves the server.
      if (result.proposal) {
        result.proposal[LOG_META] = {
          promptVersion: OPERATOR_PROMPT_VERSION,
          ...(skill && { skill: { id: skill.id, version: skill.version } }),
        };
      }
      // The proposal goes to the member; the model only hears that a card waits.
      let response = result;
      if (result.proposal && UNDO_NAMES.has(name)) {
        held = result;
        response = PENDING_UNDO;
      } else if (result.proposal) {
        response = take(result.proposal);
      }
      responses.push(toolResultPart(toolCall, response));
      const count = result.proposal ? 1 : result.matched ?? result.count ?? (result.item ? 1 : 0);
      steps.push({ tool: name, ok: !response.error, count: response.error ? 0 : count });
    }
    conversation.push({ role: 'user', parts: responses });
  }

  const call = await ask({ ...requestOf(false), messages: [...conversation] });
  if (call.kind !== 'ok') return { ok: false, failure: call };
  return answer(call);
}

/**
 * The turn on the main provider (`ask`). When that provider fails and there is a fallback (`askFallback`), the turn starts
 * again from the member's message: nothing the first provider said or was told is passed on, its proposals are dropped,
 * and nothing was written, since only a confirm writes. A turn the fallback answered says `byFallback`.
 * @returns what `runOneTurn` returns; the main provider's failure when both fail, unless it was never asked.
 */
async function runOperatorTurn({ ask, askFallback, ...turn }) {
  const first = await runOneTurn({ ...turn, ask });
  if (first.ok || !askFallback || !mayFallBack(first.failure)) return first;
  turn.log.warn({ event: 'operator.turn.fallback', kind: first.failure.kind, status: first.failure.status });
  const second = await runOneTurn({ ...turn, ask: askFallback });
  if (second.ok) return { ...second, byFallback: true };
  return isUnserved(first.failure) ? second : first;
}

module.exports = { runOperatorTurn, TOOL_STEPS };
