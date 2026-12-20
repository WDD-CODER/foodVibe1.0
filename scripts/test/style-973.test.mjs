import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Plan 973: chip text is on the type scale; list header, filter panel, pagination, row menu and empty state have the
// fingertip floor.
const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

const styles = read('src/styles.scss')
const header = read('src/app/shared/page-header/page-header.component.scss')
const rowMenu = read('src/app/shared/row-actions-menu/row-actions-menu.component.scss')
const emptyState = read('src/app/shared/empty-state/empty-state.component.scss')

const CHIP_RULE = '.c-chip:not(.c-chip--tab, .c-chip--filter, .c-chip--removable) {'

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

test('--fs-chip is a root token holding the 11px floor', () => {
  assert.ok(blocks(styles, ':root {').some((b) => b.includes('--fs-chip: max(var(--fs-xs), 11px);')))
})

test('the chip rule reads the token, after the older literals, and leaves tab, filter and removable chips', () => {
  const [rule] = blocks(styles, CHIP_RULE)
  assert.match(rule, /font-size: var\(--fs-chip\);/)
  const at = styles.indexOf(CHIP_RULE)
  assert.ok(at > styles.lastIndexOf('font-size: max(0.71875rem, 11px)'))
  assert.ok(at > styles.lastIndexOf('font-size: 0.6875rem'))
  const kept = blocks(styles, '.c-chip--tab,\n.c-chip--filter,\n.c-chip--removable {')
  assert.ok(kept.some((b) => b.includes('font-size: var(--fs-sm);')))
})

test('the page header actions have a fingertip width', () => {
  assert.ok(blocks(header, '.ph-end ::ng-deep > * {').some((b) => b.includes('min-inline-size: var(--tap);')))
})

test('the row menu trigger and the empty state button have the fingertip size', () => {
  const media = blocks(rowMenu, '@media (max-width: $break-tablet-max)')
  assert.ok(media.some((b) => /\.ram-trigger \{[^}]*block-size: var\(--tap\);/.test(b)))
  assert.match(blocks(emptyState, '.cta-button {')[0], /min-block-size: var\(--tap\);/)
})

test('the filter header and the small pagination button have the floor up to the tablet step', () => {
  const media = blocks(styles, '@media (max-width: $break-tablet-max)')
  assert.ok(
    media.some(
      (b) =>
        b.includes('.c-filter-category-header,') &&
        b.includes('.c-pagination-controls .c-btn-ghost--sm {') &&
        b.includes('min-block-size: var(--tap);')
    )
  )
})
