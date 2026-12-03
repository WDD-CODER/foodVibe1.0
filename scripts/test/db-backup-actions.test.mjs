import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = new URL('../../.github/workflows/db-backup.yml', import.meta.url);
const lines = readFileSync(file, 'utf8').split(/\r?\n/);

test('every uses: value starts with actions/', () => {
  const uses = lines
    .map((l) => l.match(/^\s*(?:-\s+)?uses:\s*(\S+)/))
    .filter(Boolean)
    .map((m) => m[1]);
  assert.ok(uses.length > 0);
  for (const u of uses) assert.ok(u.startsWith('actions/'), `third-party action: ${u}`);
});

test('the schedule is 23 1 * * *', () => {
  const crons = lines.filter((l) => /^\s*-\s*cron:/.test(l));
  assert.equal(crons.length, 1);
  assert.match(crons[0], /cron:\s*'23 1 \* \* \*'/);
});

const stepStarts = () => lines.map((l, i) => (/^      - /.test(l) ? i : -1)).filter((i) => i >= 0);
const todayLine = () => lines.findIndex((l) => /^\s*id:\s*today\s*$/.test(l));

test('a today step runs before the dump', () => {
  const dump = lines.findIndex((l) => /name:\s*Dump and encrypt/.test(l));
  assert.ok(todayLine() >= 0, 'no today step');
  assert.ok(todayLine() < dump, 'today step must come before the dump');
  assert.ok(lines.some((l) => l.includes('already backed up today (daily-$day)')));
});

test("every step after it is skipped when today's backup exists", () => {
  const starts = stepStarts();
  const after = starts.filter((s) => s > todayLine());
  assert.ok(after.length >= 6);
  for (const s of after) {
    const end = starts.find((x) => x > s) ?? lines.length;
    const block = lines.slice(s, end).join('\n');
    if (/name:\s*Simulated failure/.test(block)) continue;
    assert.ok(block.includes("steps.today.outputs.skip != 'true'"), `step not skipped: ${lines[s]}`);
  }
});

test('corepack enable runs after actions/setup-node', () => {
  const setup = lines.findIndex((l) => /uses:\s*actions\/setup-node/.test(l));
  assert.ok(setup >= 0, 'no setup-node step');
  const corepack = lines.findIndex((l, i) => i > setup && /run:\s*corepack enable\s*$/.test(l));
  assert.ok(corepack > setup, 'no corepack enable step after setup-node');
});
