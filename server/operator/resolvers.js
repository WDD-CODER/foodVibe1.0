'use strict';
/**
 * Plan 1013: words of the member into the app's own values: weekdays into numbers, a Hebrew text into a taxonomy key, a
 * name into an item id (plan 1056: a near name too, never one of two). None of them guesses: the answer is the value, or `unclear`, `unknown`, `ambiguous` or
 * `not_found`. They read through a caller with `get` only and write nothing.
 */
const {
  OPERATOR_KEY_FAMILIES, resolveKeyArgsSchema, resolveItemArgsSchema,
} = require('../generated/schemas/ai-operator-skill.schema');
const { WASTE_REASONS } = require('../generated/schemas/waste/waste-input.schema');
const { entityInfo } = require('./registry');

const DICTIONARY = (() => {
  try {
    return require('../../public/assets/data/dictionary.json');
  } catch {
    return {};
  }
})();

const WEEKDAY_TEXT_MAX = 200;
const ANSWER_MAX = 5;
const EVERY_DAY = Object.freeze([0, 1, 2, 3, 4, 5, 6]);

// Weekdays -----------------------------------------------------------------

const DAY_NAMES = Object.freeze({
  'ראשון': 0, 'שני': 1, 'שלישי': 2, 'רביעי': 3, 'חמישי': 4, 'שישי': 5, 'ששי': 5, 'שבת': 6,
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  sundays: 0, mondays: 1, tuesdays: 2, wednesdays: 3, thursdays: 4, fridays: 5, saturdays: 6,
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
});
const DAY_LETTERS = Object.freeze({ 'א': 0, 'ב': 1, 'ג': 2, 'ד': 3, 'ה': 4, 'ו': 5, 'ש': 6 });
const PREFIXES = new Set(['ו', 'ב', 'ה', 'ל', 'מ']);

/** Words that carry no day. */
const FILLERS = new Set([
  'יום', 'ימי', 'בימי', 'ביום', 'ובימי', 'וביום', 'בכל', 'ו-', 'ב-', 'מ-', 'and', 'on', 'the', 'day', 'days',
]);
const EVERY = new Set(['כל', 'בכל', 'וכל', 'every', 'all']);
const WHOLE_WEEK = new Set(['יום', 'הימים', 'ימות', 'השבוע', 'day', 'days', 'week']);
const EXCEPT = new Set(['חוץ', 'בלי', 'מלבד', 'למעט', 'except', 'without', 'but']);
const UNTIL = new Set(['עד', 'to', 'until', 'through']);
const NONE_WORDS = new Set(['אין', 'none', 'no']);

/** The word without up to two Hebrew prefix letters, when what is left is a day; else `undefined`. */
function dayOfName(word) {
  let rest = word;
  for (let cut = 0; cut <= 2; cut += 1) {
    if (Object.hasOwn(DAY_NAMES, rest)) return DAY_NAMES[rest];
    if (!PREFIXES.has(rest[0])) return undefined;
    rest = rest.slice(1);
  }
  return undefined;
}

/** `ד'`, `וד'`: a day letter with its geresh. */
function dayOfLetter(word) {
  const found = /^[ובלמה]{0,2}?([אבגדהוש])'$/.exec(word);
  return found ? DAY_LETTERS[found[1]] : undefined;
}

function weekdayTokens(text) {
  return text
    .toLowerCase()
    .replace(/[׳’‘`]/g, "'")
    // `ו-ד'`: a prefix with a hyphen is a word of its own, any other hyphen is a range.
    .replace(/(^|[\s,])([ובמ])[-–־]\s*/g, '$1$2~ ')
    .replace(/\s*[-–־]\s*/g, ' עד ')
    .replace(/~/g, '-')
    .split(/[\s,.;:+&/()!?]+/)
    .filter(Boolean);
}

/** The days from `from` to `to`, over the end of the week when `to` is earlier. */
function daysBetween(from, to) {
  const days = [from];
  for (let day = from; day !== to;) {
    day = (day + 1) % 7;
    days.push(day);
  }
  return days;
}

/**
 * @returns `{ days }` (0 = Sunday, ascending), `{ days: [], none: true }`, `{ error: 'unclear', unknown }` or
 * `{ error: 'bad_args' }`.
 */
function resolveWeekdays(text) {
  if (typeof text !== 'string' || text.trim() === '' || text.length > WEEKDAY_TEXT_MAX) return { error: 'bad_args' };
  const tokens = weekdayTokens(text);
  const meaning = tokens.filter(token => !FILLERS.has(token));
  if (meaning.length > 0 && meaning.every(token => NONE_WORDS.has(token))) return { days: [], none: true };

  // A bare letter is a day only in a list made of letters alone.
  const bareLetters = meaning.length > 1
    && meaning.every(token => dayOfLetter(token) !== undefined || Object.hasOwn(DAY_LETTERS, token));

  const included = new Set();
  const excluded = new Set();
  const unknown = [];
  let into = included;
  let whole = false;
  let previous = null;
  let ranging = false;
  let exceptOpen = false;

  for (let at = 0; at < tokens.length; at += 1) {
    const token = tokens[at];
    const next = tokens[at + 1];
    if (token === 'daily' || (EVERY.has(token) && WHOLE_WEEK.has(next))) {
      whole = true;
      if (token !== 'daily') at += 1;
      continue;
    }
    if (EVERY.has(token) && next !== undefined && dayOfName(next) !== undefined) continue;
    if (EXCEPT.has(token)) {
      into = excluded;
      exceptOpen = true;
      previous = null;
      continue;
    }
    if (exceptOpen && (token === 'מ' || token === 'from')) continue;
    if (UNTIL.has(token) && previous !== null) {
      ranging = true;
      continue;
    }
    const letter = dayOfLetter(token) ?? (bareLetters ? DAY_LETTERS[token] : undefined);
    const day = letter ?? dayOfName(token);
    if (day === undefined) {
      if (!FILLERS.has(token)) unknown.push(token);
      continue;
    }
    for (const found of ranging ? daysBetween(previous, day) : [day]) into.add(found);
    previous = day;
    ranging = false;
    if (into === excluded) exceptOpen = false;
  }

  if (ranging) unknown.push('עד');
  // An "except" with no day after it says nothing.
  if (into === excluded && excluded.size === 0) unknown.push('חוץ');
  const base = included.size > 0 ? [...included] : (whole || excluded.size > 0 ? EVERY_DAY : []);
  const days = base.filter(day => !excluded.has(day)).sort((a, b) => a - b);
  if (unknown.length > 0 || days.length === 0) {
    return { error: 'unclear', unknown: unknown.length > 0 ? unknown : tokens };
  }
  return { days };
}

// Keys ----------------------------------------------------------------------

/** Where the dictionary holds the Hebrew of a family. `general` holds far more than one family, so there the keys come
 * from the business's terms only. */
const SECTION_OF = Object.freeze({
  unit: 'units',
  ingredientCategory: 'categories',
  allergen: 'allergens',
  sectionCategory: 'section_categories',
  prepCategory: 'preparation_categories',
});

const UNIT_ALIASES = Object.freeze({
  'קילו': 'kg', 'קילוגרם': 'kg', 'קג': 'kg', 'גרמים': 'gram', "גר'": 'gram', 'ליטרים': 'liter', 'יחידות': 'unit',
});

/** Quotes, geresh and gershayim are written many ways. */
const normalize = text => String(text ?? '')
  .replace(/[״“”]/g, '"')
  .replace(/[׳’‘`]/g, "'")
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

const overrideKey = key => key.trim().toLowerCase().replace(/\s+/g, '_');

/** The keys of one family with the Hebrew text each one shows. */
function familyEntries(family, { dictionary, overrides, terms }) {
  const own = key => overrides[key] ?? overrides[overrideKey(key)];
  if (family === 'wasteReason') {
    return WASTE_REASONS.map(key => ({
      key, text: own('waste_reason_' + key) ?? dictionary.general?.['waste_reason_' + key] ?? key, hasTerm: false,
    }));
  }
  const section = dictionary[SECTION_OF[family]] ?? {};
  const termKeys = new Set(terms.filter(term => term.kind === family).map(term => term.key));
  return [...new Set([...Object.keys(section), ...termKeys])].map(key => ({
    key, text: own(key) ?? section[key] ?? dictionary.general?.[key] ?? key, hasTerm: termKeys.has(key),
  }));
}

/** At most five Hebrew texts of the family, those that share letters with the word first. */
function suggestionsOf(entries, wanted) {
  const texts = [...new Set(entries.map(entry => entry.text))];
  const near = text => wanted.includes(normalize(text)) || normalize(text).includes(wanted);
  return [...texts.filter(near), ...texts.filter(text => !near(text))].slice(0, ANSWER_MAX);
}

/** @returns `{ key }`, `{ error: 'ambiguous', candidates }`, `{ error: 'unknown', suggestions }` or `bad_args`. */
function matchKey(family, text, { dictionary = DICTIONARY, overrides = {}, terms = [] } = {}) {
  const wanted = normalize(text);
  if (!OPERATOR_KEY_FAMILIES.includes(family) || !wanted) return { error: 'bad_args' };
  const entries = familyEntries(family, { dictionary, overrides, terms });
  const byKey = entries.find(entry => entry.key.toLowerCase() === wanted);
  if (byKey) return { key: byKey.key };
  let found = entries.filter(entry => normalize(entry.text) === wanted);
  if (found.length === 0 && family === 'unit' && Object.hasOwn(UNIT_ALIASES, wanted)) {
    found = entries.filter(entry => entry.key === UNIT_ALIASES[wanted]);
  }
  const owned = found.filter(entry => entry.hasTerm);
  if (owned.length === 1) return { key: owned[0].key };
  if (found.length === 1) return { key: found[0].key };
  if (found.length > 1) {
    return { error: 'ambiguous', candidates: found.slice(0, ANSWER_MAX).map(({ key, text: shown }) => ({ key, text: shown })) };
  }
  return { error: 'unknown', suggestions: suggestionsOf(entries, wanted) };
}

/** The tool error of an API answer that is not a 200 with what was asked for. */
function refusal({ status, body }) {
  if (status === 403) return { error: body?.error === 'MODULE_OFF' ? 'module_off' : 'forbidden' };
  if (status === 404) return { error: 'not_found' };
  return { error: 'unavailable' };
}

/** The business's own words over the shared ones; a read that fails leaves that layer out. */
async function readOverrides(api) {
  const [shared, own] = await Promise.all([
    api.get('/data/DICTIONARY_OVERRIDES/global'), api.get('/data/DICTIONARY_OVERRIDES'),
  ]);
  return {
    ...(shared.status === 200 && shared.body?.items),
    ...(own.status === 200 && Array.isArray(own.body) && own.body[0]?.items),
  };
}

/** `resolve_key`: the key of a Hebrew word of one family, as the business has it. */
async function resolveKey(args, { api, user }) {
  const parsed = resolveKeyArgsSchema.safeParse(args ?? {});
  if (!parsed.success) return { error: 'bad_args' };
  const { family, text } = parsed.data;
  let terms = [];
  if (family !== 'wasteReason') {
    const answer = await api.get('/data/taxonomyTerms');
    if (answer.status !== 200 || !Array.isArray(answer.body)) return refusal(answer);
    terms = answer.body;
  }
  const result = matchKey(family, text, { overrides: await readOverrides(api), terms });
  // Only an owner may add a term to a list (action J1).
  return result.error === 'unknown' ? { ...result, canAdd: user?.businessRole === 'owner' } : result;
}

// Items ---------------------------------------------------------------------

const FINAL_LETTERS = Object.freeze({ 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' });
/** A word this long may lose a leading `ה` or differ in one letter. */
const NEAR_WORD_MIN = 4;

/** The spelling of one word: final letters made equal, and a doubled yod or vav written once. */
const spelled = word => word.replace(/[ךםןףץ]/g, letter => FINAL_LETTERS[letter]).replace(/יי/g, 'י').replace(/וו/g, 'ו');

const withoutArticle = word => (word.length >= NEAR_WORD_MIN && word.startsWith('ה') ? word.slice(1) : word);

const PLURAL = /(ות|ים)$/;

/** The stems a Hebrew word may have: without `ה`, `ות`, `ים` or `יות`. */
function stems(word) {
  const found = [word];
  if (word.endsWith('ה')) found.push(word.slice(0, -1));
  if (PLURAL.test(word)) found.push(word.slice(0, -2), word.slice(0, -2) + 'ה');
  if (word.endsWith('יות')) found.push(word.slice(0, -3), word.slice(0, -3) + 'ית', word.slice(0, -3) + 'ות');
  return new Set(found.filter(stem => stem.length >= 2).map(spelled));
}

/** Singular and plural of the same word: one of the two is a plural and they share a stem. */
function sameWord(a, b) {
  if (spelled(a) === spelled(b)) return true;
  if (!PLURAL.test(a) && !PLURAL.test(b)) return false;
  const other = stems(b);
  return [...stems(a)].some(stem => other.has(stem));
}

/** One letter added, left out or changed, in words of at least four letters. */
function oneLetterApart(a, b) {
  const [short, long] = [spelled(a), spelled(b)].sort((x, y) => x.length - y.length);
  if (short.length < NEAR_WORD_MIN || long.length - short.length > 1 || short === long) return false;
  let at = 0;
  while (at < short.length && short[at] === long[at]) at += 1;
  return short.slice(at + (short.length === long.length ? 1 : 0)) === long.slice(at + 1);
}

const wordsOf = value => normalize(value).split(' ').map(withoutArticle);

/** The same number of words, each pair accepted by `same`. */
const everyWord = (a, b, same) => a.length === b.length && a.every((word, at) => same(word, b[at]));

/** The near levels, closest first. */
const NEAR_LEVELS = Object.freeze([
  (a, b) => everyWord(a, b, (x, y) => spelled(x) === spelled(y)),
  (a, b) => everyWord(a, b, sameWord),
  // One word differs by one letter; every other word is the same.
  (a, b) => everyWord(a, b, (x, y) => sameWord(x, y) || oneLetterApart(x, y))
    && a.filter((word, at) => !sameWord(word, b[at])).length === 1,
]);

/** The items of the first level that matches `name` nearly; an empty list when none does. */
function nearNames(list, name, nameOf) {
  const wanted = wordsOf(name);
  for (const level of NEAR_LEVELS) {
    const found = list.filter(doc => level(wanted, wordsOf(nameOf(doc))));
    if (found.length > 0) return found;
  }
  return [];
}

/**
 * Equal, else equal without a leading `ה`, else singular and plural, else one letter apart. The first level with a match
 * decides, and no level ever picks between two.
 */
function matchItem(list, name, nameField) {
  const wanted = normalize(name);
  const nameOf = doc => String(doc[nameField] ?? '');
  const brief = doc => ({ id: doc._id, name: nameOf(doc) });
  let match = 'exact';
  let found = list.filter(doc => normalize(nameOf(doc)) === wanted);
  if (found.length === 0) {
    match = 'near';
    found = nearNames(list, name, nameOf);
  }
  if (found.length === 1) return { ...brief(found[0]), match };
  if (found.length > 1) return { error: 'ambiguous', candidates: found.slice(0, ANSWER_MAX).map(brief) };
  const part = wordsOf(name).join(' ');
  const near = list.filter(doc => wordsOf(nameOf(doc)).join(' ').includes(part)).slice(0, ANSWER_MAX).map(nameOf);
  return { error: 'not_found', near };
}

/** `resolve_item`: the id of the item with this name, or nearly this name. */
async function resolveItem(args, { api }) {
  const parsed = resolveItemArgsSchema.safeParse(args ?? {});
  if (!parsed.success) return { error: 'bad_args' };
  const { type, name } = parsed.data;
  const nameField = entityInfo(type)?.nameField;
  if (!nameField) return { error: 'bad_args' };
  const answer = await api.get('/data/' + type);
  if (answer.status !== 200 || !Array.isArray(answer.body)) return refusal(answer);
  return matchItem(answer.body, name, nameField);
}

module.exports = { resolveWeekdays, matchKey, matchItem, nearNames, resolveKey, resolveItem };
