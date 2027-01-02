'use strict';
/** Plan 1056: the one comparison of dates of the assistant's lookups: a day text or a time becomes an Israel day. */
const { jerusalemDate } = require('../middleware/usage');

const DAY_TEXT = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` of a day text, a date-time text or a time in ms, or `null` when there is no date. */
function dayOf(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? jerusalemDate(value) : null;
  if (typeof value !== 'string' || value === '') return null;
  if (DAY_TEXT.test(value)) return value;
  // A time with its zone is a moment; one without is already local, so its day is the text's.
  const moment = /(Z|[+-]\d{2}:?\d{2})$/.test(value) ? Date.parse(value) : NaN;
  if (Number.isFinite(moment)) return jerusalemDate(moment);
  const day = value.slice(0, 10);
  return DAY_TEXT.test(day) ? day : null;
}

/** The value at a dotted path, or `undefined`. */
const valueAt = (doc, path) => path.split('.').reduce((node, key) => node?.[key], doc);

module.exports = { dayOf, valueAt };
