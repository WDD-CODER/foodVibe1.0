import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter, Router, UrlTree } from '@angular/router'
import { FileText, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { Invoice } from '@schemas/entities'
import { BusinessService } from '@services/business.service'
import { currentMonthKey, shiftMonthKey } from 'src/app/core/utils/month-key.util'
import { InvoiceDataService } from '@services/invoice-data.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { PermissionService } from '@services/permission.service'
import { SourceFileService } from '@services/source-file.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { InvoicesListComponent } from './invoices-list.component'

const invoice = (id: string, extra: Partial<Invoice> = {}): Invoice =>
  ({
    _id: id,
    supplierName: `ספק ${id}`,
    source: 'pdf',
    lines: [{ printedName: 'a' }, { printedName: 'b' }],
    createdAt: 1_700_000_000_000,
    ...extra
  }) as unknown as Invoice

describe('InvoicesListComponent', () => {
  let fixture: ComponentFixture<InvoicesListComponent>
  let invoices: ReturnType<typeof signal<Invoice[]>>
  let reloadFromStorage: jasmine.Spy
  let openFile: jasmine.Spy
  let onSetErrorMsg: jasmine.Spy
  let isOwner: boolean
  let loadState: ReturnType<typeof signal<string>>
  let retryLoad: jasmine.Spy
  const products = signal<object[]>([])

  async function setup(list: Invoice[], owner = true): Promise<void> {
    isOwner = owner
    invoices = signal(list)
    loadState = signal('ready')
    retryLoad = jasmine.createSpy('retryLoad').and.resolveTo()
    reloadFromStorage = jasmine.createSpy('reloadFromStorage').and.resolveTo()
    openFile = jasmine.createSpy('open').and.resolveTo('opened')
    onSetErrorMsg = jasmine.createSpy('onSetErrorMsg')
    TestBed.configureTestingModule({
      imports: [InvoicesListComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, FileText })],
      providers: [
        provideRouter([]),
        {
          provide: InvoiceDataService,
          useValue: { allInvoices_: invoices, loadState_: loadState, retryLoad, reloadFromStorage }
        },
        { provide: SourceFileService, useValue: { open: openFile, info: () => Promise.resolve({ openable: true }) } },
        { provide: BusinessService, useValue: { business_: signal(null) } },
        { provide: PermissionService, useValue: { can: () => isOwner } },
        { provide: KitchenStateService, useValue: { products_: products } },
        {
          provide: TranslationService,
          useValue: {
            translate: (key: string) =>
              ({
                accounting_export_counts: 'I={invoices} L={left} C={check}',
                accounting_export_done_totals: 'E={entries} P={purchases} V={vat} S={credit} C={check}'
              })[key] ?? key
          }
        },
        { provide: UserMsgService, useValue: { onSetErrorMsg } }
      ]
    })
    fixture = TestBed.createComponent(InvoicesListComponent)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const el = () => fixture.nativeElement as HTMLElement
  const byId = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`)
  const all = (id: string) => Array.from(el().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`))

  it('reloads on entry and lists the newest invoice date first, a missing date last', async () => {
    await setup([
      invoice('old', { invoiceDate: '2026-01-05' }),
      invoice('none', { createdAt: 9_000_000_000_000 }),
      invoice('new', { invoiceDate: '2026-03-01' }),
      invoice('same-day-later', { invoiceDate: '2026-01-05', createdAt: 1_800_000_000_000 })
    ])
    expect(reloadFromStorage).toHaveBeenCalledTimes(1)
    const names = all('invoice-row').map((r) => r.querySelector('.c-list-body-cell')?.textContent?.trim())
    expect(names).toEqual(['ספק new', 'ספק same-day-later', 'ספק old', 'ספק none'])
  })

  it('shows the owner the lines count and the file button', async () => {
    await setup([invoice('a', { invoiceNumber: 'INV-1', fileId: 'f1' })])
    expect(byId('invoice-lines')?.textContent?.trim()).toBe('2')
    byId('source-file-button')!.click()
    expect(openFile).toHaveBeenCalledOnceWith('f1')
    expect(el().textContent).toContain('INV-1')
  })

  it('marks a credit note, and only it (plan 881)', async () => {
    await setup([invoice('credit', { invoiceDate: '2026-03-01', isCreditNote: true }), invoice('plain')])
    expect(all('invoice-credit').map((c) => c.textContent?.trim())).toEqual(['invoice_credit_note'])
    expect(all('invoice-row')[0].querySelector('[data-testid="invoice-credit"]')).not.toBeNull()
  })

  it('shows invoice_no_file when there is no file', async () => {
    await setup([invoice('a')])
    expect(byId('invoice-open-file')).toBeNull()
    expect(byId('invoice-no-file')?.textContent?.trim()).toBe('invoice_no_file')
  })

  it('shows an error message when the file cannot be opened', async () => {
    await setup([invoice('a', { fileId: 'f1' })])
    openFile.and.resolveTo('failed')
    byId('source-file-button')!.click()
    await fixture.whenStable()
    expect(onSetErrorMsg).toHaveBeenCalledWith('invoice_file_open_failed')
  })

  it('shows staff neither the lines count nor the file column', async () => {
    await setup([invoice('a', { fileId: 'f1' })], false)
    expect(byId('invoice-lines')).toBeNull()
    expect(byId('invoice-open-file')).toBeNull()
    expect(byId('invoice-no-file')).toBeNull()
    expect(byId('invoices-scan')).toBeNull()
  })

  it('shows the empty state with a scan button for the owner', async () => {
    await setup([])
    expect(byId('invoices-empty')?.textContent).toContain('invoices_empty')
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true)
    el().querySelector<HTMLButtonElement>('app-empty-state button')!.click()
    // Plan 782: the import page gets the way back to this list.
    const target = navigate.calls.mostRecent().args[0] as UrlTree
    expect(TestBed.inject(Router).serializeUrl(target)).toBe('/inventory/import?returnUrl=%2F')
  })

  it('a failed load shows the error with a retry, never the empty message (plan 779)', async () => {
    await setup([])
    loadState.set('failed')
    fixture.detectChanges()
    expect(byId('invoices-empty')).toBeNull()
    expect(el().querySelector('app-empty-state')?.textContent).toContain('load_failed')
    el().querySelector<HTMLButtonElement>('app-empty-state button')!.click()
    expect(retryLoad).toHaveBeenCalledTimes(1)
  })

  it('shows neither rows nor a message while loading (plan 779)', async () => {
    await setup([invoice('a')])
    loadState.set('loading')
    fixture.detectChanges()
    expect(byId('invoice-row')).toBeNull()
    expect(el().querySelector('app-empty-state')).toBeNull()
  })

  it('plan 987: a load that has not started shows one loader and no empty state', async () => {
    await setup([])
    loadState.set('idle')
    fixture.detectChanges()
    expect(el().querySelectorAll('app-loader').length).toBe(1)
    expect(el().querySelector('app-empty-state')).toBeNull()
  })

  it('plan 987: the empty state is a direct child of the list body, which centres it', async () => {
    await setup([])
    const empty = byId('invoices-empty')!
    expect(empty.tagName).toBe('APP-EMPTY-STATE')
    expect(empty.parentElement!.classList).toContain('table-body')
    expect(getComputedStyle(empty.parentElement!).alignContent).toBe('center')
  })

  it('shows the empty state without a button for staff', async () => {
    await setup([], false)
    expect(byId('invoices-empty')).not.toBeNull()
    expect(el().querySelector('app-empty-state button')).toBeNull()
  })

  describe('accounting export (plan 865)', () => {
    const lastMonthDay = () => shiftMonthKey(currentMonthKey(), -1) + '-15'
    const priced = (id: string) =>
      invoice(id, {
        invoiceDate: lastMonthDay(),
        vatIncluded: true,
        lines: [{ printedName: 'a', lineTotal: 118 }] as Invoice['lines']
      })

    beforeEach(() => localStorage.removeItem('accounting-export-codes'))

    it('shows the export button to the owner only', async () => {
      await setup([priced('a')], false)
      expect(byId('invoices-export')).toBeNull()
    })

    it('lists the counts of the picked period in the dialog', async () => {
      await setup([priced('a'), priced('b'), invoice('none', { invoiceDate: lastMonthDay() })])
      byId('invoices-export')!.click()
      fixture.detectChanges()
      expect(byId('export-dialog')).not.toBeNull()
      expect(byId('export-counts')?.textContent).toBe('I=2 L=1 C=0')
    })

    it('an old invoice of fresh produce with no mark is listed to check', async () => {
      const veg = priced('veg')
      veg.lines[0].productId = 'p1'
      products.set([{ _id: 'p1', nameHebrew: 'עגבנייה', categories: ['vegetables'] }])
      await setup([priced('a'), veg])
      byId('invoices-export')!.click()
      fixture.detectChanges()
      expect(byId('export-counts')?.textContent).toBe('I=2 L=0 C=1')
      expect(byId('export-dialog')?.textContent).toContain('accounting_export_check_fresh')
      products.set([])
    })

    it('does not download when the period holds no invoice', async () => {
      await setup([invoice('old', { invoiceDate: '2020-01-01' })])
      byId('invoices-export')!.click()
      fixture.detectChanges()
      const create = spyOn(URL, 'createObjectURL')
      const button = byId('export-download')!
      expect(button.getAttribute('aria-disabled')).toBe('true')
      expect(button.classList.contains('is-disabled')).toBeTrue()
      button.click()
      fixture.detectChanges()
      expect(create).not.toHaveBeenCalled()
      expect(byId('export-done')).toBeNull()
    })

    it('remembers the typed codes for the next time', async () => {
      await setup([priced('a')])
      spyOn(URL, 'createObjectURL').and.returnValue('blob:x')
      spyOn(URL, 'revokeObjectURL')
      byId('invoices-export')!.click()
      fixture.detectChanges()
      const input = el().querySelector<HTMLInputElement>('#export-code-purchases')!
      input.value = '5000'
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      byId('export-download')!.click()
      fixture.detectChanges()
      expect(JSON.parse(localStorage.getItem('accounting-export-codes')!).purchases).toBe('5000')
      expect(byId('export-done')).not.toBeNull()
    })

    it('plan 995: a failed journal download says the export failed', async () => {
      await setup([priced('a')])
      spyOn(URL, 'createObjectURL').and.throwError('blocked')
      byId('invoices-export')!.click()
      fixture.detectChanges()
      byId('export-download')!.click()
      fixture.detectChanges()
      expect(onSetErrorMsg).toHaveBeenCalledOnceWith('export_failed')
    })

    it('opens on this month when an invoice is dated in it (plan 922)', async () => {
      await setup([priced('a'), invoice('now', { invoiceDate: `${currentMonthKey()}-01` })])
      byId('invoices-export')!.click()
      fixture.detectChanges()
      await fixture.whenStable()
      expect(el().querySelector<HTMLInputElement>('#export-from')).not.toBeNull()
      const component = fixture.componentInstance as unknown as { exportFrom_: () => string; exportTo_: () => string }
      expect(component.exportFrom_()).toBe(`${currentMonthKey()}-01`)
      expect(component.exportTo_().startsWith(currentMonthKey())).toBeTrue()
    })

    it('opens on last month when this month has no invoice (plan 922)', async () => {
      await setup([priced('a')])
      byId('invoices-export')!.click()
      fixture.detectChanges()
      const component = fixture.componentInstance as unknown as { exportFrom_: () => string }
      expect(component.exportFrom_()).toBe(`${shiftMonthKey(currentMonthKey(), -1)}-01`)
    })

    it('lists the invoices with their amounts and totals, names why one needs a look, and repeats the totals', async () => {
      const four = [90, 315, 990, 460].map((total, i) =>
        invoice(`i${i}`, {
          invoiceDate: lastMonthDay(),
          vatIncluded: i === 0 ? undefined : false,
          lines: [{ printedName: 'a', lineTotal: total }] as Invoice['lines']
        })
      )
      await setup(four)
      spyOn(URL, 'createObjectURL').and.returnValue('blob:x')
      spyOn(URL, 'revokeObjectURL')
      spyOn(HTMLAnchorElement.prototype, 'click')
      byId('invoices-export')!.click()
      fixture.detectChanges()

      const cells = (row: HTMLElement) =>
        Array.from(row.querySelectorAll('span[dir="ltr"]'))
          .map((c) => c.textContent?.trim())
          .join(' · ')
      const rows = all('export-invoice')
      expect(rows.length).toBe(4)
      expect(rows.map(cells)).toContain('990.00 · 178.20 · 1,168.20')
      expect(cells(byId('export-totals')!)).toBe('1,855.00 · 333.90 · 2,188.90')
      expect(all('export-check-reason').map((r) => r.textContent?.trim())).toEqual(['accounting_export_check_vat'])
      expect(byId('export-check-mark')?.getAttribute('aria-label')).toBe('accounting_export_check_vat')

      byId('export-download')!.click()
      fixture.detectChanges()
      expect(byId('export-done')?.textContent).toBe('E=4 P=1,855.00 V=333.90 S=2,188.90 C=1')
    })
  })
})
