import { ComponentFixture, TestBed } from '@angular/core/testing'
import { signal, type WritableSignal } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { TaxonomyKindManagerComponent, type TaxonomyRenameEvent } from './taxonomy-kind-manager.component'
import { TranslationService } from '@services/translation.service'
import { UserService } from '@services/user.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TaxonomyStore } from '@services/taxonomy-store.service'

// Plan 468 - the inline rename has Save and Cancel; leaving the field does nothing.
describe('TaxonomyKindManagerComponent inline rename', () => {
  let fixture: ComponentFixture<TaxonomyKindManagerComponent>
  let renamed: TaxonomyRenameEvent[]

  const editing = (): WritableSignal<string | null> =>
    (fixture.componentInstance as unknown as { editingItem_: WritableSignal<string | null> }).editingItem_
  const field = (): HTMLInputElement | null => fixture.nativeElement.querySelector('app-inline-rename-field input')
  const button = (index: number): HTMLButtonElement =>
    fixture.nativeElement.querySelectorAll('app-inline-rename-field button')[index]

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TaxonomyKindManagerComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
        { provide: UserService, useValue: { isLoggedIn: signal(true) } },
        { provide: TaxonomyStore, useValue: { canAdd: () => true } }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(TaxonomyKindManagerComponent)
    fixture.componentRef.setInput('items', ['חם', 'קר'])
    fixture.componentRef.setInput('titleKey', 'metadata_stations_title')
    fixture.componentRef.setInput('icon', 'tag')
    fixture.componentRef.setInput('inlineRename', true)
    renamed = []
    fixture.componentInstance.renamed.subscribe((e) => renamed.push(e))
    fixture.detectChanges()
    editing().set('קר')
    fixture.detectChanges()
  })

  it('shows the rename field with a save and a cancel button in place of the chip', () => {
    expect(field()?.value).toBe('קר')
    expect(button(0).textContent?.trim()).toBe('save')
    expect(button(1).textContent?.trim()).toBe('cancel')
  })

  it('Save closes the field and emits renamed with the new text', () => {
    field()!.value = 'קרח'
    field()!.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    button(0).click()
    fixture.detectChanges()
    expect(renamed).toEqual([{ item: 'קר', value: 'קרח' }])
    expect(field()).toBeNull()
  })

  it('Cancel closes the field and emits nothing', () => {
    field()!.value = 'קרח'
    button(1).click()
    fixture.detectChanges()
    expect(renamed).toEqual([])
    expect(field()).toBeNull()
  })

  it('leaving the field (blur) keeps it open and emits nothing', () => {
    field()!.value = 'קרח'
    field()!.dispatchEvent(new FocusEvent('blur'))
    fixture.detectChanges()
    expect(renamed).toEqual([])
    expect(field()).not.toBeNull()
  })
})

describe('TaxonomyKindManagerComponent for staff (plan 918)', () => {
  it('locks the add field and button, says why on locked chips, and Enter adds nothing', async () => {
    const canAdd = signal(false)
    await TestBed.configureTestingModule({
      imports: [TaxonomyKindManagerComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
        { provide: UserService, useValue: { isLoggedIn: signal(true) } },
        { provide: TaxonomyStore, useValue: { canAdd } }
      ]
    }).compileComponents()
    const fixture = TestBed.createComponent(TaxonomyKindManagerComponent)
    fixture.componentRef.setInput('items', ['grill'])
    fixture.componentRef.setInput('titleKey', 'metadata_stations_title')
    fixture.componentRef.setInput('icon', 'tag')
    fixture.componentRef.setInput('lockReason', () => 'taxonomy_shared_admin_only')
    const added: unknown[] = []
    fixture.componentInstance.added.subscribe((e) => added.push(e))
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    const input = host.querySelector<HTMLInputElement>('.input-group input')!
    const button = host.querySelector<HTMLButtonElement>('.input-group button')!

    expect(input.readOnly).toBeTrue()
    expect(input.getAttribute('aria-disabled')).toBe('true')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(host.querySelector('.is-locked lucide-icon')?.getAttribute('aria-label')).toBe('no_permission')
    button.click()
    input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }))
    expect(added).toEqual([])

    canAdd.set(true)
    fixture.detectChanges()
    expect(input.readOnly).toBeFalse()
    expect(host.querySelector('.is-locked lucide-icon')?.getAttribute('aria-label')).toBe('taxonomy_shared_admin_only')
    button.click()
    expect(added.length).toBe(1)
  })
})

describe('TaxonomyKindManagerComponent unsaved text (plan 785)', () => {
  let fixture: ComponentFixture<TaxonomyKindManagerComponent>
  let ask: jasmine.Spy

  beforeEach(async () => {
    ask = jasmine.createSpy('open').and.resolveTo(false)
    await TestBed.configureTestingModule({
      imports: [TaxonomyKindManagerComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
        { provide: UserService, useValue: { isLoggedIn: signal(true) } },
        { provide: TaxonomyStore, useValue: { canAdd: () => true } },
        { provide: ConfirmModalService, useValue: { open: ask } }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(TaxonomyKindManagerComponent)
    fixture.componentRef.setInput('items', ['grill'])
    fixture.componentRef.setInput('titleKey', 'metadata_stations_title')
    fixture.componentRef.setInput('icon', 'tag')
    fixture.componentRef.setInput('inlineRename', true)
    fixture.componentRef.setInput('renameValue', (item: string) => `${item}-label`)
    fixture.detectChanges()
  })

  const card = (): TaxonomyKindManagerComponent => fixture.componentInstance
  const type = (selector: string, value: string): void => {
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(selector)!
    input.value = value
    input.dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }
  const openRename = (): void => {
    ;(card() as unknown as { onMenuEdit(item: string): void }).onMenuEdit('grill')
    fixture.detectChanges()
  }

  it('has nothing unsaved as it opens, and leaving asks nothing', async () => {
    expect(card().hasRealChanges()).toBeFalse()
    expect(await card().confirmLeave()).toBeTrue()
    expect(ask).not.toHaveBeenCalled()
  })

  it('counts text left in the add field and asks before leaving', async () => {
    type('.input-group input', 'oven')
    expect(card().hasRealChanges()).toBeTrue()
    expect(await card().confirmLeave()).toBeFalse()
    expect(ask).toHaveBeenCalledOnceWith('unsaved_changes_confirm', {
      variant: 'warning',
      saveLabel: 'leave_without_saving'
    })
  })

  it('counts a changed name in the open rename field, not the name it opened with and not an empty one', () => {
    openRename()
    expect(card().hasRealChanges()).toBeFalse()
    type('app-inline-rename-field input', 'oven')
    expect(card().hasRealChanges()).toBeTrue()
    type('app-inline-rename-field input', '  ')
    expect(card().hasRealChanges()).toBeFalse()
  })

  it('forgets the rename once it is cancelled', () => {
    openRename()
    type('app-inline-rename-field input', 'oven')
    ;(fixture.nativeElement as HTMLElement)
      .querySelectorAll<HTMLButtonElement>('app-inline-rename-field button')[1]
      .click()
    fixture.detectChanges()
    expect(card().hasRealChanges()).toBeFalse()
  })
})
