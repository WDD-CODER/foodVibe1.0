import type { OperatorPlan, OperatorProposal } from '@schemas/ai-operator.schema'
import {
  buildStepViews,
  editedPlan,
  editProblem,
  operatorCardTitle,
  operatorResultSummary,
  toResultLines,
  undoIndexOf,
  type OperatorRowView,
  recentActionText,
  recentOpenLabel,
  recentWhen
} from './operator-card-format.util'

const WORDS: Record<string, string> = {
  op_none: 'ללא',
  op_field_price: 'מחיר',
  op_day_0: 'ראשון',
  op_day_3: 'רביעי',
  op_unit_day_one: 'יום אחד',
  op_unit_days: '{n} ימים',
  op_unit_money: '{n} ₪',
  op_unit_guests: '{n} אורחים',
  op_unknown_item: 'פריט לא ידוע',
  op_step_create: 'הוספת {type}',
  op_step_update: 'עדכון {type}',
  op_step_trash: 'העברת {type} לאשפה',
  op_step_restore: 'שחזור {type} מהאשפה',
  op_trash_note: 'אפשר לשחזר מהאשפה במשך 30 יום.',
  op_restore_note: 'הפריט יחזור לרשימה שלו.',
  op_type_suppliers: 'ספק',
  op_type_clients: 'לקוח',
  op_plan_title: 'לבצע {count} שלבים?',
  op_card_title_create: 'להוסיף {type}?',
  op_card_title_action: 'לבצע: {action}?',
  op_saved_create: 'נוסף: {name}',
  op_saved_update: 'עודכן: {name}',
  op_step_failed: '{name} — {reason}',
  op_step_skipped: '{name} — לא בוצע',
  op_err_already_exists: 'כבר יש פריט כזה',
  op_err_invalid: 'אי אפשר לשמור את זה כך',
  op_err_conflict: 'המצב השתנה מאז.',
  op_saved_sent: 'נשלח: {name}',
  op_send_note: 'לא ניתן לבטל שליחה.',
  op_msg_channel_request: 'מה הלקוח יראה בדף הבקשה שלו',
  op_result_all: 'הכול בוצע ({count}).',
  op_result_stopped: 'נעצרתי בשלב {n} מתוך {total}.',
  client_type_business: 'עסקי',
  waste_reason_spoiled: 'התקלקל',
  op_field_kind: 'סוג',
  op_field_quantity: 'כמות',
  op_field_reason: 'סיבה',
  op_field_stage: 'שלב',
  op_field_not_closed_reason: 'למה לא נסגר',
  op_waste_kind_product: 'מוצר',
  event_stage_quote_sent: 'הצעת מחיר נשלחה',
  event_stage_not_closed: 'לא נסגר',
  not_closed_reason_price: 'מחיר',
  op_saved_action: 'בוצע: {name}',
  op_field_name: 'שם',
  op_step_undo: 'ביטול: {name}',
  op_card_title_undo: 'לבטל את הפעולה האחרונה?',
  op_field_event_id: 'אירוע',
  vegetables: 'ירקות',
  kg: 'ק"ג'
}
const translate = (key: string): string => WORDS[key] ?? key

const step = (over: Partial<OperatorProposal> = {}): OperatorProposal => ({
  id: 'proposal-1',
  action: 'C1',
  kind: 'create',
  type: 'suppliers',
  label: 'ירקות הגליל',
  fields: { nameHebrew: 'ירקות הגליל' },
  ...over
})
const plan = (...steps: OperatorProposal[]): OperatorPlan => ({
  planId: 'plan-0001',
  steps: steps.map((one, index) => ({ ...one, id: `proposal-${index + 1}` }))
})
const rows = (fields: OperatorProposal['fields'], over: Partial<OperatorProposal> = {}): OperatorRowView[] =>
  buildStepViews(plan(step({ fields, ...over })), translate)[0].rows
const after = (fields: OperatorProposal['fields'], over: Partial<OperatorProposal> = {}) => rows(fields, over)[0].after
const text = (value: string) => ({ kind: 'text' as const, text: value })
const chips = (...value: string[]) => ({ kind: 'chips' as const, chips: value })

describe('operator card format (plan 1014)', () => {
  it('names the weekdays', () => {
    expect(after({ deliveryDays: [0, 3] })).toEqual(chips('ראשון', 'רביעי'))
    expect(after({ deliveryDays: [] })).toEqual(text('ללא'))
  })

  it('writes numbers with their unit', () => {
    expect(after({ leadTimeDays: 2 })).toEqual(text('2 ימים'))
    expect(after({ leadTimeDays: 1 })).toEqual(text('יום אחד'))
    expect(after({ minOrderMov: 300 })).toEqual(text('300 ₪'))
    expect(after({ guestCount: 40 })).toEqual(text('40 אורחים'))
    const paired = rows({ quantity: 2, unit: 'kg' })
    expect(paired.map((row) => [row.path, row.after])).toEqual([['quantity', text('2 ק"ג')]])
    expect(after({ minStockLevel: 7 })).toEqual(text('7'))
  })

  it('shows lists as chips and keys in words', () => {
    expect(after({ tags: ['vip', 'חבר'] })).toEqual(chips('vip', 'חבר'))
    expect(after({ categories: ['vegetables'] })).toEqual(chips('ירקות'))
    expect(after({ clientType: 'business' })).toEqual(text('עסקי'))
    expect(after({ reason: 'spoiled' })).toEqual(text('התקלקל'))
    expect(after({ baseUnit: 'kg' })).toEqual(text('ק"ג'))
    expect(after({ baseUnit: 'my_box' })).toEqual(text('my_box'))
    expect(after({ clientType: 'unknown_type' })).toEqual(text('unknown_type'))
  })

  it('never shows raw data: a free text that spells a key stays, a row is its name', () => {
    expect(after({ nameHebrew: 'kg' })).toEqual(text('kg'))
    expect(after({ sections: [{ name: 'מנות ראשונות', rows: [] }, { x: 1 }] })).toEqual(
      chips('מנות ראשונות', 'פריט לא ידוע')
    )
    expect(after({ extra: { a: 1 } })).toEqual(text('פריט לא ידוע'))
  })

  it('a tax id is a value, not a linked item', () => {
    expect(after({ taxId: '512345678' })).toEqual(text('512345678'))
  })

  it('a row with no name of its own is told by its labelled fields', () => {
    const [view] = [after({ sources: [{ supplierId: 's1', price: 12 }] })]
    expect(view.kind).toBe('chips')
    const chip = (view as { chips: string[] }).chips[0]
    expect(chip).not.toBe('פריט לא ידוע')
    expect(chip).toContain('12')
    expect(chip).not.toContain('s1')
  })

  it('shows before and after', () => {
    const update = { kind: 'update', targetId: 's1' } as const
    const [days, phone] = rows({ deliveryDays: [0, 3], phone: '052' }, { ...update, before: { deliveryDays: [0] } })
    expect(days.before).toEqual(chips('ראשון'))
    expect(days.after).toEqual(chips('ראשון', 'רביעי'))
    expect(phone.before).toBeNull()
  })

  it('shows a linked item by its name', () => {
    expect(after({ clientId: 'c1' }, { names: { clientId: 'דנה כהן' } })).toEqual(text('דנה כהן'))
    expect(after({ clientId: 'c1' })).toEqual(text('פריט לא ידוע'))
    const [row] = rows(
      { clientId: 'c1' },
      {
        kind: 'update',
        targetId: 'e1',
        before: { clientId: 'c2' },
        names: { clientId: 'דנה', 'before.clientId': 'אבי' }
      }
    )
    expect([row.before, row.after]).toEqual([text('אבי'), text('דנה')])
  })

  it('titles each kind of step', () => {
    const views = buildStepViews(
      plan(
        step(),
        step({ kind: 'update', targetId: 's1' }),
        step({ kind: 'trash', targetId: 's1', fields: {} }),
        step({ kind: 'restore', targetId: 's1', fields: {} }),
        step({ kind: 'special', action: 'D1', type: 'wasteEntries', actionLabel: 'רישום פחת' })
      ),
      translate
    )
    expect(views.map((view) => [view.title, view.note])).toEqual([
      ['הוספת ספק', null],
      ['עדכון ספק', null],
      ['העברת ספק לאשפה', 'אפשר לשחזר מהאשפה במשך 30 יום.'],
      ['שחזור ספק מהאשפה', 'הפריט יחזור לרשימה שלו.'],
      ['רישום פחת', null]
    ])
  })

  it('titles the card', () => {
    expect(operatorCardTitle(plan(step()), translate)).toBe('להוסיף ספק?')
    expect(operatorCardTitle(plan(step(), step()), translate)).toBe('לבצע 2 שלבים?')
    const special = step({ kind: 'special', actionLabel: 'רישום פחת' })
    expect(operatorCardTitle(plan(special), translate)).toBe('לבצע: רישום פחת?')
  })

  it('numbers the steps only in a plan', () => {
    expect(buildStepViews(plan(step()), translate).map((view) => view.number)).toEqual([null])
    expect(buildStepViews(plan(step(), step(), step()), translate).map((view) => view.number)).toEqual([1, 2, 3])
  })

  it('turns the confirm answer into lines', () => {
    const four = plan(
      step(),
      step({ kind: 'update', type: 'clients', targetId: 'c1', label: 'דנה כהן' }),
      step({ label: 'הדגים של משה' }),
      step({ kind: 'update', type: 'clients', targetId: 'c2', label: 'אבי לוי' })
    )
    const done = four.steps.slice(0, 2).map(({ id, action, kind, type, label }) => ({ id, action, kind, type, label }))
    const lines = toResultLines(four, { error: 'already_exists', failedStep: 2, done }, translate)
    expect(lines.map((line) => [line.state, line.text])).toEqual([
      ['ok', 'נוסף: ירקות הגליל'],
      ['ok', 'עודכן: דנה כהן'],
      ['failed', 'הדגים של משה — כבר יש פריט כזה'],
      ['skipped', 'אבי לוי — לא בוצע']
    ])
    expect(undoIndexOf(lines)).toBe(1)
    expect(operatorResultSummary(lines, translate)).toBe('נעצרתי בשלב 3 מתוך 4.')

    const old = { ok: true, action: 'create', type: 'suppliers', id: 's1', label: 'ירקות הגליל' } as const
    const single = toResultLines(plan(step()), old, translate)
    expect(single.map((line) => [line.state, line.title, line.text])).toEqual([['ok', null, 'נוסף: ירקות הגליל']])
    expect(operatorResultSummary(single, translate)).toBe('נוסף: ירקות הגליל')
  })

  it("keeps the plan's step titles on the lines", () => {
    const two = plan(step(), step({ kind: 'update', type: 'clients', targetId: 'c1', label: 'דנה כהן' }))
    const lines = toResultLines(two, { error: 'conflict', failedStep: 0, done: [] }, translate)
    expect(lines.map((line) => line.title)).toEqual(['1. הוספת ספק', '2. עדכון לקוח'])
    expect(lines[0].text).toBe('ירקות הגליל — המצב השתנה מאז.')
    expect(undoIndexOf(lines)).toBeNull()
  })

  const send = (preview: NonNullable<OperatorProposal['preview']>) =>
    step({ kind: 'special', action: 'F7', type: 'conversations', targetId: 'c1', fields: { text: 'x' }, preview })
  const WHATSAPP = { channel: 'whatsapp', to: 'דנה כהן · +972501234567', text: 'נתראה מחר' } as const

  it('shows the message of a send', () => {
    const [view] = buildStepViews(plan(send(WHATSAPP)), translate)
    expect(view.message).toEqual(jasmine.objectContaining({ ...WHATSAPP, subject: null }))
    expect(view.note).toBe('לא ניתן לבטל שליחה.')
    expect(view.rows).toEqual([])
    const email = send({ channel: 'email', to: 'a@b.co', subject: 'הזמנה', text: 'שלום' })
    expect(buildStepViews(plan(email), translate)[0].message?.subject).toBe('הזמנה')
    expect(buildStepViews(plan(step()), translate)[0].message).toBeNull()
  })

  it('says the guest sees a request status', () => {
    const answer = send({ channel: 'request', to: 'דנה כהן', text: 'חסר מידע', note: 'לא נשלחת הודעה.' })
    const [view] = buildStepViews(plan(answer), translate)
    expect(view.message?.channelLabel).toBe('מה הלקוח יראה בדף הבקשה שלו')
    expect(view.note).toBe('לא נשלחת הודעה.')
  })

  it('offers no undo on a send', () => {
    const lines = toResultLines(plan(send(WHATSAPP)), { ok: true }, translate)
    expect(lines.map((line) => line.text)).toEqual(['נשלח: ירקות הגליל'])
    expect(undoIndexOf(lines)).toBeNull()
    const update = plan(step({ kind: 'update', targetId: 's1' }))
    expect(undoIndexOf(toResultLines(update, { ok: true }, translate))).toBe(0)
  })

  const WASTE = step({
    kind: 'special',
    action: 'D1',
    type: 'wasteEntries',
    targetId: 'p1',
    label: 'עגבניות',
    fields: { kind: 'product', quantity: 2, unit: 'kg', reason: 'spoiled' }
  })
  const STAGE = step({
    kind: 'special',
    action: 'E3',
    type: 'menuEvents',
    targetId: 'e1',
    label: 'חתונה - אבי',
    fields: { stage: 'not_closed', notClosedReason: 'price' },
    before: { stage: 'quote_sent' }
  })

  it('shows a waste entry in words', () => {
    const [view] = buildStepViews(plan(WASTE), translate)
    expect(view.rows.map((row) => [row.label, row.after])).toEqual([
      ['סוג', text('מוצר')],
      ['כמות', text('2 ק"ג')],
      ['סיבה', text('התקלקל')]
    ])
    expect(view.message).toBeNull()
  })

  it('shows the event of a waste entry and how its amount was reached (plan 1057)', () => {
    const sentence = '40% מתוך 30 ק"ג שהתקבלו = 12 ק"ג'
    const ordered = '40% מתוך 30 ק"ג שהוזמנו = 12 ק"ג'
    const shared = (shareNote: string, source: 'received' | 'ordered'): OperatorProposal => ({
      ...WASTE,
      fields: { ...WASTE.fields, quantity: 12, eventId: 'e1' },
      share: { percent: 40, base: 30, unit: 'kg', source },
      shareNote,
      names: { eventId: 'חתונה - אבי' }
    })
    const views = buildStepViews(plan(shared(sentence, 'received'), shared(ordered, 'ordered')), translate)
    expect(views.map((view) => view.note)).toEqual([sentence, ordered])
    expect(views[0].rows.map((row) => [row.label, row.after])).toEqual([
      ['סוג', text('מוצר')],
      ['כמות', text('12 ק"ג')],
      ['סיבה', text('התקלקל')],
      ['אירוע', text('חתונה - אבי')]
    ])
    const [plain] = buildStepViews(plan(WASTE), translate)
    expect([plain.note, plain.rows.length]).toEqual([null, 3])
  })

  it('shows the old and the new stage of an event', () => {
    const [view] = buildStepViews(plan(STAGE), translate)
    expect(view.rows.map((row) => [row.label, row.before, row.after])).toEqual([
      ['שלב', text('הצעת מחיר נשלחה'), text('לא נסגר')],
      ['למה לא נסגר', null, text('מחיר')]
    ])
  })

  it('never calls a waste entry or a stage move sent, and offers undo for the waste entry only', () => {
    for (const one of [WASTE, STAGE]) {
      const lines = toResultLines(plan(step(), one), { ok: true }, translate)
      expect(lines[1].text).toBe(`בוצע: ${one.label}`)
      expect(lines[1].isSend).toBeUndefined()
      expect(undoIndexOf(lines)).toBe(one === WASTE ? 1 : null)
    }
  })

  const VOID = step({
    kind: 'special',
    action: 'D1.void',
    type: 'wasteEntries',
    targetId: 'w1',
    label: 'עגבניות',
    fields: {},
    before: { kind: 'product', quantity: 2, unit: 'kg', reason: 'spoiled' }
  })

  it('shows the entry a correction cancels, and offers no undo on it (plan 1055)', () => {
    const [, view] = buildStepViews(plan(WASTE, VOID), translate)
    expect(view.rows.map((row) => [row.label, row.before, row.after])).toEqual([
      ['סוג', null, text('מוצר')],
      ['כמות', null, text('2 ק"ג')],
      ['סיבה', null, text('התקלקל')]
    ])
    expect(undoIndexOf(toResultLines(plan(WASTE, VOID), { ok: true }, translate))).toBeNull()
  })

  it('names the item of an undo card in its title (plan 1055)', () => {
    const undo = plan(step({ kind: 'special', action: 'L1', targetId: 's1', label: 'ירקות הגליל', fields: {} }))
    const [view] = buildStepViews(undo, translate)
    expect(view).toEqual(jasmine.objectContaining({ title: 'ביטול: ירקות הגליל', name: '', isUndo: true }))
    expect(operatorCardTitle(undo, translate)).toBe('לבטל את הפעולה האחרונה?')
  })
})

describe('recent actions in words (plan 1058)', () => {
  const words: Record<string, string> = {
    op_type_products: 'מוצר',
    op_done_update: 'עודכן {type}: {name}',
    op_done_special: '{action}: {name}',
    op_recent_open: 'ל{type}',
    op_today: 'היום',
    op_yesterday: 'אתמול'
  }
  const translate = (key: string): string => words[key] ?? key
  const item = {
    stepId: 'p',
    at: 0,
    kind: 'update',
    type: 'products',
    label: 'עגבניות',
    undone: false,
    canUndo: false
  } as const

  it('says what was done on which item', () => {
    expect(recentActionText(item, translate)).toBe('עודכן מוצר: עגבניות')
    expect(recentActionText({ ...item, kind: 'special', actionLabel: 'רישום פחת' }, translate)).toBe(
      'רישום פחת: עגבניות'
    )
    expect(recentActionText({ ...item, type: 'unknownThings' }, translate)).toBe('עגבניות')
    expect(recentOpenLabel(item, translate)).toBe('למוצר')
    expect(recentOpenLabel({ ...item, page: '/trash' }, translate)).toBe('op_recent_open_trash')
  })

  it('says when', () => {
    const now = new Date(2027, 0, 2, 12, 0).getTime()
    expect(recentWhen(new Date(2027, 0, 2, 10, 12).getTime(), now, translate)).toBe('היום, 10:12')
    expect(recentWhen(new Date(2027, 0, 1, 16, 5).getTime(), now, translate)).toBe('אתמול, 16:05')
    expect(recentWhen(new Date(2026, 11, 30, 9, 40).getTime(), now, translate)).toBe('30.12.2026, 09:40')
  })
})

describe('plan 1059: the fields of a card', () => {
  const words: Record<string, string> = { op_price_change: '{percent}%', waste_reason_spoiled: 'התקלקל', kg: 'ק"ג' }
  const translate = (key: string): string => words[key] ?? key
  const step: OperatorProposal = {
    id: 'proposal-w',
    action: 'D1',
    kind: 'special',
    type: 'wasteEntries',
    targetId: 'p1',
    label: 'חזה עוף',
    fields: { kind: 'product', quantity: 12, unit: 'kg', reason: 'spoiled' },
    share: { percent: 40, base: 30, unit: 'kg', source: 'received' },
    shareNote: '40% מתוך 30',
    editable: {
      quantity: { kind: 'number', min: Number.MIN_VALUE },
      unit: { kind: 'choice', options: ['kg', 'ק"ג', 'gram'] },
      reason: { kind: 'choice', options: ['spoiled'] }
    }
  }
  const plan: OperatorPlan = { planId: 'plan-0001', steps: [step] }

  it('puts the amount and its unit in one row, with one choice per word', () => {
    const [view] = buildStepViews(plan, translate)
    const amount = view.rows.find((row) => row.path === 'quantity')!
    expect(amount.controls.map((control) => [control.field, control.kind, control.value])).toEqual([
      ['quantity', 'number', '12'],
      ['unit', 'choice', 'kg']
    ])
    expect(amount.controls[1].options.map((option) => option.value)).toEqual(['kg', 'gram'])
    expect(view.rows.find((row) => row.path === 'kind')!.controls).toEqual([])
    expect(view.isShareNote).toBeTrue()
  })

  it('drops the percent once the amount is another, and keeps it while it is the same', () => {
    expect(editedPlan(plan, {}) === plan).toBeTrue()
    expect(editedPlan(plan, { 'proposal-w': { quantity: '12' } }).steps[0].shareNote).toBe('40% מתוך 30')
    const [changed] = editedPlan(plan, { 'proposal-w': { quantity: '10' } }).steps
    expect(changed.fields['quantity'] as unknown).toBe(10)
    expect(changed.share).toBeUndefined()
    expect(changed.shareNote).toBeUndefined()
  })

  it('says what is wrong with an empty or impossible value', () => {
    const of = (quantity: string) => editProblem(plan, { 'proposal-w': { quantity } })?.key ?? null
    expect(of('')).toBe('op_edit_empty')
    expect(of('0')).toBe('op_edit_invalid')
    expect(of('12a')).toBe('op_edit_invalid')
    expect(of('2,5')).toBeNull()
  })

  it('reads a comma between three digits as thousands, and any other single comma as a decimal point', () => {
    const saved = (quantity: string): unknown =>
      editedPlan(plan, { 'proposal-w': { quantity } }).steps[0].fields['quantity']
    expect(saved('1,000')).toBe(1000)
    expect(saved('12,500.5')).toBe(12500.5)
    expect(saved('2,5')).toBe(2.5)
    expect(saved('0,500')).toBe(0.5)
    expect(editProblem(plan, { 'proposal-w': { quantity: '1,00,0' } })?.key).toBe('op_edit_invalid')
  })

  it('counts how far a changed price is from the old one', () => {
    const update: OperatorPlan = {
      planId: 'plan-0002',
      steps: [
        {
          id: 'proposal-u',
          action: 'E4',
          kind: 'update',
          type: 'menuEvents',
          targetId: 'e1',
          label: 'חתונה',
          fields: { pricePerGuest: 112 },
          before: { pricePerGuest: 100 },
          editable: { pricePerGuest: { kind: 'number', min: 0, money: true } }
        }
      ]
    }
    const change = (typed: string) => {
      const edits = { 'proposal-u': { pricePerGuest: typed } }
      return buildStepViews(editedPlan(update, edits), translate, edits)[0].rows[0].change
    }
    expect(buildStepViews(update, translate)[0].rows[0].change).toBe('+12%')
    expect(change('90')).toBe('-10%')
    expect(change('100')).toBeNull()
  })
})
