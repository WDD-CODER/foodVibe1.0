import { HttpErrorResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideRouter, Router } from '@angular/router'
import { signal } from '@angular/core'
import { ComponentFixture } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { of, throwError } from 'rxjs'
import { GeminiService } from '@services/gemini.service'
import { getGeminiUsage, type GeminiUserAllowance } from '@utils/gemini-usage.util'
import { GeminiShotsService } from '@services/gemini-shots.service'
import { AiRecipeDraftService, type AiRecipeDraft } from '@services/ai-recipe-draft.service'
import type { ParsedResult } from '@models/parsed-result.model'
import { AiRecipeModalComponent } from './ai-recipe-modal.component'
import { AiRecipeModalService, type AiModalInputMode } from './ai-recipe-modal.service'

type Internals = {
  inputMode_: () => string
  prompt_: { set: (v: string) => void }
  draft_: () => AiRecipeDraft | null
  errorKey_: () => string
  status_: () => string
  onParsePasted: () => Promise<void>
  onDraftApproved: (d: AiRecipeDraft) => void
}

describe('AiRecipeModalComponent paste tab (plan 439)', () => {
  const isOpen_ = signal(false)
  const initialInputMode_ = signal<AiModalInputMode>('text')
  const mode_ = signal<'create' | 'edit'>('create')
  let gemini: jasmine.SpyObj<GeminiService>
  let shots: jasmine.SpyObj<GeminiShotsService>
  let fixture: ComponentFixture<AiRecipeModalComponent>
  let component: AiRecipeModalComponent

  const parsed: ParsedResult = {
    type: 'recipe',
    confidence: 0.9,
    data: {
      nameHebrew: 'רוטב',
      serving_portions: 2,
      labels: [],
      ingredients: [{ nameHebrew: 'עגבניות', amount_net: 2, unit: 'kg' }],
      steps: [{ order: 1, instruction: 'מבשלים' }]
    }
  }

  beforeEach(() => {
    spyOn(window, 'fetch').and.rejectWith(new Error('offline'))
    isOpen_.set(false)
    initialInputMode_.set('text')
    mode_.set('create')
    gemini = jasmine.createSpyObj<GeminiService>('GeminiService', ['parseText', 'offerModelSwitch', 'fetchUsage'])
    gemini.offerModelSwitch.and.returnValue(false)
    gemini.fetchUsage.and.callFake(() => Promise.resolve(getGeminiUsage()))
    shots = jasmine.createSpyObj<GeminiShotsService>('GeminiShotsService', ['saveShot', 'computeWarnings'])
    shots.saveShot.and.returnValue(of({ saved: true, warnings: [] }))
    shots.computeWarnings.and.returnValue([])
    TestBed.configureTestingModule({
      imports: [AiRecipeModalComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: GeminiService, useValue: gemini },
        { provide: GeminiShotsService, useValue: shots },
        {
          provide: AiRecipeModalService,
          useValue: { isOpen: isOpen_, initialInputMode: initialInputMode_, mode: mode_, close: () => {} }
        }
      ]
    })
    fixture = TestBed.createComponent(AiRecipeModalComponent)
    component = fixture.componentInstance
  })

  const internals = () => component as unknown as Internals

  it('opens on the paste tab when asked to', () => {
    initialInputMode_.set('paste')
    isOpen_.set(true)
    fixture.detectChanges()
    expect(internals().inputMode_()).toBe('paste')
  })

  it('turns a parsed recipe into an editable draft', async () => {
    gemini.parseText.and.returnValue(of(parsed))
    internals().prompt_.set('רוטב\n2 ק"ג עגבניות\nמבשלים')
    await internals().onParsePasted()
    expect(gemini.parseText).toHaveBeenCalledWith('רוטב\n2 ק"ג עגבניות\nמבשלים')
    expect(internals().draft_()?.nameHebrew).toBe('רוטב')
    expect(internals().draft_()?.ingredients).toEqual([{ name: 'עגבניות', amount: 2, unit: 'kg' }])
  })

  it('resolves Hebrew units in a parsed recipe to canonical keys', async () => {
    gemini.parseText.and.returnValue(
      of({
        ...parsed,
        data: { ...parsed.data, ingredients: [{ nameHebrew: 'עגבניות', amount_net: 2, unit: 'ק"ג' }] }
      } as ParsedResult)
    )
    internals().prompt_.set('רוטב\n2 ק"ג עגבניות')
    await internals().onParsePasted()
    expect(internals().draft_()?.ingredients).toEqual([{ name: 'עגבניות', amount: 2, unit: 'kg' }])
  })

  it('shows "not recognized" and opens no draft when nothing was found', async () => {
    gemini.parseText.and.returnValue(
      of({
        type: 'recipe',
        confidence: 0,
        data: { nameHebrew: '', serving_portions: null, labels: [], ingredients: [], steps: [] }
      })
    )
    internals().prompt_.set('שלום מה נשמע')
    await internals().onParsePasted()
    expect(internals().draft_()).toBeNull()
    expect(internals().errorKey_()).toBe('paste_recipe_not_recognized')
    expect(internals().status_()).toBe('error')
  })

  it('uses the normal error message when the server call fails', async () => {
    gemini.parseText.and.returnValue(throwError(() => new Error('boom')))
    internals().prompt_.set('x')
    await internals().onParsePasted()
    expect(internals().draft_()).toBeNull()
    expect(internals().errorKey_()).toBe('ai_recipe_error')
  })

  it('shows the monthly cap message for the cap refusal (plan 620)', () => {
    const key = (component as unknown as { resolveErrorKey_(e: unknown): string }).resolveErrorKey_(
      new HttpErrorResponse({ status: 429, error: { error: 'ai_monthly_cap_reached', code: 'ai_monthly_cap_reached' } })
    )
    expect(key).toBe('ai_monthly_cap_reached')
  })

  it('does not save a pasted recipe as a few-shot example when approved', async () => {
    gemini.parseText.and.returnValue(of(parsed))
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true)
    const draftService = TestBed.inject(AiRecipeDraftService)
    initialInputMode_.set('paste')
    isOpen_.set(true)
    fixture.detectChanges()
    internals().prompt_.set('רוטב')
    await internals().onParsePasted()
    internals().onDraftApproved(internals().draft_()!)
    expect(shots.saveShot).not.toHaveBeenCalled()
    expect(draftService.draft()?.nameHebrew).toBe('רוטב')
  })
  describe('tabs (plan 474)', () => {
    const openCreate = () => {
      isOpen_.set(true)
      fixture.detectChanges()
    }
    const tabs = (): HTMLButtonElement[] =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="tablist"] [role="tab"]')
      )
    const hint = () => (fixture.nativeElement as HTMLElement).querySelector('.ai-paste-hint')

    it('shows four tabs with visible text in the order describe, paste, photo, link', () => {
      openCreate()
      const t = tabs()
      expect(t.length).toBe(4)
      t.forEach((b) => expect((b.textContent ?? '').trim().length).toBeGreaterThan(0))
      expect(t.every((b) => !b.hasAttribute('title'))).toBeTrue()
      const modes: string[] = []
      t.forEach((b) => {
        b.click()
        fixture.detectChanges()
        modes.push(internals().inputMode_())
      })
      expect(modes).toEqual(['text', 'paste', 'image', 'url'])
    })

    it('marks only the active tab with aria-selected and starts on describe', () => {
      openCreate()
      expect(tabs().map((b) => b.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false'])
      tabs()[1].click()
      fixture.detectChanges()
      expect(tabs().map((b) => b.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false', 'false'])
    })

    it('shows the keep-as-written hint on the paste tab only', () => {
      openCreate()
      expect(hint()).toBeNull()
      tabs()[1].click()
      fixture.detectChanges()
      expect(hint()).not.toBeNull()
      tabs()[2].click()
      fixture.detectChanges()
      expect(hint()).toBeNull()
    })
  })

  describe('daily budget bar (plan 761)', () => {
    const usage = { ...getGeminiUsage(), budget: 100, used: 40, remaining: 60 }
    const all = (selector: string): Element[] =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll(selector))
    const labels = () => all('.ai-usage-label').map((n) => (n.textContent ?? '').trim())

    const open = async (mode: 'create' | 'edit', mine?: GeminiUserAllowance) => {
      gemini.fetchUsage.and.callFake(() => Promise.resolve(mine ? { ...usage, mine } : usage))
      mode_.set(mode)
      isOpen_.set(true)
      fixture.detectChanges()
      await fixture.whenStable()
      fixture.detectChanges()
    }

    for (const mode of ['create', 'edit'] as const) {
      it(`shows a regular user only his calls-left line (${mode})`, async () => {
        await open(mode, { allowance: 5, used: 3, remaining: 2, unlimited: false })
        expect(all('.ai-usage-bar').length).toBe(1)
        expect(labels()).toEqual(['ai_calls_left'])
        expect(all('[data-testid="ai-calls-left"]').length).toBe(1)
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('ai_daily_budget')
        expect(all('.ai-usage-count').length).toBe(0)
        expect(all('.ai-usage-track').length).toBe(0)
      })

      it(`shows the platform admin the all-users bar and the unlimited line (${mode})`, async () => {
        await open(mode, { allowance: 100, used: 0, remaining: 100, unlimited: true })
        expect(all('.ai-usage-bar').length).toBe(1)
        expect(labels()).toEqual(['ai_daily_budget', 'ai_calls_unlimited'])
        expect(all('.ai-usage-count')[0]?.textContent).toContain('40 / 100')
        expect(all('.ai-usage-track .ai-usage-fill').length).toBe(1)
      })

      it(`shows no daily budget when the provider has none (${mode})`, async () => {
        const mine = { allowance: 100, used: 0, remaining: 100, unlimited: true }
        gemini.fetchUsage.and.callFake(() => Promise.resolve({ ...usage, budget: 0, used: 0, remaining: 0, mine }))
        mode_.set(mode)
        isOpen_.set(true)
        fixture.detectChanges()
        await fixture.whenStable()
        fixture.detectChanges()
        expect(labels()).toEqual(['ai_calls_unlimited'])
        expect(all('.ai-usage-count').length).toBe(0)
        expect(all('.ai-usage-track').length).toBe(0)
      })

      it(`shows no bar when there is no allowance line (${mode})`, async () => {
        await open(mode)
        expect(all('.ai-usage-bar').length).toBe(0)
      })
    }
  })
})
