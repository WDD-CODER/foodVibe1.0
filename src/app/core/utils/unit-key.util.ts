/** Plan 930: a unit's key derived from its name, so a chef with a Hebrew keyboard is never asked for an English word. */

const HEBREW_TO_LATIN: Record<string, string> = {
  א: 'a',
  ב: 'b',
  ג: 'g',
  ד: 'd',
  ה: 'h',
  ו: 'v',
  ז: 'z',
  ח: 'kh',
  ט: 't',
  י: 'y',
  כ: 'k',
  ך: 'k',
  ל: 'l',
  מ: 'm',
  ם: 'm',
  נ: 'n',
  ן: 'n',
  ס: 's',
  ע: 'a',
  פ: 'p',
  ף: 'p',
  צ: 'ts',
  ץ: 'ts',
  ק: 'k',
  ר: 'r',
  ש: 'sh',
  ת: 't'
}

/**
 * A key matching `^[a-z][a-z0-9_]*$` for a unit name: Hebrew letters to Latin ones, Latin names kept (lower case,
 * spaces to `_`). The same name always gives the same key; when the key is in `takenKeys` the suffix `_2`, `_3`…
 * is added. Null for an empty name.
 */
export function deriveUnitKey(name: string, takenKeys: Iterable<string> = []): string | null {
  const taken = new Set(takenKeys)
  let key = ''
  for (const ch of (name ?? '').trim().toLowerCase()) {
    if (HEBREW_TO_LATIN[ch]) key += HEBREW_TO_LATIN[ch]
    else if (/[a-z0-9]/.test(ch)) key += ch
    else if (/[\s_\-]/.test(ch)) key += '_'
  }
  key = key.replace(/_+/g, '_').replace(/^_+|_+$/g, '')
  if (!key) return null
  if (!/^[a-z]/.test(key)) key = `u_${key}`
  if (!taken.has(key)) return key
  let n = 2
  while (taken.has(`${key}_${n}`)) n++
  return `${key}_${n}`
}
