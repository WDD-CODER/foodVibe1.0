/**
 * Plan 1010: answers of the stand-in kept in files, one per request key. A file holds the key, the answer, the Claude
 * model and the time, never the prompt.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const CACHE_MODES = Object.freeze(['record', 'replay', 'off'])

const isEntry = entry => Array.isArray(entry?.answer?.calls) && typeof entry.answer.text === 'string'

export function createReplayCache({ dir, mode = 'record', warn = console.warn }) {
  if (!CACHE_MODES.includes(mode)) throw new Error(`unknown cache mode "${mode}" (use ${CACHE_MODES.join(', ')})`)
  const reported = new Set()
  const fileOf = key => join(dir, `${key}.json`)

  return {
    mode,
    /** The stored entry, or null. A file that cannot be read counts as a miss and is reported once. */
    get(key) {
      if (mode === 'off') return null
      let entry
      try {
        entry = JSON.parse(readFileSync(fileOf(key), 'utf8'))
      } catch (err) {
        if (err.code === 'ENOENT') return null
      }
      if (isEntry(entry)) return entry
      if (!reported.has(key)) {
        reported.add(key)
        warn(`[standin] unreadable cache file ${key}.json, asking again`)
      }
      return null
    },
    /** Written to a temporary name, then renamed. */
    put(key, entry) {
      if (mode !== 'record') return
      mkdirSync(dir, { recursive: true })
      const temporary = `${fileOf(key)}.${process.pid}.tmp`
      writeFileSync(temporary, `${JSON.stringify(entry, null, 2)}\n`)
      renameSync(temporary, fileOf(key))
    }
  }
}
