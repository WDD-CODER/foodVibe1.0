import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { LucideAngularModule } from 'lucide-angular'
import { ListShellComponent } from './list-shell.component'
import { TranslationService } from '@services/translation.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { TABLET_DOWN_QUERY } from '@utils/breakpoints'

@Component({
  standalone: true,
  imports: [ListShellComponent],
  template: `
    <app-list-shell [gridTemplate]="'1fr 1fr'" [mobileGridTemplate]="'1fr 1fr'">
      <ng-container shell-title>Items</ng-container>
      <ng-container shell-pagination>
        <div class="c-pagination-controls"><button type="button" class="next">next</button></div>
      </ng-container>
      <ng-container shell-table-header>
        <div class="c-grid-header-cell">A</div>
        <div class="c-grid-header-cell">B</div>
      </ng-container>
      <ng-container shell-table-body>
        @for (i of rows; track i) {
          <div class="c-list-body-cell" style="height: 60px">{{ i }}</div>
          <div class="c-list-body-cell" style="height: 60px">{{ i }}</div>
        }
      </ng-container>
      <ng-container shell-modal>
        <div class="test-modal" style="position: fixed; inset-block-start: 50%; inset-inline: 0; height: 40px">
          modal
        </div>
      </ng-container>
    </app-list-shell>
  `
})
class HostComponent {
  readonly rows = Array.from({ length: 60 }, (_, i) => i)
}

describe('ListShellComponent — pinned table top (plan 346)', () => {
  let fixture: ComponentFixture<HostComponent>

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    await TestBed.configureTestingModule({
      imports: [HostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()
    fixture = TestBed.createComponent(HostComponent)
    fixture.detectChanges()
  })

  afterEach(() => window.scrollTo(0, 0))

  it('puts the pagination slot above the column header, inside the pinned table top', () => {
    const top = fixture.debugElement.query(By.css('.table-top')).nativeElement as HTMLElement
    const pagination = top.querySelector('.c-pagination-controls')
    const header = top.querySelector('.table-header')
    expect(pagination).not.toBeNull()
    expect(header).not.toBeNull()
    expect(pagination!.compareDocumentPosition(header!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('keeps the table top pinned while the page scrolls (narrow widths)', () => {
    const top = fixture.debugElement.query(By.css('.table-top')).nativeElement as HTMLElement
    expect(getComputedStyle(top).position).toBe('sticky')
    const area = fixture.debugElement.query(By.css('.table-area')).nativeElement as HTMLElement
    expect(getComputedStyle(area).overflow).not.toBe('hidden')

    // When the rows scroll inside the card (desktop, phone card) the top is pinned by the card itself
    // the page-scroll check only applies if the page is what scrolls.
    const body = fixture.debugElement.query(By.css('.table-body')).nativeElement as HTMLElement
    if (body.scrollHeight > body.clientHeight + 1) return
    const stickyTop = parseFloat(getComputedStyle(top).insetBlockStart || getComputedStyle(top).top) || 0
    window.scrollTo(0, top.getBoundingClientRect().top + window.scrollY + 600)
    expect(Math.round(top.getBoundingClientRect().top)).toBe(Math.round(stickyTop))
  })

  // Plan 362: .list-container (container-type) and .table-area (backdrop-filter) are containing
  // blocks for position:fixed — a modal projected inside them centres on the list, not the screen.
  it('renders [shell-modal] content outside .list-container, so fixed modals use the viewport', () => {
    const modal = fixture.debugElement.query(By.css('.test-modal')).nativeElement as HTMLElement
    expect(modal.closest('.list-container')).toBeNull()
    expect(modal.closest('.table-area')).toBeNull()
    const rect = modal.getBoundingClientRect()
    expect(Math.round(rect.top)).toBe(Math.round(window.innerHeight / 2))
  })
})

@Component({
  standalone: true,
  imports: [ListShellComponent],
  template: `
    <app-list-shell layout="cards" cardMin="10rem">
      <ng-container shell-title>Cards</ng-container>
      <ng-container shell-selection-bar><div class="test-selbar">bar</div></ng-container>
      <ng-container shell-cards>
        @for (i of cards; track i) {
          <article class="test-card">{{ i }}</article>
        }
      </ng-container>
      <ng-container shell-table-body><div class="test-table-row">row</div></ng-container>
      <ng-container shell-filters><div class="test-filter">filter</div></ng-container>
    </app-list-shell>
  `
})
class CardsHostComponent {
  readonly cards = [1, 2, 3, 4]
}

describe('ListShellComponent — cards layout (plan 453)', () => {
  let fixture: ComponentFixture<CardsHostComponent>

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    await TestBed.configureTestingModule({
      imports: [CardsHostComponent, HostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()
    fixture = TestBed.createComponent(CardsHostComponent)
    fixture.detectChanges()
  })

  it('projects the cards as direct children of the card grid', () => {
    const body = fixture.debugElement.query(By.css('.table-body--cards')).nativeElement as HTMLElement
    expect(body.querySelectorAll(':scope > .test-card').length).toBe(4)
    expect(getComputedStyle(body).display).toBe('grid')
  })

  it('does not render the pinned table top, nor table-mode slots', () => {
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('.table-top')).toBeNull()
    expect(host.querySelector('.test-table-row')).toBeNull()
  })

  it('keeps the header, selection bar and filter panel', () => {
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('.list-header')).not.toBeNull()
    expect(host.querySelector('.selection-bar-area .test-selbar')).not.toBeNull()
    expect(host.querySelector('.filter-panel .test-filter')).not.toBeNull()
    expect(host.querySelectorAll('.scroll-arrow--table').length).toBe(2)
  })

  it('passes cardMin to the grid as --card-min', () => {
    const shell = fixture.debugElement.query(By.directive(ListShellComponent)).nativeElement as HTMLElement
    expect(shell.style.getPropertyValue('--card-min')).toBe('10rem')
  })

  it('table layout (the default) still renders the pinned top and no card grid', async () => {
    const tableFixture = TestBed.createComponent(HostComponent)
    tableFixture.detectChanges()
    const host = tableFixture.nativeElement as HTMLElement
    expect(host.querySelector('.table-top')).not.toBeNull()
    expect(host.querySelector('.table-body--cards')).toBeNull()
  })
})

@Component({
  standalone: true,
  imports: [ListShellComponent],
  template: `
    <app-list-shell [gridTemplate]="'8rem 8rem'" [mobileGridTemplate]="'8rem 8rem'">
      <ng-container shell-table-header>
        <div class="c-grid-header-cell"><button type="button" class="sort" style="padding: 0">A</button></div>
        <div class="c-grid-header-cell">B</div>
      </ng-container>
      <ng-container shell-table-body>
        <div class="col-name c-list-body-cell plain">a very long name that can never fit in eight rem of width</div>
        <div class="col-name c-list-body-cell with-line">
          <span class="cell-line">name</span><b class="chip">chip</b>
        </div>
        <div class="c-list-body-cell">
          <button type="button" class="small" style="inline-size: 16px; block-size: 16px; padding: 0"></button>
          <a href="#row">x</a>
        </div>
        <div class="c-list-body-cell"></div>
      </ng-container>
    </app-list-shell>
  `
})
class ControlsHostComponent {}

describe('ListShellComponent — names and controls (plan 899)', () => {
  let host: HTMLElement

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    await TestBed.configureTestingModule({
      imports: [ControlsHostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()
    const fixture = TestBed.createComponent(ControlsHostComponent)
    fixture.detectChanges()
    host = fixture.nativeElement as HTMLElement
  })

  it('cuts a long name with an ellipsis without making the cell a scroll container', () => {
    const style = getComputedStyle(host.querySelector('.col-name.plain')!)
    expect(style.overflow).toBe('clip')
    expect(style.textOverflow).toBe('ellipsis')
    expect(style.whiteSpace).toBe('nowrap')
  })

  it('leaves a name cell with its own .cell-line to the cell, so the chip after the name is not clipped', () => {
    const cell = host.querySelector('.col-name.with-line')!
    expect(getComputedStyle(cell).overflow).not.toBe('clip')
    expect(getComputedStyle(cell.querySelector('.cell-line')!).textOverflow).toBe('ellipsis')
  })

  it('gives a small row button, a plain row link and a heading button at least 24 by 24', () => {
    for (const selector of ['.table-body button.small', '.table-body a[href]', '.table-header button.sort']) {
      const box = host.querySelector(selector)!.getBoundingClientRect()
      expect(box.width).withContext(selector).toBeGreaterThanOrEqual(24)
      expect(box.height).withContext(selector).toBeGreaterThanOrEqual(24)
    }
  })

  it('does not leave a plain row link in the browser default blue', () => {
    expect(getComputedStyle(host.querySelector('a[href]')!).color).not.toBe('rgb(0, 0, 238)')
  })
})

@Component({
  standalone: true,
  imports: [ListShellComponent],
  template: `
    <div dir="rtl" [style.width.px]="width">
      <app-list-shell [isPanelOpen]="open" [gridTemplate]="'1fr 1fr'" [mobileGridTemplate]="'1fr 1fr'">
        <ng-container shell-title>Items</ng-container>
        <ng-container shell-table-body><div class="c-list-body-cell">row</div></ng-container>
        <ng-container shell-filters><div>filter</div></ng-container>
      </app-list-shell>
    </div>
  `
})
class PanelHostComponent {
  width = 1200
  open = false
}

describe('ListShellComponent — closed filter panel (plan 988)', () => {
  let root: HTMLElement

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    await TestBed.configureTestingModule({
      imports: [PanelHostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()
  })

  let frame: HTMLIFrameElement

  afterEach(() => frame.remove())

  // The breakpoints read the window's width and the test window is narrower than a desktop, so the list is laid out in
  // an iframe of the wanted width, with a copy of the page's styles.
  function create(width: number, open: boolean): void {
    const fixture = TestBed.createComponent(PanelHostComponent)
    fixture.componentInstance.width = width
    fixture.componentInstance.open = open
    fixture.detectChanges()
    root = fixture.nativeElement as HTMLElement

    frame = document.body.appendChild(document.createElement('iframe'))
    frame.style.cssText = `width: ${width}px; height: 800px; border: 0`
    const doc = frame.contentDocument!
    const style = doc.head.appendChild(doc.createElement('style'))
    style.textContent = Array.from(document.styleSheets)
      .flatMap((sheet) => {
        // A cross-origin sheet (a web font another spec added) cannot be read, and its rules are not needed here.
        try {
          return Array.from(sheet.cssRules, (rule) => rule.cssText)
        } catch {
          return []
        }
      })
      .join('\n')
    doc.body.style.margin = '0'
    doc.body.appendChild(root)
  }

  const find = (selector: string): HTMLElement => root.querySelector<HTMLElement>(selector)!
  const styleOf = (selector: string): CSSStyleDeclaration => frame.contentWindow!.getComputedStyle(find(selector))
  const startEdge = (selector: string): number => find(selector).getBoundingClientRect().right

  it('takes no column gap and paints no shadow while closed, so the table starts on the header edge', () => {
    create(1200, false)
    expect(styleOf('.list-container').columnGap).toBe('0px')
    expect(styleOf('.filter-panel').boxShadow).toBe('none')
    expect(Math.abs(startEdge('.table-area') - startEdge('app-page-header'))).toBeLessThanOrEqual(1)
  })

  it('keeps the gap and the shadow while open', () => {
    create(1200, true)
    // --space-5 is 1.25rem: 20px at a 16px root font, less at the desktop's 14px.
    const rootFont = parseFloat(frame.contentWindow!.getComputedStyle(frame.contentDocument!.documentElement).fontSize)
    expect(parseFloat(styleOf('.list-container').columnGap)).toBeCloseTo(1.25 * rootFont, 1)
    expect(styleOf('.filter-panel').boxShadow).not.toBe('none')
  })

  it('has the first header item and the table card on one start edge at 343px', () => {
    create(343, false)
    expect(Math.abs(startEdge('app-page-header .open-panel-btn') - startEdge('.table-area'))).toBeLessThanOrEqual(1)
  })
})

@Component({
  standalone: true,
  imports: [ListShellComponent],
  template: `
    <div style="width: 1200px">
      <app-list-shell [isPanelOpen]="true" [gridTemplate]="'1fr 1fr'" [mobileGridTemplate]="'1fr 1fr'">
        <ng-container shell-title>Items</ng-container>
        <ng-container shell-table-body>
          @for (i of rows; track i) {
            <div class="c-list-body-cell" style="height: 60px">{{ i }}</div>
          }
        </ng-container>
        <ng-container shell-filters>
          @for (i of chips; track i) {
            <div style="height: 30px">chip</div>
          }
        </ng-container>
      </app-list-shell>
    </div>
  `
})
class SizedPanelHostComponent {
  readonly rows = Array.from({ length: 60 }, (_, i) => i)
  chips = [1, 2, 3, 4]
}

describe('ListShellComponent — filter panel height (plan 989)', () => {
  let frame: HTMLIFrameElement
  let root: HTMLElement

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    await TestBed.configureTestingModule({
      imports: [SizedPanelHostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()
  })

  afterEach(() => frame.remove())

  // Laid out in a desktop-wide iframe, as in the plan 988 cases above.
  function create(chips: number): void {
    const fixture = TestBed.createComponent(SizedPanelHostComponent)
    fixture.componentInstance.chips = Array.from({ length: chips }, (_, i) => i)
    fixture.detectChanges()
    root = fixture.nativeElement as HTMLElement

    frame = document.body.appendChild(document.createElement('iframe'))
    frame.style.cssText = 'width: 1200px; height: 800px; border: 0'
    const doc = frame.contentDocument!
    const style = doc.head.appendChild(doc.createElement('style'))
    style.textContent = Array.from(document.styleSheets)
      .flatMap((sheet) => {
        // A cross-origin sheet (a web font another spec added) cannot be read, and its rules are not needed here.
        try {
          return Array.from(sheet.cssRules, (rule) => rule.cssText)
        } catch {
          return []
        }
      })
      .join('\n')
    doc.body.style.margin = '0'
    doc.body.appendChild(root)
  }

  const height = (selector: string): number => root.querySelector(selector)!.getBoundingClientRect().height

  it('is only as tall as a few filters', () => {
    create(4)
    expect(height('.filter-panel')).toBeLessThanOrEqual(height('.panel-content') + 2)
    expect(height('.filter-panel')).toBeLessThan(height('.table-area'))
  })

  it('stops at the table area and scrolls inside when the filters overflow', () => {
    create(60)
    expect(Math.abs(height('.filter-panel') - height('.table-area'))).toBeLessThanOrEqual(1)
    const panel = root.querySelector('.filter-panel')!
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight)
  })
})

@Component({
  standalone: true,
  imports: [ListShellComponent],
  template: `
    <app-list-shell [layout]="layout" [gridTemplate]="'1fr 1fr'" [mobileGridTemplate]="'1fr 1fr'">
      <ng-container shell-pagination>
        <div class="c-pagination-controls">
          <button type="button" class="c-btn-ghost c-btn-ghost--sm">&lt;</button>
        </div>
      </ng-container>
      <ng-container shell-table-body><div class="c-list-body-cell">row</div></ng-container>
    </app-list-shell>
  `
})
class ArrowsHostComponent {
  layout: 'table' | 'cards' = 'table'
}

describe('ListShellComponent — hidden arrows and pagination (plan 992)', () => {
  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    await TestBed.configureTestingModule({
      imports: [ArrowsHostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()
  })

  function create(layout: 'table' | 'cards'): HTMLElement {
    const fixture = TestBed.createComponent(ArrowsHostComponent)
    fixture.componentInstance.layout = layout
    fixture.detectChanges()
    return fixture.nativeElement as HTMLElement
  }

  for (const layout of ['table', 'cards'] as const) {
    it(`draws a scroll arrow of the ${layout} layout only while there is more`, () => {
      const root = create(layout)
      const visibility = (side: 'top' | 'bottom'): string =>
        getComputedStyle(root.querySelector(`.scroll-arrow--table.scroll-arrow--${side}`)!).visibility
      expect(visibility('top')).toBe('hidden')
      expect(visibility('bottom')).toBe('hidden')

      root.querySelector('.table-body')!.classList.add('can-scroll-down')
      expect(visibility('bottom')).toBe('visible')
      expect(visibility('top')).toBe('hidden')
    })
  }

  it('makes an arrow-only pagination button at least 44px by 44px', () => {
    if (!matchMedia(TABLET_DOWN_QUERY).matches) {
      pending('the test window is wider than a tablet')
      return
    }
    const box = create('table').querySelector('.c-pagination-controls button')!.getBoundingClientRect()
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
  })
})

describe('ListShellComponent — header line and bottom space (plan 1000)', () => {
  let frame: HTMLIFrameElement
  let root: HTMLElement

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    await TestBed.configureTestingModule({
      imports: [HostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()
  })

  afterEach(() => frame.remove())

  // Laid out in a phone-wide iframe, so the phone rules apply.
  function create(vars: Record<string, string>): void {
    const fixture = TestBed.createComponent(HostComponent)
    fixture.detectChanges()
    root = fixture.nativeElement as HTMLElement
    frame = document.body.appendChild(document.createElement('iframe'))
    frame.style.cssText = 'width: 400px; height: 800px; border: 0'
    const doc = frame.contentDocument!
    const style = doc.head.appendChild(doc.createElement('style'))
    style.textContent = Array.from(document.styleSheets)
      .flatMap((sheet) => {
        // A cross-origin sheet (a web font another spec added) cannot be read, and its rules are not needed here.
        try {
          return Array.from(sheet.cssRules, (rule) => rule.cssText)
        } catch {
          return []
        }
      })
      .join('\n')
    doc.body.style.margin = '0'
    for (const [name, value] of Object.entries(vars)) doc.documentElement.style.setProperty(name, value)
    doc.body.appendChild(root)
  }

  const areaHeight = (): number => root.querySelector('.table-area')!.getBoundingClientRect().height

  it('draws no line under the list header', () => {
    create({})
    const header = root.querySelector('.list-header')!
    expect(frame.contentWindow!.getComputedStyle(header).borderBlockEndWidth).toBe('0px')
  })

  it('sizes the list card by --page-end-bar, not --bottom-bar-h', () => {
    create({ '--page-end-bar': '56px', '--bottom-bar-h': '56px', '--fab-lane': '76px' })
    const tall = areaHeight()
    frame.contentDocument!.documentElement.style.setProperty('--page-end-bar', '24px')
    expect(areaHeight() - tall).toBeCloseTo(32, 0)
    frame.contentDocument!.documentElement.style.setProperty('--bottom-bar-h', '10px')
    expect(areaHeight() - tall).toBeCloseTo(32, 0)
  })
})

describe('ListShellComponent — tablet lane for the round add button (plan 1004)', () => {
  let frame: HTMLIFrameElement
  let root: HTMLElement

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    await TestBed.configureTestingModule({
      imports: [HostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()
  })

  afterEach(() => frame.remove())

  function create(width: number): void {
    const fixture = TestBed.createComponent(HostComponent)
    fixture.detectChanges()
    root = fixture.nativeElement as HTMLElement
    frame = document.body.appendChild(document.createElement('iframe'))
    frame.style.cssText = `width: ${width}px; height: 800px; border: 0`
    const doc = frame.contentDocument!
    const style = doc.head.appendChild(doc.createElement('style'))
    style.textContent = Array.from(document.styleSheets)
      .flatMap((sheet) => {
        // A cross-origin sheet (a web font another spec added) cannot be read, and its rules are not needed here.
        try {
          return Array.from(sheet.cssRules, (rule) => rule.cssText)
        } catch {
          return []
        }
      })
      .join('\n')
    doc.body.style.margin = '0'
    doc.body.appendChild(root)
  }

  const area = (): DOMRect => root.querySelector('.table-area')!.getBoundingClientRect()
  const setVar = (name: string, value: string): void =>
    frame.contentDocument!.documentElement.style.setProperty(name, value)

  for (const width of [600, 768, 820, 1023]) {
    it(`takes the lane and the end space off the list card at ${width}px`, () => {
      create(width)
      setVar('--page-end-bar', '0px')
      setVar('--fab-lane', '0px')
      const full = area().height
      setVar('--fab-lane', '76px')
      expect(full - area().height).toBeCloseTo(76, 0)
      setVar('--page-end-bar', '4px')
      expect(full - area().height).toBeCloseTo(80, 0)
      expect(area().bottom).toBeLessThanOrEqual(800 - 80)
    })
  }

  it('leaves the desktop list card as it was', () => {
    create(1200)
    setVar('--fab-lane', '0px')
    const full = area().height
    setVar('--fab-lane', '76px')
    expect(area().height).toBe(full)
  })
})
