// Plan 888 — a field error takes no room. The table below is the record that every use was looked at.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const MARKER = '/* ==== Plan 888 — a field error takes no room ===='

/**
 * Every file under src/ that uses c-field-error, with the parent each message sits in and how it is placed.
 * block    = a block parent: no insets, the message keeps its place and takes no room (the Human's CSS).
 * under    = last child of a parent that is not listed below: placed under the parent's bottom edge.
 * field    = inside app-form-field or the yield chip row: under the whole field, a second message one line lower.
 * collapse = a one-column flex or grid parent (listed in the block): in the flow at zero height, its one gap cancelled.
 * strip    = a horizontal scroll strip: one more cell at the strip's end, after every field.
 * kept     = keeps its room on purpose: it replaces a line of the same height, or it is a status shown on open.
 * "gap" names the room under the box where the line shows; "reserve" marks a parent that got a permanent 1rem.
 */
const USES = {
  'app/core/components/must-change-password-gate/must-change-password-gate.component.html':
    'collapse: .c-modal-body.c-stack, last; the line shows in the body padding (1.25rem)',
  'app/pages/bookings/components/new-booking-dialog/new-booking-dialog.component.html':
    'kept: .nb-line in .c-input-stack replaces the other offer lines; collapse: save message in .c-modal-body.c-input-stack, last',
  'app/pages/bookings/components/walk-in-dialog/walk-in-dialog.component.html':
    'collapse: .c-modal-body.c-input-stack (taken, failed), into the body padding',
  'app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.html':
    'under: the choices row of the question, last',
  'app/pages/frontdesk/knowledge/knowledge.page.html': 'collapse: .knowledge-form (gap 0.75rem), last, into the body padding',
  'app/pages/inbox/components/fix-answer-dialog/fix-answer-dialog.component.html':
    'collapse: .fx grid (gap 1rem), between the field and the actions',
  'app/pages/inbox/components/reply-box/reply-box.component.html': 'collapse: .rb (gap 0.5rem), last, into its padding',
  'app/pages/inbox/components/suggestion-bar/suggestion-bar.component.html': 'under: .sg two-column grid, last',
  'app/pages/inventory/components/product-form/product-form.component.html':
    'under: .input-wrapper of the purchase row (reserve: .scaling-row 1rem; phone rows gap 0.75rem)',
  'app/pages/inventory/components/product-import/invoice-header-strip/invoice-header-strip.component.html':
    'collapse: .invoice-strip (gap 0.75rem), last',
  'app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.html':
    'collapse: .c-stack (--stack-gap 1rem from .sa-dialog), after the add row and after an area name row',
  'app/pages/inventory/components/stock-variance/stock-variance.component.html':
    'under: .stock-variance__pickers two-column grid, last',
  'app/pages/join/join.page.html':
    'kept: the signed-in status line on open; collapse: terms message in .c-input-stack, form message in .join-page__form (gap 0.75rem)',
  'app/pages/menu-intelligence/components/deposit-paid-dialog/deposit-paid-dialog.component.html':
    'collapse: .c-input-stack, last, into the body padding',
  'app/pages/menu-intelligence/components/event-payments-panel/event-payments-panel.component.html':
    'collapse: .c-input-stack.payment-field, last',
  'app/pages/menu-intelligence/components/event-timeline-panel/event-timeline-panel.component.html':
    'collapse: .timeline-body, between a step row and the next (reserve: its gap is now 0.75rem)',
  'app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.html':
    'strip: the .dish-data scroll rail, the message moves to the strip end',
  'app/pages/menu-intelligence/menu-intelligence.page.html': 'block: .sheet-body, the guest hint above the rule',
  'app/pages/menu-intelligence/menu-intelligence.page.scss': 'comment only',
  'app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.html':
    'collapse: a .c-list row message across the row edge (cell padding 0.625rem); block: the add-row message in .mm-card',
  'app/pages/metadata-manager/components/user-management/user-management.component.html':
    'collapse: .mm-user-ai (gap 0.25rem), last',
  'app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.html':
    'field: app-form-field, under its hint (reserve: a field with a hint keeps 1rem under it in .fda-body)',
  'app/pages/public-request/public-request.page.html':
    'collapse: .pb-kinds (gap 0.75rem), .c-input-stack, .pb-fields and .pb-card (gap 1rem), before a button, chips or the next field',
  'app/pages/recipe-builder/components/recipe-header/recipe-header.component.html':
    'collapse: .recipe-name-wrap, last; field: the yield amount and unit messages under .primary-chip-wrapper',
  'app/pages/requests/components/new-request-dialog/new-request-dialog.component.html':
    'collapse: .nr-body (gap 0.75rem), the guest message between rows and the save message last',
  'app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.html':
    'collapse: .rm-row__form (gap 0.875rem), above the actions',
  'app/pages/settings/components/baseline-tab/baseline-tab.component.html': 'under: the baseline field label, last',
  'app/pages/settings/components/business-settings-tab/business-settings-tab.component.html':
    'under: the business field label, last (the help line is the else branch)',
  'app/pages/settings/components/team-add-modal/team-add-modal.component.html':
    'collapse: .c-modal-fields grid (gap 1rem), above the actions',
  'app/pages/settings/components/team-tab/team-tab.component.html':
    'collapse: .team-form (gap 0.75rem), above the buttons',
  'app/shared/client-form/client-form.component.html':
    'collapse: .c-input-stack, last (reserve: each stack keeps 1rem under it)',
  'app/shared/date-field/date-field.component.html': 'under: the field host (flex column), last',
  'app/shared/form-field/form-field.component.html': 'field: app-form-field, last',
  'app/shared/hours-editor/hours-editor.component.html': 'under: .hours-row-edit, last (reserve: the row keeps 1rem)',
  'app/shared/new-inquiry-dialog/new-inquiry-dialog.component.html': 'collapse: .inquiry-field (gap 0.5rem), last',
  'app/shared/time-field/time-field.component.html': 'under: the field host (flex column), last'
}

/** Every parent the collapse rule lists, with the gap the message cancels. */
const COLLAPSE_GAPS = {
  '.c-input-stack': '0.5rem',
  '.inquiry-field': '0.5rem',
  '.c-stack': 'var(--stack-gap, var(--space-2))',
  '.mm-user-ai': 'var(--space-1)',
  '.invoice-strip': 'var(--space-3)',
  '.join-page__form': 'var(--space-3)',
  '.knowledge-form': 'var(--space-3)',
  '.nr-body': 'var(--space-3)',
  '.pb-kinds': 'var(--space-3)',
  '.team-form': 'var(--space-3)',
  '.timeline-body': 'var(--space-3)',
  '.rm-row__form': '0.875rem',
  '.fx': '1rem',
  '.c-modal-fields': 'var(--space-4)',
  '.pb-card': 'var(--space-4)',
  '.pb-fields': 'var(--space-4)',
  '.rb': 'var(--space-2)',
  '.c-list': '0.125rem',
  '.recipe-name-wrap': null
}

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name).replace(/\\/g, '/')
    if (e.isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

const css = readFileSync('src/styles.scss', 'utf8').replace(/\r\n/g, '\n')
const block = css.slice(css.indexOf(MARKER))

/** The declarations of the first rule in the plan 888 block whose selector text matches. */
function ruleBody(selectorPattern) {
  const re = new RegExp(selectorPattern.source + '\\s*\\{([^}]*)\\}')
  const m = block.match(re)
  assert.ok(m, 'rule not found: ' + selectorPattern)
  return m[1]
}

test('the original .c-field-error rule is unchanged', () => {
  assert.ok(
    css.includes(
      '.c-field-error {\n  display: block;\n  color: var(--color-danger);\n  font-size: 0.75rem;\n  padding-block-start: 0.25rem;\n}'
    )
  )
})

test('styles.scss ends with the plan 888 block, after the original rule', () => {
  const at = css.indexOf(MARKER)
  assert.ok(at > css.indexOf('.c-field-error {\n  display: block;'), 'the block comes after the original rule')
  assert.equal(css.lastIndexOf('/* ===='), at, 'nothing newer is appended after it')
})

test('the block takes the message out of the flow with the Human CSS first', () => {
  const body = ruleBody(/\n\.c-field-error/)
  assert.match(body, /position: absolute;/)
  assert.match(body, /font-size: 0\.75rem;/)
  assert.match(body, /padding-block-start: 0\.65rem;/)
  assert.doesNotMatch(body, /inset/, 'no inset values: the message keeps its place')
})

test('a last child goes under its positioned parent', () => {
  assert.match(ruleBody(/:where\(:has\(> \.c-field-error:last-child\)\)/), /position: relative;/)
  assert.match(ruleBody(/\n\.c-field-error:last-child/), /inset-block-start: 100%;/)
})

test('a message in a flex or grid parent with content after it takes no room', () => {
  const at = block.indexOf('> .c-field-error.c-field-error {')
  assert.ok(at > 0, 'the collapse rule exists')
  const list = block.slice(block.lastIndexOf(':is(', at), at)
  const body = block.slice(at, block.indexOf('}', at))
  for (const sel of Object.keys(COLLAPSE_GAPS)) assert.ok(list.includes(sel + ',') || list.includes(sel + '\n'), sel)
  assert.match(body, /position: static;/)
  assert.match(body, /block-size: 0;/)
  assert.match(body, /overflow: visible;/)
  assert.match(body, /margin-block: calc\(-1 \* var\(--field-error-gap, 0px\)\) 0;/)
  for (const [sel, gap] of Object.entries(COLLAPSE_GAPS)) {
    if (gap == null) continue
    const decl = new RegExp(
      '[^}]*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^{]*\\{\\s*--field-error-gap: ' +
        gap.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ';'
    )
    assert.match(block, decl, sel + ' cancels ' + gap)
  }
})

test('the gaps the collapse rule cancels are the parents own gaps', () => {
  const read = (p) => readFileSync('src/' + p, 'utf8')
  const has = (p, text) => assert.ok(read(p).replace(/\r\n/g, '\n').includes(text), p + ': ' + text)
  has('styles.scss', '.c-input-stack {\n  display: flex;\n  flex-direction: column;\n  gap: 0.5rem;')
  has('styles.scss', '.c-stack {\n  display: flex;\n  flex-direction: column;\n  gap: var(--stack-gap, var(--space-2));')
  has('styles.scss', '.c-modal-fields {\n  display: grid;\n  gap: var(--space-4);')
  has('app/pages/inbox/components/fix-answer-dialog/fix-answer-dialog.component.scss', 'gap: 1rem;')
  has('app/pages/join/join.page.scss', 'gap: var(--space-3);')
  has('app/pages/requests/components/new-request-dialog/new-request-dialog.component.scss', 'gap: var(--space-3);')
  has('app/pages/public-request/public-request.page.scss', '.pb-kinds {\n  display: flex;\n  flex-direction: column;\n  gap: var(--space-3);')
  has('app/pages/public-request/public-request.page.scss', '.pb-card {\n  display: flex;\n  flex-direction: column;\n  gap: var(--space-4);')
  has('app/pages/public-request/public-request.page.scss', '.pb-fields {\n  display: flex;\n  flex-direction: column;\n  gap: var(--space-4);')
  has('app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.scss', 'gap: 0.875rem;')
  has('app/pages/settings/components/team-tab/team-tab.component.scss', 'gap: var(--space-3);')
  has('app/pages/frontdesk/knowledge/knowledge.page.scss', 'gap: var(--space-3);')
  has('app/pages/inbox/components/reply-box/reply-box.component.scss', 'gap: var(--space-2);')
  has('app/shared/new-inquiry-dialog/new-inquiry-dialog.component.scss', 'gap: 0.5rem;')
  has('app/pages/metadata-manager/components/user-management/user-management.component.scss', 'gap: var(--space-1);')
  has('app/pages/inventory/components/product-import/invoice-header-strip/invoice-header-strip.component.scss', 'gap: var(--space-3);')
})

test('app-form-field and the yield chip row put every message under the field', () => {
  assert.match(block, /:where\(app-form-field, \.primary-chip-wrapper\):has\(> \.c-field-error\) \{\n {2}position: relative;/)
  assert.match(ruleBody(/\n:is\(app-form-field, \.primary-chip-wrapper\) > \.c-field-error/), /inset-block-start: 100%;/)
  assert.match(ruleBody(/\.primary-chip-wrapper > \.c-field-error \+ \.c-field-error/), /calc\(100% \+ 0\.875rem\)/)
})

test('the scroll strip moves its message to the end; the kept lines keep their room', () => {
  assert.match(ruleBody(/\.dish-data \.c-field-error\.c-field-error/), /order: 1;/)
  assert.match(block, /\.c-input-stack > \.nb-line\.c-field-error\.c-field-error,\n\.join-page__form > \.c-field-error\.c-field-error\[role='status'\] \{\n {2}margin-block: 0;/)
})

test('the room under a field whose next element is closer than one line is reserved', () => {
  assert.match(block, /\.scaling-box > \.scaling-row,\napp-hours-editor \.hours-editor \.hours-row-edit,\napp-client-form \.c-input-stack,\n\.fda-body > app-form-field:has\(> \.form-field__hint\) \{\n {2}margin-block-end: 1rem;/)
  assert.match(ruleBody(/\n\.timeline-body/), /row-gap: var\(--space-3\);/)
})

test('every use of c-field-error is in the table', () => {
  const used = walk('src')
    .filter((f) => /\.(html|ts|scss)$/.test(f) && !f.endsWith('.spec.ts') && f !== 'src/styles.scss')
    .filter((f) => readFileSync(f, 'utf8').includes('c-field-error'))
    .map((f) => f.slice('src/'.length))
    .sort()
  assert.deepEqual(used, Object.keys(USES).sort())
  for (const [file, how] of Object.entries(USES)) {
    assert.match(how, /^(block|under|field|collapse|strip|kept|comment only)\b/, file)
  }
})
