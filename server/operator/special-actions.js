'use strict';
/**
 * Plan 1017: the four sends of the assistant, one row per action id. Each row says the shape of its `fields`, who may,
 * what the card shows (`prepare`), which one route of the app sends it (`request`) and what the route's answer means.
 * No database call and no write caller: `prepare` reads through a caller with `get` only, as the member.
 * The recipient is never chosen by the model. Every path is built here from a checked id.
 */
const { z } = require('zod');
const { DECLINE_REASONS } = require('../generated/schemas/entities/request.schema');
const { OPERATOR_LABEL_MAX } = require('../generated/schemas/ai-operator.schema');
const { can } = require('../utils/permissions');
const { channelFor } = require('../services/channels');
const { apiError } = require('../services/operator-tools');

/** Ids of the app are UUIDs; older documents have short ones. Nothing that could change a path passes. */
const ID_SHAPE = /^[A-Za-z0-9_-]{1,64}$/;
const PREVIEW_TEXT_MAX = 4000;
const PREVIEW_SUBJECT_MAX = 200;
const PREVIEW_TO_MAX = 200;

/** A copy of the member moves of `routes/requests.js`; the route decides again. */
const MOVES = Object.freeze({
  new: ['qualified', 'needs_info', 'cancelled'],
  qualified: ['needs_info', 'cancelled'],
  needs_info: ['qualified', 'cancelled'],
});
const OPEN_REQUESTS = Object.freeze(['new', 'qualified', 'needs_info']);

/** The words the client's timeline and the guest's page already use. */
const REQUEST_STATUS_HE = Object.freeze({
  qualified: 'מתאימה', needs_info: 'חסר מידע', cancelled: 'בוטלה', declined: 'נדחתה',
});
/** Only these reasons are shown to the guest (`routes/public.js`). */
const GUEST_REASON_HE = Object.freeze({
  full: 'אין מקום פנוי',
  date_taken: 'התאריך תפוס',
  out_of_area: 'מחוץ לאזור השירות',
  below_minimum: 'מתחת למינימום של העסק',
});
const GUEST_WAITING_HE = 'ממתינה לאישור';

const QUOTE_NOTE = 'שליחה ראשונה תעביר את האירוע ל"הצעה נשלחה".';
const REQUEST_NOTE = 'לא נשלחת הודעה. ההערה נשמרת בתוך העסק בלבד.';

const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const labelOf = value => String(value ?? '').slice(0, OPERATOR_LABEL_MAX);
const withDoc = (type, doc) => ({ type, ...(doc?.businessId !== undefined && { doc }) });

/** One read of the app's API as the member: `{ body }` or `{ failed }`. */
async function read(api, url, query) {
  const answer = query ? await api.get(url, query) : await api.get(url);
  if (answer.status === 200 && answer.body) return { body: answer.body };
  if (answer.status === 403 && answer.body?.error !== 'MODULE_OFF') return { failed: no('forbidden') };
  return { failed: no(apiError(answer).error) };
}

/** One document by its path; a path that answers something else than a document is `not_found`. */
async function readDoc(api, url) {
  const found = await read(api, url);
  if (found.failed) return found;
  return found.body._id === undefined ? { failed: no('not_found') } : found;
}

/** The card's e-mail, or why the card cannot hold it: what is shown must be what is sent, so nothing is cut. */
function emailCard({ to, subject, text }, page) {
  const tooLong = String(text).length > PREVIEW_TEXT_MAX || String(subject).length > PREVIEW_SUBJECT_MAX
    || String(to).length > PREVIEW_TO_MAX;
  if (tooLong) return no('too_long', { page });
  return { ok: true, preview: { channel: 'email', to, subject, text } };
}

const order = {
  type: 'purchaseOrders',
  checkUpdatedAt: true,
  fieldsSchema: z.strictObject({}),
  allowed: (user, doc) => can(user, 'edit', withDoc('purchaseOrders', doc)).ok,
  async prepare({ api, args: { targetId, fields }, user }) {
    const { body: doc, failed } = await readDoc(api, '/data/purchaseOrders/' + targetId);
    if (failed) return failed;
    if (!order.allowed(user, doc)) return no('forbidden');
    if (doc.sentAt) return no('already_sent');
    const preview = await api.get(`/purchase-orders/${targetId}/email-preview`);
    if (preview.status === 422) return no('no_recipient', { page: '/suppliers/list' });
    if (preview.status === 403) return no('forbidden');
    if (preview.status !== 200) return no(apiError(preview).error);
    const card = emailCard(preview.body, '/inventory/reorder');
    if (!card.ok) return card;
    return { ...card, fields, label: labelOf(doc.supplierName), baseUpdatedAt: doc.updatedAt ?? 0 };
  },
  request: ({ targetId }) => ({ method: 'post', path: `/purchase-orders/${targetId}/send-email`, body: {} }),
};

const quote = {
  type: 'menuEvents',
  fieldsSchema: z.strictObject({ quoteId: z.string().regex(ID_SHAPE).optional() }),
  allowed: (user, doc) => user?.businessRole === 'owner' && can(user, 'editMoney', withDoc('menuEvents', doc)).ok,
  async prepare({ api, args: { targetId, fields }, user }) {
    const { body: event, failed } = await readDoc(api, '/data/menuEvents/' + targetId);
    if (failed) return failed;
    if (!quote.allowed(user, event)) return no('forbidden');
    const list = await read(api, `/events/${targetId}/quotes`);
    if (list.failed) return list.failed;
    const quotes = Array.isArray(list.body) ? list.body : [];
    if (quotes.length === 0) return no('no_quote', { page: '/menu-library' });
    // The list is newest first.
    const chosen = fields.quoteId
      ? quotes.find(one => one._id === fields.quoteId)
      : quotes.find(one => one.status === 'active');
    if (!chosen) return fields.quoteId ? no('not_found') : no('quote_withdrawn');
    if (chosen.status !== 'active') return no('quote_withdrawn');
    if (!ID_SHAPE.test(String(chosen._id))) return no('not_found');
    const preview = await api.get(`/events/${targetId}/quotes/${chosen._id}/email-preview`);
    if (preview.status === 409) return no('quote_withdrawn');
    if (preview.status === 403) return no('forbidden');
    if (preview.status !== 200) return no(apiError(preview).error);
    if (!preview.body.to) return no('no_recipient', { page: '/clients' });
    const card = emailCard(preview.body, '/menu-library');
    if (!card.ok) return card;
    if ((event.stage ?? 'inquiry') === 'inquiry') card.preview.note = QUOTE_NOTE;
    return { ...card, fields: { quoteId: chosen._id }, label: labelOf(event.name) };
  },
  request: ({ targetId, fields, preview }) => ({
    method: 'post', path: `/events/${targetId}/quotes/${fields.quoteId}/email`, body: { to: preview.to },
  }),
};

/** What the guest's own page says after the move: it shows one "waiting" line for every open status. */
function guestText({ status, reason }) {
  if (status === 'declined') {
    const why = GUEST_REASON_HE[reason];
    return `הבקשה ${REQUEST_STATUS_HE.declined}` + (why ? `\nהסיבה: ${why}` : '\nבלי סיבה');
  }
  if (status === 'cancelled') return `הבקשה ${REQUEST_STATUS_HE.cancelled}`;
  return `${GUEST_WAITING_HE} (אצלכם: ${REQUEST_STATUS_HE[status]})`;
}

const requestAnswer = {
  type: 'requests',
  fieldsSchema: z.strictObject({
    status: z.enum(['qualified', 'needs_info', 'cancelled', 'declined']),
    note: z.string().max(500).optional(),
    reason: z.enum(DECLINE_REASONS).optional(),
    text: z.string().max(500).optional(),
  }).superRefine(({ status, reason }, context) => {
    if (status === 'declined' && reason === undefined) {
      context.addIssue({ code: 'custom', path: ['reason'], message: 'missing' });
    }
    if (status !== 'declined' && reason !== undefined) {
      context.addIssue({ code: 'custom', path: ['reason'], message: 'only for a decline' });
    }
  }),
  allowed: (user, doc) => can(user, 'manageRequests', withDoc('requests', doc)).ok,
  async prepare({ api, args: { targetId, fields }, user }) {
    const { body: doc, failed } = await readDoc(api, '/data/requests/' + targetId);
    if (failed) return failed;
    if (!requestAnswer.allowed(user, doc)) return no('forbidden');
    const may = fields.status === 'declined'
      ? OPEN_REQUESTS.includes(doc.status)
      : (MOVES[doc.status] ?? []).includes(fields.status);
    if (!may) return no('bad_status');
    const to = labelOf(doc.guestName);
    const preview = { channel: 'request', to, text: guestText(fields), note: REQUEST_NOTE };
    return { ok: true, preview, fields, label: to };
  },
  request: ({ targetId, fields: { status, note, reason, text } }) => (status === 'declined'
    ? { method: 'post', path: `/requests/${targetId}/decline`, body: { reason, ...(text && { text }) } }
    : { method: 'put', path: `/requests/${targetId}/status`, body: { status, ...(note && { note }) } }),
};

const reply = {
  type: 'conversations',
  fieldsSchema: z.strictObject({ text: z.string().trim().min(1).max(PREVIEW_TEXT_MAX) }),
  allowed: (user, doc) => can(user, 'manageConversations', withDoc('conversations', doc)).ok,
  async prepare({ api, args: { targetId, fields }, user }) {
    // `peek`: preparing a card does not mark the guest's messages as read.
    const thread = await read(api, `/conversations/${targetId}/messages`, { peek: '1' });
    if (thread.failed) return thread.failed;
    const { conversation } = thread.body;
    if (!conversation) return no('not_found');
    if (!reply.allowed(user, conversation)) return no('forbidden');
    if (conversation.status === 'closed') return no('conversation_closed');
    if (!ID_SHAPE.test(String(conversation.clientId))) return no('not_found');
    const client = await read(api, '/data/clients/' + conversation.clientId);
    if (client.failed) return client.failed;
    // Staff do not read the do-not-contact mark; the sender refuses it for them at the confirm.
    if (client.body.doNotContact) return no('do_not_contact');
    if (conversation.test === true && channelFor(conversation).real) return no('test_only');
    if (!(Date.now() <= conversation.windowExpiresAt)) return no('window_closed');
    const name = typeof client.body.name === 'string' ? client.body.name : '';
    // A web-form guest has no phone number: the `waId` is not digits.
    const phone = /^\d+$/.test(String(conversation.waId)) ? '+' + conversation.waId : '';
    const to = [name, phone].filter(Boolean).join(' · ').slice(0, PREVIEW_TO_MAX);
    return { ok: true, preview: { channel: 'whatsapp', to, text: fields.text }, fields, label: labelOf(name) };
  },
  request: ({ targetId, fields }) => ({
    method: 'post', path: `/conversations/${targetId}/messages`, body: { text: fields.text },
  }),
};

const SEND_ACTIONS = Object.freeze({ C5: order, 'E6.quote': quote, F5: requestAnswer, F7: reply });

/** Is this proposal (or log row) one of the sends? */
const isSend = ({ kind, action } = {}) => kind === 'special' && Object.hasOwn(SEND_ACTIONS, action ?? '');

/** The fields of a send, checked: `{ ok: true, fields }` or `{ ok: false, error, field?, fields? }`. */
function checkSendFields(action, fields) {
  const parsed = SEND_ACTIONS[action].fieldsSchema.safeParse(fields);
  if (parsed.success) return { ok: true, fields: parsed.data };
  const [issue] = parsed.error.issues;
  if (issue.message === 'missing') return no('missing_fields', { fields: [issue.path[0]] });
  return no('bad_args', { field: String(issue.keys?.[0] ?? issue.path[0] ?? 'fields') });
}

/** Why a card that was fine can no longer be sent, as an error of the confirm step. */
const AT_CONFIRM = Object.freeze({
  already_sent: 'changed_since',
  conversation_closed: 'conflict',
  test_only: 'not_live',
  bad_status: 'conflict',
  quote_withdrawn: 'conflict',
  no_quote: 'conflict',
  too_long: 'invalid',
});

/**
 * The message made again, now: it must be what the card showed. `proposal.preview` is only compared, never sent.
 * @returns `{ ok: true, fresh }` or `{ ok: false, error }`.
 */
async function verifySend({ api, proposal, user }) {
  const send = SEND_ACTIONS[proposal.action];
  const { targetId, fields, preview, baseUpdatedAt } = proposal;
  const fresh = await send.prepare({ api, args: { targetId, fields }, user });
  if (!fresh.ok) return no(AT_CONFIRM[fresh.error] ?? fresh.error);
  if (send.checkUpdatedAt && fresh.baseUpdatedAt !== baseUpdatedAt) return no('changed_since');
  const differs = ['channel', 'to', 'subject', 'text'].some(key => preview?.[key] !== fresh.preview[key]);
  return differs ? no('changed_since') : { ok: true, fresh };
}

const BY_CODE = Object.freeze({
  WINDOW_CLOSED: 'window_closed',
  DO_NOT_CONTACT: 'do_not_contact',
  TEST_ONLY: 'not_live',
  NOT_LIVE: 'not_live',
  MODULE_OFF: 'module_off',
  MAIL_NOT_CONFIGURED: 'not_sent',
});
const BY_STATUS = Object.freeze({
  0: 'unavailable', 400: 'invalid', 403: 'forbidden', 404: 'not_found', 409: 'conflict', 422: 'no_recipient',
  429: 'too_soon', 502: 'send_failed',
});

/** `null` when the route's answer says the message left, else the error code. */
function mapAnswer(status, body) {
  if (status === 200 || status === 201) return body?.sent === false ? 'not_sent' : null;
  return BY_CODE[body?.error] ?? BY_STATUS[status] ?? 'unavailable';
}

module.exports = {
  SEND_ACTIONS, ID_SHAPE, REQUEST_STATUS_HE, isSend, checkSendFields, verifySend, mapAnswer,
};
