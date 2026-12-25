import type { OperatorPlan, OperatorProposal } from '@schemas/ai-operator.schema'
import { buildStepViews, cardTitleOf, lastDoneIndex, toResultLines } from './operator-card-format.util'
import dictionary from '../../../../public/assets/data/dictionary.json'

const WORDS: Record<string, string> = Object.assign({}, ...Object.values(dictionary))
const translate = (key: string): string => WORDS[key.toLowerCase()] ?? key

const step = (over: Partial<OperatorProposal> = {}): OperatorProposal => ({
  id: 'proposal-1',
  action: 'C1',
  kind: 'create',
  type: 'suppliers',
  label: 'ירקות הגליל',
  fields: { nameHebrew: 'ירקות הגליל' },
  ...over
})
const plan = (...steps: OperatorProposal[]): OperatorPlan => ({ planId: 'plan-0001', steps })
const rows = (over: Partial<OperatorProposal>) => buildStepViews(plan(step(over)), translate)[0].rows
const row = (over: Partial<OperatorProposal>) => rows(over)[0]

describe('operator card format (plan 1014)', () => {
  it('names the weekdays', () => {
    expect(row({ fields: { deliveryDays: [0, 3] } })).toEqual(
      jasmine.objectContaining({ kind: 'chips', after: ['ראשון', 'רביעי'] })
    )
    expect(row({ fields: { deliveryDays: [] } })).toEqual(
      jasmine.objectContaining({ kind: 'text', after: WORDS['op_none'] })
    )
  })

  it('writes numbers with their unit', () => {
    const after = (fields: OperatorProposal['fields']) => row({ fields }).after
    expect(after({ leadTimeDays: 2 })).toBe('2 ימים')
    expect(after({ leadTimeDays: 1 })).toBe('יום אחד')
    expect(after({ minOrderMov: 300 })).toBe('300 ₪')
    expect(after({ guestCount: 40 })).toBe('40 אורחים')
    expect(after({ minStockLevel: 7 })).toBe('7')
    const amount = rows({ fields: { quantity: 2, unit: 'kg' } })
    expect(amount.map((r) => [r.key, r.after])).toEqual([['quantity', '2 ק"ג']])
  })

  it('shows lists as chips and keys in words', () => {
    const after = (fields: OperatorProposal['fields']) => row({ fields }).after
    expect(after({ tags: ['vip', 'חבר'] })).toEqual(['vip', 'חבר'])
    expect(after({ categories: ['vegetables'] })).toEqual(['ירקות'])
    expect(after({ clientType: 'business' })).toBe('עסקי')
    expect(after({ reason: 'spoiled' })).toBe('התקלקל')
    expect(after({ baseUnit: 'kg' })).toBe('ק"ג')
    expect(after({ baseUnit: 'no_such_key' })).toBe('no_such_key')
  })

  it('shows before and after', () => {
    const [days, phone] = rows({
      kind: 'update',
      targetId: 's1',
      fields: { deliveryDays: [0, 3], phone: '052' },
      before: { deliveryDays: [0] }
    })
    expect(days.before).toEqual(['ראשון'])
    expect(days.after).toEqual(['ראשון', 'רביעי'])
    expect(phone.before).toBeNull()
  })

  it('shows a linked item by its name', () => {
    expect(row({ fields: { clientId: 'c1' }, names: { clientId: 'דנה כהן' } }).after).toBe('דנה כהן')
    expect(row({ fields: { clientId: 'c1' } }).after).toBe(WORDS['op_unknown_item'])
  })

  it('titles each kind of step', () => {
    const view = (over: Partial<OperatorProposal>) => buildStepViews(plan(step(over)), translate)[0]
    expect(view({}).title).toBe('הוספת ספק')
    expect(view({ kind: 'update', targetId: 's1' }).title).toBe('עדכון ספק')
    const trash = view({ kind: 'trash', targetId: 's1', fields: {} })
    expect(trash.title).toBe('העברת ספק לאשפה')
    expect(trash.note).toBe('אפשר לשחזר מהאשפה במשך 30 יום.')
    const restore = view({ kind: 'restore', targetId: 's1', fields: {} })
    expect(restore.title).toBe('שחזור ספק מהאשפה')
    expect(restore.note).toBe(WORDS['op_restore_note'])
    const special = view({ kind: 'special', actionLabel: 'רישום פחת', fields: {} })
    expect(special.title).toBe('רישום פחת')
    expect([view({}).note, view({ kind: 'update' }).note, special.note]).toEqual([null, null, null])
    expect(cardTitleOf(plan(step({ kind: 'special', actionLabel: 'רישום פחת' })), translate)).toBe('לבצע: רישום פחת?')
    expect(cardTitleOf(plan(step({ kind: 'trash' })), translate)).toBe('להעביר ספק לאשפה?')
    expect(cardTitleOf(plan(step({ kind: 'restore' })), translate)).toBe('לשחזר ספק מהאשפה?')
  })

  it('numbers the steps only in a plan', () => {
    expect(buildStepViews(plan(step()), translate).map((v) => v.number)).toEqual([null])
    const three = plan(step(), step({ id: 'proposal-2' }), step({ id: 'proposal-3' }))
    expect(buildStepViews(three, translate).map((v) => v.number)).toEqual([1, 2, 3])
    expect(cardTitleOf(three, translate)).toBe('לבצע 3 שלבים?')
  })

  it('turns the confirm answer into lines', () => {
    const four = plan(
      step(),
      step({ id: 'proposal-2', kind: 'update', type: 'clients', label: 'דנה כהן' }),
      step({ id: 'proposal-3', label: 'דגי הצפון' }),
      step({ id: 'proposal-4', label: 'מאפיית השדה' })
    )
    const lines = toResultLines(
      four,
      {
        error: 'already_exists',
        failedStep: 2,
        done: [
          { id: 'proposal-1', kind: 'create', label: 'ירקות הגליל' },
          { id: 'proposal-2', kind: 'update', label: 'דנה כהן' }
        ]
      },
      translate
    )
    expect(lines.map((l) => l.state)).toEqual(['ok', 'ok', 'failed', 'skipped'])
    expect(lines.map((l) => l.text)).toEqual([
      'נוסף: ירקות הגליל',
      'עודכן: דנה כהן',
      `דגי הצפון — ${WORDS['op_err_already_exists']}`,
      'מאפיית השדה — לא בוצע'
    ])
    expect(lastDoneIndex(lines)).toBe(1)

    const single = toResultLines(plan(step()), { action: 'create', label: 'ירקות הגליל' }, translate)
    expect(single.map((l) => [l.state, l.text])).toEqual([['ok', 'נוסף: ירקות הגליל']])
    expect(lastDoneIndex([])).toBeNull()
  })
})
