#!/usr/bin/env node
/**
 * `pnpm run test:server`. On an orchestrator plan branch (feat/* cut from an origin/orch/* run branch) it runs only the
 * server test files the plan's diff needs: the test files it changed, plus the test files that name a changed server or
 * shared file (lib/local-ci.mjs focusedTests). Everywhere else — CI, main, a run branch's final gate, a slot, or
 * FULL_SERVER_TESTS=1 — it runs the whole server suite (`pnpm run test:server:all`), as before.
 * A change to a shared test helper or the app's wiring (server/app.js, server/db.js, server/test/helpers/**,
 * vitest config, package files) runs the whole suite too, and so does a focused list too long for the Windows command
 * line. The whole suite still runs at the program merge (CI).
 *
 *   node scripts/test-server.mjs            → TEST_SERVER: focused 7 of 219 files (base origin/orch/pilot-w3) …
 */
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { focusedTests } from './lib/local-ci.mjs'

const root = process.cwd()
const git = (...a) => {
  const r = spawnSync('git', a, { cwd: root, encoding: 'utf8' })
  return r.status === 0 ? r.stdout.trim() : ''
}
const run = (cmd, args, cwd = root) => spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' }).status ?? 1
const full = (why) => {
  console.log(`TEST_SERVER: whole suite — ${why}`)
  process.exit(run('pnpm', ['run', 'test:server:all']))
}

const BROAD = /^(server\/(app|db|index)\.js|server\/test\/(helpers|setup|fixtures)\/|server\/vitest\.config|server\/package\.json|server\/pnpm-lock|package\.json|pnpm-lock)/

/** The origin/orch/* run branch this plan branch was cut from: the one closest to HEAD, or ''. */
export function runBase() {
  const refs = git('for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin/orch').split('\n').filter(Boolean)
  let best = '', bestCount = Infinity
  for (const ref of refs) {
    const mb = git('merge-base', 'HEAD', ref)
    if (!mb) continue
    const n = Number(git('rev-list', '--count', `${mb}..HEAD`))
    if (Number.isFinite(n) && n < bestCount) { best = ref; bestCount = n }
  }
  return best
}

function testFiles(dir) {
  const out = []
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p) } else if (e.name.endsWith('.test.js')) out.push(relative(root, p).replaceAll('\\', '/'))
    }
  }
  walk(dir)
  return out.sort()
}

if (process.env.CI) full('CI')
if (process.env.FULL_SERVER_TESTS === '1') full('FULL_SERVER_TESTS=1')
const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
if (!branch.startsWith('feat/')) full(`branch ${branch || '(none)'} is not a plan branch`)
const base = runBase()
if (!base) full('no origin/orch/* run branch found')
const mb = git('merge-base', 'HEAD', base)
const changed = git('diff', '--name-only', `${mb}...HEAD`).split('\n').filter(Boolean)
const broad = changed.filter((f) => BROAD.test(f))
if (broad.length) full(`the diff changes shared wiring: ${broad.slice(0, 3).join(', ')}`)
// Append-only registries (a new collection or schema name is one more line): naming them would pull in every test.
const REGISTRY = /^(server\/constants\/collections\.js|shared\/schemas\/entities\/index\.ts)$/
const relevant = changed.filter((f) => /^(server|shared)\//.test(f) && !REGISTRY.test(f))
const files = testFiles(join(root, 'server', 'test'))
const picked = focusedTests({ changed: relevant, files, read: (f) => readFileSync(join(root, f), 'utf8') })
console.log(`TEST_SERVER: focused ${picked.length} of ${files.length} files (base ${base}; ${relevant.length} server/shared file(s) changed)`)
if (!picked.length) { console.log('TEST_SERVER: no server test file matches the diff — nothing to run'); process.exit(0) }
for (const f of picked) console.log(`  ${f}`)
// Plan 948: cmd.exe stops at 8191 characters and the pnpm and vitest shims add their own paths, so a long list runs
// the whole suite instead (no file list at all).
const tooLong = picked.join(' ').length > 4000
if (process.env.TEST_SERVER_DRY === '1') {
  if (tooLong) console.log('TEST_SERVER: the list is too long for one command line — a real run takes the whole suite')
  process.exit(0)
}
if (tooLong) full(`the focused list (${picked.length} files) is too long for one command line`)
let status = run('pnpm', ['run', 'build:schemas'])
if (status === 0) status = run('pnpm', ['exec', 'vitest', 'run', ...picked.map((f) => f.replace(/^server\//, ''))], join(root, 'server'))
process.exit(status)
