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

test('corepack enable runs after actions/setup-node', () => {
  const setup = lines.findIndex((l) => /uses:\s*actions\/setup-node/.test(l));
  assert.ok(setup >= 0, 'no setup-node step');
  const corepack = lines.findIndex((l, i) => i > setup && /run:\s*corepack enable\s*$/.test(l));
  assert.ok(corepack > setup, 'no corepack enable step after setup-node');
});
