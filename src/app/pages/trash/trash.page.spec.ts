import { ComponentFixture, TestBed } from '@angular/core/testing'
import { computed, signal } from '@angular/core'
import { History, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { TrashPage } from './trash.page'
import { TrashService, TRASH_SECTIONS, type TrashItem, type TrashType } from '@services/trash.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'

describe('TrashPage', () => {
  let fixture: ComponentFixture<TrashPage>
  const items = signal<Record<TrashType, TrashItem[]>>({
    dishes: [],
    recipes: [],
    products: [],
    equipment: [],
    venues: [],
    menuEvents: [],
    suppliers: [],
    clients: [],
    menuDesigns: []
  })
  const emptyAll = () =>
    items.set({
      dishes: [],
      recipes: [],
      products: [],
      equipment: [],
      venues: [],
      menuEvents: [],
      suppliers: [],
      clients: [],
      menuDesigns: []
    })

  const trashStub = {
    items: items.asReadonly(),
    sections_: computed(() => TRASH_SECTIONS),
    loadTrash: () => Promise.resolve(),
    restore: jasmine.createSpy('restore'),
    dispose: jasmine.createSpy('dispose'),
    restoreAll: jasmine.createSpy('restoreAll'),
    disposeAll: jasmine.createSpy('disposeAll'),
    restoreFor: jasmine.createSpy('restoreFor')
  }

  const create = async () => {
    sessionStorage.clear()
    await TestBed.configureTestingModule({
      imports: [TrashPage, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, History })],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TrashService, useValue: trashStub },
        { provide: ConfirmModalService, useValue: { open: () => Promise.resolve(false) } }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(TrashPage)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const el = () => fixture.nativeElement as HTMLElement

  it('renders one row per deleted recipe', async () => {
    emptyAll()
    items.update((v) => ({
      ...v,
      recipes: [
        { _id: 'r1', name: 'חומוס', deletedAt: 1 },
        { _id: 'r2', name: 'טחינה', deletedAt: 2 }
      ]
    }))
    await create()
    expect(el().querySelectorAll('.c-list-row').length).toBe(2)
  })

  it('shows one empty state with the trash_empty message when nothing is deleted', async () => {
    emptyAll()
    await create()
    const empties = el().querySelectorAll('app-empty-state')
    expect(empties.length).toBe(1)
    expect(empties[0].textContent).toContain('trash_empty')
    expect(el().querySelectorAll('.c-list-row').length).toBe(0)
  })

  it('plan 901: restore and delete are icon buttons named by aria-label, with no text', async () => {
    emptyAll()
    items.update((v) => ({ ...v, recipes: [{ _id: 'r1', name: 'חומוס', deletedAt: 1 }] }))
    await create()
    const restore = el().querySelector('.c-list-row [data-testid="trash-restore"]') as HTMLButtonElement
    const dispose = el().querySelector('.c-list-row [data-testid="trash-dispose"]') as HTMLButtonElement
    for (const btn of [restore, dispose]) {
      expect(btn.classList).toContain('c-icon-btn')
      expect(btn.textContent?.trim()).toBe('')
      expect(btn.querySelector('lucide-icon')).not.toBeNull()
    }
    expect(restore.getAttribute('aria-label')).toBe('trash_recover')
    expect(dispose.getAttribute('aria-label')).toBe('trash_dispose')
    expect(dispose.classList).toContain('danger')
  })

  it('history opens a modal shell and Escape closes it', async () => {
    emptyAll()
    items.update((v) => ({ ...v, recipes: [{ _id: 'r1', name: 'חומוס', deletedAt: 1 }] }))
    await create()
    expect(el().querySelector('app-modal-shell')).toBeNull()
    const historyBtn = el().querySelector('.c-list-row [data-testid="trash-history"]') as HTMLButtonElement
    historyBtn.click()
    fixture.detectChanges()
    expect(el().querySelector('app-modal-shell')).not.toBeNull()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    fixture.detectChanges()
    expect(el().querySelector('app-modal-shell')).toBeNull()
    expect(el().querySelectorAll('.c-list-row').length).toBe(1)
  })

  it('plan 966: restoring a product with remembered rows says they are linked again', async () => {
    emptyAll()
    items.update((v) => ({ ...v, products: [{ _id: 'p1', name: 'לימון', deletedAt: 1, linkCount: 3 }] }))
    await create()
    const translate = spyOn(TestBed.inject(TranslationService), 'translate').and.returnValue('{n} rows')
    const open = spyOn(TestBed.inject(ConfirmModalService), 'open').and.resolveTo(false)
    await fixture.componentInstance.onRestore('products', 'p1')
    expect(translate).toHaveBeenCalledWith('trash_confirm_restore_product_kept')
    expect(open.calls.mostRecent().args[0]).toBe('3 rows')
  })

  it('plan 979: every row keeps its actions inside one row menu', async () => {
    emptyAll()
    items.update((v) => ({
      ...v,
      recipes: [
        { _id: 'r1', name: 'חומוס', deletedAt: 1 },
        { _id: 'r2', name: 'טחינה', deletedAt: 2 }
      ]
    }))
    await create()
    const rows = Array.from(el().querySelectorAll('.c-list-row'))
    expect(rows.length).toBe(2)
    for (const row of rows) {
      expect(row.querySelectorAll('app-row-actions-menu').length).toBe(1)
      expect(row.querySelector('.actions-cell')).toBeNull()
      const menu = row.querySelector('app-row-actions-menu') as HTMLElement
      for (const id of ['trash-restore', 'trash-dispose', 'trash-history']) {
        expect(menu.querySelector(`[data-testid="${id}"]`)).not.toBeNull()
      }
      expect(menu.querySelector('[data-testid="trash-restore"]')?.getAttribute('aria-label')).toBe('trash_recover')
    }
    spyOn(TestBed.inject(ConfirmModalService), 'open').and.resolveTo(true)
    trashStub.restore.calls.reset()
    const restore = el().querySelector('.c-list-row [data-testid="trash-restore"]') as HTMLButtonElement
    restore.click()
    await fixture.whenStable()
    expect(trashStub.restore).toHaveBeenCalledWith('recipes', 'r1')
  })
})
