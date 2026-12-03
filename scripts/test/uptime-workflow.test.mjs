import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = new URL('../../.github/workflows/uptime.yml', import.meta.url);
const text = readFileSync(file, 'utf8');
const lines = text.split(/\r?\n/);

test('exactly one schedule line, 11 * * * *', () => {
  const crons = lines.filter((l) => /^\s*-\s*cron:/.test(l));
  assert.equal(crons.length, 1);
  assert.match(crons[0], /cron:\s*'11 \* \* \* \*'/);
});

test('no github.event.schedule condition', () => {
  assert.ok(!text.includes('github.event.schedule'));
});

test('jobs health, errors and backup-age exist', () => {
  for (const job of ['health', 'errors', 'backup-age']) {
    assert.ok(lines.some((l) => l === `  ${job}:`), `missing job ${job}`);
  }
});

test('backup-age reads only the backup token and repo variable, threshold 26', () => {
  const start = lines.findIndex((l) => l === '  backup-age:');
  assert.ok(start >= 0);
  const block = lines.slice(start).join('\n');
  assert.ok(block.includes('secrets.BACKUP_REPO_TOKEN'));
  assert.ok(block.includes('vars.BACKUP_REPO'));
  assert.deepEqual([...new Set(block.match(/secrets\.[A-Z_]+/g))], ['secrets.BACKUP_REPO_TOKEN']);
  assert.match(block, /-gt 26\b/);
});

test('every uses: value starts with actions/', () => {
  const uses = lines.map((l) => l.match(/^\s*(?:-\s+)?uses:\s*(\S+)/)).filter(Boolean).map((m) => m[1]);
  for (const u of uses) assert.ok(u.startsWith('actions/'), `third-party action: ${u}`);
});
