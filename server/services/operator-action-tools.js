'use strict';
/**
 * Plan 1017: the tools that PREPARE a send (`propose_action`) and find the conversation to answer. They send nothing:
 * they get a caller with `get` only. Logs carry the tool name, the action id, the status and the duration only.
 * Plan 1018: `show_link` answers the link of an import page; it calls nothing.
 */
const {
  proposeActionArgsSchema, findConversationsArgsSchema, showLinkArgsSchema,
} = require('../generated/schemas/ai-operator.schema');
const { newId } = require('../utils/id');
const defaultPolicy = require('../operator/policy');
const { linksOf } = require('../operator/proposal-view');
const { SEND_ACTIONS, ID_SHAPE, checkSendFields } = require('../operator/special-actions');
const { apiError } = require('./operator-tools');

const FIND_MAX = 20;
const LAST_TEXT_MAX = 120;
const LINKS_MAX = 3;
/** The action `find_conversations` belongs to. */
const REPLY = 'F7';
/** Plan 1018: the only pages `show_link` answers. */
const LINK_PAGES = Object.freeze({
  price_import: Object.freeze({ label: 'ייבוא מחירון או חשבונית', page: '/inventory/import' }),
  menu_import: Object.freeze({ label: 'ייבוא תפריט מתמונה', page: '/recipe-book/import' }),
});

/** The model's `fields`: an object, the text of one, or nothing. `null` when it is none of these. */
function parseFields(fields = {}) {
  if (typeof fields !== 'string') return fields;
  if (fields.trim() === '') return {};
  try {
    const parsed = JSON.parse(fields);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** A refusal as the model hears it. */
const toResult = ({ ok: _ok, ...result }) => result;

async function proposeAction(args, { api, user, policy, stepsMade, hasSend }) {
  if (hasSend || stepsMade > 0) return { result: { error: 'send_alone' } };
  const parsed = proposeActionArgsSchema.safeParse(args ?? {});
  if (!parsed.success) return { result: { error: 'bad_args' } };
  const { action, targetId } = parsed.data;
  // The action comes from the model: only a known one reaches the log.
  if (!Object.hasOwn(SEND_ACTIONS, action)) return { result: { error: 'bad_args', field: 'action' } };
  const refuse = result => ({ action, result });
  if (!user) return refuse({ error: 'forbidden' });
  const allowed = policy.decideAction(action, user.businessRole);
  if (!allowed.ok) return refuse(toResult(allowed));
  if (!ID_SHAPE.test(targetId)) return refuse({ error: 'not_found' });
  const values = parseFields(parsed.data.fields);
  if (!values) return refuse({ error: 'bad_args', field: 'fields' });
  const checked = checkSendFields(action, values);
  if (!checked.ok) return refuse(toResult(checked));

  const send = SEND_ACTIONS[action];
  const prepared = await send.prepare({ api, args: { targetId, fields: checked.fields }, user });
  if (!prepared.ok) return refuse(toResult(prepared));
  const { label, fields, preview, baseUpdatedAt } = prepared;
  const proposal = {
    id: newId(), action, kind: 'special', type: send.type, targetId, label, fields, preview,
    ...(baseUpdatedAt !== undefined && { baseUpdatedAt }),
  };
  return { action, result: { proposal } };
}

async function findConversations(args, { api, user, policy }) {
  if (!findConversationsArgsSchema.safeParse(args ?? {}).success) return { result: { error: 'bad_args' } };
  const allowed = policy.decideAction(REPLY, user?.businessRole);
  if (!allowed.ok) return { action: REPLY, result: toResult(allowed) };
  const answer = await api.get('/conversations', { status: 'open', limit: String(FIND_MAX) });
  if (answer.status !== 200 || !Array.isArray(answer.body?.conversations)) {
    return { action: REPLY, status: answer.status, result: apiError(answer) };
  }
  const items = answer.body.conversations.slice(0, FIND_MAX).map(one => ({
    id: one._id,
    clientName: one.client?.name ?? '',
    lastText: String(one.last?.text ?? '').slice(0, LAST_TEXT_MAX),
    unread: one.unread ?? 0,
    status: one.status,
  }));
  return { action: REPLY, status: answer.status, result: { items } };
}

async function showLink(args) {
  const parsed = showLinkArgsSchema.safeParse(args ?? {});
  if (!parsed.success) return { result: { error: 'bad_args' } };
  return { result: { link: { ...LINK_PAGES[parsed.data.page] } } };
}

const textParameter = description => ({ type: 'string', description });

const ACTION_TOOLS = Object.freeze([
  {
    name: 'propose_action',
    description: 'Prepares sending something and shows the member a card with the recipient and the exact message; '
      + 'nothing is sent until the member confirms. C5 sends a purchase order to its supplier (targetId: the order), '
      + 'E6.quote the price quote of an event to its client (targetId: the event), F5 answers a customer request '
      + '(targetId: the request), F7 replies to a guest on WhatsApp (targetId: the conversation).',
    argsSchema: proposeActionArgsSchema,
    run: proposeAction,
  },
  {
    name: 'find_conversations',
    description: 'The open guest conversations with the name of the guest and the last message. '
      + 'Use it to find the conversation to reply to.',
    argsSchema: findConversationsArgsSchema,
    run: findConversations,
  },
  {
    name: 'show_link',
    description: 'Shows the member a button that opens an import page: price_import for an invoice, a price list or a '
      + 'receipt, menu_import for a photo of a menu.',
    argsSchema: showLinkArgsSchema,
    run: showLink,
  },
]);

const ACTION_NAMES = new Set(ACTION_TOOLS.map(tool => tool.name));

/** The Gemini function declarations: only the sends that are on for this role. */
function actionDeclarations({ policy = defaultPolicy, user } = {}) {
  const on = Object.keys(SEND_ACTIONS).filter(id => policy.decideAction(id, user?.businessRole).ok);
  if (on.length === 0) return [];
  const [propose, find] = ACTION_TOOLS;
  const declarations = [{
    name: propose.name,
    description: propose.description,
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: on, description: 'Which send.' },
        targetId: textParameter('The _id of the order, event, request or conversation, as a tool returned it.'),
        fields: textParameter('The text of a JSON object. C5 and E6.quote: {}. F5: {"status": "qualified", '
          + '"needs_info", "cancelled" or "declined", "note": "…"}; a decline needs "reason" (full, out_of_area, '
          + 'below_minimum, date_taken, other) and may have "text". F7: {"text": "the member\'s words"}.'),
      },
      required: ['action', 'targetId', 'fields'],
    },
  }];
  if (on.includes(REPLY)) {
    declarations.push({ name: find.name, description: find.description, parameters: { type: 'object', properties: {} } });
  }
  return declarations;
}

/** Plan 1018: `show_link` is declared for every member; it touches no data. */
function linkDeclarations() {
  const { name, description } = ACTION_TOOLS.find(tool => tool.name === 'show_link');
  return [{
    name,
    description,
    parameters: {
      type: 'object',
      properties: { page: { type: 'string', enum: Object.keys(LINK_PAGES), description: 'Which page.' } },
      required: ['page'],
    },
  }];
}

/** Runs one send tool call of the model. A bad call or a refusal does not throw: the answer says `error`. */
async function runActionTool(name, args, {
  api, log, user, policy = defaultPolicy, stepsMade = 0, hasSend = false,
}) {
  const started = Date.now();
  const tool = ACTION_TOOLS.find(one => one.name === name);
  const { result, action = null, status = null } = tool
    ? await tool.run(args, { api, user, policy, stepsMade, hasSend })
    : { result: { error: 'unknown_tool' } };
  const failed = Boolean(result.error);
  const fields = {
    event: failed ? 'operator.tool.failed' : 'operator.tool.ok',
    tool: tool ? tool.name : 'unknown',
    action,
    status,
    ms: Date.now() - started,
  };
  if (failed) log.warn(fields);
  else log.info(fields);
  return result;
}

/**
 * The links of a turn, those of `show_link` among them. A send tool that answered `action_off` links by the action it was asked for, which `linksOf`
 * cannot read from the call, so its answers are taken out of what `linksOf` sees.
 */
function turnLinks(contents, { policy = defaultPolicy } = {}) {
  const direct = [];
  const rest = contents.map((content, at) => {
    const calls = (contents[at - 1]?.parts ?? []).filter(part => part.functionCall);
    let index = 0;
    const parts = (content.parts ?? []).map(part => {
      if (!part.functionResponse) return part;
      const call = calls[index++]?.functionCall;
      if (!ACTION_NAMES.has(call?.name)) return part;
      const { response } = part.functionResponse;
      if (call.name === 'show_link') {
        if (response?.link) direct.push(response.link);
        return { functionResponse: { ...part.functionResponse, response: {} } };
      }
      const row = policy.policyFor(call.name === 'propose_action' ? call.args?.action : REPLY);
      if (response?.error === 'action_off' && response.page && row) direct.push({ label: row.label, page: response.page });
      return { functionResponse: { ...part.functionResponse, response: {} } };
    });
    return { ...content, parts };
  });
  const all = new Map([...linksOf(rest, { policy }), ...direct].map(link => [link.label + link.page, link]));
  return [...all.values()].slice(0, LINKS_MAX);
}

module.exports = { ACTION_TOOLS, actionDeclarations, linkDeclarations, runActionTool, turnLinks };
