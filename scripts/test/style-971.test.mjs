import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const scss = readFileSync('src/app/core/components/user-msg/user-msg.component.scss', 'utf8').replace(/\r\n/g, '\n')
const phoneAt = scss.indexOf('@media (max-width: $break-phone-max)')
const base = scss.slice(0, phoneAt)
const phone = scss.slice(phoneAt).match(/\.user-msg\s*\{([^{}]*)\}/)?.[1] ?? ''
const values = (css, property) =>
  [...css.matchAll(new RegExp(`^\\s*${property}\\s*:\\s*([^;]+);`, 'gm'))].map((m) => m[1].trim())

test('the notice starts under the top bar, below the safe area', () => {
  assert.ok(phoneAt > 0, 'the phone block follows the base rules')
  assert.match(scss, /@use '\.\.\/\.\.\/styles\/breakpoints' as \*;/)
  assert.deepEqual(values(base, 'inset-block-start'), ['calc(env(safe-area-inset-top, 0px) + var(--topnav-h) + var(--space-3))'])
  assert.deepEqual(values(base, 'inset-inline-end'), ['var(--space-4)'])
})

test('on a phone the notice sits above the tab bar and spans the width', () => {
  assert.deepEqual(values(phone, 'inset-block-end'), ['calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px) + var(--space-3))'])
  assert.deepEqual(values(phone, 'inset-inline'), ['var(--space-4)'])
  assert.deepEqual(values(phone, 'inline-size'), ['auto'])
  assert.deepEqual(values(phone, 'max-inline-size'), ['none'])
  // `auto` only releases the base rule's top anchor: without it the box would stretch from the top bar to the tab bar.
  assert.deepEqual(values(phone, 'inset-block-start'), ['auto'])
})

test('the stylesheet uses logical properties only', () => {
  assert.doesNotMatch(scss.replace(/\/\/.*$/gm, ''), /(^|[;{\s])(top|left|right|bottom)\s*:/m)
})
