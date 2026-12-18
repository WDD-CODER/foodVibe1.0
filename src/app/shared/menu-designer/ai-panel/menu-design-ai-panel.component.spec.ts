import { HttpErrorResponse } from '@angular/common/http'
import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { SupportService } from '@services/support.service'
import { ImageUp, LucideAngularModule } from 'lucide-angular'
import { of, throwError } from 'rxjs'
import type { MenuDesignFromImageResponse, MenuDesignFromWordsResponse } from '@schemas/ai-menu-design.schema'
import type { MenuDesignDraft } from '@schemas/entities/menu-design.schema'
import { baseDesign, newDesign } from '@schemas/menu-design/menu-base-templates'
import type { ModuleKey } from '@schemas/modules-pure'
import { CloudinaryService } from '@services/cloudinary.service'
import { LoggingService } from '@services/logging.service'
import { MenuDesignAiService, MenuDesignImageTooLargeError } from '@services/menu-design-ai.service'
import { ModuleService } from '@services/module.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { MenuDesignerComponent } from '../menu-designer.component'
import { By } from '@angular/platform-browser'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

/** The text the shared tooltip on this element carries (what the browser `title` used to hold). */
function tipOf(fixture: ComponentFixture<unknown>, el: Element | null | undefined): string | null {
  const found = fixture.debugElement.queryAll(By.directive(TooltipDirective)).find((d) => d.nativeElement === el)
  const value = found?.injector.get(TooltipDirective).appTooltip()
  return typeof value === 'string' ? value : null
}

const LOGO = 'https://res.cloudinary.com/demo/image/upload/logo.png'
const CLEANED = 'https://res.cloudinary.com/demo/image/upload/cleaned.png'

/** The chef's draft: its logo and texts stay through a pick. */
const mine = (): MenuDesignDraft => ({
  ...baseDesign('classic'),
  logo: { url: LOGO, size: 'l', placement: 'top' },
  fixedTexts: { businessName: 'מסעדת הים' }
})

/** A server answer with a picture: the picture and a design that waits for its address. */
const answer = (title = '#ffcc00', base64 = 'aGVsbG8='): MenuDesignFromImageResponse => ({
  image: { mimeType: 'image/png', base64 },
  draft: {
    ...newDesign(),
    colors: { ...newDesign().colors, title },
    background: {
      kind: 'image',
      imageUrl: 'https://res.cloudinary.com/pending-upload/menu-background',
      imageFit: 'cover',
      veil: 0
    },
    origin: 'ai'
  }
})

/** The two pictures of a description: "one" and "two" in base64. */
const twoChoices = (): MenuDesignFromWordsResponse['choices'] => [answer('#111111', 'b25l'), answer('#aa0000', 'dHdv')]

/** The design the designer holds after the picture of `from` was picked. */
const picked = (from: MenuDesignFromImageResponse): MenuDesignDraft => ({
  ...from.draft,
  background: { kind: 'image', imageUrl: CLEANED, imageFit: 'cover', veil: 0 },
  logo: mine().logo,
  fixedTexts: mine().fixedTexts
})

/** The panel and the change box, inside the designer that hosts them and holds the way back. */
describe('MenuDesignAiPanelComponent in the designer', () => {
  let fixture: ComponentFixture<MenuDesignerComponent>
  let ai: jasmine.SpyObj<MenuDesignAiService>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let cloudinary: jasmine.SpyObj<CloudinaryService>
  let support: jasmine.SpyObj<SupportService>
  const modules = signal<readonly ModuleKey[]>([])

  const el = <T extends HTMLElement = HTMLElement>(selector: string): T => fixture.nativeElement.querySelector(selector)
  const all = (selector: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(selector))
  const design = (): MenuDesignDraft => fixture.componentInstance.design()
  const preview = (): string => el<HTMLIFrameElement>('.menu-designer__preview iframe').srcdoc
  const suggest = (): HTMLButtonElement => el<HTMLButtonElement>('[data-testid="menu-design-ai-suggest"]')
  const apply = (): HTMLButtonElement => el<HTMLButtonElement>('[data-testid="menu-design-ai-apply"]')
  const undo = (): HTMLButtonElement => el<HTMLButtonElement>('[data-testid="menu-design-ai-undo"]')
  const wordsBox = (): string => 'app-menu-design-ai-panel textarea'
  const refineBox = (): string => 'app-menu-design-ai-refine textarea'
  const cards = (): HTMLElement[] => all('[data-testid="menu-design-ai-choice"]')
  const alert = (): HTMLElement => el('app-menu-design-ai-panel [role="alert"]')
  const status = (): HTMLElement => el('app-menu-design-ai-panel [role="status"]')

  const settle = async (): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve))
    fixture.detectChanges()
  }
  const click = async (element: HTMLElement): Promise<void> => {
    element.click()
    await settle()
  }
  /** A pick goes through the shrinking of the picture and its upload. */
  const pick = async (i: number): Promise<void> => {
    await click(cards()[i].querySelector('button')!)
    await settle()
  }
  const type = (selector: string, value: string): void => {
    const input = el<HTMLInputElement>(selector)
    input.value = value
    input.dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }
  const pickKind = (kind: string): Promise<void> => click(el(`[data-picker="reference"] [data-value="${kind}"] input`))
  const describeIt = async (text = 'כפרי, חם, עץ'): Promise<void> => {
    await pickKind('words')
    type(wordsBox(), text)
  }

  function create(start: MenuDesignDraft = mine()): void {
    fixture = TestBed.createComponent(MenuDesignerComponent)
    fixture.componentRef.setInput('design', start)
    fixture.detectChanges()
  }

  /** A design with a picture behind it, so the change-in-words box is there. */
  const withPicture = (): MenuDesignDraft => ({
    ...mine(),
    background: { kind: 'image', imageUrl: CLEANED, imageFit: 'cover', veil: 0 }
  })

  beforeEach(async () => {
    modules.set(['events', 'menu_design'])
    ai = jasmine.createSpyObj<MenuDesignAiService>('MenuDesignAiService', ['fromWords', 'refine', 'fromImage'])
    ai.fromWords.and.resolveTo(twoChoices())
    ai.fromImage.and.resolveTo(answer())
    cloudinary = jasmine.createSpyObj<CloudinaryService>('Cloudinary', ['upload'])
    cloudinary.upload.and.returnValue(of(CLEANED))
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg'])
    support = jasmine.createSpyObj<SupportService>('SupportService', ['send'])
    await TestBed.configureTestingModule({
      imports: [MenuDesignerComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ImageUp })],
      providers: [
        { provide: SupportService, useValue: support },
        { provide: MenuDesignAiService, useValue: ai },
        { provide: ModuleService, useValue: { modules_: modules } },
        { provide: UserMsgService, useValue: userMsg },
        { provide: TranslationService, useValue: { translate: (key: string | undefined) => key ?? '' } },
        { provide: CloudinaryService, useValue: cloudinary },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['warn', 'error']) }
      ]
    }).compileComponents()
  })

  it('shows nothing of the AI to a business without the menu design module', () => {
    modules.set(['events'])
    create(withPicture())
    expect(el('app-menu-design-ai-panel')).toBeNull()
    expect(el('app-menu-design-ai-refine')).toBeNull()
  })

  it('offers two choices and no link, each explained in a tooltip with an accessible description', () => {
    create()
    const keys = { menu: 'menu_design_ai_from_my_menu', words: 'menu_design_ai_from_words' }
    expect(all('[data-picker="reference"] [data-value]').map((chip) => chip.dataset['value'])).toEqual([
      'menu',
      'words'
    ])
    for (const [kind, key] of Object.entries(keys)) {
      const input = el(`[data-picker="reference"] [data-value="${kind}"] input`)
      const hintId = input.getAttribute('aria-describedby')!
      expect(input.closest('label')!.textContent!.trim()).toBe(key)
      expect(tipOf(fixture, input.closest('label')!)).toBe(`${key}_hint`)
      expect(el(`[id="${hintId}"]`).classList).toContain('visually-hidden')
    }
    expect(el('input[type="url"]')).toBeNull()
  })

  const pickOwnMenu = async (file = new File(['x'], 'menu.jpg', { type: 'image/jpeg' })): Promise<File> => {
    await pickKind('menu')
    const picker = el<HTMLInputElement>('input[data-upload="own-menu"]')
    const transfer = new DataTransfer()
    transfer.items.add(file)
    picker.files = transfer.files
    picker.dispatchEvent(new Event('change'))
    await settle()
    await settle()
    return file
  }
  const ownMenuButton = (): HTMLButtonElement => el<HTMLButtonElement>('[data-testid="menu-design-ai-own-menu"]')

  it('says that the text is removed and the picture is not stored, with no suggest button', () => {
    create()
    const notes = all('.ai-panel__note').map((note) => note.textContent!.trim())
    expect(notes).toEqual(['menu_design_ai_from_my_menu_hint', 'menu_design_ai_from_my_menu_note'])
    expect(suggest()).toBeNull()
    expect(ai.fromImage).not.toHaveBeenCalled()
  })

  it('uploads the cleaned menu picture and puts it behind the design, with an undo', async () => {
    create()
    const file = await pickOwnMenu()
    expect(ai.fromImage).toHaveBeenCalledOnceWith(file)
    expect(cloudinary.upload).toHaveBeenCalledTimes(1)
    const sent = cloudinary.upload.calls.mostRecent().args[0]
    expect(sent.type).toBe('image/png')
    expect(await sent.text()).toBe('hello')
    expect(design()).toEqual(picked(answer()))
    expect(design().frame.style).toBe('none')
    expect(design().divider).toBe('none')
    expect(preview()).toContain(`url("${CLEANED}")`)

    await click(undo())
    expect(design()).toEqual(mine())
  })

  it('shows that the picture is being cleaned and takes no second picture meanwhile', async () => {
    let finish: (value: MenuDesignFromImageResponse) => void = () => undefined
    ai.fromImage.and.returnValue(new Promise((resolve) => (finish = resolve)))
    create()
    await pickOwnMenu()
    expect(status().textContent).toContain('menu_design_ai_cleaning')
    expect(status().querySelector('app-loader')).not.toBeNull()
    expect(ownMenuButton().disabled).toBeTrue()
    await pickOwnMenu()
    expect(ai.fromImage).toHaveBeenCalledTimes(1)
    finish(answer())
    await settle()
    await settle()
    expect(status()).toBeNull()
    expect(ownMenuButton().disabled).toBeFalse()
  })

  it('says the picture could not be cleaned, keeps the design and sends the same picture again on retry', async () => {
    ai.fromImage.and.rejectWith(new HttpErrorResponse({ status: 502, error: { error: 'NO_IMAGE', code: 'NO_IMAGE' } }))
    create()
    const file = await pickOwnMenu()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith('menu_design_ai_no_image')
    expect(cloudinary.upload).not.toHaveBeenCalled()
    expect(design()).toEqual(mine())

    ai.fromImage.and.resolveTo(answer())
    await click(alert().querySelector('button')!)
    await settle()
    expect(ai.fromImage.calls.mostRecent().args[0]).toBe(file)
    expect(ai.fromWords).not.toHaveBeenCalled()
    expect(design().background.imageUrl).toBe(CLEANED)
  })

  it('keeps the design when the cleaned picture cannot be uploaded', async () => {
    cloudinary.upload.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })))
    create()
    await pickOwnMenu()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith('image_upload_failed')
    expect(design()).toEqual(mine())
    expect(undo()).toBeNull()
  })

  it('sends nothing while the words are empty', async () => {
    create()
    await describeIt('   ')
    expect(suggest().disabled).toBeTrue()
    expect(el<HTMLTextAreaElement>(wordsBox()).getAttribute('maxlength')).toBe('300')
    expect(el(wordsBox()).getAttribute('placeholder')).toBe('menu_design_ai_words_placeholder')
    expect(ai.fromWords).not.toHaveBeenCalled()
  })

  it('shows two pictures for the words, uploads nothing and keeps the design until one is picked', async () => {
    create()
    await describeIt(' כפרי, חם, עץ ')
    await click(suggest())
    expect(ai.fromWords).toHaveBeenCalledOnceWith('כפרי, חם, עץ')
    expect(cards().map((card) => card.querySelector('img')!.getAttribute('src'))).toEqual([
      'data:image/png;base64,b25l',
      'data:image/png;base64,dHdv'
    ])
    expect(cloudinary.upload).not.toHaveBeenCalled()
    expect(design()).toEqual(mine())
    expect(el('app-modal-shell')).toBeNull()
    expect(el('app-menu-design-ai-refine')).toBeNull()
  })

  it('uploads the picked picture, keeps the logo and the texts, and can undo it', async () => {
    create()
    await describeIt()
    await click(suggest())
    await pick(1)

    expect(cloudinary.upload).toHaveBeenCalledTimes(1)
    expect(await cloudinary.upload.calls.mostRecent().args[0].text()).toBe('two')
    expect(cards().length).toBe(0)
    expect(design()).toEqual(picked(twoChoices()[1]))
    expect(preview()).toContain('--md-title: #aa0000')
    expect(preview()).toContain(`url("${CLEANED}")`)
    expect(el('app-menu-design-ai-refine')).not.toBeNull()

    await click(undo())
    expect(design()).toEqual(mine())
    expect(el('app-menu-design-ai-refine')).toBeNull()
  })

  it('shows the one picture that came', async () => {
    ai.fromWords.and.resolveTo([answer()])
    create()
    await describeIt()
    await click(suggest())
    expect(cards().length).toBe(1)
  })

  it('keeps the pictures and the design when the picked one cannot be uploaded, and uploads it again on retry', async () => {
    cloudinary.upload.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })))
    create()
    await describeIt()
    await click(suggest())
    await pick(0)
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith('image_upload_failed')
    expect(cards().length).toBe(2)
    expect(design()).toEqual(mine())

    cloudinary.upload.and.returnValue(of(CLEANED))
    await click(alert().querySelector('button')!)
    await settle()
    expect(ai.fromWords).toHaveBeenCalledTimes(1)
    expect(design()).toEqual(picked(twoChoices()[0]))
    expect(alert()).toBeNull()
  })

  it('says the pictures are being made and takes no second request meanwhile', async () => {
    let finish: (value: MenuDesignFromWordsResponse['choices']) => void = () => undefined
    ai.fromWords.and.returnValue(new Promise((resolve) => (finish = resolve)))
    create()
    await describeIt()
    await click(suggest())
    expect(status().textContent).toContain('menu_design_ai_making_pictures')
    expect(status().querySelector('app-loader')).not.toBeNull()
    expect(suggest().disabled).toBeTrue()
    finish(twoChoices())
    await settle()
    expect(status()).toBeNull()
    expect(suggest().disabled).toBeFalse()
  })

  it('shows a failure with a retry and keeps the design', async () => {
    ai.fromWords.and.rejectWith(new HttpErrorResponse({ status: 0 }))
    create()
    await describeIt()
    await click(suggest())
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith('menu_design_ai_failed')
    expect(alert().textContent).toContain('menu_design_ai_failed')
    expect(alert().textContent).toContain('menu_design_retry')
    expect(design()).toEqual(mine())

    ai.fromWords.and.resolveTo(twoChoices())
    await click(alert().querySelector('button')!)
    expect(cards().length).toBe(2)
    expect(alert()).toBeNull()
  })

  const refusals: [string, unknown][] = [
    ['ai_monthly_cap_reached', new HttpErrorResponse({ status: 429, error: { error: 'ai_monthly_cap_reached' } })],
    ['menu_design_ai_failed', new HttpErrorResponse({ status: 502, error: { error: 'NO_IMAGE', code: 'NO_IMAGE' } })],
    ['menu_design_ai_image_too_large', new MenuDesignImageTooLargeError()],
    ['menu_design_ai_image_too_large', new HttpErrorResponse({ status: 400, error: { error: 'IMAGE_TOO_LARGE' } })]
  ]
  refusals.forEach(([key, error]) => {
    it(`says why a description failed: ${key}`, async () => {
      ai.fromWords.and.rejectWith(error)
      create()
      await describeIt()
      await click(suggest())
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith(key)
    })
  })

  describe('asking for AI pictures (plan 936)', () => {
    const off = () => new HttpErrorResponse({ status: 403, error: { error: 'IMAGE_AI_OFF' } })
    const ask = (): HTMLButtonElement => el<HTMLButtonElement>('[data-testid="menu-design-ai-ask"]')
    const note = (): string => el('[data-testid="menu-design-ai-ask-note"]').textContent!.trim()
    const refused = async (): Promise<void> => {
      ai.fromWords.and.rejectWith(off())
      create()
      await describeIt()
      await click(suggest())
    }

    it('sends one report, says it was sent and does not send twice', async () => {
      support.send.and.resolveTo({ ok: true })
      await refused()
      expect(ask().textContent!.trim()).toBe('menu_design_ai_ask')
      await click(ask())
      expect(support.send).toHaveBeenCalledOnceWith({
        kind: 'idea',
        message: 'menu_design_ai_ask_message',
        page: TestBed.inject(Router).url
      })
      expect(note()).toBe('menu_design_ai_ask_sent')
      expect(ask().getAttribute('aria-disabled')).toBe('true')
      await click(ask())
      expect(support.send).toHaveBeenCalledTimes(1)
    })

    it('shows the limit text on a 429', async () => {
      support.send.and.resolveTo({ ok: false, reason: 'rate_limited' })
      await refused()
      await click(ask())
      expect(note()).toBe('menu_design_ai_ask_limit')
    })

    it('shows the failed text and can send again', async () => {
      support.send.and.resolveTo({ ok: false, reason: 'failed' })
      await refused()
      await click(ask())
      expect(note()).toBe('menu_design_ai_ask_failed')
      expect(ask().getAttribute('aria-disabled')).not.toBe('true')
      await click(ask())
      expect(support.send).toHaveBeenCalledTimes(2)
    })

    it('offers no request for any other failure', async () => {
      ai.fromWords.and.rejectWith(new HttpErrorResponse({ status: 500 }))
      create()
      await describeIt()
      await click(suggest())
      expect(alert()).not.toBeNull()
      expect(ask()).toBeNull()
    })
  })

  it('changes the design in words and undoes one step only', async () => {
    const darker: MenuDesignDraft = { ...withPicture(), colors: { ...mine().colors, page: '#000000' }, origin: 'ai' }
    const bigger: MenuDesignDraft = { ...darker, layout: { ...darker.layout, dishSize: 'l' } }
    ai.refine.and.returnValues(
      Promise.resolve({ design: darker, fallback: false }),
      Promise.resolve({ design: bigger, fallback: false })
    )
    create(withPicture())
    expect(apply().disabled).toBeTrue()
    type(refineBox(), ' יותר כהה ')
    await click(apply())
    expect(ai.refine).toHaveBeenCalledWith(withPicture(), 'יותר כהה')
    expect(design()).toEqual(darker)
    expect(preview()).toContain('--md-page: #000000')

    type(refineBox(), 'שמות מנות גדולים יותר')
    await click(apply())
    expect(design()).toEqual(bigger)
    await click(undo())
    expect(design()).toEqual(darker)
    expect(undo()).toBeNull()
  })

  it('drops a half typed colour when the AI changes the design', async () => {
    ai.refine.and.resolveTo({ design: { ...withPicture(), origin: 'ai' }, fallback: false })
    create(withPicture())
    await click(el('[data-testid="menu-design-fine-tune"]'))
    type('input[type="text"][id$="-color-text"]', '#11')
    type(refineBox(), 'יותר כהה')
    await click(apply())
    expect(el<HTMLInputElement>('input[type="text"][id$="-color-text"]').value).toBe(mine().colors.text)
    expect(el('.c-field-error')).toBeNull()
  })

  it('keeps the design and offers a retry when the words could not be applied', async () => {
    ai.refine.and.resolveTo({ design: withPicture(), fallback: true })
    create(withPicture())
    type(refineBox(), 'יותר כהה')
    await click(apply())
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith('menu_design_ai_refine_failed')
    expect(design()).toEqual(withPicture())
    expect(undo()).toBeNull()

    ai.refine.and.rejectWith(new HttpErrorResponse({ status: 500 }))
    await click(el('app-menu-design-ai-refine [role="alert"] button'))
    expect(ai.refine).toHaveBeenCalledTimes(2)
    expect(el('app-menu-design-ai-refine [role="alert"]').textContent).toContain('menu_design_ai_refine_failed')
  })
})
