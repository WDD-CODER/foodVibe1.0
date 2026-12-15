import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Plan 895: the row hover reaches every cell, also inside the display:contents carousel hosts.
const css = readFileSync(new URL('../../src/styles.scss', import.meta.url), 'utf8')

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const ruleOf = (selectorStart) => {
  const re = new RegExp('^' + escape(selectorStart) + '[^{]*\\{([^}]*)\\}', 'm')
  const m = css.match(re)
  assert.ok(m, 'rule starting ' + selectorStart + ' not found')
  return { selector: m[0].slice(0, m[0].indexOf('{')).trim(), body: m[1] }
}

test('the row hover rule is a descendant rule, not a child combinator', () => {
  const { selector, body } = ruleOf('.c-list-row:is(:hover, :focus-within):not(.is-selected)')
  assert.ok(!selector.includes('> .c-list-body-cell'))
  assert.match(selector, /\.c-list-body-cell$/)
  assert.match(body, /--bg-glass-hover/)
})

test('the hover rule matches a cell inside the carousel hosts', () => {
  const { selector } = ruleOf('.c-list-row:is(:hover, :focus-within):not(.is-selected)')
  // no child combinator: a cell inside .column-carousel--cell or .column-carousel--measured is reached
  assert.ok(!selector.includes('>'))
  assert.ok(selector.includes('.c-list-row'))
})

test('a changed row has its own hover rule, not the normal hover colour', () => {
  const { body } = ruleOf('.c-list-row--changed:is(:hover, :focus-within)')
  assert.match(body, /background:/)
  assert.ok(!body.includes('--bg-glass-hover'))
})
