/** Plan 1010: answers of the stand-in kept as files, one per request key, so a repeat costs nothing. */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const CACHE_MODES = Object.freeze(['record', 'replay', 'off'])

/**
 * `record` reads and writes, `replay` only reads, `off` does neither. The folder is made on the first write; a file
 * that cannot be read or understood counts as a miss and is reported once.
 */
export function createReplayCache({ dir, mode = 'record', warn = console.warn }) {
  if (!CACHE_MODES.includes(mode)) throw new Error(`cache mode must be one of ${CACHE_MODES.join(', ')}: got ${mode}`)
  const reported = new Set()
  const fileOf = key => join(dir, `${key}.json`)

  function report(key) {
    if (reported.has(key)) return
    reported.add(key)
    warn(`operator stand-in: the cache file ${key}.json cannot be read; counted as a miss`)
  }

  function get(key) {
    if (mode === 'off') return null
    try {
      const entry = JSON.parse(readFileSync(fileOf(key), 'utf8'))
      if (entry?.answer && typeof entry.answer === 'object') return entry
      report(key)
    } catch (err) {
      if (err?.code !== 'ENOENT') report(key)
    }
    return null
  }

  function put(key, entry) {
    if (mode !== 'record') return
    mkdirSync(dir, { recursive: true })
    const temporary = `${fileOf(key)}.${process.pid}.tmp`
    writeFileSync(temporary, `${JSON.stringify(entry, null, 2)}\n`, 'utf8')
    renameSync(temporary, fileOf(key))
  }

  return { mode, get, put }
}
