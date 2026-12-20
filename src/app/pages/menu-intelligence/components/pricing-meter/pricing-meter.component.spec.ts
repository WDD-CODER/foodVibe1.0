import { ComponentFixture, TestBed } from '@angular/core/testing'
import { FormBuilder } from '@angular/forms'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideRouter } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { MenuEvent } from '@models/menu-event.model'
import { BusinessService } from '@services/business.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import type { EventPlan } from '../../../../core/engine/event-plan.types'
import { createMoneyGroup } from '../../menu-money-form.util'
import { MenuPortionsService } from '../../services/menu-portions.service'
import { PricingMeterComponent } from './pricing-meter.component'

describe('PricingMeterComponent', () => {
  let fixture: ComponentFixture<PricingMeterComponent>
  let canEditMoney: boolean
  let isStaff: boolean
  let businessSettings: {
    profitTargetPct: number
    safetyMarginPct: number
    vatRatePct?: number
    dealerType?: string
    labourRates?: unknown
  }

  const plan = (over: Partial<EventPlan> = {}): EventPlan => ({
    rawLines: [],
    prepLines: [],
    dishCosts: [],
    eventFoodCost: 4000,
    partial: false,
    missing: [],
    errors: [],
    ...over
  })
  const event = (over: Partial<MenuEvent> = {}): Omit<MenuEvent, '_id'> => ({
    name: 'x',
    eventType: 'a',
    servingType: 'b',
    guestCount: 50,
    extraCosts: { amount: 1000 },
    sections: [],
    ...over
  })
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? ''

  function create(ev: Omit<MenuEvent, '_id'>, p: EventPlan = plan()) {
    fixture = TestBed.createComponent(PricingMeterComponent)
    fixture.componentRef.setInput('event', ev)
    fixture.componentRef.setInput('plan', p)
    fixture.componentRef.setInput('moneyForm', createMoneyGroup(new FormBuilder()))
    fixture.detectChanges()
  }

  beforeEach(() => {
    canEditMoney = true
    isStaff = false
    businessSettings = { profitTargetPct: 25, safetyMarginPct: 10, vatRatePct: 0 }
    TestBed.configureTestingModule({
      imports: [PricingMeterComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: MenuPortionsService, useValue: { byItem: () => new Map() } },
        {
          provide: BusinessService,
          useValue: { business_: () => ({ settings: businessSettings }) }
        },
        { provide: PermissionService, useValue: { can: () => canEditMoney, isStaff_: () => isStaff } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
  })

  it('green verdict when the price meets the target', () => {
    create(event({ pricePerGuest: 200 }))
    expect(fixture.nativeElement.querySelector('.meter-numbers .verdict.ok')?.textContent).toContain('meets_target')
    expect(text()).toContain('₪133.33')
    expect(text()).not.toContain('price_computed')
  })

  it('red verdict with the shortfall per guest when the price is too low', () => {
    create(event({ pricePerGuest: 120 }))
    const bad = fixture.nativeElement.querySelector('.meter-numbers .verdict.bad') as HTMLElement
    expect(bad.textContent).toContain('short_per_guest')
    expect(text()).toContain('16.7%')
  })

  const profitPctValue = () => {
    const metrics = Array.from(fixture.nativeElement.querySelectorAll('.fin-metric')) as HTMLElement[]
    const metric = metrics.find((m) => m.querySelector('.fin-label')?.textContent?.includes('profit_pct'))!
    return metric.querySelector('.fin-value') as HTMLElement
  }

  it('the profit % carries the pass line when the price meets the target', () => {
    create(event({ pricePerGuest: 200 }))
    expect(profitPctValue().classList.contains('c-pass-line')).toBe(true)
  })

  it('no pass line anywhere when the price is too low', () => {
    create(event({ pricePerGuest: 120 }))
    expect(fixture.nativeElement.querySelector('.c-pass-line')).toBeNull()
  })

  it('every ltr fin-value has the c-num class', () => {
    create(event({ pricePerGuest: 200 }))
    const values = Array.from(fixture.nativeElement.querySelectorAll('.fin-value[dir="ltr"]')) as HTMLElement[]
    expect(values.length).toBeGreaterThan(0)
    for (const v of values) expect(v.classList.contains('c-num')).toBe(true)
  })

  it('an own target of 15 turns the verdict green', () => {
    create(event({ pricePerGuest: 120, targetsOverride: { profitTargetPct: 15 } }))
    expect(fixture.nativeElement.querySelector('.meter-numbers .verdict.ok')).toBeTruthy()
  })

  it('an empty price is tagged as computed', () => {
    create(event({ sections: [] }))
    expect(text()).toContain('price_computed')
  })

  it('shows "—" for the profit % when revenue is 0', () => {
    create(event({ pricePerGuest: 0 }))
    expect(fixture.nativeElement.querySelector('.meter-numbers .verdict')).toBeNull()
    expect(text()).toContain('—')
  })

  it('marks profit per guest, profit % and minimum price partial, never revenue', () => {
    create(event({ pricePerGuest: 200 }), plan({ partial: true }))
    const metrics = Array.from(fixture.nativeElement.querySelectorAll('.fin-metric')) as HTMLElement[]
    const withTag = metrics.filter((m) => m.querySelector('.partial-tag'))
    expect(withTag.length).toBe(3)
    const revenue = metrics.find((m) => m.textContent?.includes('menu_total_revenue'))!
    expect(revenue.querySelector('.partial-tag')).toBeNull()
  })

  it('shows the engine reason and no revenue tag when partial with an empty missing list', () => {
    create(event({ pricePerGuest: 200 }), plan({ partial: true, errors: [{ kind: 'no_yield', name: 'רוטב' }] }))
    expect(fixture.nativeElement.querySelector('.partial-reasons')).toBeTruthy()
    expect(text()).toContain('partial_reason_title')
    expect(text()).toContain('engine_error_no_yield')
    const revenue = (Array.from(fixture.nativeElement.querySelectorAll('.fin-metric')) as HTMLElement[]).find((m) =>
      m.textContent?.includes('menu_total_revenue')
    )!
    expect(revenue.querySelector('.partial-tag')).toBeNull()
  })

  it('shows no reason list when a product is missing or the plan is not partial', () => {
    create(
      event({ pricePerGuest: 200 }),
      plan({
        partial: true,
        errors: [{ kind: 'no_yield', name: 'x' }],
        missing: [{ kind: 'unpriced', name: 'p', recipeIds: [] }]
      })
    )
    expect(fixture.nativeElement.querySelector('.partial-reasons')).toBeNull()
    create(event({ pricePerGuest: 200 }), plan({ partial: false, errors: [{ kind: 'no_yield', name: 'x' }] }))
    expect(fixture.nativeElement.querySelector('.partial-reasons')).toBeNull()
  })

  it('tags revenue as not set when it is 0 with guests', () => {
    create(event({ guestCount: 50, pricePerGuest: undefined }), plan())
    expect(text()).toContain('revenue_not_set')
  })

  describe('VAT (plan 828)', () => {
    const metricValue = (testId: string): string =>
      (fixture.nativeElement.querySelector(`[data-testid="${testId}"] .fin-value`) as HTMLElement).textContent ?? ''

    it('murshe at 18%: shows the net income and the VAT amount with the incl-VAT labels', () => {
      businessSettings = { profitTargetPct: 25, safetyMarginPct: 10, vatRatePct: 18, dealerType: 'murshe' }
      create(event({ guestCount: 100, pricePerGuest: 118, extraCosts: undefined }))
      expect(metricValue('meter-net-revenue')).toContain('10,000.00')
      expect(metricValue('meter-vat')).toContain('1,800.00')
      expect(text()).toContain('price_per_guest_incl_vat')
      expect(text()).toContain('min_price_per_guest_incl_vat')
    })

    it('patur: no VAT line and the old labels', () => {
      businessSettings = { profitTargetPct: 25, safetyMarginPct: 10, vatRatePct: 18, dealerType: 'patur' }
      create(event({ guestCount: 100, pricePerGuest: 118, extraCosts: undefined }))
      expect(fixture.nativeElement.querySelector('[data-testid="meter-vat"]')).toBeNull()
      expect(text()).not.toContain('_incl_vat')
      expect(text()).toContain('price_per_guest_client')
    })

    it('a typed price changes the VAT line live', () => {
      businessSettings = { profitTargetPct: 25, safetyMarginPct: 10, vatRatePct: 18, dealerType: 'murshe' }
      create(event({ guestCount: 100, pricePerGuest: 118, extraCosts: undefined }))
      fixture.componentRef.setInput('event', event({ guestCount: 100, pricePerGuest: 236, extraCosts: undefined }))
      fixture.detectChanges()
      expect(metricValue('meter-vat')).toContain('3,600.00')
    })

    it('plan 921: a finished event keeps its stored 18%; an open event uses the settings 17%', () => {
      businessSettings = { profitTargetPct: 25, safetyMarginPct: 10, vatRatePct: 17, dealerType: 'murshe' }
      create(event({ guestCount: 50, pricePerGuest: 100, extraCosts: undefined }))
      expect(fixture.componentInstance.vatRate_()).toBe(17)
      fixture.componentRef.setInput('fixedVatRatePct', 18)
      fixture.detectChanges()
      expect(fixture.componentInstance.vatRate_()).toBe(18)
      expect(metricValue('meter-net-revenue')).toContain('4,237.29')
      expect(metricValue('meter-vat')).toContain('762.71')
    })
  })

  it('plan 973: the bar has a solid base, so the page behind it cannot show through', () => {
    create(event({ pricePerGuest: 200 }))
    const bar = fixture.nativeElement.querySelector('.pricing-meter') as HTMLElement
    const style = getComputedStyle(bar)
    expect(style.backgroundImage.match(/linear-gradient\(/g)?.length).toBe(2)
    expect(style.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
  })

  it('locks the money inputs without editMoney', () => {
    canEditMoney = false
    create(event({ pricePerGuest: 200 }))
    const inputs = Array.from(fixture.nativeElement.querySelectorAll('input')) as HTMLInputElement[]
    expect(inputs.length).toBeGreaterThan(0)
    expect(inputs.every((input) => input.disabled)).toBeTrue()
    expect(fixture.nativeElement.querySelector('lucide-icon[name="lock"]')).toBeTruthy()
  })

  it('unlocks the money inputs for the owner and shows the target inputs on demand', () => {
    create(event({ pricePerGuest: 200 }))
    const price = fixture.nativeElement.querySelector('input[name="pricePerGuest"]') as HTMLInputElement
    expect(price.disabled).toBeFalse()
    expect(fixture.nativeElement.querySelector('input[name="profitTargetPct"]')).toBeNull()
    ;(fixture.nativeElement.querySelector('.targets-chip') as HTMLButtonElement).click()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('input[name="profitTargetPct"]')).toBeTruthy()
  })

  it('shows the error under an extra cost below 0', () => {
    create(event())
    const form = fixture.componentInstance.moneyForm()
    form.controls.extraCostAmount.setValue(-1)
    form.controls.extraCostAmount.markAsTouched()
    fixture.detectChanges()
    expect(text()).toContain('extra_costs_negative')
  })

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement
  const chip = (): HTMLButtonElement => root().querySelector('.targets-chip') as HTMLButtonElement
  const targetBox = (): HTMLInputElement | null => root().querySelector('input[name="profitTargetPct"]')
  const click = (el: HTMLElement): void => {
    el.click()
    fixture.detectChanges()
  }

  describe('staff (plan 487)', () => {
    it('renders nothing of the meter for staff and keeps the money form disabled', () => {
      isStaff = true
      canEditMoney = false
      create(event({ pricePerGuest: 200 }))
      expect(root().querySelector('.pricing-meter')).toBeNull()
      expect(root().querySelector('.pricing-fab')).toBeNull()
      expect(root().querySelector('input')).toBeNull()
      expect(text()).not.toContain(fixture.componentInstance.foodCost_())
      expect(text().trim()).toBe('')
      expect(fixture.componentInstance.moneyForm().disabled).toBeTrue()
    })

    it('renders the bar for the owner and for a signed-out visitor', () => {
      create(event({ pricePerGuest: 200 }))
      expect(root().querySelector('.pricing-meter')).toBeTruthy()
      expect(root().querySelector('.pricing-fab')).toBeTruthy()
      canEditMoney = false
      create(event({ pricePerGuest: 200 }))
      expect(root().querySelector('.pricing-meter input')).toBeTruthy()
      expect(text()).toContain('menu_total_cost')
    })
  })

  describe('target chip (plan 487)', () => {
    it('starts closed even when the event has its own target, then shows and hides the boxes', () => {
      create(event({ pricePerGuest: 120, targetsOverride: { profitTargetPct: 15 } }))
      expect(targetBox()).toBeNull()
      expect(chip().getAttribute('aria-expanded')).toBe('false')
      click(chip())
      expect(targetBox()).toBeTruthy()
      expect(root().querySelector('input[name="safetyMarginPct"]')).toBeTruthy()
      click(chip())
      expect(targetBox()).toBeNull()
      expect(root().querySelector('.meter-numbers .verdict.ok')).toBeTruthy()
    })

    it('is teal exactly when the event holds a target or margin', () => {
      create(event())
      expect(chip().classList.contains('teal')).toBeFalse()
      fixture.componentRef.setInput('event', event({ targetsOverride: { safetyMarginPct: 5 } }))
      fixture.detectChanges()
      expect(chip().classList.contains('teal')).toBeTrue()
      fixture.componentRef.setInput('event', event())
      fixture.detectChanges()
      expect(chip().classList.contains('teal')).toBeFalse()
    })

    it('cannot hide the boxes while a target holds a refused value', () => {
      create(event())
      click(chip())
      const form = fixture.componentInstance.moneyForm()
      form.controls.profitTargetPct.setValue(100)
      fixture.componentRef.setInput('event', event({ targetsOverride: { profitTargetPct: 100 } }))
      fixture.detectChanges()
      click(chip())
      expect(targetBox()).toBeTruthy()
      expect(text()).toContain('target_too_high')
    })
  })

  describe('error slot (plan 487)', () => {
    it('renders each error inside its own field, and the chip sits in a field too', () => {
      create(event())
      click(chip())
      const form = fixture.componentInstance.moneyForm()
      form.controls.profitTargetPct.setValue(100)
      form.controls.extraCostAmount.setValue(-50)
      form.controls.extraCostAmount.markAsTouched()
      fixture.componentRef.setInput('event', event({ targetsOverride: { profitTargetPct: 100 } }))
      fixture.detectChanges()
      const errors = Array.from(root().querySelectorAll('.field-error')) as HTMLElement[]
      expect(errors.length).toBe(2)
      const targetField = targetBox()!.closest('.meter-field')!
      const extraField = root().querySelector('input[name="extraCostAmount"]')!.closest('.meter-field')!
      expect(targetField.querySelector('.field-error')?.textContent).toContain('target_too_high')
      expect(extraField.querySelector('.field-error')?.textContent).toContain('extra_costs_negative')
      expect(chip().parentElement?.classList.contains('meter-field')).toBeTrue()
    })
  })

  describe('pricing popup on a phone (plan 487, centred since 720)', () => {
    const sheetCard = (): HTMLElement | null => root().querySelector('app-modal-shell .c-modal-card')

    it('the coins button opens the pricing in a centred popup', () => {
      create(event({ pricePerGuest: 200 }))
      expect(root().querySelector('app-modal-shell')).toBeNull()
      click(root().querySelector('.pricing-fab') as HTMLButtonElement)
      const card = sheetCard()!
      expect(card).toBeTruthy()
      expect(card.querySelector('h3')?.textContent).toContain('pricing_meter_open')
      expect(card.querySelector('.sheet-summary')?.textContent).toContain('meets_target')
      expect(card.querySelector('.sheet-body input[name="pricePerGuest"]')).toBeTruthy()
      expect(card.querySelector('.sheet-body .meter-numbers')?.textContent).toContain('menu_total_cost')
      expect(card.querySelector('.sheet-body .targets-chip')).toBeTruthy()
      expect(card.querySelector('.sheet-summary')?.tagName).toBe('DIV')
    })

    it('typing in the sheet updates the form, and the bar shows it after the sheet closes', () => {
      create(event())
      click(root().querySelector('.pricing-fab') as HTMLButtonElement)
      const box = sheetCard()!.querySelector('input[name="pricePerGuest"]') as HTMLInputElement
      box.value = '120'
      box.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      expect(fixture.componentInstance.moneyForm().controls.pricePerGuest.value).toBe(120)
      expect(root().querySelector('.pricing-meter')).toBeNull()
      click(sheetCard()!.querySelector('.sheet-close') as HTMLButtonElement)
      const barBox = root().querySelector('.pricing-meter input[name="pricePerGuest"]') as HTMLInputElement
      expect(barBox.value).toBe('120')
    })

    it('the close button and the shell dismiss close the sheet', () => {
      create(event())
      click(root().querySelector('.pricing-fab') as HTMLButtonElement)
      click(sheetCard()!.querySelector('.sheet-close') as HTMLButtonElement)
      expect(root().querySelector('app-modal-shell')).toBeNull()
      click(root().querySelector('.pricing-fab') as HTMLButtonElement)
      click(root().querySelector('.c-modal-overlay') as HTMLElement)
      expect(root().querySelector('app-modal-shell')).toBeNull()
    })
  })

  describe('staff block (plan 830)', () => {
    const RATES = [
      { key: 'cook', name: 'טבח', rate: 80, unit: 'hour' as const },
      { key: 'waiter', name: 'מלצר', rate: 300, unit: 'event' as const }
    ]
    const comp = () => fixture.componentInstance
    const sync = () => {
      fixture.componentRef.setInput('event', { ...event(), labour: comp().moneyForm().controls.labour.value })
      fixture.detectChanges()
    }
    const tid = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`) as HTMLElement
    const typeInto = (id: string, value: string) => {
      const input = tid(id) as HTMLInputElement
      input.value = value
      input.dispatchEvent(new Event('input'))
      sync()
    }

    beforeEach(() => {
      ;(businessSettings as { labourRates?: typeof RATES }).labourRates = RATES
    })

    it('add a line, the total follows, pick another role, remove', () => {
      create(event())
      comp().addLabourLine()
      sync()
      expect(tid('labour-total').textContent).toContain('80')
      typeInto('labour-count-0', '2')
      typeInto('labour-hours-0', '5')
      expect(tid('labour-total').textContent).toContain('800')
      expect(comp().moneyForm().controls.labour.dirty).toBeTrue()
      comp().pickRole(0, 'waiter')
      sync()
      expect(tid('labour-hours-0')).toBeNull()
      expect(tid('labour-total').textContent).toContain('600')
      comp().removeLine(0)
      sync()
      expect(tid('labour-total').textContent).toContain('0')
      expect(comp().labourLines_().length).toBe(0)
    })

    it('invalid typing keeps the old value', () => {
      create(event())
      comp().addLabourLine()
      sync()
      comp().setCount(0, '1.5')
      comp().setCount(0, '-2')
      comp().setHours(0, '-1')
      comp().setRate(0, 'abc')
      expect(comp().moneyForm().controls.labour.value[0]).toEqual(
        jasmine.objectContaining({ count: 1, hours: 1, rate: 80 })
      )
    })

    it('the total cost and profit include the labour', () => {
      create(
        event({
          pricePerGuest: 200,
          labour: [{ roleKey: 'cook', roleName: 'טבח', count: 2, hours: 5, rate: 80, unit: 'hour' }]
        })
      )
      expect(tid('meter-labour').textContent).toContain('800')
      expect(text()).toContain('₪84.00')
    })

    it('without roles the add button is disabled and the hint shows', () => {
      ;(businessSettings as { labourRates?: unknown }).labourRates = undefined
      create(event())
      // Plan 906: the closed add-staff chip says why (aria-disabled + reason) and adds nothing.
      expect(tid('labour-add').getAttribute('aria-disabled')).toBe('true')
      ;(tid('labour-add') as HTMLButtonElement).click()
      sync()
      expect(comp().labourLines_().length).toBe(0)
      expect(tid('labour-no-roles').textContent).toContain('labour_no_roles_hint')
    })

    it('plan 906: with no lines only the add-staff button shows; it opens one labelled line', () => {
      create(event())
      expect(tid('labour-add')).not.toBeNull()
      expect(tid('labour-count-0')).toBeNull()
      expect(tid('labour-toggle')).toBeNull()
      ;(tid('labour-add') as HTMLButtonElement).click()
      sync()
      expect(comp().labourLines_().length).toBe(1)
      expect(tid('labour-count-0')).not.toBeNull()
      const labels = Array.from(tid('labour-block').querySelectorAll('.labour-field__label')).map((l) =>
        l.textContent?.trim()
      )
      expect(labels).toEqual(['labour_role', 'labour_count', 'labour_hours', 'labour_price_hour'])
      expect(tid('labour-toggle').getAttribute('aria-expanded')).toBe('true')
    })

    it('plan 906: with lines the section starts closed, showing the total and the line count', () => {
      create(event({ labour: [{ roleKey: 'cook', roleName: 'טבח', count: 2, hours: 5, rate: 80, unit: 'hour' }] }))
      expect(tid('labour-count-0')).toBeNull()
      expect(tid('labour-total').textContent).toContain('800')
      expect(tid('labour-lines-count').textContent).toContain('labour_lines_count')
      expect(tid('labour-toggle').getAttribute('aria-expanded')).toBe('false')
      ;(tid('labour-toggle') as HTMLButtonElement).click()
      fixture.detectChanges()
      expect(tid('labour-count-0')).not.toBeNull()
      ;(tid('labour-toggle') as HTMLButtonElement).click()
      fixture.detectChanges()
      expect(tid('labour-count-0')).toBeNull()
    })

    it('locked for a member without editMoney', () => {
      canEditMoney = false
      create(event({ labour: [{ roleKey: 'cook', roleName: 'טבח', count: 1, hours: 1, rate: 80, unit: 'hour' }] }))
      ;(tid('labour-toggle') as HTMLButtonElement).click()
      fixture.detectChanges()
      expect((tid('labour-add') as HTMLButtonElement).disabled).toBeTrue()
      comp().removeLine(0)
      comp().addLabourLine()
      expect(comp().moneyForm().controls.labour.value.length).toBe(0)
    })
  })
})
