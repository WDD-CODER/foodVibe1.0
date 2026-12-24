/**
 * Plan 996 — switches on the modules that are off by default for the QA user's own business, so Style QA measures the
 * module pages as themselves instead of the dashboard the module guard sends them to.
 *
 *   node scripts/qa/styleqa-seed-modules.mjs --target=local [--write] [--db=<name>]
 *
 * Local only: `--target=atlas` and `--confirm-host` are refused. Dry run by default; `--write` sets the business's
 * `modules` and nothing else. The QA user is `QA_USER`; no credential is printed.
 */
import { createRequire } from 'module'
import { join, resolve } from 'path'
import { pathToFileURL } from 'url'
import { qaCredential, repoRoot } from './lib/qa-login.mjs'

/** MODULE_KEYS of shared/schemas/modules-pure.ts, in its order. scripts/test/styleqa-modules.test.mjs keeps them equal. */
export const MODULE_ORDER = ['events', 'event_logistics', 'frontdesk', 'ai_create', 'consultant_diag', 'dish_analysis', 'monthly_plan', 'menu_design', 'tables']
/** MODULE_KEYS minus DEFAULT_MODULES (same file, same test). */
export const STYLEQA_MODULES = ['menu_design', 'tables', 'dish_analysis', 'monthly_plan', 'consultant_diag']
const DEFAULT_MODULES = ['events', 'event_logistics', 'frontdesk', 'ai_create']

/** The modules a business has, as `modulesOf` reads a stored list. */
function modulesOf(stored) {
  if (!Array.isArray(stored)) return DEFAULT_MODULES
  return MODULE_ORDER.filter((key) => stored.includes(key))
    .filter((key) => key !== 'event_logistics' || stored.includes('events'))
    .filter((key) => key !== 'tables' || stored.includes('frontdesk'))
}

/** `stored` plus `wanted`, in MODULE_ORDER, or null when that adds nothing. */
export function modulesWith(stored, wanted) {
  const have = modulesOf(stored)
  const next = modulesOf([...have, ...wanted])
  return next.every((key) => have.includes(key)) ? null : next
}

export function parseArgs(argv) {
  const args = { write: false }
  for (const arg of argv.slice(2)) {
    if (arg === '--write') { args.write = true; continue }
    if (arg.startsWith('--confirm-host')) throw new Error('Style QA seed is local only')
    const m = /^--(target|db)=(.*)$/.exec(arg)
    if (!m) throw new Error(`Unknown argument: ${arg}`)
    args[m[1]] = m[2]
  }
  if (args.target === 'atlas') throw new Error('Style QA seed is local only')
  if (args.target !== 'local') throw new Error("--target must be 'local'")
  if (args.db !== undefined && !/^[A-Za-z0-9_-]+$/.test(args.db)) throw new Error('--db=<name>: letters, digits, _ and - only')
  return args
}

export async function applyModules(db, { userName, write = false } = {}) {
  if (!userName) throw new Error('QA_USER is not set')
  const user = await db.collection('users').findOne({ $or: [{ name: userName }, { email: userName }], removedAt: null })
  if (!user) throw new Error('QA user not found in this database (sign in once on this slot first)')
  const businesses = db.collection('businesses')
  const business = user.businessId ? await businesses.findOne({ _id: user.businessId }) : null
  if (!business) throw new Error('QA user has no business yet')
  const modules = modulesWith(business.modules, STYLEQA_MODULES)
  if (!modules) {
    console.log('already on')
    return
  }
  const have = modulesOf(business.modules)
  const added = STYLEQA_MODULES.filter((key) => modules.includes(key) && !have.includes(key)).join(', ')
  if (!write) {
    console.log(`would set modules: ${added} (dry run, nothing written; add --write)`)
    return
  }
  await businesses.updateOne({ _id: user.businessId }, { $set: { modules } })
  console.log(`set modules: ${added}`)
}

async function main() {
  const args = parseArgs(process.argv)
  const serverRequire = createRequire(join(repoRoot, 'server', 'package.json'))
  const { loadServerEnv, mongoUri } = serverRequire('./utils/db-target')
  loadServerEnv('local')
  const { MongoClient } = serverRequire('mongoose').mongo
  const client = new MongoClient(mongoUri('local'), { serverSelectionTimeoutMS: 30000 })
  await client.connect()
  try {
    const db = client.db(args.db)
    console.log(`[styleqa-seed-modules] database=${db.databaseName}`)
    await applyModules(db, { userName: qaCredential('QA_USER'), write: args.write })
  } finally {
    await client.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('[styleqa-seed-modules] failed:', String(err.message).replace(/mongodb(\+srv)?:\/\/\S+/g, 'mongodb://…'))
    process.exit(1)
  })
}
