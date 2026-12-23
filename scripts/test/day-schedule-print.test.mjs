import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Plan 999: the global print rule hides every page; the day schedule must show through it, or it prints blank.
const styles = readFileSync(new URL('../../src/styles.scss', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const css = styles.replace(/\/\*[\s\S]*?\*\//g, '')

/** Every `@media print` block, braces matched, with where it starts. */
const printBlocks = () => {
  const found = []
  for (let at = css.indexOf('@media print'); at >= 0; at = css.indexOf('@media print', at + 1)) {
    let depth = 0
    for (let i = css.indexOf('{', at); i < css.length; i++) {
      if (css[i] === '{') depth++
      if (css[i] === '}' && --depth === 0) {
        found.push({ at, text: css.slice(at, i + 1) })
        break
      }
    }
  }
  return found
}

test('the day schedule page shows through the print rule that hides everything', () => {
  const hideAll = css.search(/@media print \{\s*body \* \{\s*visibility: hidden;/)
  assert.ok(hideAll >= 0, 'the global hide rule')

  const block = printBlocks().find((b) =>
    /app-day-schedule-page,\s*app-day-schedule-page \* \{\s*visibility: visible;/.test(b.text)
  )
  assert.ok(block, 'a print block that makes the page and its content visible')
  assert.ok(block.at > hideAll, 'it comes after the global hide rule')
  assert.match(block.text, /\n {2}app-day-schedule-page \{[^}]*position: static;/)
})
