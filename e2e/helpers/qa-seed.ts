import { spawnSync } from 'child_process'
import { resolve } from 'path'

/** Plan 823: Playwright globalSetup. Seeds the QA user's business on the local slot, only when E2E_SEED_QA=1. */
export default async function globalSetup(): Promise<void> {
  if (process.env['E2E_SEED_QA'] !== '1') return
  const run = spawnSync(process.execPath, [resolve(__dirname, '../../server/scripts/seed-qa-business.js'), '--target=local', '--write'], {
    encoding: 'utf8'
  })
  // The seed never prints credentials; show only its own summary lines.
  if (run.stdout) console.log(run.stdout.trim())
  if (run.status !== 0) throw new Error(`QA seed failed (exit ${run.status}): ${(run.stderr || '').trim().slice(0, 300)}`)
}
