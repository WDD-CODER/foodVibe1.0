// Readiness run (plan 912): demo passwords are never written into a kept script (the repository is public).
// readinessPassword(user) reads, in this order:
//   1. the environment variable READINESS_PW_<USER> (user name upper-cased, every other character turned into "_"),
//   2. the local file logins.local.md of the readiness folder (READINESS_LOGINS overrides its path): the table row whose
//      "User name" cell equals the user; the "Password" cell is used.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

// The run's output folder (outside the repository): READINESS_DIR, else <home>/Documents/foodvibe-readiness.
export const READINESS_DIR = process.env.READINESS_DIR || join(homedir(), 'Documents', 'foodvibe-readiness')
export const LOGINS_FILE = process.env.READINESS_LOGINS || join(READINESS_DIR, 'logins.local.md')

export function readinessPassword(user: string): string {
  const envName = `READINESS_PW_${user.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`
  const fromEnv = process.env[envName]
  if (fromEnv) return fromEnv
  if (existsSync(LOGINS_FILE)) {
    // the file says "newest row wins": a CHANGE row appended later replaces the first password of the same user
    let found = ''
    for (const line of readFileSync(LOGINS_FILE, 'utf8').split(/\r?\n/)) {
      if (!line.trim().startsWith('|')) continue
      const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
      if (cells[1] === user && cells[3]) found = cells[3]
    }
    if (found) return found
  }
  throw new Error(`no password for ${user}: set ${envName} or add the user to ${LOGINS_FILE}`)
}
