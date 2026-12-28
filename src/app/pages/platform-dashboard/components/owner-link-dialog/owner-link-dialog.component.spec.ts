import { HttpErrorResponse } from '@angular/common/http'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { LoggingService } from '@services/logging.service'
import { PlatformAdminService, type OwnerLinkState } from '@services/platform-admin.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { OwnerLinkDialogComponent } from './owner-link-dialog.component'

const LINK = 'https://app.example/join/secret-token'
const OPEN: OwnerLinkState = { createdAt: 1, expiresAt: Date.now() + 86_400_000, status: 'pending' }

describe('OwnerLinkDialogComponent (ADR 0041)', () => {
  let fixture: ComponentFixture<OwnerLinkDialogComponent>
  let admin: jasmine.SpyObj<PlatformAdminService>
  let logged: unknown[]

  const find = <T extends HTMLElement>(testId: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`)
  const settle = async (): Promise<void> => {
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const press = async (testId: string): Promise<void> => {
    find(testId)?.click()
    await settle()
  }

  async function setup(open: OwnerLinkState | null): Promise<void> {
    logged = []
    admin = jasmine.createSpyObj('PlatformAdminService', ['getOwnerLink', 'makeOwnerLink', 'cancelOwnerLink'])
    admin.getOwnerLink.and.resolveTo(open)
    admin.makeOwnerLink.and.resolveTo({ link: LINK, open: OPEN })
    admin.cancelOwnerLink.and.resolveTo()
    TestBed.configureTestingModule({
      imports: [OwnerLinkDialogComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: PlatformAdminService, useValue: admin },
        { provide: LoggingService, useValue: { error: (entry: unknown) => logged.push(entry) } },
        { provide: UserMsgService, useValue: { onSetSuccessMsg: () => undefined } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
    fixture = TestBed.createComponent(OwnerLinkDialogComponent)
    fixture.componentRef.setInput('businessId', 'b9')
    fixture.componentRef.setInput('kitchenName', 'Demo bistro')
    fixture.detectChanges()
    await settle()
  }

  it('makes a link, shows it once and copies it', async () => {
    await setup(null)
    expect(find('owner-link-state')).toBeNull()
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo()
    await press('owner-link-make')
    expect(find<HTMLInputElement>('owner-link-value')?.value).toBe(LINK)
    await press('owner-link-copy')
    expect(write).toHaveBeenCalledOnceWith(LINK)
  })

  it('a refused copy leaves the link to copy by hand', async () => {
    await setup(null)
    spyOn(navigator.clipboard, 'writeText').and.rejectWith(new Error('denied'))
    await press('owner-link-make')
    await press('owner-link-copy')
    expect(find('owner-link-error')?.textContent).toContain('owner_link_copy_by_hand')
  })

  it('an open link is told but never shown again, and can be ended', async () => {
    await setup(OPEN)
    expect(find('owner-link-state')?.textContent).toContain('owner_link_open_until')
    expect(find('owner-link-value')).toBeNull()
    await press('owner-link-cancel')
    expect(admin.cancelOwnerLink).toHaveBeenCalledOnceWith('b9')
    expect(find('owner-link-state')).toBeNull()
  })

  it('a kitchen that was taken meanwhile is told, and no address reaches the log', async () => {
    await setup(null)
    admin.makeOwnerLink.and.rejectWith(new HttpErrorResponse({ status: 409, url: LINK }))
    await press('owner-link-make')
    expect(find('owner-link-error')?.textContent).toContain('kitchen_already_taken')
    expect(JSON.stringify(logged)).not.toContain('secret-token')
  })
})
