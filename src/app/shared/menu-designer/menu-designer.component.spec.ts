import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ImageUp, LucideAngularModule } from 'lucide-angular'
import { of, throwError } from 'rxjs'
import { menuDesignDraftSchema, type MenuDesignDraft } from '@schemas/entities/menu-design.schema'
import { baseDesign, newDesign } from '@schemas/menu-design/menu-base-templates'
import type { ModuleKey } from '@schemas/modules-pure'
import { CloudinaryService } from '@services/cloudinary.service'
import { LoggingService } from '@services/logging.service'
import { MenuDesignAiService } from '@services/menu-design-ai.service'
import { ModuleService } from '@services/module.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { MenuDesignerComponent } from './menu-designer.component'

const PICTURE = 'https://res.cloudinary.com/demo/image/upload/bg.jpg'

describe('MenuDesignerComponent', () => {
  let fixture: ComponentFixture<MenuDesignerComponent>
  let component: MenuDesignerComponent
  let cloudinary: jasmine.SpyObj<CloudinaryService>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let uploading: boolean[]
  const modules = signal<readonly ModuleKey[]>([])

  const el = <T extends HTMLElement = HTMLElement>(selector: string): T => fixture.nativeElement.querySelector(selector)
  const all = (selector: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(selector))
  const design = (): MenuDesignDraft => component.design()
  const frame = (): HTMLIFrameElement => el<HTMLIFrameElement>('iframe')
  const toggle = (): HTMLButtonElement => el<HTMLButtonElement>('[data-testid="menu-design-fine-tune"]')
  const veil = (): HTMLInputElement => el<HTMLInputElement>('input[type="range"]')

  const click = (selector: string): void => {
    el(selector).click()
    fixture.detectChanges()
  }
  const openFineTune = (): void => click('[data-testid="menu-design-fine-tune"]')

  const type = (selector: string, value: string): void => {
    const input = el<HTMLInputElement>(selector)
    input.value = value
    input.dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }

  const hexBox = (key: string): string => `[data-group="colors"] input[type="text"][id$="-color-${key}"]`
  const photo = (): File => new File(['x'], 'photo.png', { type: 'image/png' })

  function create(start: MenuDesignDraft = newDesign()): void {
    fixture = TestBed.createComponent(MenuDesignerComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('design', start)
    uploading = []
    component.uploading.subscribe((value) => uploading.push(value))
    fixture.detectChanges()
  }

  beforeEach(async () => {
    modules.set(['events', 'menu_design'])
    cloudinary = jasmine.createSpyObj<CloudinaryService>('CloudinaryService', ['upload'])
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg'])
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((key: string | undefined) => key ?? '')

    await TestBed.configureTestingModule({
      imports: [MenuDesignerComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ImageUp })],
      providers: [
        { provide: CloudinaryService, useValue: cloudinary },
        // The AI tools' own behaviour has its own spec (ai-panel).
        {
          provide: MenuDesignAiService,
          useValue: jasmine.createSpyObj<MenuDesignAiService>('MenuDesignAiService', ['refine'])
        },
        { provide: ModuleService, useValue: { modules_: modules } },
        { provide: UserMsgService, useValue: userMsg },
        { provide: TranslationService, useValue: translation },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['error']) }
      ]
    }).compileComponents()
  })

  // A media query reads the window's width, which a test cannot resize: the drawn designer and the page's styles are
  // copied into a frame of the wanted width, and its computed styles are read there.
  const previewStyleAt = (width: number): { overflowX: string; overflowY: string; maxBlockSize: string } => {
    const viewport = document.createElement('iframe')
    viewport.style.width = `${width}px`
    viewport.style.height = '700px'
    document.body.appendChild(viewport)
    const inner = viewport.contentDocument as Document
    // The rules as text, not the <link> itself: a copied link would load too late to be read here.
    const sheet = inner.createElement('style')
    sheet.textContent = Array.from(document.styleSheets)
      // Another origin's sheet (the web fonts) does not let its rules be read, and none of them matter here.
      .filter((styleSheet) => !styleSheet.href || styleSheet.href.startsWith(location.origin))
      .flatMap((styleSheet) => Array.from(styleSheet.cssRules, (rule) => rule.cssText))
      .join('\n')
    inner.head.appendChild(sheet)
    inner.body.appendChild(fixture.nativeElement.cloneNode(true))
    const preview = inner.querySelector('.menu-designer__preview') as HTMLElement
    const { overflowX, overflowY, maxBlockSize } = (viewport.contentWindow as Window).getComputedStyle(preview)
    viewport.remove()
    return { overflowX, overflowY, maxBlockSize }
  }

  it('shows the whole sample page below the desktop width: no cap and no scroll of its own', () => {
    create()
    for (const width of [360, 768, 1023]) {
      const style = previewStyleAt(width)
      expect(style).toEqual({ overflowX: 'visible', overflowY: 'visible', maxBlockSize: 'none' })
    }
  })

  it('keeps the capped, scrolling preview on a computer', () => {
    create()
    const style = previewStyleAt(1440)
    expect(style.overflowY).toBe('auto')
    expect(style.maxBlockSize).not.toBe('none')
  })

  it('shows only the sample menu, the AI box and a closed fine-tune section', () => {
    create()
    expect(frame().srcdoc).toContain('תפריט ערב')
    expect(el('app-menu-design-ai-panel')).not.toBeNull()
    expect(el('app-menu-design-ai-refine')).toBeNull()
    expect(toggle().textContent?.trim()).toBe('menu_design_fine_tune')
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(all('[data-group]').length).toBe(0)
    expect(all('[data-section="fine-tune"] input').length).toBe(0)
    expect(all('button').some((b) => b.textContent?.includes('save'))).toBeFalse()
  })

  it('puts the preview above the AI box and the fine-tune section', () => {
    create()
    const order = all('app-menu-preview, app-menu-design-ai-panel, [data-section="fine-tune"]').map((node) =>
      node.matches('section[data-section]') ? 'fine' : node.tagName.toLowerCase()
    )
    expect(order).toEqual(['app-menu-preview', 'app-menu-design-ai-panel', 'fine'])
  })

  it('opens exactly the fonts, three colours, the veil, the logo and the two texts, and closes again', () => {
    create()
    openFineTune()
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
    expect(all('[data-section="fine-tune"] [data-group]').map((group) => group.dataset['group'])).toEqual([
      'fonts',
      'colors',
      'veil',
      'logo',
      'texts'
    ])
    expect(all('[data-font-slot]').map((slot) => slot.dataset['fontSlot'])).toEqual(['title', 'section', 'dish'])
    expect(all('input[type="color"]').map((input) => input.dataset['color'])).toEqual(['text', 'title', 'section'])
    expect(all('input[type="range"]').length).toBe(1)
    expect(all('input[data-upload="logo"]').length).toBe(1)
    expect(all('[data-group="logo"] [data-value]').map((chip) => chip.dataset['value'])).toEqual(['s', 'm', 'l'])
    expect(all('[data-group="texts"] input').length).toBe(2)
    // No other control: every radio left in the section is a logo size.
    expect(all('[data-section="fine-tune"] input[type="radio"]').length).toBe(3)
    expect(el('app-counter')).toBeNull()

    openFineTune()
    expect(all('[data-group]').length).toBe(0)
  })

  it('takes the block padding off its chip groups, against the global toggle-group rule', () => {
    create()
    openFineTune()
    document.body.appendChild(fixture.nativeElement)
    expect(all('.menu-designer__chips').length).toBeGreaterThan(0)
    for (const group of all('.menu-designer__chips')) {
      expect(getComputedStyle(group).paddingTop).toBe('0px')
    }
    fixture.nativeElement.remove()
  })

  it('offers a ready background inside the AI box', () => {
    create()
    expect(el('app-menu-design-ai-panel input[data-upload="background"]')).not.toBeNull()
    expect(el('[data-testid="menu-design-ready-background"]').textContent?.trim()).toBe(
      'menu_design_upload_ready_background'
    )
  })

  it('without the menu design module shows no AI tool, and still takes a ready background', () => {
    modules.set(['events'])
    create()
    expect(el('app-menu-design-ai-panel')).toBeNull()
    expect(el('app-menu-design-ai-refine')).toBeNull()
    expect(all('input[data-upload="background"]').length).toBe(1)
  })

  it('applies a typed colour at once', () => {
    create()
    openFineTune()
    type(hexBox('text'), '#112233')
    expect(design().colors.text).toBe('#112233')
    expect(frame().srcdoc).toContain('--md-text: #112233')
    expect(el('.c-field-error')).toBeNull()
  })

  it('shows an error under an invalid colour and does not apply it', () => {
    create()
    openFineTune()
    type(hexBox('title'), '#11')
    expect(design().colors.title).toBe(newDesign().colors.title)
    expect(el('.c-field-error').textContent?.trim()).toBe('menu_design_invalid_hex')
    expect(el<HTMLInputElement>(hexBox('title')).value).toBe('#11')

    const picker = el<HTMLInputElement>('input[data-color="title"]')
    picker.value = '#445566'
    picker.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(design().colors.title).toBe('#445566')
    expect(el<HTMLInputElement>(hexBox('title')).value).toBe('#445566')
    expect(el('.c-field-error')).toBeNull()
  })

  it('keeps what a design holds and the designer has no control for', () => {
    create(baseDesign('rustic'))
    openFineTune()
    type(hexBox('text'), '#112233')
    expect(design()).toEqual({ ...baseDesign('rustic'), colors: { ...baseDesign('rustic').colors, text: '#112233' } })
  })

  it('uploads a ready background, uses it as it is and then offers the change in words', async () => {
    cloudinary.upload.and.returnValue(of(PICTURE))
    create({ ...newDesign(), background: { kind: 'texture', textureId: 'paper', imageFit: 'tile', veil: 0 } })
    await component.uploadImage('background', photo())
    fixture.detectChanges()
    expect(design().background).toEqual(
      jasmine.objectContaining({ kind: 'image', imageUrl: PICTURE, imageFit: 'cover' })
    )
    expect(frame().srcdoc).toContain(PICTURE)
    expect(uploading).toEqual([true, false])
    expect(el('app-menu-design-ai-refine')).not.toBeNull()
    expect(el('[data-testid="menu-design-ai-undo"]')).toBeNull()
  })

  it('sets the veil as a share of one, and only over a picture', () => {
    create()
    openFineTune()
    expect(veil().disabled).toBeTrue()

    fixture.componentRef.setInput('design', {
      ...newDesign(),
      background: { kind: 'image', imageUrl: PICTURE, imageFit: 'cover', veil: 0 }
    })
    fixture.detectChanges()
    expect(veil().disabled).toBeFalse()
    type('input[type="range"]', '40')
    expect(design().background.veil).toBe(0.4)
  })

  it('uploads a logo, then removes it', async () => {
    cloudinary.upload.and.returnValue(of(PICTURE))
    create({ ...newDesign(), logo: { size: 'm', placement: 'none' } })
    openFineTune()
    await component.uploadImage('logo', photo())
    fixture.detectChanges()
    expect(design().logo).toEqual({ url: PICTURE, size: 'm', placement: 'top' })
    expect(frame().srcdoc).toContain('class="md-logo md-logo--m"')

    click('.menu-designer__remove-logo')
    expect(design().logo.url).toBeUndefined()
    expect(el('.menu-designer__remove-logo')).toBeNull()
  })

  it('sets the logo size', () => {
    create()
    openFineTune()
    click('[data-group="logo"] [data-value="l"] input')
    expect(design().logo.size).toBe('l')
  })

  it('a failed upload shows a message and keeps the design', async () => {
    cloudinary.upload.and.returnValue(throwError(() => new Error('down')))
    create()
    await component.uploadImage('background', photo())
    expect(design()).toEqual(newDesign())
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith('image_upload_failed')
    expect(uploading).toEqual([true, false])
  })

  it('shows the typed business name and contact line on the sample menu', () => {
    create()
    openFineTune()
    type('input[id$="-business-name"]', 'מסעדת הים')
    type('input[id$="-contact-line"]', '03-5551234')
    expect(design().fixedTexts).toEqual({ businessName: 'מסעדת הים', contactLine: '03-5551234' })
    expect(frame().srcdoc).toContain('מסעדת הים')
    expect(frame().srcdoc).toContain('03-5551234')
    expect(menuDesignDraftSchema.safeParse(design()).success).toBeTrue()
  })
})
