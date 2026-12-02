'use strict';
/**
 * backup-retention.js — which old backup releases to delete (plan 793). Pure.
 * Keeps the newest `daily` tags `daily-YYYY-MM-DD` and the newest `weekly` tags `weekly-YYYY-MM-DD`;
 * a tag of any other shape is never returned.
 * CLI: tag names on stdin (one per line) → the tags to delete (14 daily, 8 weekly), one per line.
 */
function selectReleasesToDelete(tags, { daily = 14, weekly = 8 } = {}) {
  const pick = (prefix, keep) => {
    const re = new RegExp(`^${prefix}-\\d{4}-\\d{2}-\\d{2}$`);
    const matching = [...new Set((tags || []).filter(t => typeof t === 'string' && re.test(t)))];
    matching.sort().reverse();
    return matching.slice(keep);
  };
  return [...pick('daily', daily), ...pick('weekly', weekly)];
}

module.exports = { selectReleasesToDelete };

if (require.main === module) {
  const input = require('node:fs').readFileSync(0, 'utf8');
  const tags = input.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  for (const tag of selectReleasesToDelete(tags, { daily: 14, weekly: 8 })) console.log(tag);
}
