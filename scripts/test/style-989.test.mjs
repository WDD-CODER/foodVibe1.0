import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Plan 989: stat tiles hold their content closely, the welcome brand shows once, and the menu import uses its width.
const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

const styles = read('src/styles.scss')
const welcome = read('src/app/pages/welcome/welcome.page.scss')
const menuImport = read('src/app/pages/recipe-book/components/menu-import/menu-import.component.scss')

/** The text of every block that opens with `start`, braces matched. */
const blocks = (css, start) => {
  const found = []
  for (let at = css.indexOf(start); at >= 0; at = css.indexOf(start, at + 1)) {
    let depth = 0
    for (let i = css.indexOf('{', at); i < css.length; i++) {
      if (css[i] === '{') depth++
      if (css[i] === '}' && --depth === 0) {
        found.push(css.slice(at, i + 1))
        break
      }
    }
  }
  return found
}

test('the stat tile parts have no browser margins and the tile keeps its rows at the top', () => {
  for (const name of ['__label', '__value', '__note']) {
    assert.ok(blocks(styles, `\n.c-stat-tile${name} {`).some((b) => b.includes('margin: 0;')), name)
  }
  assert.ok(blocks(styles, '\n.c-stat-tile {').some((b) => b.includes('align-content: start;')))
})

test('the welcome hero brand is hidden from the tablet width up', () => {
  assert.match(blocks(welcome, '.welcome__brand {')[0], /@media \(min-width: \$break-tablet-min\) \{\s*display: none;/)
})

test('the menu import has two columns from the desktop width', () => {
  const media = blocks(menuImport, '@media (min-width: $break-desktop-min)')
  assert.ok(media.some((b) => /grid-template-columns: minmax\(0, 24rem\) minmax\(0, 1fr\);/.test(b)))
})

test('the menu import upload button is as wide as its text', () => {
  assert.match(blocks(menuImport, '.menu-import__pick {')[0], /justify-self: start;/)
  const name = blocks(menuImport, '.menu-import__pick span {')[0]
  assert.match(name, /white-space: normal;/)
  assert.match(name, /overflow-wrap: anywhere;/)
})
