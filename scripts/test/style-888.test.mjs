// Plan 888 — a field error takes no room. The table below is the record that every use was looked at.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const MARKER = '/* ==== Plan 888 — a field error takes no room ===='

/**
 * Every file under src/ that uses c-field-error, with the parent it sits in.
 * under  = last child of its parent: placed under the parent's bottom edge, takes no room.
 * flow   = more content follows it in a flex/grid parent: stays in the flow, as before.
 * static = more content follows it in a block parent: no insets, takes no room.
 */
const USES = {
  'app/core/components/must-change-password-gate/must-change-password-gate.component.html': 'under: modal body stack',
  'app/pages/bookings/components/new-booking-dialog/new-booking-dialog.component.html':
    'under: modal body; flow: no-table line above the map (.c-input-stack)',
  'app/pages/bookings/components/walk-in-dialog/walk-in-dialog.component.html': 'under: modal body (.c-input-stack)',
  'app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.html':
    'under: .rk-options',
  'app/pages/frontdesk/knowledge/knowledge.page.html': 'under: .knowledge-form',
  'app/pages/inbox/components/fix-answer-dialog/fix-answer-dialog.component.html': 'flow: .fx, above the actions',
  'app/pages/inbox/components/reply-box/reply-box.component.html': 'under: .rb',
  'app/pages/inbox/components/suggestion-bar/suggestion-bar.component.html': 'under: .sg',
  'app/pages/inventory/components/product-form/product-form.component.html':
    'under: .input-wrapper of the purchase row (row keeps a 1rem gap)',
  'app/pages/inventory/components/product-import/invoice-header-strip/invoice-header-strip.component.html':
    'under: .invoice-strip',
  'app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.html': 'flow: .c-stack',
  'app/pages/inventory/components/stock-variance/stock-variance.component.html': 'under: .stock-variance__pickers',
  'app/pages/join/join.page.html': 'under: .c-input-stack (terms); flow: .join-page__form',
  'app/pages/menu-intelligence/components/deposit-paid-dialog/deposit-paid-dialog.component.html':
    'under: .c-input-stack',
  'app/pages/menu-intelligence/components/event-payments-panel/event-payments-panel.component.html':
    'under: .payment-field',
  'app/pages/menu-intelligence/components/event-timeline-panel/event-timeline-panel.component.html':
    'flow: .timeline-body, above the type chips',
  'app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.html': 'flow: the .dish-data rail',
  'app/pages/menu-intelligence/menu-intelligence.page.html': 'static: .sheet-body (block)',
  'app/pages/menu-intelligence/menu-intelligence.page.scss': 'comment only',
  'app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.html':
    'under: last list row; flow: rows between (.c-list); static: add-row message (.mm-card)',
  'app/pages/metadata-manager/components/user-management/user-management.component.html': 'under: .mm-user-ai',
  'app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.html':
    'under: app-form-field',
  'app/pages/public-request/public-request.page.html':
    'under: .c-input-stack and .pb-kinds; flow: messages above a button or chips',
  'app/pages/recipe-builder/components/recipe-header/recipe-header.component.html':
    'under: .recipe-name-wrap, .primary-chip-wrapper; flow: yield amount when the unit message follows',
  'app/pages/requests/components/new-request-dialog/new-request-dialog.component.html':
    'under: modal body; flow: guest message above more rows (.nr-body)',
  'app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.html':
    'flow: .rm-row__form, above the actions',
  'app/pages/settings/components/baseline-tab/baseline-tab.component.html': 'under: app-form-field',
  'app/pages/settings/components/business-settings-tab/business-settings-tab.component.html':
    'under: .business-field (the help line is the else branch)',
  'app/pages/settings/components/team-add-modal/team-add-modal.component.html':
    'flow: .c-modal-fields, above the actions',
  'app/pages/settings/components/team-tab/team-tab.component.html': 'flow: .team-form, above the buttons',
  'app/shared/client-form/client-form.component.html': 'under: .c-input-stack (keeps a 1rem gap)',
  'app/shared/date-field/date-field.component.html': 'under: the field host (flex column)',
  'app/shared/form-field/form-field.component.html': 'under: app-form-field',
  'app/shared/hours-editor/hours-editor.component.html': 'under: .hours-row-edit (keeps a 1rem gap)',
  'app/shared/new-inquiry-dialog/new-inquiry-dialog.component.html': 'under: .inquiry-field',
  'app/shared/time-field/time-field.component.html': 'under: the field host (flex column)'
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

test('the original .c-field-error rule is unchanged', () => {
  assert.ok(
    css.includes(
      '.c-field-error {\n  display: block;\n  color: var(--color-danger);\n  font-size: 0.75rem;\n  padding-block-start: 0.25rem;\n}'
    )
  )
})

test('the appended plan 888 block takes the message out of the flow', () => {
  const at = css.indexOf(MARKER)
  assert.ok(at > css.indexOf('.c-field-error {'), 'the block comes after the original rule')
  const block = css.slice(at)
  assert.match(block, /\n\.c-field-error \{\n {2}position: absolute;\n {2}font-size: 0\.75rem;\n {2}padding-block-start: 0\.65rem;/)
  assert.match(block, /:where\(:has\(> \.c-field-error:last-child\)\) \{\n {2}position: relative;/)
  assert.match(block, /\n\.c-field-error:last-child \{\n {2}inset-block-start: 100%;/)
  assert.ok(!block.includes('/* ==== Plan 889'), 'nothing newer inside the block')
})

test('every use of c-field-error is in the table', () => {
  const used = walk('src')
    .filter((f) => /\.(html|ts|scss)$/.test(f) && !f.endsWith('.spec.ts') && f !== 'src/styles.scss')
    .filter((f) => readFileSync(f, 'utf8').includes('c-field-error'))
    .map((f) => f.slice('src/'.length))
    .sort()
  assert.deepEqual(used, Object.keys(USES).sort())
})
