import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing'
import { TOOLTIP_HOVER_DELAY_MS, TOOLTIP_TAP_QUERY } from 'src/app/shared/tooltip/tooltip.directive'
import { HttpErrorResponse } from '@angular/common/http'
import { Component, signal, WritableSignal } from '@angular/core'
import { provideRouter } from '@angular/router'
import { CirclePause, LucideAngularModule, QrCode, Settings } from 'lucide-angular'
import { FrontdeskSettingsPage } from './frontdesk-settings.page'
import { DataExportCardComponent } from './components/data-export-card/data-export-card.component'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { FrontDeskProfileDataService } from '@services/front-desk-profile-data.service'
import { ModuleService } from '@services/module.service'
import { PermissionService } from '@services/permission.service'
import { StorageService } from '@services/async-storage.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { templateFor } from '@schemas/front-desk-templates'
import type { FrontDeskProfile } from '@models/front-desk-profile.model'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

@Component({ selector: 'app-data-export-card', standalone: true, template: '' })
class StubExportCardComponent {}

const profile = (): FrontDeskProfile =>
  ({
    _id: 'p1',
    ...templateFor('catering'),
    slug: 'my-place',
    displayName: 'המקום'
  }) as unknown as FrontDeskProfile

describe('FrontdeskSettingsPage (plan 553)', () => {
  let fixture: ComponentFixture<FrontdeskSettingsPage>
  let profile_: WritableSignal<FrontDeskProfile | null>
  let data: {
    createFromTemplate: jasmine.Spy
    save: jasmine.Spy
    setConfirmMode: jasmine.Spy
    setAssistantLevel: jasmine.Spy
    setStatus: jasmine.Spy
  }
  let confirmOpen: jasmine.Spy
  let userMsg: jasmine.SpyObj<UserMsgService>
  let loadPending = false

  type Internals = {
    hasRealChanges: () => boolean
    patch: (c: object) => void
    save: () => Promise<void>
    create: () => Promise<void>
    newType_: WritableSignal<string>
    newName_: WritableSignal<string>
    newSlug_: WritableSignal<string>
    createSlugTaken_: () => boolean
    slugTaken_: () => boolean
    setKind: (k: string, c: unknown) => void
  }
  const cmp = (): Internals => fixture.componentInstance as unknown as Internals
  const el = (): HTMLElement => fixture.nativeElement
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function setup(initial: FrontDeskProfile | null, owner = true, tables = false): Promise<void> {
    profile_ = signal(initial)
    data = {
      setConfirmMode: jasmine.createSpy('setConfirmMode').and.resolveTo(true),
      setAssistantLevel: jasmine.createSpy('setAssistantLevel').and.resolveTo({ ok: true }),
      setStatus: jasmine.createSpy('setStatus').and.resolveTo({ ok: true }),
      createFromTemplate: jasmine.createSpy('create').and.resolveTo(profile()),
      save: jasmine.createSpy('save').and.callFake(async (p: FrontDeskProfile) => p)
    }
    confirmOpen = jasmine.createSpy('open').and.resolveTo(true)
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])
    TestBed.configureTestingModule({
      imports: [
        FrontdeskSettingsPage,
        LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, Settings, QrCode, CirclePause })
      ],
      providers: [
        provideRouter([]),
        {
          provide: FrontDeskProfileDataService,
          useValue: {
            profile_,
            ensureLoaded: () => (loadPending ? new Promise<void>(() => undefined) : Promise.resolve()),
            reloadFromStorage: () => (loadPending ? new Promise<void>(() => undefined) : Promise.resolve()),
            ...data
          }
        },
        { provide: ModuleService, useValue: { has: (k: string) => tables || k !== 'tables' } },
        { provide: PermissionService, useValue: { can: () => owner } },
        { provide: StorageService, useValue: { query: () => Promise.resolve([]) } },
        { provide: TranslationService, useValue: { translate: (k: string | undefined) => k ?? '' } },
        { provide: UserMsgService, useValue: userMsg },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } }
      ]
    })
    TestBed.overrideComponent(FrontdeskSettingsPage, {
      remove: { imports: [DataExportCardComponent] },
      add: { imports: [StubExportCardComponent] }
    })
    fixture = TestBed.createComponent(FrontdeskSettingsPage)
    await settle()
  }

  it('shows one app-loader while the profile loads (plan 708)', async () => {
    loadPending = true
    try {
      await setup(null)
      expect(el().querySelectorAll('app-loader').length).toBe(1)
    } finally {
      loadPending = false
    }
  })

  it('shows the type picker when there is no profile', async () => {
    await setup(null)
    expect(el().querySelector('[data-testid="type-picker"]')).not.toBeNull()
  })

  it('creates the profile from the catering template with the name and slug', async () => {
    await setup(null)
    cmp().newType_.set('catering')
    cmp().newName_.set('הקייטרינג')
    cmp().newSlug_.set('my-catering')
    await cmp().create()
    expect(data.createFromTemplate).toHaveBeenCalledOnceWith('catering', 'my-catering', 'הקייטרינג')
    expect(Object.keys(templateFor('catering').requestKinds).length).toBeGreaterThan(0)
  })

  it('does not create with an invalid slug', async () => {
    await setup(null)
    cmp().newType_.set('catering')
    cmp().newName_.set('x')
    cmp().newSlug_.set('Bad Slug')
    await cmp().create()
    expect(data.createFromTemplate).not.toHaveBeenCalled()
  })

  it('shows the slug-taken error when create answers 409 SLUG_TAKEN', async () => {
    await setup(null)
    data.createFromTemplate.and.rejectWith(
      new HttpErrorResponse({ status: 409, error: { error: 'SLUG_TAKEN', messageKey: 'fd_slug_taken' } })
    )
    cmp().newType_.set('catering')
    cmp().newName_.set('x')
    cmp().newSlug_.set('taken-slug')
    await cmp().create()
    await settle()
    expect(cmp().createSlugTaken_()).toBeTrue()
    expect(el().textContent).toContain('fd_slug_taken')
  })

  it('hasRealChanges is true after an edit and false after a save', async () => {
    await setup(profile())
    expect(cmp().hasRealChanges()).toBeFalse()
    cmp().patch({ displayName: 'שם חדש' })
    expect(cmp().hasRealChanges()).toBeTrue()
    await cmp().save()
    expect(data.save).toHaveBeenCalledTimes(1)
    const body = data.save.calls.mostRecent().args[0]
    expect(body.displayName).toBe('שם חדש')
    expect('status' in body).toBeFalse()
    expect('whatsapp' in body).toBeFalse()
    expect(cmp().hasRealChanges()).toBeFalse()
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('fd_settings_saved')
  })

  it('shows the slug-taken error on the slug field when save answers 409', async () => {
    await setup(profile())
    data.save.and.rejectWith(new HttpErrorResponse({ status: 409, error: { error: 'SLUG_TAKEN' } }))
    cmp().patch({ slug: 'someone-else' })
    await cmp().save()
    await settle()
    expect(cmp().slugTaken_()).toBeTrue()
    expect(cmp().hasRealChanges()).toBeTrue()
  })

  it('blocks the save when the minimum party is above the maximum', async () => {
    await setup(profile())
    const kind = Object.keys(profile().requestKinds)[0]
    const config = profile().requestKinds[kind as 'table']!
    cmp().setKind(kind, { ...config, enabled: true, rules: { minPartySize: 10, maxPartySize: 5 } })
    await cmp().save()
    expect(data.save).not.toHaveBeenCalled()
  })

  it('a staff member sees every control locked with its reason and no save button (plan 747)', async () => {
    await setup(profile(), false)
    expect(el().querySelector('[data-testid="save"]')).toBeNull()
    expect(el().querySelector('[data-testid="owner-only"]')).not.toBeNull()
    const group = el().querySelector('fieldset.fs-fieldset') as HTMLElement
    // Every control outside the hours editor says why itself; the editor is inert inside a wrapper that says why.
    const controls = Array.from(group.querySelectorAll<HTMLElement>('input, textarea, button')).filter(
      (c) => !c.closest('app-hours-editor')
    )
    expect(controls.length).toBeGreaterThan(10)
    const open = controls.filter(
      (c) => c.getAttribute('aria-disabled') !== 'true' && !(c as HTMLButtonElement).disabled
    )
    expect(open.map((c) => c.outerHTML.slice(0, 80))).toEqual([])
    const hours = group.querySelector('app-hours-editor') as HTMLElement
    expect(hours.hasAttribute('inert')).toBeTrue()
    expect(hours.parentElement?.getAttribute('aria-disabled')).toBe('true')
    const name = group.querySelector('#fd-name') as HTMLInputElement
    expect(name.readOnly).toBeTrue()
    expect(cmp().hasRealChanges()).toBeFalse()
    ;(group.querySelector('.c-chip--toggle input[type="checkbox"]') as HTMLInputElement).click()
    fixture.detectChanges()
    expect(cmp().hasRealChanges()).toBeFalse()
  })

  it('the owner sees no locked control', async () => {
    await setup(profile())
    expect(el().querySelector('#fd-name')?.getAttribute('aria-disabled')).toBeNull()
    expect(el().querySelector('[data-testid="copy-link"]')?.getAttribute('aria-disabled')).toBeNull()
    expect(el().querySelector('app-hours-editor')?.hasAttribute('inert')).toBeFalse()
  })

  describe('failures and confirms say their action (plan 997)', () => {
    const click = async (id: string) => {
      ;(el().querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click()
      await settle()
    }
    const stubClipboard = (writeText: () => Promise<void>) =>
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    afterEach(() => delete (navigator as unknown as { clipboard?: unknown }).clipboard)

    it('a refused copy says the copy failed', async () => {
      await setup(profile())
      stubClipboard(() => Promise.reject(new Error('denied')))
      await click('copy-link')
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith('copy_failed')
    })

    it('an accepted copy says the link was copied', async () => {
      await setup(profile())
      stubClipboard(() => Promise.resolve())
      await click('copy-link')
      expect(userMsg.onSetSuccessMsg).toHaveBeenCalledOnceWith('fd_link_copied')
      expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
    })

    it('discard names its action; declined keeps the edit, accepted removes it', async () => {
      await setup(profile())
      cmp().patch({ displayName: 'שם חדש' })
      await settle()
      confirmOpen.and.resolveTo(false)
      await click('discard')
      expect(confirmOpen).toHaveBeenCalledOnceWith('fd_discard_confirm', { saveLabel: 'undo_changes' })
      expect(cmp().hasRealChanges()).toBeTrue()
      confirmOpen.and.resolveTo(true)
      await click('discard')
      expect(cmp().hasRealChanges()).toBeFalse()
    })
  })

  describe('table service (plan 667)', () => {
    const withService = (): FrontDeskProfile =>
      ({ ...profile(), tableService: { confirmMode: 'auto', holdMinutes: 20 } }) as unknown as FrontDeskProfile

    it('without the tables module renders no card and no QR block, and saves no tableService', async () => {
      await setup(profile())
      expect(el().querySelector('[data-testid="table-service-card"]')).toBeNull()
      expect(el().querySelector('[data-testid="booking-qr"]')).toBeNull()
      cmp().patch({ displayName: 'שם חדש' })
      await cmp().save()
      expect('tableService' in data.save.calls.mostRecent().args[0]).toBeFalse()
    })

    it('with the tables module renders the card and the QR block', async () => {
      await setup(profile(), true, true)
      expect(el().querySelector('[data-testid="table-service-card"]')).not.toBeNull()
      expect(el().querySelector('[data-testid="booking-qr"]')).not.toBeNull()
      expect(el().querySelector('[data-testid="print-qr"]')).not.toBeNull()
    })

    it('saves the edited fields with the profile current confirmMode', async () => {
      await setup(withService(), true, true)
      const d = (cmp() as unknown as { draft_: () => { tableService: object } }).draft_()
      cmp().patch({ tableService: { ...d.tableService, bufferMinutes: 10 } })
      await cmp().save()
      const body = data.save.calls.mostRecent().args[0]
      expect(body.tableService.bufferMinutes).toBe(10)
      expect(body.tableService.holdMinutes).toBe(20)
      expect(body.tableService.confirmMode).toBe('auto')
    })

    it('blocks the save on an invalid table setting', async () => {
      await setup(profile(), true, true)
      const d = (cmp() as unknown as { draft_: () => { tableService: object } }).draft_()
      cmp().patch({ tableService: { ...d.tableService, holdMinutes: 4 } })
      await cmp().save()
      expect(data.save).not.toHaveBeenCalled()
    })

    it('the switch is saved by its own call and is not an unsaved change', async () => {
      await setup(profile(), true, true)
      const sw = el().querySelector('[data-testid="confirm-mode-switch"]') as HTMLInputElement
      sw.click()
      await settle()
      expect(data.setConfirmMode).toHaveBeenCalledOnceWith('auto')
      expect(data.save).not.toHaveBeenCalled()
      expect(cmp().hasRealChanges()).toBeFalse()
      expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('fd_ts_mode_saved')
    })

    it('a failed switch shows the error toast', async () => {
      await setup(profile(), true, true)
      data.setConfirmMode.and.resolveTo(false)
      ;(el().querySelector('[data-testid="confirm-mode-switch"]') as HTMLInputElement).click()
      await settle()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('save_failed')
    })

    it('staff see the switch disabled', async () => {
      await setup(profile(), false, true)
      expect(
        (el().querySelector('[data-testid="confirm-mode-switch"]') as HTMLInputElement).disabled ||
          (el().querySelector('[data-testid="confirm-mode-switch"]') as HTMLInputElement).getAttribute(
            'aria-disabled'
          ) === 'true'
      ).toBeTrue()
    })
  })

  describe('status switch (plan 932)', () => {
    const withStatus = (status: string): FrontDeskProfile => ({ ...profile(), status }) as unknown as FrontDeskProfile
    const sw = () => el().querySelector('[data-testid="status-switch"] input') as HTMLInputElement
    const isOff = (i: HTMLInputElement) => i.disabled || i.getAttribute('aria-disabled') === 'true'

    it('is off for draft, on for pilot and active; the old admin-only line is gone', async () => {
      await setup(withStatus('draft'))
      expect(sw().checked).toBeFalse()
      expect(el().textContent).not.toContain('fd_status_admin')
      for (const status of ['pilot', 'active']) {
        profile_.set(withStatus(status))
        await settle()
        expect(sw().checked).toBeTrue()
      }
    })

    it('the owner turns it on and sees the saved message', async () => {
      await setup(withStatus('draft'))
      data.setStatus.and.callFake(async () => {
        profile_.set(withStatus('active'))
        return { ok: true }
      })
      sw().click()
      await settle()
      expect(data.setStatus).toHaveBeenCalledOnceWith(true)
      expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('fd_status_saved_on')
    })

    it('a refusal shows the error toast and the switch stays as stored', async () => {
      await setup(withStatus('draft'))
      data.setStatus.and.resolveTo({ ok: false, code: 'error' })
      sw().click()
      await settle()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('save_failed')
      expect(sw().checked).toBeFalse()
    })

    it('staff see it disabled', async () => {
      await setup(withStatus('draft'), false)
      expect(isOff(sw())).toBeTrue()
    })

    describe('the hint of the switch', () => {
      const chip = () => el().querySelector('[data-testid="status-switch"]') as HTMLElement
      const boxes = () => Array.from(document.body.querySelectorAll('.c-tooltip'))
      const shown = () => boxes().map((b) => b.textContent?.trim())

      beforeEach(async () => {
        await setup(withStatus('draft'))
        document.body.appendChild(el())
      })
      afterEach(() => {
        fixture.destroy()
        el().remove()
        boxes().forEach((b) => b.remove())
      })

      it('shows on keyboard focus of the switch and closes on blur', () => {
        sw().focus()
        expect(shown()).toEqual(['fd_status_switch_hint'])
        sw().blur()
        expect(shown()).toEqual([])
      })

      it('shows when the mouse hovers the chip', fakeAsync(() => {
        chip().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
        tick(TOOLTIP_HOVER_DELAY_MS)
        expect(shown()).toEqual(['fd_status_switch_hint'])
        chip().dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
        expect(shown()).toEqual([])
      }))

      it('a tap on the chip opens it and it stays open', () => {
        const real = window.matchMedia.bind(window)
        spyOn(window, 'matchMedia').and.callFake((query: string) =>
          query === TOOLTIP_TAP_QUERY ? ({ matches: true } as MediaQueryList) : real(query)
        )
        chip().dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }))
        chip().click()
        expect(data.setStatus).toHaveBeenCalledOnceWith(true)
        expect(shown()).toEqual(['fd_status_switch_hint'])
      })
    })

    it('a suspended page shows it disabled', async () => {
      await setup(withStatus('suspended'))
      expect(isOff(sw())).toBeTrue()
      sw().click()
      await settle()
      expect(data.setStatus).not.toHaveBeenCalled()
    })
  })

  describe('assistant level (plan 734)', () => {
    const withLevel = (level: 0 | 1 | 2, status = 'pilot'): FrontDeskProfile => {
      const p = profile()
      return { ...p, status, assistant: { ...p.assistant, level } } as unknown as FrontDeskProfile
    }
    const choice = (n: number) => el().querySelector(`[data-testid="assistant-level-${n}"] input`) as HTMLInputElement
    const text = (id: string) => el().querySelector(`[data-testid="${id}"]`)?.textContent?.trim()

    it('shows two choices with a hint each; level 1 asks first, then saves', async () => {
      await setup(withLevel(0))
      expect(choice(0).checked).toBeTrue()
      expect(choice(1).disabled || choice(1).getAttribute('aria-disabled') === 'true').toBeFalse()
      expect(text('assistant-level-hint-0')).toBe('fd_assistant_choice_0_hint')
      expect(text('assistant-level-hint-1')).toBe('fd_assistant_choice_1_hint')
      choice(1).click()
      await settle()
      expect(confirmOpen).toHaveBeenCalledOnceWith('fd_assistant_level_confirm')
      expect(data.setAssistantLevel).toHaveBeenCalledOnceWith(1)
      expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('fd_assistant_level_saved')
    })

    it('a declined confirm saves nothing and keeps the stored choice selected', async () => {
      await setup(withLevel(0))
      confirmOpen.and.resolveTo(false)
      choice(1).click()
      await settle()
      expect(data.setAssistantLevel).not.toHaveBeenCalled()
      expect(choice(0).checked).toBeTrue()
      expect(choice(1).checked).toBeFalse()
    })

    it('lowering saves at once with no confirm', async () => {
      await setup(withLevel(1))
      choice(0).click()
      await settle()
      expect(confirmOpen).not.toHaveBeenCalled()
      expect(data.setAssistantLevel).toHaveBeenCalledOnceWith(0)
    })

    it('a refusal shows the error toast', async () => {
      await setup(withLevel(0))
      data.setAssistantLevel.and.resolveTo({ ok: false, code: 'LEVEL_LOCKED' })
      choice(1).click()
      await settle()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('fd_assistant_level_locked')
    })

    it('a suspended front desk cannot be raised and says why', async () => {
      await setup(withLevel(0, 'suspended'))
      expect(choice(1).disabled || choice(1).getAttribute('aria-disabled') === 'true').toBeTrue()
      expect(text('assistant-level-locked')).toBe('fd_assistant_level_locked')
    })

    it('staff see both choices disabled', async () => {
      await setup(withLevel(0), false)
      expect(choice(0).disabled || choice(0).getAttribute('aria-disabled') === 'true').toBeTrue()
      expect(choice(1).disabled || choice(1).getAttribute('aria-disabled') === 'true').toBeTrue()
    })

    it('a reserved level 2 shows read-only with no choices', async () => {
      await setup(withLevel(2))
      expect(choice(0)).toBeNull()
      expect(el().querySelector('[data-testid="card-assistant"]')?.textContent).toContain('fd_assistant_level_2')
      expect(el().querySelector('[data-testid="card-assistant"]')?.textContent).toContain('fd_assistant_level_admin')
    })
  })

  it('a staff member without a profile sees the empty state', async () => {
    await setup(null, false)
    expect(el().querySelector('[data-testid="no-profile-staff"]')).not.toBeNull()
    expect(el().querySelector('[data-testid="type-picker"]')).toBeNull()
  })
})
