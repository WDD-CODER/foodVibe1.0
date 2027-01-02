import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideRouter } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { PageHeaderComponent } from './page-header.component'
import { pageNameKey } from './page-name.util'
import { TranslationService } from '@services/translation.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

@Component({
  standalone: true,
  imports: [PageHeaderComponent],
  template: `
    <app-page-header
      [titleKey]="titleKey"
      [subtitleKey]="subtitleKey"
      [count]="count"
      countLabel="3 of 9"
      [backLink]="backLink"
    >
      <input header-search class="search-input" />
      <button header-leading class="filter-btn" type="button">f</button>
      <button header-actions class="add-btn" type="button">+</button>
    </app-page-header>
  `
})
class HostComponent {
  titleKey: string | null = 'suppliers'
  count: number | null = 3
  backLink: string | null = null
  subtitleKey: string | null = null
}

@Component({
  standalone: true,
  imports: [PageHeaderComponent],
  template: `
    <div dir="rtl" style="width: 343px">
      <app-page-header titleKey="menu_library_with_a_long_name" [listLayout]="true" [count]="14">
        <input header-search />
        <button header-leading type="button" style="width: 44px">f</button>
        @for (action of actions; track action) {
          <button header-actions type="button" style="width: 120px; flex-shrink: 0">{{ action }}</button>
        }
      </app-page-header>
    </div>
  `
})
class CrowdedHostComponent {
  readonly actions = ['designs', 'balances', 'units', 'inquiry', 'template']
}

@Component({
  standalone: true,
  imports: [PageHeaderComponent],
  template: `
    <div class="narrow" style="width: 343px">
      <app-page-header titleKey="suppliers" />
    </div>
    <div class="column" style="width: 630px">
      <app-page-header titleKey="suppliers" />
    </div>
  `
})
class NarrowHostComponent {}

describe('PageHeaderComponent', () => {
  let fixture: ComponentFixture<HostComponent>

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => (k ? `t:${k}` : ''))
    await TestBed.configureTestingModule({
      imports: [HostComponent, CrowdedHostComponent, NarrowHostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [provideRouter([]), { provide: TranslationService, useValue: translation }]
    }).compileComponents()
    fixture = TestBed.createComponent(HostComponent)
  })

  it('renders the translated title as the page h1', () => {
    fixture.detectChanges()
    const h1 = fixture.debugElement.query(By.css('h1.ph-title')).nativeElement as HTMLElement
    expect(h1.textContent?.trim()).toBe('t:suppliers')
  })

  it('renders the count pill with its screen-reader label, and hides it for null', () => {
    fixture.detectChanges()
    const pill = fixture.debugElement.query(By.css('.ph-count')).nativeElement as HTMLElement
    expect(pill.textContent?.trim()).toBe('3')
    expect(pill.getAttribute('aria-label')).toBe('3 of 9')

    const f2 = TestBed.createComponent(HostComponent)
    f2.componentInstance.count = null
    f2.detectChanges()
    expect(f2.debugElement.query(By.css('.ph-count'))).toBeNull()
  })

  it('renders a back link only when backLink is set', () => {
    fixture.detectChanges()
    expect(fixture.debugElement.query(By.css('.ph-back'))).toBeNull()

    const f2 = TestBed.createComponent(HostComponent)
    f2.componentInstance.backLink = '/dashboard'
    f2.detectChanges()
    const back = f2.debugElement.query(By.css('a.ph-back')).nativeElement as HTMLAnchorElement
    expect(back.getAttribute('href')).toBe('/dashboard')
  })

  it('names the page the back button returns to, on screen and for a screen reader (plan 1053)', () => {
    const header = TestBed.createComponent(PageHeaderComponent)
    const el = header.nativeElement as HTMLElement
    header.componentRef.setInput('backLink', '/inventory/reorder')
    header.detectChanges()
    expect(el.querySelector('.ph-from')?.textContent?.trim()).toBe('t:reorder_title')
    expect(el.querySelector('.ph-back')?.getAttribute('aria-label')).toBe('t:back: t:reorder_title')

    header.componentRef.setInput('backLink', null)
    header.componentRef.setInput('showBack', true)
    header.componentRef.setInput('backLabelKey', 'venue_list')
    header.detectChanges()
    expect(el.querySelector('.ph-from')?.textContent?.trim()).toBe('t:venue_list')
  })

  it('shows no name without a back button, or for a page it does not know', () => {
    const header = TestBed.createComponent(PageHeaderComponent)
    const el = header.nativeElement as HTMLElement
    header.componentRef.setInput('backLabelKey', 'venue_list')
    header.detectChanges()
    expect(el.querySelector('.ph-from')).toBeNull()

    header.componentRef.setInput('backLabelKey', 'back')
    header.componentRef.setInput('backLink', '/somewhere')
    header.detectChanges()
    expect(el.querySelector('.ph-from')).toBeNull()
    expect(el.querySelector('.ph-back')?.getAttribute('aria-label')).toBe('t:back')
  })

  it('reads the most exact page name of an address', () => {
    expect(pageNameKey('/inventory')).toBe('product_list')
    expect(pageNameKey('/inventory/invoices?open=1')).toBe('invoices')
    expect(pageNameKey('/venues/list')).toBe('venue_list')
    expect(pageNameKey('/venues/view/v1')).toBe('venue_location')
    expect(pageNameKey('/frontdesk/onboarding')).toBe('onboarding_title')
    expect(pageNameKey('/clients')).toBe('clients')
    expect(pageNameKey('/clients/c1')).toBe('client_profile')
    expect(pageNameKey('/restaurant-menu/sales')).toBe('dish_sales')
    expect(pageNameKey(null)).toBeNull()
  })

  it('projects search, leading and action slots', () => {
    fixture.detectChanges()
    expect(fixture.debugElement.query(By.css('.ph-search .search-input'))).not.toBeNull()
    expect(fixture.debugElement.query(By.css('.ph-end .filter-btn'))).not.toBeNull()
    expect(fixture.debugElement.query(By.css('.ph-end .add-btn'))).not.toBeNull()
  })

  it('wraps a narrow list header with many actions inside its width, title whole', () => {
    const crowded = TestBed.createComponent(CrowdedHostComponent)
    document.body.appendChild(crowded.nativeElement)
    crowded.detectChanges()
    const root = crowded.nativeElement as HTMLElement
    const box = root.querySelector('app-page-header')!.getBoundingClientRect()
    for (const item of Array.from(root.querySelectorAll('h1, button, input'))) {
      const r = item.getBoundingClientRect()
      expect(r.left)
        .withContext(item.textContent ?? '')
        .toBeGreaterThanOrEqual(box.left - 1)
      expect(r.right)
        .withContext(item.textContent ?? '')
        .toBeLessThanOrEqual(box.right + 1)
    }
    const title = root.querySelector('h1')!
    expect(title.scrollHeight).toBeLessThanOrEqual(title.clientHeight)
    root.remove()
  })

  it('keeps the title at --fs-xl in a narrow header (plan 988)', () => {
    const narrow = TestBed.createComponent(NarrowHostComponent)
    document.body.appendChild(narrow.nativeElement)
    narrow.detectChanges()
    const root = narrow.nativeElement as HTMLElement
    for (const selector of ['.narrow', '.column']) {
      const host = root.querySelector<HTMLElement>(`${selector} app-page-header`)!
      // A probe resolves the token to pixels, the way the title's own font-size is computed.
      const probe = host.appendChild(document.createElement('span'))
      probe.style.fontSize = 'var(--fs-xl)'
      const title = host.querySelector('.ph-title')!
      expect(getComputedStyle(title).fontSize).withContext(selector).toBe(getComputedStyle(probe).fontSize)
    }
    root.remove()
  })

  it('renders the translated subtitle only when subtitleKey is set', () => {
    fixture.detectChanges()
    expect(fixture.debugElement.query(By.css('.ph-subtitle'))).toBeNull()

    const f2 = TestBed.createComponent(HostComponent)
    f2.componentInstance.subtitleKey = 'dashboard_subtitle'
    f2.detectChanges()
    const sub = f2.debugElement.query(By.css('p.ph-subtitle')).nativeElement as HTMLElement
    expect(sub.textContent?.trim()).toBe('t:dashboard_subtitle')
  })
})
