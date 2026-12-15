import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { PermissionService } from '@services/permission.service'
import { SourceFileService } from '@services/source-file.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { SourceFileButtonComponent } from './source-file-button.component'

const TEXTS: Record<string, string> = {
  source_file_open: 'קובץ המקור',
  source_file_store_off: 'שמירת קבצים כבויה כאן',
  invoice_file_open_failed: 'לא הצלחנו לפתוח את הקובץ – נסו שוב'
}

describe('SourceFileButtonComponent', () => {
  let fixture: ComponentFixture<SourceFileButtonComponent>
  let open: jasmine.Spy
  let info: jasmine.Spy
  let onSetErrorMsg: jasmine.Spy

  async function setup(options: { owner?: boolean; money?: boolean; openable?: boolean; fileId?: string } = {}) {
    const { owner = true, money = false, openable = true, fileId = 'f1' } = options
    open = jasmine.createSpy('open').and.resolveTo('opened')
    info = jasmine.createSpy('info').and.resolveTo({ openable, name: 'list.csv' })
    onSetErrorMsg = jasmine.createSpy('onSetErrorMsg')
    TestBed.configureTestingModule({
      imports: [SourceFileButtonComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: SourceFileService, useValue: { open, info } },
        { provide: PermissionService, useValue: { can: () => owner } },
        { provide: TranslationService, useValue: { translate: (key: string) => TEXTS[key] ?? key } },
        { provide: UserMsgService, useValue: { onSetErrorMsg } }
      ]
    })
    fixture = TestBed.createComponent(SourceFileButtonComponent)
    fixture.componentRef.setInput('fileId', fileId)
    fixture.componentRef.setInput('money', money)
    await settle()
  }

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await new Promise((resolve) => setTimeout(resolve))
    fixture.detectChanges()
  }

  const button = (): HTMLButtonElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('[data-testid="source-file-button"]')

  it('shows «קובץ המקור» and opens the link on a click', async () => {
    await setup()
    expect(button()?.textContent?.trim()).toBe('קובץ המקור')
    button()!.click()
    await settle()
    expect(open).toHaveBeenCalledOnceWith('f1')
    expect(onSetErrorMsg).not.toHaveBeenCalled()
  })

  it('says the file could not be opened when the link fails, and that storage is off', async () => {
    await setup()
    open.and.resolveTo('failed')
    button()!.click()
    await settle()
    expect(onSetErrorMsg).toHaveBeenCalledWith('לא הצלחנו לפתוח את הקובץ – נסו שוב')
    open.and.resolveTo('off')
    button()!.click()
    await settle()
    expect(onSetErrorMsg).toHaveBeenCalledWith('שמירת קבצים כבויה כאן')
  })

  it('renders nothing without a file', async () => {
    await setup({ fileId: '' })
    expect(button()).toBeNull()
  })

  it('never shows staff a money file, and does not even ask about it', async () => {
    await setup({ owner: false, money: true })
    expect(button()).toBeNull()
    expect(info).not.toHaveBeenCalled()
  })

  it('shows staff another file only when the server says they may open it', async () => {
    await setup({ owner: false })
    expect(button()).not.toBeNull()
  })

  it('hides from staff a file the server refuses them', async () => {
    await setup({ owner: false, openable: false })
    expect(button()).toBeNull()
  })
})
