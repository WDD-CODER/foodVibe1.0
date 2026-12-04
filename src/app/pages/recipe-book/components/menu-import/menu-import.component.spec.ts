import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { HttpErrorResponse } from '@angular/common/http'
import { provideRouter } from '@angular/router'
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular'
import * as icons from 'lucide-angular'

import type { Recipe } from '@models/recipe.model'
import type { Product } from '@models/product.model'
import { AiRecipeDraftService, type AiRecipeDraft } from '@services/ai-recipe-draft.service'
import { GeminiService } from '@services/gemini.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { MenuImportComponent } from './menu-import.component'

type Internals = {
  rows_: () => { id: number; name: string; selected: boolean; state: string; exists: boolean }[]
  onRead(): Promise<void>
  onToggle(row: unknown): void
  onDraftAll(): Promise<void>
  onApprove(row: unknown): Promise<void>
  onApproveAll(): Promise<void>
  onRetry(row: unknown): Promise<void>
  paused_: () => string | null
  pasteMode_: { set(v: boolean): void }
  text_: { set(v: string): void }
  selectedCount_: () => number
  summary_: () => { saved: number; gaps: number } | null
}

const draftOf = (name: string): AiRecipeDraft => ({
  nameHebrew: name,
  recipe_type: 'dish',
  yield_amount: 2,
  yield_unit: 'unit',
  ingredients: [{ name: 'קמח', amount: 100, unit: 'gram' }],
  steps: ['לבשל']
})

describe('MenuImportComponent', () => {
  let fixture: ComponentFixture<MenuImportComponent>
  let cmp: Internals
  let gemini: jasmine.SpyObj<GeminiService>
  let kitchen: {
    products_: ReturnType<typeof signal<Product[]>>
    recipes_: ReturnType<typeof signal<Recipe[]>>
    saveRecipe: jasmine.Spy
  }

  const dishes = (n: number) => Array.from({ length: n }, (_, i) => ({ nameHebrew: `מנה ${i + 1}` }))

  async function setup(list = dishes(3)): Promise<void> {
    gemini.readMenuDishes.and.resolveTo({ dishes: list, truncated: false })
    cmp.pasteMode_.set(true)
    cmp.text_.set('תפריט')
    await cmp.onRead()
  }

  beforeEach(async () => {
    gemini = jasmine.createSpyObj('GeminiService', ['readMenuDishes', 'generateRecipe'])
    kitchen = {
      products_: signal<Product[]>([
        { _id: 'p1', nameHebrew: 'קמח', baseUnit: 'gram', purchaseOptions: [], sources: [] } as unknown as Product
      ]),
      recipes_: signal<Recipe[]>([]),
      saveRecipe: jasmine.createSpy('saveRecipe').and.callFake(async (r: Recipe) => ({ ...r, _id: 'new' }))
    }
    await TestBed.configureTestingModule({
      imports: [MenuImportComponent],
      providers: [
        provideRouter([]),
        { provide: GeminiService, useValue: gemini },
        { provide: KitchenStateService, useValue: kitchen },
        { provide: UnitRegistryService, useValue: { allUnitKeys_: () => ['gram', 'kg', 'unit'] } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
        { provide: LUCIDE_ICONS, multi: true, useValue: new LucideIconProvider(icons as never) }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(MenuImportComponent)
    cmp = fixture.componentInstance as unknown as Internals
    fixture.detectChanges()
  })

  it('reads the menu into untouched rows; a name already in the book starts unticked and marked', async () => {
    kitchen.recipes_.set([{ _id: 'r1', nameHebrew: 'מנה 2' } as Recipe])
    await setup()
    expect(cmp.rows_().map((r) => r.state)).toEqual(['idle', 'idle', 'idle'])
    expect(cmp.rows_().map((r) => r.exists)).toEqual([false, true, false])
    expect(cmp.selectedCount_()).toBe(0)
  })

  it('a failed read shows the error state, not rows', async () => {
    gemini.readMenuDishes.and.rejectWith(new HttpErrorResponse({ status: 502 }))
    cmp.pasteMode_.set(true)
    cmp.text_.set('x')
    await cmp.onRead()
    fixture.detectChanges()
    expect(cmp.rows_()).toEqual([])
    expect(fixture.nativeElement.querySelector('app-empty-state')).not.toBeNull()
  })

  it('allows at most 10 ticked rows', async () => {
    await setup(dishes(12))
    cmp.rows_().forEach((r) => cmp.onToggle(r))
    expect(cmp.selectedCount_()).toBe(10)
    expect(cmp.rows_()[10].selected).toBeFalse()
  })

  it('drafts the ticked rows one after another, then each can be approved and saved not approved', async () => {
    await setup()
    gemini.generateRecipe.and.callFake(async (p: string) => draftOf(p))
    cmp.onToggle(cmp.rows_()[0])
    cmp.onToggle(cmp.rows_()[1])
    await cmp.onDraftAll()
    expect(gemini.generateRecipe).toHaveBeenCalledTimes(2)
    expect(cmp.rows_().map((r) => r.state)).toEqual(['ready', 'ready', 'idle'])
    await cmp.onApprove(cmp.rows_()[0])
    const saved = kitchen.saveRecipe.calls.mostRecent().args[0] as Recipe
    expect(saved.isApproved).toBeFalse()
    expect(saved.nameHebrew).toBe('מנה 1')
    expect(cmp.rows_()[0].state).toBe('saved')
    expect(cmp.summary_()).toEqual({ saved: 1, gaps: 0 })
  })

  it('stops at AI_BUDGET_EXHAUSTED: current and remaining rows go back to waiting, earlier drafts stay', async () => {
    await setup()
    let n = 0
    gemini.generateRecipe.and.callFake(async (p: string) => {
      n++
      if (n === 2) throw new HttpErrorResponse({ status: 402, error: { code: 'AI_BUDGET_EXHAUSTED' } })
      return draftOf(p)
    })
    cmp.rows_().forEach((r) => cmp.onToggle(r))
    await cmp.onDraftAll()
    expect(cmp.rows_().map((r) => r.state)).toEqual(['ready', 'waiting', 'waiting'])
    expect(cmp.paused_()).toBe('budget')
    expect(gemini.generateRecipe).toHaveBeenCalledTimes(2)
    await cmp.onApprove(cmp.rows_()[0])
    expect(cmp.rows_()[0].state).toBe('saved')
  })

  it('stops on HTTP 429 as a rate pause', async () => {
    await setup()
    gemini.generateRecipe.and.rejectWith(new HttpErrorResponse({ status: 429 }))
    cmp.rows_().forEach((r) => cmp.onToggle(r))
    await cmp.onDraftAll()
    expect(cmp.paused_()).toBe('rate')
    expect(cmp.rows_().map((r) => r.state)).toEqual(['waiting', 'waiting', 'waiting'])
  })

  it('any other failure marks only that row failed and goes on; retry makes one more call', async () => {
    await setup()
    let n = 0
    gemini.generateRecipe.and.callFake(async (p: string) => {
      n++
      if (n === 1) throw new HttpErrorResponse({ status: 500 })
      return draftOf(p)
    })
    cmp.rows_().forEach((r) => cmp.onToggle(r))
    await cmp.onDraftAll()
    expect(cmp.rows_().map((r) => r.state)).toEqual(['failed', 'ready', 'ready'])
    await cmp.onRetry(cmp.rows_()[0])
    expect(cmp.rows_()[0].state).toBe('ready')
    expect(gemini.generateRecipe).toHaveBeenCalledTimes(4)
  })

  it('a failed save keeps the row ready with its draft', async () => {
    await setup()
    gemini.generateRecipe.and.callFake(async (p: string) => draftOf(p))
    cmp.onToggle(cmp.rows_()[0])
    await cmp.onDraftAll()
    kitchen.saveRecipe.and.rejectWith(new Error('boom'))
    await cmp.onApprove(cmp.rows_()[0])
    expect(cmp.rows_()[0].state).toBe('ready')
    expect(cmp.summary_()).toBeNull()
  })

  it('approve all saves every ready row and reports the count', async () => {
    await setup()
    gemini.generateRecipe.and.callFake(async (p: string) => draftOf(p))
    cmp.rows_().forEach((r) => cmp.onToggle(r))
    await cmp.onDraftAll()
    await cmp.onApproveAll()
    expect(kitchen.saveRecipe).toHaveBeenCalledTimes(3)
    expect(cmp.summary_()?.saved).toBe(3)
  })

  it('"open in builder" hands the draft over and saves nothing', async () => {
    await setup()
    gemini.generateRecipe.and.callFake(async (p: string) => draftOf(p))
    cmp.onToggle(cmp.rows_()[0])
    await cmp.onDraftAll()
    const instance = fixture.componentInstance as unknown as { onOpenBuilder(r: unknown): void }
    instance.onOpenBuilder(cmp.rows_()[0])
    expect(cmp.rows_()[0].state).toBe('sent')
    expect(TestBed.inject(AiRecipeDraftService).draft()?.nameHebrew).toBe('מנה 1')
    expect(kitchen.saveRecipe).not.toHaveBeenCalled()
  })

  it('hasRealChanges is true while a draft is ready and false after approval', async () => {
    await setup()
    gemini.generateRecipe.and.callFake(async (p: string) => draftOf(p))
    cmp.onToggle(cmp.rows_()[0])
    await cmp.onDraftAll()
    expect(fixture.componentInstance.hasRealChanges()).toBeTrue()
    await cmp.onApprove(cmp.rows_()[0])
    expect(fixture.componentInstance.hasRealChanges()).toBeFalse()
  })
})
