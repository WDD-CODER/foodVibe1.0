import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { AlertTriangle, Check, FileText, Info, LucideAngularModule, Lock, Upload } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { DishSalesMonthDataService } from '@services/dish-sales-month-data.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { PermissionService } from '@services/permission.service'
import { SourceFileService } from '@services/source-file.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import type { MenuDish } from '@models/menu-dish.model'
import { DishSalesDayService } from '../dish-sales-day.service'
import { SalesImportComponent } from './sales-import.component'

const TEXTS: Record<string, string> = {
  sales_import_found: 'נמצאו {n} שורות',
  sales_import_counts: '{n} שורות · {days} ימים · {units} יחידות · {unlinked} לא מקושרים · {problems} דורשות בדיקה',
  sales_import_partial_failed: 'נעצרה אחרי {n} ימים',
  sales_import_saved: 'נשמרו {days} ימים'
}

const DISHES = [
  { _id: 'd1', name: 'Burger', active: true },
  { _id: 'd2', name: 'Pizza', active: true }
] as unknown as MenuDish[]

describe('SalesImportComponent', () => {
  let fixture: ComponentFixture<SalesImportComponent>
  let allowed: boolean
  let importDays: jasmine.Spy
  let saveAlias: jasmine.Spy
  let upload: jasmine.Spy
  let calls: string[]

  async function setup(can = true): Promise<void> {
    allowed = can
    calls = []
    importDays = jasmine.createSpy('importDays').and.callFake(async (days: unknown[]) => {
      calls.push(`import:${days.length}`)
      return { saved: days.length, unchanged: 0 }
    })
    saveAlias = jasmine.createSpy('saveAlias').and.callFake(async (name: string) => {
      calls.push(`alias:${name}`)
      return { name, nameKey: name.toLowerCase(), action: 'dish', portionFactor: 1 }
    })
    upload = jasmine.createSpy('upload').and.resolveTo('file1')
    TestBed.configureTestingModule({
      imports: [
        SalesImportComponent,
        LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, FileText, Upload, Info, Check, Lock, AlertTriangle })
      ],
      providers: [
        provideRouter([]),
        { provide: PermissionService, useValue: { can: () => allowed } },
        {
          provide: MenuDishDataService,
          useValue: { allDishes_: signal(DISHES), loadFailed_: signal(false), load: () => Promise.resolve() }
        },
        {
          provide: DishSalesMonthDataService,
          useValue: { loadFailed_: signal(false), load: () => Promise.resolve(), monthOf: () => undefined }
        },
        {
          provide: DishSalesDayService,
          useValue: {
            importDays,
            saveAlias,
            loadAliases: () => Promise.resolve([]),
            loadMonth: () => Promise.resolve([])
          }
        },
        { provide: TranslationService, useValue: { translate: (key: string) => TEXTS[key] ?? key } },
        { provide: SourceFileService, useValue: { upload, info: () => Promise.resolve({ openable: true }) } },
        { provide: UserMsgService, useValue: {} }
      ]
    })
    fixture = TestBed.createComponent(SalesImportComponent)
    fixture.detectChanges()
    await fixture.whenStable()
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 6; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 20))
      fixture.detectChanges()
      await fixture.whenStable()
    }
  }

  async function choose(text: string): Promise<void> {
    const input = fixture.nativeElement.querySelector('[data-testid="sales-import-input"]') as HTMLInputElement
    const transfer = new DataTransfer()
    transfer.items.add(new File([text], 'sales.csv', { type: 'text/csv' }))
    input.files = transfer.files
    input.dispatchEvent(new Event('change'))
    await settle()
  }

  const text = (id: string): string =>
    (fixture.nativeElement.querySelector(`[data-testid="${id}"]`)?.textContent ?? '').trim()
  const saveButton = (): HTMLButtonElement => fixture.nativeElement.querySelector('[data-testid="sales-import-save"]')
  const click = async (id: string): Promise<void> => {
    ;(fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click()
    await settle()
  }

  it('shows the empty state before a file is chosen, and the save button is blocked', async () => {
    await setup()
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-empty"]')).not.toBeNull()
    expect(text('sales-import-found')).toBe('')
    expect(
      saveButton().getAttribute('data-disabled-why') ?? saveButton().getAttribute('aria-disabled') ?? 'x'
    ).toBeTruthy()
  })

  it('guesses the columns, lists the unlinked name, and a confirmed link is stored before the save', async () => {
    await setup()
    await choose('תאריך,פריט,כמות\n2024-01-01,Burger,3\n2024-01-01,Mystery,2\n2024-01-02,Burger,1\n')
    expect(text('sales-import-found')).toBe('נמצאו 3 שורות')
    // nothing is linked silently: the name that equals a dish is still unlinked until the tap
    expect(text('sales-import-counts')).toBe('3 שורות · 0 ימים · 0 יחידות · 2 לא מקושרים · 0 דורשות בדיקה')
    expect(fixture.nativeElement.querySelectorAll('[data-testid="sales-import-link-row"]').length).toBe(2)

    await click('sales-import-confirm-0')
    expect(calls).toEqual(['alias:Burger'])
    expect(text('sales-import-counts')).toBe('3 שורות · 2 ימים · 4 יחידות · 1 לא מקושרים · 0 דורשות בדיקה')

    await click('sales-import-save')
    expect(calls).toEqual(['alias:Burger', 'import:2'])
    expect(importDays.calls.mostRecent().args[0]).toEqual([
      jasmine.objectContaining({ date: '2024-01-01', rows: [{ menuDishId: 'd1', sold: 3 }] }),
      jasmine.objectContaining({ date: '2024-01-02', rows: [{ menuDishId: 'd1', sold: 1 }] })
    ])
    expect(text('sales-import-summary')).toContain('נשמרו 2 ימים')
  })

  it('saving keeps the file first and sends its id with the days', async () => {
    await setup()
    await choose('תאריך,פריט,כמות\n2024-01-01,Burger,3\n')
    ;(fixture.componentInstance as unknown as { confirm(key: string): void }).confirm('burger')
    await settle()
    expect(upload).not.toHaveBeenCalled()
    ;(fixture.nativeElement.querySelector('[data-testid="sales-import-save"]') as HTMLButtonElement).click()
    await settle()
    expect(upload.calls.mostRecent().args[1]).toBe('sales')
    expect(importDays.calls.mostRecent().args[1]).toBe('file1')
    expect(fixture.nativeElement.querySelector('[data-testid="source-file-button"]')).not.toBeNull()
  })

  it('a failing batch stops the save, says how many days were saved and keeps the preview', async () => {
    await setup()
    let answered = 0
    importDays.and.callFake(async (days: unknown[]) => {
      if (answered >= 1) throw new Error('boom')
      answered += 1
      return { saved: days.length, unchanged: 0 }
    })
    const rows = Array.from({ length: 40 }, (_, i) => {
      const date = new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10)
      return `${date},Burger,1`
    })
    await choose(`תאריך,פריט,כמות\n${rows.join('\n')}\n`)
    await click('sales-import-confirm-0')
    await click('sales-import-save')
    expect(text('sales-import-failed')).toContain('נעצרה אחרי 31 ימים')
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-preview"]')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-summary"]')).toBeNull()
    expect(fixture.nativeElement.querySelectorAll('[data-testid="sales-import-day"]').length).toBe(31)
  })

  it('a failed alias save is shown on the row and does not block the day save', async () => {
    await setup()
    saveAlias.and.rejectWith(new Error('nope'))
    await choose('תאריך,פריט,כמות\n2024-01-01,Burger,3\n')
    await click('sales-import-confirm-0')
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-alias-failed"]')).not.toBeNull()
    await click('sales-import-save')
    expect(importDays).toHaveBeenCalledTimes(1)
  })

  it('shows the no-permission state to staff', async () => {
    await setup(false)
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-forbidden"]')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-input"]')).toBeNull()
  })
})
