import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { HttpErrorResponse } from '@angular/common/http'
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router'
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular'
import * as icons from 'lucide-angular'

import type { MenuImport } from '@models/menu-import.model'
import type { Recipe } from '@models/recipe.model'
import type { Product } from '@models/product.model'
import { AiRecipeDraftService, type AiRecipeDraft } from '@services/ai-recipe-draft.service'
import { GeminiService } from '@services/gemini.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { ModuleService } from '@services/module.service'
import { MenuImportDataService } from '@services/menu-import-data.service'
import { PermissionService } from '@services/permission.service'
import { ReturnToService } from '@services/return-to.service'
import { SourceFileService } from '@services/source-file.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { DESKTOP_QUERY } from '@utils/breakpoints'
import { MenuImportComponent } from './menu-import.component'

type Row = {
  id: number
  name: string
  price?: number
  selected: boolean
  state: string
  linkedRecipeId?: string
  fixed?: boolean
  draft?: AiRecipeDraft
}

type Internals = {
  rows_: () => Row[]
  onChooseMatch(row: unknown, recipeId: string | null): void
  onOpenBuilder(row: unknown): Promise<void>
  onNewMenu(): void
  onMenuCount_: () => number
  notOnMenu_: () => string[]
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
  let data: jasmine.SpyObj<MenuImportDataService>
  let menuDishes: jasmine.SpyObj<MenuDishDataService>
  let modules_: ReturnType<typeof signal<string[]>>
  let mayWrite: boolean

  function create(): void {
    fixture = TestBed.createComponent(MenuImportComponent)
    cmp = fixture.componentInstance as unknown as Internals
    fixture.detectChanges()
  }

  const all = (testId: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${testId}"]`))

  const dishes = (n: number) => Array.from({ length: n }, (_, i) => ({ nameHebrew: `מנה ${i + 1}` }))

  async function setup(list: { nameHebrew: string; price?: number }[] = dishes(3)): Promise<void> {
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
    menuDishes = jasmine.createSpyObj<MenuDishDataService>('MenuDishDataService', ['addFromRecipe'])
    menuDishes.addFromRecipe.and.resolveTo(true)
    modules_ = signal(['ai_create'])
    mayWrite = true
    data = jasmine.createSpyObj<MenuImportDataService>('MenuImportDataService', [
      'loadOpen',
      'change',
      'flush',
      'localCopy'
    ])
    data.loadOpen.and.resolveTo(null)
    data.flush.and.resolveTo()
    await TestBed.configureTestingModule({
      imports: [MenuImportComponent],
      providers: [
        provideRouter([]),
        { provide: MenuImportDataService, useValue: data },
        {
          provide: SourceFileService,
          useValue: { upload: async () => 'file1', info: async () => ({ openable: true }) }
        },
        { provide: PermissionService, useValue: { can: () => mayWrite } },
        { provide: ModuleService, useValue: { has: (k: string) => modules_().includes(k) } },
        { provide: MenuDishDataService, useValue: menuDishes },
        { provide: GeminiService, useValue: gemini },
        { provide: KitchenStateService, useValue: kitchen },
        { provide: UnitRegistryService, useValue: { allUnitKeys_: () => ['gram', 'kg', 'unit'] } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
        { provide: LUCIDE_ICONS, multi: true, useValue: new LucideIconProvider(icons as never) }
      ]
    }).compileComponents()
    create()
    await fixture.whenStable()
  })

  it('sits in the page frame, header and panels together (plan 988)', () => {
    const frame = (fixture.nativeElement as HTMLElement).firstElementChild as HTMLElement
    expect(frame.classList).toContain('c-page')
    expect(frame.querySelector('app-page-header')).not.toBeNull()
    expect(frame.querySelector('.menu-import')).not.toBeNull()
  })

  it('stacks the two cards in one column on a desktop-wide page (plan 1001)', () => {
    // Media queries read the viewport, so the Karma frame itself is made wide.
    const frame = window.frameElement as HTMLElement
    const before = frame.style.width
    frame.style.width = '1440px'
    try {
      expect(window.matchMedia(DESKTOP_QUERY).matches).toBeTrue()
      const grid = (fixture.nativeElement as HTMLElement).querySelector('.menu-import') as HTMLElement
      expect(getComputedStyle(grid).gridTemplateColumns.split(' ').length).toBe(1)
    } finally {
      frame.style.width = before
    }
  })

  it('reads the menu into untouched rows; a name already in the book starts unticked and marked', async () => {
    kitchen.recipes_.set([{ _id: 'r1', nameHebrew: 'מנה 2' } as Recipe])
    await setup()
    expect(cmp.rows_().map((r) => r.state)).toEqual(['idle', 'idle', 'idle'])
    expect(cmp.rows_().map((r) => r.linkedRecipeId)).toEqual([undefined, 'r1', undefined])
    fixture.detectChanges()
    expect(all('menu-import-exists').length).toBe(1)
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

  async function draftFirst(): Promise<void> {
    await setup()
    gemini.generateRecipe.and.callFake(async (p: string) => draftOf(p))
    cmp.onToggle(cmp.rows_()[0])
    await cmp.onDraftAll()
  }

  it('"open in builder" saves the import, hands the draft over with the way back and saves no recipe', async () => {
    await draftFirst()
    const leaveFor = spyOn(TestBed.inject(ReturnToService), 'leaveFor').and.resolveTo(true)
    await cmp.onOpenBuilder(cmp.rows_()[0])
    expect(data.flush).toHaveBeenCalled()
    expect(leaveFor).toHaveBeenCalledWith(['/recipe-builder'], { queryParams: { row: cmp.rows_()[0].id } })
    expect(cmp.rows_()[0].state).toBe('sent')
    expect(data.change.calls.mostRecent().args[0].rows[0].state).toBe('ready')
    expect(TestBed.inject(AiRecipeDraftService).draft()?.nameHebrew).toBe('מנה 1')
    expect(kitchen.saveRecipe).not.toHaveBeenCalled()
  })

  it('opening the builder passes the import source file along with the draft (plan 890)', async () => {
    await draftFirst()
    spyOn(TestBed.inject(ReturnToService), 'leaveFor').and.resolveTo(true)
    ;(cmp as unknown as { sourceFileId_: { set(id: string): void } }).sourceFileId_.set('f-menu')
    await cmp.onOpenBuilder(cmp.rows_()[0])
    expect(TestBed.inject(AiRecipeDraftService).consumeSourceFileId()).toBe('f-menu')
  })

  it('a refused navigation keeps the row ready and drops the handed-over draft', async () => {
    await draftFirst()
    spyOn(TestBed.inject(ReturnToService), 'leaveFor').and.resolveTo(false)
    await cmp.onOpenBuilder(cmp.rows_()[0])
    fixture.detectChanges()
    expect(cmp.rows_()[0].state).toBe('ready')
    expect(fixture.nativeElement.textContent).not.toContain('menu_import_state_sent')
    expect(TestBed.inject(AiRecipeDraftService).draft()).toBeNull()
  })

  it('never asks before leaving, even with a ready draft', async () => {
    await draftFirst()
    expect(cmp.rows_()[0].state).toBe('ready')
    expect(fixture.componentInstance.hasRealChanges()).toBeFalse()
  })

  describe('plan 882: matches', () => {
    const book = ['חומוס ביתי', 'חומוס חם', 'סלט חומוס', 'שקשוקה'].map(
      (nameHebrew, i) => ({ _id: 'r' + i, nameHebrew }) as Recipe
    )

    it('a read row shows up to 3 matches with a % and "create new"', async () => {
      kitchen.recipes_.set(book)
      await setup([{ nameHebrew: 'חומוס' }])
      fixture.detectChanges()
      const matches = all('menu-import-match')
      expect(matches.length).toBe(3)
      expect(matches[0].textContent).toContain('חומוס ביתי · 85%')
      expect(all('menu-import-match-new')[0].textContent).toContain('menu_import_create_new')
      expect(cmp.rows_()[0].linkedRecipeId).toBeUndefined()
    })

    it('choosing a match links the row and it cannot be drafted; "create new" clears it', async () => {
      kitchen.recipes_.set(book)
      await setup([{ nameHebrew: 'חומוס' }])
      cmp.onToggle(cmp.rows_()[0])
      cmp.onChooseMatch(cmp.rows_()[0], 'r1')
      expect(cmp.rows_()[0]).toEqual(jasmine.objectContaining({ linkedRecipeId: 'r1', selected: false }))
      cmp.onToggle(cmp.rows_()[0])
      await cmp.onDraftAll()
      expect(gemini.generateRecipe).not.toHaveBeenCalled()
      fixture.detectChanges()
      expect(all('menu-import-linked')[0].textContent).toContain('menu_import_linked_to')
      cmp.onChooseMatch(cmp.rows_()[0], null)
      expect(cmp.rows_()[0].linkedRecipeId).toBeUndefined()
    })
  })

  describe('plan 882: the kept import', () => {
    const kept = (): MenuImport => ({
      _id: 'imp1',
      businessId: 'biz1',
      createdBy: 'u1',
      createdAt: 1,
      updatedAt: 2,
      fileName: 'menu.jpg',
      done: false,
      rows: [
        { id: 1, name: 'מנה א', description: 'עם קמח', selected: true, state: 'ready', draft: draftOf('מנה א') },
        { id: 2, name: 'מנה ב', description: '', selected: false, state: 'idle' }
      ]
    })

    /** Opens the page again with a kept import, optionally coming back from the builder. */
    async function reopen(query: Record<string, string> = {}): Promise<void> {
      fixture.destroy()
      data.loadOpen.and.resolveTo(kept())
      const route = TestBed.inject(ActivatedRoute)
      route.snapshot = { queryParamMap: convertToParamMap(query) } as ActivatedRoute['snapshot']
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true)
      create()
      await fixture.whenStable()
      fixture.detectChanges()
    }

    it('a restored row is the same row: name, draft and selection', async () => {
      await reopen()
      expect(cmp.rows_().length).toBe(2)
      expect(cmp.rows_()[0]).toEqual(
        jasmine.objectContaining({ id: 1, name: 'מנה א', selected: true, state: 'ready', draft: draftOf('מנה א') })
      )
      expect(data.change).not.toHaveBeenCalled()
    })

    it('?row=<id>&saved=<recipeId> marks that row saved and shows "fixed"', async () => {
      await reopen({ row: '1', saved: 'rec9' })
      expect(cmp.rows_()[0]).toEqual(jasmine.objectContaining({ state: 'saved', fixed: true, savedRecipeId: 'rec9' }))
      expect(all('menu-import-fixed')[0].textContent).toContain('menu_import_fixed')
      expect(data.change.calls.mostRecent().args[0].rows[0].fixed).toBeTrue()
    })

    it('?row=<id> with no saved leaves the row ready', async () => {
      await reopen({ row: '1' })
      expect(cmp.rows_()[0].state).toBe('ready')
      expect(all('menu-import-fixed').length).toBe(0)
    })

    it('a save noted by the builder marks the row fixed', async () => {
      TestBed.inject(ReturnToService).keepDraft('menu-import-saved:1', 'rec7')
      await reopen()
      expect(cmp.rows_()[0]).toEqual(jasmine.objectContaining({ state: 'saved', fixed: true }))
    })

    it('a draft approved on the page is saved but not "fixed"', async () => {
      await reopen()
      await cmp.onApprove(cmp.rows_()[0])
      expect(cmp.rows_()[0].state).toBe('saved')
      expect(cmp.rows_()[0].fixed).toBeUndefined()
    })

    it('"new menu" marks the open import done and empties the page', async () => {
      await reopen()
      cmp.onNewMenu()
      expect(data.change.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ _id: 'imp1', done: true }))
      expect(cmp.rows_()).toEqual([])
    })
  })

  describe('ADR 0041: the printed price', () => {
    const priceBox = (i: number) => all('menu-import-price')[i] as HTMLInputElement
    const type = (i: number, value: string): void => {
      priceBox(i).value = value
      priceBox(i).dispatchEvent(new Event('change'))
      fixture.detectChanges()
    }
    const draftAll = async (): Promise<void> => {
      cmp.rows_().forEach((r) => cmp.onToggle(r))
      await cmp.onDraftAll()
    }

    it('shows the price, keeps a corrected one, and refuses text that is no price', async () => {
      await setup([{ nameHebrew: 'פסטה', price: 58 }, { nameHebrew: 'מרק' }])
      fixture.detectChanges()
      expect([priceBox(0).value, priceBox(1).value]).toEqual(['58', ''])
      type(1, '₪ 32.5')
      expect(cmp.rows_()[1].price).toBe(32.5)
      expect(data.change.calls.mostRecent().args[0].rows.map((r) => r.price)).toEqual([58, 32.5])
      type(0, 'לפי משקל')
      expect([cmp.rows_()[0].price, priceBox(0).value] as unknown[]).toEqual([58, '58'])
      type(0, '')
      expect(cmp.rows_()[0].price).toBeUndefined()
      expect('price' in data.change.calls.mostRecent().args[0].rows[0]).toBeFalse()
    })

    it('puts an approved dish with a price on the restaurant menu, and one without a price not', async () => {
      modules_.set(['ai_create', 'dish_analysis'])
      gemini.generateRecipe.and.callFake(async (p: string) => draftOf(p))
      await setup([{ nameHebrew: 'פסטה', price: 58 }, { nameHebrew: 'מרק' }])
      await draftAll()
      await cmp.onApproveAll()
      expect(menuDishes.addFromRecipe).toHaveBeenCalledOnceWith(
        jasmine.objectContaining({ _id: 'new', nameHebrew: 'פסטה' }),
        58
      )
      expect([cmp.onMenuCount_(), cmp.notOnMenu_()]).toEqual([1, []])
      fixture.detectChanges()
      expect(all('menu-import-on-menu').length).toBe(1)
    })

    it('a dish that did not get on the menu is saved and named', async () => {
      modules_.set(['ai_create', 'dish_analysis'])
      menuDishes.addFromRecipe.and.rejectWith(new Error('down'))
      gemini.generateRecipe.and.callFake(async (p: string) => ({
        ...draftOf(p),
        recipe_type: p === 'ממרח' ? ('preparation' as const) : ('dish' as const)
      }))
      await setup([
        { nameHebrew: 'פסטה', price: 58 },
        { nameHebrew: 'ממרח', price: 20 }
      ])
      await draftAll()
      await cmp.onApproveAll()
      expect(menuDishes.addFromRecipe).toHaveBeenCalledTimes(1)
      expect(cmp.rows_().map((r) => r.state)).toEqual(['saved', 'saved'])
      expect([cmp.onMenuCount_(), cmp.notOnMenu_()]).toEqual([0, ['פסטה', 'ממרח']])
    })

    it('leaves the menu alone when the module is off, or for a member who may not write it', async () => {
      gemini.generateRecipe.and.callFake(async (p: string) => draftOf(p))
      await setup([{ nameHebrew: 'פסטה', price: 58 }])
      await draftAll()
      await cmp.onApprove(cmp.rows_()[0])
      modules_.set(['ai_create', 'dish_analysis'])
      mayWrite = false
      fixture.destroy()
      create()
      await setup([{ nameHebrew: 'מרק', price: 30 }])
      await draftAll()
      await cmp.onApprove(cmp.rows_()[0])
      expect(menuDishes.addFromRecipe).not.toHaveBeenCalled()
      expect(cmp.notOnMenu_()).toEqual([])
    })
  })
})
