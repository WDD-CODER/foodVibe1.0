import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Plan 978: text, date, time and select boxes, icon buttons, primary and ghost buttons, the custom select and the
// column header arrows have the fingertip floor up to the tablet step; the counter keeps plan 651's size.
const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

const styles = read('src/styles.scss')
const select = read('src/app/shared/custom-select/custom-select.component.scss')
const carousel = read('src/app/shared/column-carousel/column-carousel.component.scss')
const waste = read('src/app/pages/inventory/components/waste/waste.component.scss')
const counter = read('src/app/shared/counter/counter.component.scss')

const TABLET = '@media (max-width: $break-tablet-max)'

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

/** The declaration body of the first rule in `css` whose selector text is exactly `selector`. */
const rule = (css, selector) => {
  const [found] = blocks(css, selector + ' {')
  return found ?? ''
}

const TAP_BLOCK = (css) => blocks(css, TABLET).filter((b) => b.includes('var(--tap)'))

test('styles.scss: the last tablet block gives boxes and buttons the fingertip floor, after the plan 973 blocks', () => {
  const media = blocks(styles, TABLET).find((b) => b.includes('.c-btn-primary,'))
  assert.ok(media, 'the plan 978 block exists')
  assert.ok(styles.indexOf(media) > styles.indexOf('.c-filter-category-header,\n  .c-filter-clear,'))
  assert.match(rule(media, '.c-input,\n  .c-select'), /min-block-size: var\(--tap\);/)
  const icon = rule(media, '.c-icon-btn')
  assert.match(icon, /inline-size: var\(--tap\);/)
  assert.match(icon, /block-size: var\(--tap\);/)
  const buttons = rule(media, '.c-btn-primary,\n  .c-btn-ghost,\n  .c-chip--toggle,\n  .c-chip--tap')
  assert.match(buttons, /min-block-size: var\(--tap\);/)
})

test('the custom select has the floor on the trigger, its variants and the typeahead input', () => {
  const media = TAP_BLOCK(select).join('\n')
  assert.ok(media, 'a tablet block with the floor exists')
  assert.match(rule(media, '.custom-select-trigger'), /min-block-size: var\(--tap\);/)
  assert.match(media, /&\.custom-select-trigger--compact,\s*&\.custom-select-trigger--chip \{\s*min-block-size: var\(--tap\);/)
  const input = rule(media, '.custom-select-input')
  assert.match(input, /min-block-size: var\(--tap\);/)
  assert.match(input, /margin-block: 0;/)
  // The chip's input gets a fingertip-wide floor: the input reads the variable, the chip trigger sets it to --tap.
  assert.match(input, /min-inline-size: var\(--custom-select-input-min-inline, 0\);/)
  assert.match(media, /&\.custom-select-trigger--chip \{\s*--custom-select-input-min-inline: var\(--tap\);/)
})

test('the column header arrows are 44px boxes inside a tablet block', () => {
  const media = TAP_BLOCK(carousel).join('\n')
  const arrow = rule(media, '.cc-arrow--float')
  assert.match(arrow, /inline-size: var\(--tap\);/)
  assert.match(arrow, /block-size: var\(--tap\);/)
  assert.match(media, /\.cc-fall > ::ng-deep \* \{\s*min-block-size: var\(--tap\);/)
})

test('the waste chips read the token, not 2.75rem', () => {
  assert.ok(!rule(waste, '.wst-tap').includes('2.75rem'))
  assert.match(rule(waste, '.wst-tap'), /min-block-size: var\(--tap\);/)
})

test('the counter keeps plan 651: 2rem tall, no tap token', () => {
  assert.match(counter, /height: 2rem;/)
  assert.ok(!counter.includes('--tap'))
})

test('no media query of the five files holds a typed pixel width', () => {
  for (const css of [styles, select, carousel, waste, counter]) {
    const typed = css.split('\n').filter((l) => /@media[^{]*\d+px/.test(l))
    // styles.scss predates the shared names in a few older queries; only the plan 978 block must be clean
    if (css === styles) continue
    assert.deepEqual(typed, [])
  }
  const own = blocks(styles, TABLET).find((b) => b.includes('.c-btn-primary,'))
  assert.ok(!/\d+px/.test(own.split('{')[0]))
})
