import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { WasteEntry } from '@schemas/entities/waste-entry.schema'
import { KitchenStateService } from './kitchen-state.service'
import { PermissionService } from './permission.service'
import { RecipeCostService } from './recipe-cost.service'
import { TranslationService } from './translation.service'
import { WasteExportService } from './waste-export.service'

const WORDS: Record<string, string> = {
  waste_export_title: 'דוח פסולת',
  waste_empty_period: 'אין פסולת בתקופה הזו'
}

const entry = (id: string, itemId = 'p1'): WasteEntry =>
  ({
    _id: id,
    kind: 'product',
    itemId,
    itemName: 'קמח',
    quantity: 2,
    unit: 'kg',
    reason: 'expired',
    station: 'גריל',
    note: 'רטוב',
    createdByName: 'דנה',
    wastedAt: Date.UTC(2026, 11, 9, 8, 30)
  }) as unknown as WasteEntry

describe('WasteExportService', () => {
  const owner = signal(true)
  let service: WasteExportService

  beforeEach(() => {
    owner.set(true)
    TestBed.configureTestingModule({
      providers: [
        {
          provide: KitchenStateService,
          useValue: { productsById_: signal(new Map([['p1', {}]])), recipesById_: signal(new Map()) }
        },
        { provide: RecipeCostService, useValue: { getCostAsBought: () => 7, getCostForIngredient: () => 7 } },
        { provide: PermissionService, useValue: { isOwner_: owner } },
        { provide: TranslationService, useValue: { translate: (k: string) => WORDS[k] ?? k } }
      ]
    })
    service = TestBed.inject(WasteExportService)
  })

  it('has the title, the period, the grouped sections and every entry', () => {
    const payload = service.getReportPreviewPayload([entry('a'), entry('b')], 'week')
    expect(payload.title).toBe('דוח פסולת')
    expect(payload.subtitle).toBe('waste_period_7')
    expect(payload.sections.map((s) => s.title)).toEqual([
      'waste_by_reason',
      'waste_by_station',
      'waste_top_items',
      'waste_export_entries'
    ])
    expect(payload.sections[3].headerRow).toEqual([
      'date',
      'waste_item',
      'quantity',
      'unit',
      'waste_reason',
      'waste_station',
      'waste_note',
      'waste_export_logged_by',
      'cost'
    ])
    expect(payload.sections[3].rows.length).toBe(2)
    expect(payload.sections[3].rows[0].slice(1)).toEqual([
      'קמח',
      2,
      'kg',
      'waste_reason_expired',
      'גריל',
      'רטוב',
      'דנה',
      7
    ])
    expect(String(payload.sections[3].rows[0][0])).toContain('10:30')
  })

  it('gives the owner cost columns and a total, and counts what has no price', () => {
    const payload = service.getReportPreviewPayload([entry('a'), entry('b', 'gone')], 'today')
    expect(payload.sections[0].rows[0]).toEqual(['waste_reason_expired', 2, 7])
    expect(payload.summary?.map((s) => s.value)).toEqual([2, '₪7.00', 'waste_unpriced'])
  })

  it('gives anyone else no money', () => {
    owner.set(false)
    const payload = service.getReportPreviewPayload([entry('a')], 'today')
    expect(payload.sections[0].rows[0]).toEqual(['waste_reason_expired', 1])
    expect(payload.sections[3].headerRow).not.toContain('cost')
    expect(JSON.stringify(payload)).not.toContain('₪')
    expect(payload.summary?.length).toBe(1)
  })

  it('says one line for an empty period', () => {
    const payload = service.getReportPreviewPayload([], 'month')
    expect(payload.sections).toEqual([{ rows: [['אין פסולת בתקופה הזו']] }])
    expect(payload.summary).toBeUndefined()
  })

  it('builds one right-to-left sheet per section, with the total on the entries', async () => {
    const wb = await service.buildReportWorkbook([entry('a')], 'week')
    expect(wb.worksheets.length).toBe(4)
    expect(wb.worksheets.every((ws) => ws.views[0].rightToLeft)).toBeTrue()
    expect(wb.worksheets[3].getRow(5).getCell(9).value).toBe(7)
  })

  it('names the file after the period', async () => {
    let name = ''
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      name = this.download
    })
    await service.exportReport([entry('a')], 'month')
    expect(name).toBe('waste-report_month.xlsx')
  })

  it('writes the cost cells as shekels (plan 922)', async () => {
    const costs: Record<string, number> = { a: 2.5, b: 27.5 }
    spyOn(service, 'costOf').and.callFake((e: WasteEntry) => costs[e._id] ?? 36.25)
    const wb = await service.buildReportWorkbook([entry('a'), entry('b'), entry('c')], 'week')
    const ws = wb.worksheets[3]
    expect([4, 5, 6].map((r) => ws.getCell(r, 9).value)).toEqual([2.5, 27.5, 36.25])
    for (const row of [4, 5, 6, 7]) expect(ws.getCell(row, 9).numFmt).toBe('"₪"#,##0.00')
    expect(wb.worksheets[0].getCell(4, 3).numFmt).toBe('"₪"#,##0.00')
    expect(wb.worksheets[0].getCell(4, 2).numFmt).toBeFalsy()
  })
})
