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

test('health allows a cold start in Israel quiet hours (23:00-08:00)', () => {
  assert.ok(text.includes('TZ=Asia/Jerusalem date +%H'));
  assert.match(text, /"\$hour" -ge 23 \] \|\| \[ "\$hour" -lt 8 \]/);
  assert.match(text, /slow=90/);
});

test('errors runs after health, even when health fails', () => {
  const start = lines.findIndex((l) => l === '  errors:');
  const head = lines.slice(start, start + 6).join('\n');
  assert.match(head, /needs: health/);
  assert.match(head, /if: always\(\)/);
});

test('backup-age starts a missed db-backup with actions: write', () => {
  assert.match(text, /^ {2}actions: write$/m);
  assert.ok(text.includes('gh workflow run db-backup.yml'));
  assert.match(text, /if: failure\(\) && steps\.check\.outputs\.stale == 'true'/);
});
