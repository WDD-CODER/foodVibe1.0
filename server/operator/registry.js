'use strict';
/**
 * Plan 1011: what each item looks like to the operator assistant, read from the shared entity schemas, the money paths,
 * the taxonomy references and the collection flags. A field added to a schema reaches the assistant without code here.
 */
const { SCHEMA_BY_COLLECTION, TERM_REFERENCES } = require('../generated/schemas/entities');
const { CLIENT_SERVER_FIELDS } = require('../generated/schemas/entities/client.schema');
const { PROFILE_SERVER_FIELDS } = require('../generated/schemas/entities/front-desk-profile.schema');
const { EVENT_SERVER_FIELDS } = require('../generated/schemas/entities/event-stage');
const { MONEY_FIELDS } = require('../generated/schemas/money-fields');
const { MODULE_OF_TYPE } = require('../generated/schemas/modules');
const { operatorValueSchema } = require('../generated/schemas/ai-operator.schema');
const { baseDocShape } = require('../generated/schemas/base.schema');
const { ALL_USER_ENTITY_TYPES, SOFT_DELETE_TYPES } = require('../constants/collections');
const { OWNER_ONLY_TYPES, SYSTEM_TYPES } = require('../utils/permissions');

/** Plan 1059: text fields that hold a day, `YYYY-MM-DD`; the card shows them as a date field. */
const DAY_FIELDS = new Set(['menuEvents.eventDate', 'purchaseOrders.deliveryDate']);

/** Number lists that are days of the week: 0 = Sunday … 6 = Saturday. */
const WEEKDAY_FIELDS = new Set(['suppliers.deliveryDays']);

/** The fields that hold the id of another item, at the top level and inside `sources`. */
const LINK_FIELDS = Object.freeze({ clientId: 'clients', supplierId: 'suppliers' });
const LINK_ROWS = ['sources'];

const NAME_FIELD = Object.freeze({
  products: 'nameHebrew', recipes: 'nameHebrew', dishes: 'nameHebrew', suppliers: 'nameHebrew',
  equipment: 'nameHebrew', venues: 'nameHebrew', clients: 'name', menuEvents: 'name',
  // An order has no name of its own.
  purchaseOrders: 'supplierName',
});

/** Plan 1056: the field that says when an item of a type happened or is due: a day text or a time, read from the schemas. */
const DATE_FIELD = Object.freeze({
  menuEvents: 'eventDate', purchaseOrders: 'deliveryDate', goodsReceipts: 'receivedAt', wasteEntries: 'wastedAt',
  bookings: 'date', invoices: 'invoiceDate', stockCounts: 'countedAt', requests: 'wanted.date',
});

/** Plan 1056: the field that says where an item of a type stands. */
const STATUS_FIELD = Object.freeze({
  menuEvents: 'stage', purchaseOrders: 'status', bookings: 'status', stockCounts: 'status', requests: 'status',
});

/** What `find_items` shows of an item; any other type shows its id and its name. */
const SUMMARY_FIELDS = Object.freeze({
  products: ['_id', 'nameHebrew', 'baseUnit'],
  recipes: ['_id', 'nameHebrew', 'yieldUnit'],
  dishes: ['_id', 'nameHebrew', 'yieldUnit'],
  suppliers: ['_id', 'nameHebrew'],
  equipment: ['_id', 'nameHebrew'],
  venues: ['_id', 'nameHebrew'],
  clients: ['_id', 'name', 'phone', 'tags', 'kinds'],
  menuEvents: ['_id', 'name', 'clientName', 'eventDate', 'eventType', 'guestCount'],
});

/** What `find_items` searches beyond the name: members call an event by its client. */
const SEARCH_FIELDS = Object.freeze({ menuEvents: ['clientName'] });

/** Fields the server or a dedicated route owns, on every type. */
const SERVER_FIELDS = new Set([
  ...Object.keys(baseDocShape), '_masterId', '_userModified', 'unlinkedFromProducts', 'removedFromRecipes', 'sourceFileId',
  'supplierLogoUrl', 'legacyImport', 'legacySupplierCode', 'consent', 'mergedInto', 'doNotContact',
]);

/** Fields owned by the server on one type only: `status` is a profile's there and an order's own field elsewhere. */
const SERVER_FIELDS_OF = Object.freeze({
  clients: new Set(CLIENT_SERVER_FIELDS),
  frontDeskProfiles: new Set(PROFILE_SERVER_FIELDS),
  // The data API drops the first from every write; the last two are caches the event editor computes.
  menuEvents: new Set([...EVENT_SERVER_FIELDS, 'pricing', 'planSnapshot']),
  // Written when the order is sent, which the assistant may not do (action C5).
  purchaseOrders: new Set(['sentAt', 'sentVia', 'sentLines']),
});

/** An order the assistant prepares is a draft (action C4). */
const ALLOWED_VALUES = Object.freeze({ purchaseOrders: { status: ['draft'] } });

/** Text fields where '' is a value of its own: no station means the general one. */
const EMPTY_IS_A_VALUE = new Set(['recipes.defaultStation', 'dishes.defaultStation']);

/**
 * Plan 1024: what the app's own form (or the server's create path) fills in when the member says nothing. A schema-required
 * field listed here is not asked for; what is left is what the member must give.
 */
const recipeDefaults = (yieldAmount, yieldUnit) => () => ({
  ingredients: [], steps: [], yieldAmount, yieldUnit, defaultStation: '', isApproved: false,
});
const eventDefaults = () => ({ sections: [], eventType: '', servingType: '', guestCount: 0 });
const CREATE_DEFAULTS = Object.freeze({
  products: () => ({
    sources: [], purchaseOptions: [], categories: [], allergens: [], yieldFactor: 1, minStockLevel: 0,
    expiryDaysDefault: 0,
  }),
  recipes: recipeDefaults(0, 'gram'),
  dishes: recipeDefaults(1, 'מנה'),
  suppliers: () => ({ deliveryDays: [], minOrderMov: 0, leadTimeDays: 0 }),
  clients: () => ({ clientType: 'private' }),
  menuEvents: eventDefaults,
  eventTemplates: eventDefaults,
  equipment: () => ({ category: 'tool', ownedQuantity: 1, isConsumable: false }),
  venues: () => ({ environmentType: 'outdoor_field', availableInfrastructure: [] }),
  stockAreas: () => ({ productIds: [] }),
  taxonomyTerms: () => ({ sortOrder: 0 }),
});

const MONEY_ROLES = new Set(['owner', 'consultant']);
const PLAIN_KINDS = Object.freeze({ string: 'text', number: 'number', boolean: 'boolean' });
const WRAPPERS = new Set(['optional', 'nullable', 'default']);

const isServerField = (type, name) => SERVER_FIELDS.has(name) || Boolean(SERVER_FIELDS_OF[type]?.has(name));
const plainPath = path => path.replaceAll('[]', '');

/** What the assistant may read: the types of the data API without the app's own bookkeeping. */
const readableTypes = () => ALL_USER_ENTITY_TYPES.filter(type => !SYSTEM_TYPES.includes(type));

/** Dotted path → taxonomy kind, of one type. */
function keyKinds(type) {
  const kinds = new Map();
  for (const [kind, byType] of Object.entries(TERM_REFERENCES)) {
    for (const path of byType[type] ?? []) kinds.set(plainPath(path), kind);
  }
  return kinds;
}

/** The schema inside optional, nullable and default. */
function unwrap(schema) {
  let inner = schema;
  let required = true;
  while (WRAPPERS.has(inner.def.type)) {
    required = false;
    inner = inner.def.innerType;
  }
  return { inner, required };
}

/** The object shapes of an entity schema: one, or one per member of a union (`taxonomyTerms`). */
function shapesOf(schema) {
  if (!schema) return [];
  if (schema.shape) return [schema.shape];
  const options = schema.def.type === 'union' ? schema.def.options : [];
  return options.length > 0 && options.every(option => option.shape) ? options.map(option => option.shape) : [];
}

function kindOf(inner, walk, path) {
  const { type } = inner.def;
  if (PLAIN_KINDS[type]) return { kind: PLAIN_KINDS[type] };
  if (type === 'enum') return { kind: 'enum', values: Object.values(inner.def.entries) };
  if (type === 'literal') return { kind: 'enum', values: [...inner.def.values] };
  if (type === 'object') return { kind: 'rows', single: true, rowFields: walk(inner.shape, path + '.') };
  if (type === 'array') {
    const element = kindOf(unwrap(inner.def.element).inner, walk, path);
    if (element.kind === 'rows') return { kind: 'rows', rowFields: element.rowFields };
    return { kind: 'list', of: element.kind, ...(element.values && { values: element.values }) };
  }
  // A union beside a literal ('' or a time) reads as its other member.
  if (type === 'union') {
    const options = inner.def.options.map(option => unwrap(option).inner);
    return kindOf(options.find(option => option.def.type !== 'literal') ?? options[0], walk, path);
  }
  return { kind: 'text' };
}

function fieldsOf(type, shapes) {
  const keys = keyKinds(type);
  const moneyPaths = (MONEY_FIELDS[type] ?? []).map(path => ({ path, plain: plainPath(path) }));

  const describe = (schema, path) => {
    const { inner, required } = unwrap(schema);
    const shape = kindOf(inner, walk, path);
    const field = path.split('.').at(-1);
    const parent = path.split('.').slice(0, -1).join('.');
    const linkType = parent === '' || LINK_ROWS.includes(parent) ? LINK_FIELDS[field] : undefined;
    let found = shape;
    if (WEEKDAY_FIELDS.has(type + '.' + path)) found = { kind: 'weekdays' };
    else if (keys.has(path)) found = { kind: 'key', keyFamily: keys.get(path), ...(shape.kind === 'list' && { of: shape.of }) };
    else if (linkType) found = { kind: 'link', linkType };
    const nested = moneyPaths.filter(m => m.plain.startsWith(path + '.')).map(m => m.path);
    return {
      ...found,
      ...(DAY_FIELDS.has(type + '.' + path) && { day: true }),
      required,
      money: moneyPaths.some(m => m.plain === path),
      ...(nested.length > 0 && { moneyPaths: nested }),
    };
  };

  function walk(shape, prefix = '') {
    return Object.fromEntries(Object.entries(shape).map(([name, schema]) => [name, describe(schema, prefix + name)]));
  }

  const members = shapes.map(shape => walk(shape));
  const names = [...new Set(members.flatMap(member => Object.keys(member)))];
  return Object.fromEntries(names.map(name => {
    const all = members.filter(member => member[name]).map(member => member[name]);
    const field = { ...all[0], required: all.length === members.length && all.every(f => f.required) };
    if (all.length > 1 && all.every(f => f.values)) field.values = [...new Set(all.flatMap(f => f.values))];
    const allowed = ALLOWED_VALUES[type]?.[name];
    return [name, allowed ? { ...field, values: allowed } : field];
  }));
}

const infoCache = new Map();

/** What the assistant knows of one type, or `null` when it may not read it. */
function entityInfo(type) {
  if (infoCache.has(type)) return infoCache.get(type);
  const shapes = readableTypes().includes(type) ? shapesOf(SCHEMA_BY_COLLECTION[type]) : [];
  if (shapes.length === 0) return null;
  const defaults = createDefaults(type);
  const fields = Object.fromEntries(Object.entries(fieldsOf(type, shapes)).map(([name, field]) =>
    [name, { ...field, required: field.required && !isServerField(type, name) && !Object.hasOwn(defaults, name) }]));
  const info = Object.freeze({
    type,
    softDelete: SOFT_DELETE_TYPES.includes(type),
    ownerOnly: OWNER_ONLY_TYPES.has(type),
    module: MODULE_OF_TYPE[type] ?? null,
    nameField: NAME_FIELD[type] ?? ['nameHebrew', 'name', 'key'].find(name => fields[name]) ?? null,
    dateField: DATE_FIELD[type] ?? null,
    statusField: STATUS_FIELD[type] ?? null,
    fields,
  });
  infoCache.set(type, info);
  return info;
}

/** The fields of `find_items` rows. */
function summaryFields(type) {
  const name = entityInfo(type)?.nameField;
  return SUMMARY_FIELDS[type] ?? (name ? ['_id', name] : ['_id']);
}

/** The fields `find_items` looks for the text in, the name first. */
function searchFields(type) {
  const name = entityInfo(type)?.nameField;
  return [...(name ? [name] : []), ...(SEARCH_FIELDS[type] ?? [])];
}

/** The fields the assistant may write on `type` for a member of this role. */
function writableFields(type, role) {
  const fields = entityInfo(type)?.fields ?? {};
  return Object.fromEntries(Object.entries(fields)
    .filter(([name, field]) => !isServerField(type, name) && (!field.money || MONEY_ROLES.has(role))));
}

/** What a new item gets beyond the member's values. */
const createDefaults = type => CREATE_DEFAULTS[type]?.() ?? {};

const isBlank = value => value === null || (typeof value === 'string' && value.trim() === '');

/** Days of the week sorted without repeats, or `null` when a value is not one. */
function weekdays(value) {
  if (!Array.isArray(value) || !value.every(day => Number.isInteger(day) && day >= 0 && day <= 6)) return null;
  return [...new Set(value)].sort((a, b) => a - b);
}

/** Plan 1059: does the entity's schema take this number in this field? The card's smallest value comes from it. */
const takesNumber = (type, name, value) => shapesOf(SCHEMA_BY_COLLECTION[type])
  .some(shape => shape[name]?.safeParse(value).success);

/** One value checked by the entity's own schema: `{ ok: true, value }` or `{ ok: false, reason }`. */
function checkValue(type, name, field, value) {
  let wanted = typeof value === 'string' ? value.trim() : value;
  if (field.kind === 'weekdays') {
    wanted = weekdays(value);
    if (!wanted) return { ok: false, reason: 'weekdays are numbers, 0 = Sunday to 6 = Saturday' };
  }
  if (!operatorValueSchema.safeParse(wanted).success) return { ok: false, reason: 'too long' };
  if (ALLOWED_VALUES[type]?.[name] && !field.values.includes(wanted)) return { ok: false, reason: 'not an allowed value' };
  const schemas = shapesOf(SCHEMA_BY_COLLECTION[type]).filter(shape => shape[name]).map(shape => shape[name]);
  if (!schemas.some(schema => schema.safeParse(wanted).success)) return { ok: false, reason: 'not a valid value' };
  // Plan 1059: no number the assistant writes (guests, stock, days) can be below zero, also where the schema is silent.
  if (typeof wanted === 'number' && wanted < 0) return { ok: false, reason: 'not a valid value' };
  const isRecipe = type === 'recipes' || type === 'dishes';
  if (isRecipe && name === 'ingredients' && wanted.some(row => row.referenceId && !row.nameSnapshot)) {
    return { ok: false, reason: 'a linked ingredient needs nameSnapshot' };
  }
  return { ok: true, value: wanted };
}

const BASE_FOR_CHECK = Object.freeze({
  _id: 'new', schemaVersion: 2, businessId: 'new', createdBy: 'new', createdAt: 0, updatedAt: 0,
});

/** The rules between fields (an order needs an event, a unit its gram rate): the first field that breaks one, or `null`. */
function brokenRule(type, fields) {
  const result = SCHEMA_BY_COLLECTION[type].safeParse({ ...BASE_FOR_CHECK, ...createDefaults(type), ...fields });
  if (result.success) return null;
  const issue = result.error.issues.find(({ path }) => !isServerField(type, String(path[0])));
  return issue ? String(issue.path[0] ?? issue.keys?.[0] ?? type) : null;
}

/**
 * The model's (or the page's) values, checked against the registry and the entity schema.
 * @returns `{ ok: true, fields, missing? }` (`missing` on a create) or `{ ok: false, error, field, reason? }`.
 */
function checkFields({ type, fields, mode, role }) {
  const info = entityInfo(type);
  const writable = writableFields(type, role);
  const clean = {};
  for (const [name, value] of Object.entries(fields)) {
    if (!Object.hasOwn(writable, name)) {
      const isMoney = info && Object.hasOwn(info.fields, name) && info.fields[name].money && !isServerField(type, name);
      if (isMoney) return { ok: false, error: 'money_forbidden', field: name };
      return { ok: false, error: 'bad_args', field: name, reason: 'not a field the assistant may write' };
    }
    const keepsEmpty = value === '' && EMPTY_IS_A_VALUE.has(type + '.' + name);
    if (isBlank(value) && !keepsEmpty) continue;
    const checked = checkValue(type, name, writable[name], value);
    if (!checked.ok) return { ok: false, error: 'bad_args', field: name, reason: checked.reason };
    clean[name] = checked.value;
  }
  if (mode !== 'create') return { ok: true, fields: clean };

  const missing = Object.keys(writable).filter(name => writable[name].required && !(name in clean));
  const broken = missing.length === 0 ? brokenRule(type, clean) : null;
  if (broken) return { ok: false, error: 'bad_args', field: broken, reason: 'does not fit the other values' };
  return { ok: true, fields: clean, missing };
}

/** Every value at a dotted path; lists on the way are walked. */
function reach(node, keys) {
  if (Array.isArray(node)) return node.flatMap(inner => reach(inner, keys));
  if (keys.length === 0) return node === undefined ? [] : [node];
  if (node === null || typeof node !== 'object') return [];
  return reach(node[keys[0]], keys.slice(1));
}

const textsAt = (fields, path) => [...new Set(reach(fields, path.split('.')).filter(v => typeof v === 'string' && v !== ''))];

/** The taxonomy keys inside `fields`: `[{ path, kind, key }]`. */
function keyRefs(type, fields) {
  return [...keyKinds(type)].flatMap(([path, kind]) => textsAt(fields, path).map(key => ({ path, kind, key })));
}

/** The ids of other items inside `fields`: `[{ path, type, id }]`. */
function linkRefs(type, fields) {
  const known = entityInfo(type)?.fields ?? {};
  const places = [['', known], ...LINK_ROWS.map(row => [row + '.', known[row]?.rowFields ?? {}])];
  return places.flatMap(([prefix, at]) => Object.entries(at)
    .filter(([, field]) => field.kind === 'link')
    .flatMap(([name, field]) => textsAt(fields, prefix + name).map(id => ({ path: prefix + name, type: field.linkType, id }))));
}

function describeField(name, field) {
  const mark = name + (field.required ? '*' : '');
  if (field.kind === 'weekdays') return `${mark}: numbers, 0 = Sunday … 6 = Saturday`;
  if (field.values) return `${mark} (${field.values.join('|')})`;
  if (field.kind === 'key') return `${mark} (${field.of ? 'list of ' : ''}${field.keyFamily} key)`;
  if (field.kind === 'link') return `${mark} (id of ${field.linkType})`;
  if (field.kind === 'list') return `${mark} (list of ${field.of})`;
  if (field.kind === 'rows') return `${mark} (${field.single ? 'object' : 'rows'})`;
  return `${mark} (${field.kind})`;
}

/** One line per type for the model: the fields it may write, their kind, `*` for a required one. */
function describeForPrompt(types, role) {
  return types.map(type => {
    const fields = Object.entries(writableFields(type, role))
      .map(([name, field]) => describeField(name, field));
    return `${type}: ${fields.join(', ')}`;
  }).join('\n');
}

module.exports = {
  readableTypes, entityInfo, summaryFields, searchFields, writableFields, checkFields, weekdays, keyRefs, linkRefs, createDefaults,
  describeForPrompt, takesNumber,
};
