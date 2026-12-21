import { ComponentFixture, TestBed } from '@angular/core/testing'
import type { MenuDish, MonthPlan } from '@schemas/entities'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import type { MenuDishCost } from '@services/menu-dish-cost.service'
import dictionary from '../../../../../../public/assets/data/dictionary.json'
import { buildFrozenDishes } from '../../month-close.util'
import { MonthCloseBarComponent } from './month-close-bar.component'

const monthOf = (extra: Partial<MonthPlan> = {}): MonthPlan =>
  ({
    _id: 'm1',
    schemaVersion: 2,
    businessId: 'b1',
    createdBy: 'u1',
    createdAt: 1,
    updatedAt: 1,
    month: '2026-10',
    status: 'open',
    vatRatePct: 18,
    dealerType: 'murshe',
    revenue: { plan: null, actual: null },
    ...extra
  }) as MonthPlan

describe('MonthCloseBarComponent (plan 868)', () => {
  let fixture: ComponentFixture<MonthCloseBarComponent>
  let confirmAnswer: boolean
  let confirmed: string[]
  let closes: number
  let reopens: string[]
  const el = () => fixture.nativeElement as HTMLElement
  const byId = <T extends HTMLElement>(id: string) => el().querySelector<T>(`[data-testid="${id}"]`)

  function setup(month: MonthPlan, missing: string[] = []): void {
    confirmed = []
    closes = 0
    reopens = []
    TestBed.configureTestingModule({
      imports: [MonthCloseBarComponent],
      providers: [
        {
          provide: TranslationService,
          useValue: { translate: (k: string) => (k === 'mp_close_confirm_missing' ? 'missing: {{list}}' : k) }
        },
        {
          provide: ConfirmModalService,
          useValue: {
            open: (message: string) => {
              confirmed.push(message)
              return Promise.resolve(confirmAnswer)
            }
          }
        }
      ]
    })
    fixture = TestBed.createComponent(MonthCloseBarComponent)
    fixture.componentRef.setInput('month', month)
    fixture.componentRef.setInput('missing', missing)
    fixture.componentInstance.closeRequested.subscribe(() => closes++)
    fixture.componentInstance.reopenRequested.subscribe((reason) => reopens.push(reason))
    fixture.detectChanges()
  }

  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  it('asks to confirm, lists the empty figures, and emits the close once confirmed', async () => {
    confirmAnswer = true
    setup(monthOf(), ['mp_missing_revenue'])
    byId<HTMLButtonElement>('mp-close')!.click()
    await settle()
    expect(confirmed.length).toBe(1)
    expect(confirmed[0]).toContain('mp_close_confirm_body')
    expect(confirmed[0]).toContain('mp_missing_revenue')
    expect(closes).toBe(1)
  })

  it('sends nothing when the confirm is cancelled', async () => {
    confirmAnswer = false
    setup(monthOf())
    byId<HTMLButtonElement>('mp-close')!.click()
    await settle()
    expect(confirmed.length).toBe(1)
    expect(closes).toBe(0)
  })

  it('shows the closed date and the reopen box on a closed month, and no close button', () => {
    const closedAt = new Date('2026-12-05T10:00:00Z').getTime()
    setup(monthOf({ status: 'closed', closedAt }))
    expect(byId('mp-close')).toBeNull()
    expect(byId('mp-closed-on')!.textContent).toContain('mp_closed_on')
    expect(byId('mp-reopen-reason')).not.toBeNull()
  })

  it('blocks the reopen until the reason has 3 characters', async () => {
    setup(monthOf({ status: 'closed', closedAt: 1 }))
    const input = byId<HTMLInputElement>('mp-reopen-reason')!
    const button = byId<HTMLButtonElement>('mp-reopen')!
    input.value = 'ab'
    input.dispatchEvent(new Event('input'))
    await settle()
    expect(button.getAttribute('aria-disabled')).toBe('true')
    button.click()
    expect(reopens).toEqual([])
    input.value = '  תיקון '
    input.dispatchEvent(new Event('input'))
    await settle()
    expect(button.getAttribute('aria-disabled')).toBeNull()
    button.click()
    expect(reopens).toEqual(['תיקון'])
  })

  it('lists each history row with its reason', () => {
    setup(
      monthOf({
        status: 'open',
        history: [
          { action: 'closed', at: 1_700_000_000_000, by: 'u1' },
          { action: 'reopened', at: 1_700_100_000_000, by: 'u1', reason: 'תיקון חשבונית' }
        ]
      })
    )
    const rows = el().querySelectorAll('[data-testid="mp-history-row"]')
    expect(rows.length).toBe(2)
    expect(rows[0].textContent).toContain('mp_history_closed')
    expect(rows[1].textContent).toContain('mp_history_reopened')
    expect(rows[1].textContent).toContain('תיקון חשבונית')
  })

  it('plan 924: a history row ends with the name of who did it, when the name is stored', () => {
    const at = new Date('2026-12-16T10:00:00Z').getTime()
    const date = new Date(at).toLocaleDateString('he-IL')
    setup(
      monthOf({
        history: [
          { action: 'closed', at, by: 'u1', byName: 'rdct_yael' },
          { action: 'reopened', at, by: 'u1', reason: 'תיקון' }
        ]
      })
    )
    const rows = [...el().querySelectorAll('[data-testid="mp-history-row"]')].map((r) => r.textContent!.trim())
    expect(rows).toEqual([`mp_history_closed · ${date} · rdct_yael`, `mp_history_reopened — תיקון · ${date}`])
  })

  describe('plan 924: closing a month that has not started', () => {
    beforeEach(() => {
      jasmine.clock().install()
      jasmine.clock().mockDate(new Date('2026-12-16T10:00:00Z'))
      confirmAnswer = true
    })
    afterEach(() => jasmine.clock().uninstall())

    const ask = async (key: string) => {
      setup(monthOf({ month: key }))
      byId<HTMLButtonElement>('mp-close')!.click()
      await settle()
    }

    it('adds the warning line and still lets the owner close', async () => {
      await ask('2027-01')
      expect(confirmed).toEqual(['mp_close_confirm_body\nmp_close_confirm_future'])
      expect(dictionary.general.mp_close_confirm_future).toBe('החודש עוד לא התחיל.')
      expect(closes).toBe(1)
    })

    it('adds nothing for the current month', async () => {
      await ask('2026-12')
      expect(confirmed).toEqual(['mp_close_confirm_body'])
    })
  })
})

describe('buildFrozenDishes (plan 868)', () => {
  const dish = (id: string, extra: Partial<MenuDish> = {}): MenuDish =>
    ({ _id: id, name: `dish ${id}`, costSource: 'recipe', priceWithVat: 59, active: true, ...extra }) as MenuDish
  const costs: Record<string, MenuDishCost> = {
    a: { state: 'costed', costPerPortion: 11.5, missing: [] },
    b: { state: 'partial', costPerPortion: 4, missing: [] },
    c: { state: 'missing', costPerPortion: null, missing: [] },
    d: { state: 'units', costPerPortion: null, missing: [] }
  }
  const costOf = (d: MenuDish): MenuDishCost => costs[d._id]

  it('freezes a costed dish with its cost and the stored shelf price', () => {
    const [row] = buildFrozenDishes([dish('a', { course: 'main' })], costOf)
    expect(row).toEqual({
      menuDishId: 'a',
      name: 'dish a',
      course: 'main',
      priceWithVat: 59,
      costPerPortion: 11.5,
      costSource: 'recipe',
      partial: false
    })
  })

  it('marks a partial cost partial and freezes a missing or units cost as null', () => {
    const rows = buildFrozenDishes([dish('b'), dish('c'), dish('d', { costSource: 'units' })], costOf)
    expect(rows.map((r) => [r.costPerPortion, r.partial])).toEqual([
      [4, true],
      [null, false],
      [null, false]
    ])
  })

  it('leaves out inactive dishes and gives a dish with no price null', () => {
    const rows = buildFrozenDishes([dish('a', { active: false }), dish('b', { priceWithVat: undefined })], costOf)
    expect(rows.length).toBe(1)
    expect(rows[0].priceWithVat).toBeNull()
  })
})
