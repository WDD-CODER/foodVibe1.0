'use strict';
/**
 * count-legacy-password-hashes.js — Plan 788. Read-only: counts users whose stored password is still the old unsalted
 * SHA-256 (a non-empty string with no colon). Prints one line, `LEGACY_PASSWORD_HASHES: <count>` — never a name, id or hash.
 *   node server/scripts/count-legacy-password-hashes.js --target=local|atlas [--confirm-host=<host>] [--db=<name>]
 * Runbook: docs/security-go-live.md.
 */

const { parseTarget } = require('../utils/db-target');

const PREFIX = 'LEGACY_PASSWORD_HASHES:';

function parseArgs(argv) {
  const args = { target: parseTarget(argv, { required: true }) };
  for (const arg of argv.slice(2)) {
    const m = /^--(target|confirm-host|db)=(.*)$/.exec(arg);
    if (!m) throw new Error(`Unknown argument: ${arg}`);
    if (m[1] !== 'target') args[m[1]] = m[2];
  }
  if (args.db !== undefined && (args.target !== 'local' || !/^[A-Za-z0-9_-]+$/.test(args.db))) {
    throw new Error('--db=<name> works with --target=local only (letters, digits, _ and -)');
  }
  return args;
}

/** Counts users with a non-empty string passwordHash that has no colon. Writes nothing. */
function countLegacy(db) {
  return db.collection('users').countDocuments({ passwordHash: { $type: 'string', $nin: [''], $not: /:/ } });
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv);
  } catch (err) {
    console.error(`${PREFIX} ${err.message}`);
    process.exit(1);
  }
  const { connect } = require('../migrations/tools/_connect');
  const { client, db } = await connect({ target: args.target, 'confirm-host': args['confirm-host'], db: args.db });
  let code = 1;
  try {
    console.log(`${PREFIX} ${await countLegacy(db)}`);
    code = 0;
  } finally {
    await client.close();
  }
  process.exit(code);
}

module.exports = { parseArgs, countLegacy };

if (require.main === module) {
  main().catch((err) => { console.error(`${PREFIX} failed: ${err.message}`); process.exit(1); });
}
