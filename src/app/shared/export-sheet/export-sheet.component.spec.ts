import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { LucideAngularModule } from 'lucide-angular'
import { ExportSheetComponent, type ExportSheetAction, type ExportSheetGroup } from './export-sheet.component'
import { TranslationService } from '@services/translation.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

describe('ExportSheetComponent', () => {
  let fixture: ComponentFixture<ExportSheetComponent>
  let component: ExportSheetComponent

  const groups: ExportSheetGroup[] = [
    {
      titleKey: 'g1',
      icon: 'clipboard-list',
      items: [
        { id: 'a', labelKey: 'label_a', view: true, export: true },
        { id: 'b', labelKey: 'label_b', view: true, export: false }
      ]
    },
    { titleKey: 'g2', icon: 'package', items: [{ id: 'c', view: true, export: true }] }
  ]

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    await TestBed.configureTestingModule({
      imports: [ExportSheetComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()
    fixture = TestBed.createComponent(ExportSheetComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('groups', groups)
    fixture.componentRef.setInput('wide', [{ id: 'print', labelKey: 'recipe_print', icon: 'printer' }])
  })

  function open(): void {
    fixture.componentRef.setInput('open', true)
    fixture.detectChanges()
  }

  it('renders one group per entry with a row per item and only the buttons the item allows', () => {
    open()
    const el = fixture.nativeElement as HTMLElement
    expect(el.querySelectorAll('.mes-group-title').length).toBe(2)
    const rows = el.querySelectorAll('.mes-row')
    expect(rows.length).toBe(3)
    expect(rows[0].querySelectorAll('.mes-action').length).toBe(2)
    expect(rows[1].querySelectorAll('.mes-action').length).toBe(1)
    expect(rows[1].textContent).toContain('label_b')
  })

  it('emits close first and then action with the id and the kind', () => {
    open()
    const calls: string[] = []
    component.close.subscribe(() => calls.push('close'))
    component.action.subscribe((a: ExportSheetAction) => calls.push(`${a.id}:${a.kind}`))
    const actions = fixture.debugElement.queryAll(By.css('.mes-action'))
    ;(actions[0].nativeElement as HTMLElement).click()
    ;(actions[1].nativeElement as HTMLElement).click()
    ;(actions[actions.length - 1].nativeElement as HTMLElement).click()
    expect(calls).toEqual(['close', 'a:view', 'close', 'a:export', 'close', 'print:run'])
  })

  it('emits close on backdrop click and on Escape only while open', () => {
    const spy = jasmine.createSpy('close')
    component.close.subscribe(spy)
    fixture.detectChanges()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(spy).not.toHaveBeenCalled()
    open()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(spy).toHaveBeenCalledTimes(1)
    ;(fixture.debugElement.query(By.css('.mes-backdrop')).nativeElement as HTMLElement).click()
    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('is inert and aria-hidden while closed, and neither when open', () => {
    fixture.detectChanges()
    const sheet = fixture.debugElement.query(By.css('.mes-sheet')).nativeElement as HTMLElement
    expect(sheet.hasAttribute('inert')).toBeTrue()
    expect(sheet.getAttribute('aria-hidden')).toBe('true')
    open()
    expect(sheet.hasAttribute('inert')).toBeFalse()
    expect(sheet.hasAttribute('aria-hidden')).toBeFalse()
  })
})
