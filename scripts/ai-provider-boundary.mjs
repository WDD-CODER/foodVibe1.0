#!/usr/bin/env node
/**
 * Plan 1019 (INV-6, ADR 0039): only `server/services/ai/` knows an AI provider's own words. Fails when a file under
 * `server/routes/`, `server/utils/` or `server/services/` outside it holds one of them.
 * Usage: node scripts/ai-provider-boundary.mjs [--root=<repo folder>]
 * Exit 0 when clean, 1 with the list of places otherwise.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const WORDS = [
  'generateContent', 'system_instruction', 'systemInstruction', 'inlineData', 'usageMetadata', 'GEMINI_API_KEY',
]
const FOLDERS = ['server/routes', 'server/utils', 'server/services']
const ALLOWED = 'server/services/ai/'

const given = process.argv.find(arg => arg.startsWith('--root='))?.slice('--root='.length)
const root = resolve(given ?? join(dirname(fileURLToPath(import.meta.url)), '..'))

const files = FOLDERS
  .flatMap(folder => readdirSync(join(root, folder), { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile())
  .map(entry => relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
  .filter(file => !file.startsWith(ALLOWED))

const found = files.flatMap(file => readFileSync(join(root, file), 'utf8').split('\n')
  .flatMap((line, at) => WORDS.filter(word => line.includes(word)).map(word => `${file}:${at + 1}: ${word}`)))

if (found.length > 0) {
  console.error(`Provider words outside ${ALLOWED} (use the neutral shape of server/services/ai/neutral.js):`)
  for (const place of found) console.error(`  ${place}`)
  process.exitCode = 1
} else {
  console.log(`ai-provider-boundary: ok (${files.length} files)`)
}
