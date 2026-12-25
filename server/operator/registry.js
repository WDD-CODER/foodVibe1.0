'use strict';
/**
 * Plan 1011: what each item looks like, for the operator assistant's generic tools. Everything is read from the shared
 * entity schemas, the money paths, the term references and the collection flags, so a new field reaches the assistant
 * without new code. No database call here.
 */
const { z } = require('zod');
const { SCHEMA_BY_COLLECTION, TERM_REFERENCES } = require('../generated/schemas/entities');
const { CLIENT_SERVER_FIELDS } = require('../generated/schemas/entities/client.schema');
const { PROFILE_SERVER_FIELDS } = require('../generated/schemas/entities/front-desk-profile.schema');
const { EVENT_SERVER_FIELDS } = require('../generated/schemas/entities/event-stage');
const { MONEY_FIELDS } = require('../generated/schemas/money-fields');
const { MODULE_OF_TYPE } = require('../generated/schemas/modules');
const { operatorValueSchema } = require('../generated/schemas/ai-operator.schema');
const { ALL_USER_ENTITY_TYPES, SOFT_DELETE_TYPES } = require('../constants/collections');
const { OWNER_ONLY_TYPES, SYSTEM_TYPES, moneyFieldsChanged } = require('../utils/permissions');
const { mayChangeMoney } = require('./policy');

const WEEKDAY_FIELDS = Object.freeze({ suppliers: ['deliveryDays'] });
const LINK_FIELDS = Object.freeze({ clientId: 'clients', supplierId: 'suppliers' });
/** The lists whose rows are searched for links too. */
const LINK_ROW_FIELDS = ['sources', 'purchaseOrders'];

const NAME_FIELD = Object.freeze({
  products: 'nameHebrew', recipes: 'nameHebrew', dishes: 'nameHebrew', suppliers: 'nameHebrew',
  equipment: 'nameHebrew', venues: 'nameHebrew', clients: 'name', menuEvents: 'name',
});

/** The fields of a `find_items` row; a type not named here gets `_id` and its name field. */
const SUMMARY_FIELDS = Object.freeze({
  products: ['_id', 'nameHebrew', 'baseUnit'],
  recipes: ['_id', 'nameHebrew', 'yieldUnit'],
  dishes: ['_id', 'nameHebrew', 'yieldUnit'],
  suppliers: ['_id', 'nameHebrew'],
  equipment: ['_id', 'nameHebrew'],
  venues: ['_id', 'nameHebrew'],
  clients: ['_id', 'name', 'phone', 'tags', 'kinds'],
  menuEvents: ['_id', 'name', 'eventDate', 'eventType', 'guestCount'],
});

const SERVER_FIELDS = Object.freeze([
  '_id', 'schemaVersion', 'userId', 'businessId', 'createdBy', 'createdAt', 'updatedAt', 'deletedAt', 'deletedBy',
  '_masterId', '_userModified', ...CLIENT_SERVER_FIELDS, ...PROFILE_SERVER_FIELDS,
  'unlinkedFromProducts', 'removedFromRecipes', 'sourceFileId', 'supplierLogoUrl', 'legacyImport', 'legacySupplierCode',
  'consent', 'mergedInto', 'doNotContact',
]);

/** Fields of one type only that the app writes itself. A purchase order the assistant prepares is never "sent". */
const SERVER_FIELDS_OF = Object.freeze({
  menuEvents: [...EVENT_SERVER_FIELDS],
  purchaseOrders: ['sentAt', 'sentVia', 'sentLines'],
});

/** The create values the assistant fixes when the member gave none. */
const CREATE_DEFAULTS = Object.freeze({
  suppliers: () => ({ deliveryDays: [], minOrderMov: 0, leadTimeDays: 0 }),
});

const readableTypes = () => ALL_USER_ENTITY_TYPES.filter(type => !SYSTEM_TYPES.includes(type));

const WRAPPERS = ['optional', 'nullable', 'default'];

/** The definition inside the optional / nullable / default wrappers, and whether there was one. */
function unwrap(schema) {
  let inner = schema;
  let wrapped = false;
  while (WRAPPERS.includes(inner.def.type)) {
    wrapped = true;
    inner = inner.def.innerType;
  }
  return { inner, wrapped };
}

const SCALAR_KINDS = Object.freeze({ number: 'number', boolean: 'boolean', enum: 'enum' });

function describeField(schema) {
  const { inner, wrapped } = unwrap(schema);
  const type = inner.def.type;
  const field = { kind: SCALAR_KINDS[type] ?? 'text', required: !wrapped };
  if (type === 'enum') field.values = Object.values(inner.def.entries);
  if (type === 'object') return { ...field, kind: 'rows', single: true, rowFields: describeShape(inner.shape) };
  if (type !== 'array') return field;
  const element = unwrap(inner.def.element).inner;
  if (element.def.type === 'object') return { ...field, kind: 'rows', rowFields: describeShape(element.shape) };
  return { ...field, kind: 'list', of: SCALAR_KINDS[element.def.type] ?? 'text' };
}

function describeShape(shape) {
  return Object.fromEntries(Object.entries(shape).map(([name, schema]) => [name, describeField(schema)]));
}

/** `{ shape, required }` of an object schema, or of a union of objects (taxonomy terms); null when it is neither. */
function shapeOf(schema) {
  const options = schema?.def?.type === 'union' ? schema.def.options : [schema];
  if (!options.every(option => option?.def?.type === 'object')) return null;
  const shape = {};
  for (const option of options) {
    for (const [name, field] of Object.entries(option.shape)) {
      if (!shape[name]) shape[name] = field;
    }
  }
  if (options.length > 1) {
    // The discriminator: every value one of the options names.
    const kinds = options.flatMap(option => {
      const def = option.shape.kind?.def;
      return def?.type === 'enum' ? Object.values(def.entries) : def?.values ?? [];
    });
    if (kinds.length) shape.kind = z.enum(kinds);
  }
  const required = Object.keys(shape)
    .filter(name => options.every(option => option.shape[name] && !unwrap(option.shape[name]).wrapped));
  return { shape, required };
}

/** Marks the fields (and row fields) a path such as `ingredients.unit` or `categories[]` reaches. */
function markPath(fields, path, mark) {
  const [head, ...rest] = path.split('.').map(part => part.replace(/\[\]$/, ''));
  const field = fields?.[head];
  if (!field) return;
  if (rest.length) markPath(field.rowFields, rest.join('.'), mark);
  else mark(field);
}

/** Every `[kind, path]` of the term references of a type. */
const termPaths = type => Object.entries(TERM_REFERENCES)
  .flatMap(([kind, byType]) => (byType[type] ?? []).map(path => [kind, path.replace(/\[\]/g, '')]));

function markLinks(fields) {
  for (const [name, field] of Object.entries(fields)) {
    if (LINK_FIELDS[name]) Object.assign(field, { kind: 'link', linkType: LINK_FIELDS[name] });
  }
}

function buildInfo(type) {
  if (!readableTypes().includes(type)) return null;
  const found = shapeOf(SCHEMA_BY_COLLECTION[type]);
  if (!found) return null;
  const fields = describeShape(found.shape);
  for (const [name, field] of Object.entries(fields)) field.required = found.required.includes(name);

  for (const name of WEEKDAY_FIELDS[type] ?? []) fields[name].kind = 'weekdays';
  for (const [keyFamily, path] of termPaths(type)) {
    markPath(fields, path, field => Object.assign(field, { kind: 'key', keyFamily }));
  }
  markLinks(fields);
  for (const name of LINK_ROW_FIELDS) markLinks(fields[name]?.rowFields ?? {});

  const money = MONEY_FIELDS[type] ?? [];
  for (const [name, field] of Object.entries(fields)) {
    field.money = money.includes(name);
    const nested = money.filter(path => path.startsWith(name + '.') || path.startsWith(name + '[]'));
    if (nested.length) field.moneyPaths = nested;
  }

  const nameField = NAME_FIELD[type] ?? ['nameHebrew', 'name', 'key'].find(name => fields[name]) ?? null;
  return {
    type,
    softDelete: SOFT_DELETE_TYPES.includes(type),
    ownerOnly: OWNER_ONLY_TYPES.has(type),
    module: MODULE_OF_TYPE[type] ?? null,
    nameField,
    fields,
  };
}

const cache = new Map();

/** `{ type, softDelete, ownerOnly, module, nameField, fields }`, or null for a type with no readable object schema. */
function entityInfo(type) {
  if (!cache.has(type)) cache.set(type, buildInfo(type));
  return cache.get(type);
}

/** The fields of a `find_items` row of a type. */
const summaryFields = type => SUMMARY_FIELDS[type] ?? ['_id', entityInfo(type)?.nameField ?? 'name'];

const isServerField = (type, name) => SERVER_FIELDS.includes(name) || (SERVER_FIELDS_OF[type] ?? []).includes(name);

/** The fields the assistant may write for this role: never a server-owned one, never money for a role that may not. */
function writableFields(type, role) {
  const info = entityInfo(type);
  if (!info) return {};
  return Object.fromEntries(Object.entries(info.fields)
    .filter(([name, field]) => !isServerField(type, name) && (mayChangeMoney(role) || !field.money)));
}

const createDefaults = type => CREATE_DEFAULTS[type]?.() ?? {};

const trimmed = value => (typeof value === 'string' ? value.trim() : value);

/** The value of one field, checked: `{ ok: true, value }` or `{ ok: false, reason }`. */
function checkValue(type, name, field, raw) {
  const value = Array.isArray(raw) ? raw.map(trimmed) : trimmed(raw);
  if (!operatorValueSchema.safeParse(value).success) return { ok: false, reason: 'too_big' };
  if (field.kind === 'weekdays') {
    const days = Array.isArray(value) && value.every(day => Number.isInteger(day) && day >= 0 && day <= 6);
    return days ? { ok: true, value: [...new Set(value)].sort((a, b) => a - b) } : { ok: false, reason: 'weekdays' };
  }
  const parsed = shapeOf(SCHEMA_BY_COLLECTION[type]).shape[name].safeParse(value);
  if (!parsed.success) return { ok: false, reason: 'invalid_value' };
  const orphan = name === 'ingredients' && (type === 'recipes' || type === 'dishes')
    && parsed.data.some(row => row.referenceId && !row.nameSnapshot);
  if (orphan) return { ok: false, reason: 'name_snapshot' };
  // A purchase order the assistant prepares is a draft; sending and receiving happen on their own pages.
  if (type === 'purchaseOrders' && name === 'status' && parsed.data !== 'draft') return { ok: false, reason: 'draft_only' };
  return { ok: true, value: parsed.data };
}

/**
 * Checks the values of a proposal. `mode` is `create` or `update`.
 * @returns `{ ok: true, fields, missing }` or `{ ok: false, error: 'bad_args' | 'money_forbidden', field, reason? }`.
 */
function checkFields({ type, fields, mode, role }) {
  const info = entityInfo(type);
  if (!info) return { ok: false, error: 'bad_args', field: null, reason: 'unknown_type' };
  const writable = writableFields(type, role);
  const checked = {};
  for (const [name, raw] of Object.entries(fields)) {
    if (!Object.hasOwn(writable, name)) {
      const hidden = Object.hasOwn(info.fields, name) && info.fields[name].money && !isServerField(type, name);
      if (hidden) return { ok: false, error: 'money_forbidden', field: name };
      return { ok: false, error: 'bad_args', field: name, reason: 'unknown_field' };
    }
    if (raw === null || (typeof raw === 'string' && raw.trim() === '')) continue;
    const result = checkValue(type, name, writable[name], raw);
    if (!result.ok) return { ok: false, error: 'bad_args', field: name, reason: result.reason };
    checked[name] = result.value;
  }
  if (!mayChangeMoney(role) && moneyFieldsChanged(type, {}, checked)) {
    return { ok: false, error: 'money_forbidden', field: Object.keys(checked).find(name => info.fields[name].moneyPaths) };
  }
  const defaults = createDefaults(type);
  const missing = mode !== 'create' ? [] : Object.keys(writable)
    .filter(name => writable[name].required && !Object.hasOwn(checked, name) && !Object.hasOwn(defaults, name));
  return { ok: true, fields: checked, missing };
}

/** Every `{ path, value }` a dotted path reaches, with lists and rows walked. */
function valuesAlong(fields, path) {
  let nodes = [fields];
  for (const part of path.split('.')) {
    nodes = nodes.flatMap(node => {
      const value = node && typeof node === 'object' ? node[part] : undefined;
      return Array.isArray(value) ? value : [value];
    });
  }
  return nodes.filter(value => typeof value === 'string' && value !== '');
}

/** `[{ path, kind, key }]` for every term key the values hold. */
function keyRefs(type, fields) {
  return termPaths(type).flatMap(([kind, path]) => valuesAlong(fields, path).map(key => ({ path, kind, key })));
}

/** `[{ path, type, id }]` for every id of another item the values hold. */
function linkRefs(type, fields) {
  const paths = [...Object.keys(LINK_FIELDS), ...LINK_ROW_FIELDS.flatMap(row => Object.keys(LINK_FIELDS).map(f => row + '.' + f))];
  const info = entityInfo(type);
  return paths.flatMap(path => {
    let linkType = null;
    markPath(info?.fields, path, field => {
      linkType = field.linkType ?? null;
    });
    return linkType ? valuesAlong(fields, path).map(id => ({ path, type: linkType, id })) : [];
  });
}

function describeKind(field) {
  if (field.kind === 'enum') return 'one of ' + field.values.join('|');
  if (field.kind === 'key') return field.keyFamily + ' key';
  if (field.kind === 'link') return 'id of ' + field.linkType;
  if (field.kind === 'list') return 'list of ' + field.of;
  if (field.kind === 'rows') {
    return field.single ? 'object' : 'list of objects';
  }
  return field.kind;
}

/** One line per type: its writable fields with their kind, `*` for required. */
function describeForPrompt(types, role) {
  const lines = types.filter(type => entityInfo(type)).map(type => {
    const fields = Object.entries(writableFields(type, role))
      .map(([name, field]) => `${name}${field.required ? '*' : ''} (${describeKind(field)})`);
    return `${type}: ${fields.join(', ')}`;
  });
  return [
    'Fields by type (* = needed for a new item):',
    ...lines,
    'deliveryDays: numbers, 0 = Sunday … 6 = Saturday.',
  ].join('\n');
}

module.exports = {
  entityInfo, writableFields, checkFields, keyRefs, linkRefs, createDefaults, describeForPrompt, readableTypes, summaryFields,
};
