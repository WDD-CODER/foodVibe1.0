'use strict';
/**
 * Plans 1017 and 1027: the actions the app does by a route of their own, one row per action id. Each row says the shape of
 * its `fields`, who may, what the card shows (`prepare`) and which one route of the app does it (`request`). Two groups:
 * the four sends, whose card is the exact message (`preview`), and the two records (a waste entry, an event's stage),
 * whose card shows their fields.
 * No database call and no write caller: `prepare` reads through a caller with `get` only, as the member.
 * The recipient is never chosen by the model. Every path is built here from a checked id.
 */
const { z } = require('zod');
const { DECLINE_REASONS } = require('../generated/schemas/entities/request.schema');
const {
  EVENT_STAGES, NOT_CLOSED_REASONS, NOT_CLOSED_FROM, NOTE_MAX_LENGTH,
} = require('../generated/schemas/entities/event-stage');
const { wasteInputSchema } = require('../generated/schemas/waste/waste-input.schema');
const { OPERATOR_LABEL_MAX } = require('../generated/schemas/ai-operator.schema');
const { can } = require('../utils/permissions');
const { channelFor } = require('../services/channels');
const { apiError, readList } = require('../services/operator-tools');
const { eventFacts, shareOfEvent } = require('../services/operator-lookups');
const { dayOf } = require('../services/operator-days');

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

const WASTE_COLLECTION = Object.freeze({ product: 'products', prep: 'recipes', dish: 'dishes' });

/** The waste route takes an entry of up to 30 days back, so the noon of the 29th day before today is still inside. */
const WASTE_BACK_MS = 29 * 24 * 3_600_000;
const noonOf = day => Date.parse(day + 'T10:00:00Z');

/**
 * Plan 1057: the fields with the day the member named. Today is the recording day and is left out; a date that does not
 * exist, is still to come or is older than the route takes is refused.
 */
function onDayNamed({ wastedOn, ...rest }) {
  const today = dayOf(Date.now());
  if (wastedOn === undefined || wastedOn === today) return { ok: true, fields: rest };
  const noon = noonOf(wastedOn);
  const real = Number.isFinite(noon) && new Date(noon).toISOString().startsWith(wastedOn);
  if (!real || wastedOn > today || wastedOn < dayOf(Date.now() - WASTE_BACK_MS)) return no('bad_day');
  return { ok: true, fields: { ...rest, wastedOn } };
}

/** The route takes a time: the noon of that day in Israel. */
function wasteBody(targetId, { wastedOn, ...fields }) {
  return { itemId: targetId, ...fields, ...(wastedOn && { wastedAt: noonOf(wastedOn) }) };
}

/** Plan 1057: a waste entry holds an amount with its unit, or a percent of what one event received. */
const wasteFieldsSchema = wasteInputSchema
  .pick({ kind: true, quantity: true, unit: true, reason: true, note: true, eventId: true })
  .partial({ quantity: true, unit: true })
  .extend({
    percent: z.number().gt(0).max(100).optional(),
    /** Only when the member names another day than today. */
    wastedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .superRefine(({ percent, quantity, unit, eventId }, context) => {
    if (percent === undefined) return;
    const both = quantity !== undefined || unit !== undefined;
    if (both || eventId === undefined) context.addIssue({ code: 'custom', path: ['percent'], message: 'percent' });
  });

/**
 * Plan 1057: the amount behind a percent, calculated here from what the event received and never by the model.
 * @returns `{ ok: true, fields, share }` or a refusal.
 */
async function amountOfShare({ api, targetId, fields: { percent, ...rest } }) {
  // A dish or a preparation has no received amount: the member is asked for it.
  if (rest.kind !== 'product') return no('missing_fields', { fields: ['quantity', 'unit'] });
  const { result: facts, nothingArrived } = await eventFacts({ eventId: rest.eventId }, api, {}, { readList, apiError });
  if (facts.error) return no(facts.error);
  const share = shareOfEvent({ facts, productId: targetId, percent, nothingArrived });
  if (share.error) return no(share.error);
  const { amount, unit, base, source } = share;
  const { kind, reason, note, eventId, wastedOn } = rest;
  return {
    ok: true,
    fields: {
      kind, quantity: amount, unit, reason, ...(note !== undefined && { note }), eventId,
      ...(wastedOn && { wastedOn }),
    },
    share: { percent, base, unit, source },
  };
}

/**
 * Plan 1059: which fields of a waste entry the card lets the member change. The event, the item and its kind stay text.
 * A new action declares its own list here (`docs/operator/actions.md`).
 */
const WASTE_EDITABLE = Object.freeze({ quantity: 'number', unit: 'choice', reason: 'choice', wastedOn: 'date' });

const waste = {
  type: 'wasteEntries',
  required: fields => (isMissing(fields.percent) ? ['kind', 'quantity', 'unit', 'reason'] : ['kind', 'reason']),
  fieldsSchema: wasteFieldsSchema,
  allowed: user => can(user, 'create', { type: 'wasteEntries' }).ok,
  async prepare({ api, args: { targetId, fields: given }, user }) {
    if (!waste.allowed(user)) return no('forbidden');
    const dated = onDayNamed(given);
    if (!dated.ok) return dated;
    const { fields } = dated;
    const { body: item, failed } = await readDoc(api, `/data/${WASTE_COLLECTION[fields.kind]}/${targetId}`);
    if (failed) return failed;
    const label = labelOf(item.nameHebrew);
    if (fields.percent !== undefined) {
      const counted = await amountOfShare({ api, targetId, fields });
      return counted.ok ? { ...counted, label } : counted;
    }
    // The event is read as the member before the card; the route checks it again.
    if (fields.eventId !== undefined) {
      if (!ID_SHAPE.test(fields.eventId)) return no('not_found');
      const event = await readDoc(api, '/data/menuEvents/' + fields.eventId);
      if (event.failed) return event.failed;
    }
    return { ok: true, fields, label };
  },
  request: ({ targetId, fields }) => ({ method: 'post', path: '/waste', body: wasteBody(targetId, fields) }),
};

/** Plan 1055: what the card of a cancelling shows of the stored entry. */
const WASTE_SHOWN = Object.freeze(['kind', 'quantity', 'unit', 'reason', 'note']);

/** Plan 1055: cancels a recorded waste entry by the app's own route; its stock goes back. */
const wasteVoid = {
  type: 'wasteEntries',
  fieldsSchema: z.strictObject({}),
  allowed: (user, doc) => can(user, 'delete', withDoc('wasteEntries', doc)).ok,
  async prepare({ api, args: { targetId, fields }, user }) {
    const { body: entry, failed } = await readDoc(api, '/data/wasteEntries/' + targetId);
    if (failed) return failed;
    if (!wasteVoid.allowed(user, entry)) return no('forbidden');
    if (entry.voidedAt !== undefined) return no('already_voided');
    const before = Object.fromEntries(WASTE_SHOWN.filter(key => entry[key] !== undefined).map(key => [key, entry[key]]));
    // Plan 1057: an entry of another day than it was recorded on shows that day.
    const day = dayOf(entry.wastedAt);
    if (day && entry.createdAt !== undefined && day !== dayOf(entry.createdAt)) before.wastedOn = day;
    return { ok: true, fields, label: labelOf(entry.itemName), before, baseUpdatedAt: entry.updatedAt ?? 0 };
  },
  request: ({ targetId }) => ({ method: 'post', path: `/waste/${targetId}/void`, body: {} }),
};

/** The stages a move by the server alone is whole in: from "הזמנות" on, the browser adds a planning snapshot. */
const MOVABLE_STAGES = Object.freeze(['inquiry', 'quote_sent', 'deposit_paid', 'not_closed']);

const stage = {
  type: 'menuEvents',
  required: ['stage'],
  fieldsSchema: z.strictObject({
    stage: z.enum(EVENT_STAGES),
    notClosedReason: z.enum(NOT_CLOSED_REASONS).optional(),
    notClosedText: z.string().trim().max(NOTE_MAX_LENGTH).optional(),
  }),
  allowed: (user, doc) => can(user, 'changeStage', withDoc('menuEvents', doc)).ok,
  async prepare({ api, args: { targetId, fields }, user }) {
    const { body: event, failed } = await readDoc(api, '/data/menuEvents/' + targetId);
    if (failed) return failed;
    if (!stage.allowed(user, event)) return no('forbidden');
    const from = event.stage ?? 'inquiry';
    const { stage: to, notClosedReason, notClosedText } = fields;
    if (![from, to].every(one => MOVABLE_STAGES.includes(one))) return no('use_page', { page: '/menu-library' });
    if (to === from) return no('already_there');
    const closed = to === 'not_closed';
    if (closed && !notClosedReason) return no('missing_fields', { fields: ['notClosedReason'] });
    if (to === 'deposit_paid' && !event.eventDate) return no('missing_fields', { fields: ['eventDate'] });
    if (closed && !NOT_CLOSED_FROM.includes(from)) return no('bad_status');
    return {
      ok: true,
      // A reason belongs to "לא נסגר" only: the card never shows one the route would drop.
      fields: { stage: to, ...(closed && { notClosedReason, ...(notClosedText && { notClosedText }) }) },
      label: labelOf(event.name),
      before: { stage: from },
      baseUpdatedAt: event.updatedAt ?? 0,
    };
  },
  request: ({ targetId, fields: { stage: to, notClosedReason, notClosedText } }) => ({
    method: 'put',
    path: `/events/${targetId}/stage`,
    body: { stage: to, ...(notClosedReason && { reason: notClosedReason }), ...(notClosedText && { reasonText: notClosedText }) },
  }),
};

/** Plan 1027: what the app's own route writes; nothing leaves the business. */
const RECORD_ACTIONS = Object.freeze({ D1: waste, 'D1.void': wasteVoid, E3: stage });
const SPECIAL_ACTIONS = Object.freeze({ ...SEND_ACTIONS, ...RECORD_ACTIONS });

/** Is this proposal (or log row) one of the sends? */
const isSend = ({ kind, action } = {}) => kind === 'special' && Object.hasOwn(SEND_ACTIONS, action ?? '');
/** Is it a waste entry or a stage move? */
const isRecord = ({ kind, action } = {}) => kind === 'special' && Object.hasOwn(RECORD_ACTIONS, action ?? '');

const isMissing = value => value === undefined || value === null || value === '';

/** The fields of a special action, checked: `{ ok: true, fields }` or `{ ok: false, error, field?, fields? }`. */
function checkSpecialFields(action, fields) {
  const { fieldsSchema, required = [] } = SPECIAL_ACTIONS[action];
  const needed = typeof required === 'function' ? required(fields) : required;
  const missing = needed.filter(key => isMissing(fields[key]));
  if (missing.length > 0) return no('missing_fields', { fields: missing });
  const parsed = fieldsSchema.safeParse(fields);
  if (parsed.success) return { ok: true, fields: parsed.data };
  const [issue] = parsed.error.issues;
  if (issue.message === 'missing') return no('missing_fields', { fields: [issue.path[0]] });
  return no('bad_args', { field: String(issue.keys?.[0] ?? issue.path[0] ?? 'fields') });
}

/** Why a card that was fine can no longer be done, as an error of the confirm step. */
const AT_CONFIRM = Object.freeze({
  already_there: 'changed_since',
  use_page: 'changed_since',
  already_sent: 'changed_since',
  already_voided: 'changed_since',
  no_base_amount: 'changed_since',
  zero_amount: 'changed_since',
  bad_day: 'invalid',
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

/** Plan 1057: the share calculated again; the card's amount and base must still be what the event gives. */
async function verifyShare({ api, proposal: { targetId, fields, share }, user }) {
  const { quantity, unit, ...rest } = fields;
  if (rest.eventId === undefined) return no('invalid');
  const args = { targetId, fields: { ...rest, percent: share.percent } };
  const fresh = await waste.prepare({ api, args, user });
  if (!fresh.ok) return no(AT_CONFIRM[fresh.error] ?? fresh.error);
  const same = fresh.fields.quantity === quantity && fresh.fields.unit === unit
    && fresh.share.base === share.base && fresh.share.source === share.source;
  return same ? { ok: true, fresh } : no('changed_since');
}

/** A record made again, now, on the item as it is: `{ ok: true, fresh }` or `{ ok: false, error }`. */
async function verifyRecord({ api, proposal, user }) {
  const { action, targetId, fields, baseUpdatedAt, share } = proposal;
  if (action === 'D1' && share) return verifyShare({ api, proposal, user });
  const fresh = await RECORD_ACTIONS[action].prepare({ api, args: { targetId, fields }, user });
  if (!fresh.ok) return no(AT_CONFIRM[fresh.error] ?? fresh.error);
  return fresh.baseUpdatedAt === baseUpdatedAt ? { ok: true, fresh } : no('changed_since');
}

const BY_CODE = Object.freeze({
  UNIT_NOT_CONVERTIBLE: 'unit_not_convertible',
  UNKNOWN_ITEM: 'not_found',
  UNKNOWN_EVENT: 'not_found',
  STAGE_CHANGED: 'changed_since',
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

/** `null` when the route's answer says it was done (a message left, a record was written), else the error code. */
function mapAnswer(status, body) {
  if (status === 200 || status === 201) return body?.sent === false ? 'not_sent' : null;
  return BY_CODE[body?.error] ?? BY_STATUS[status] ?? 'unavailable';
}

module.exports = {
  SEND_ACTIONS, RECORD_ACTIONS, SPECIAL_ACTIONS, ID_SHAPE, REQUEST_STATUS_HE, isSend, isRecord, checkSpecialFields,
  verifySend, verifyRecord, mapAnswer, WASTE_COLLECTION, WASTE_EDITABLE,
};
