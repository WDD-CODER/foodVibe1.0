import { TestBed } from '@angular/core/testing'
import { signal } from '@angular/core'
import type { CellValue, Workbook, Worksheet } from 'exceljs'

import { MenuExportService } from './menu-export.service'
import { KitchenStateService } from './kitchen-state.service'
import { StationRegistryService } from './station-registry.service'
import { TranslationService } from './translation.service'
import { EventPlanService } from '../engine/event-plan.service'
import { computeEventPlan } from '../engine/event-plan.engine'
import { buildFixtureInput } from '../engine/testing/event-plan.fixture'
import { MenuEvent } from '@models/menu-event.model'
import { PermissionService } from './permission.service'
import type { ExportPayload } from '../utils/export.util'

/** The dictionary words these exports read (values as in dictionary.json); other keys come back as themselves. */
const HE: Record<string, string> = {
  test: 'אירוע ניסיון',
  buffet_family: 'בופה / משפחתי',
  general_group: 'קבוצה כללית',
  shopping_total: 'סה״כ',
  partial_total: 'חלקי',
  line_status_deleted: 'נמחק',
  line_status_no_conversion: 'לא ניתן לאחד – חסרה המרה',
  line_status_unlinked: 'לא מקושר',
  prep_sheets: 'דפי הכנה',
  prep_sheets_nothing: 'אין מה להדפיס',
  prep_sheets_guests: '{n} סועדים',
  prep_sheets_col_note: 'הערה',
  prep_sheets_col_from: 'בתוך',
  prep_sheets_col_prep: 'הכנה',
  prep_sheets_col_product: 'מוצר',
  prep_sheets_col_purchase: 'יחידות רכש',
  prep_sheets_col_qty: 'כמות',
  prep_sheets_col_unit: 'יחידה',
  prep_sheets_for_dish: 'למנה',
  prep_sheets_no_preps: 'אין הכנות במנה זו',
  export_shopping_list: 'רשימת קניות',
  export_sheet_menu_info: 'פרטי התפריט',
  export_section_fallback: 'מקטע',
  export_sheet_fallback: 'גיליון',
  export_menu_fallback: 'תפריט'
}

const LATIN = /[A-Za-z]/

function cell(ws: Worksheet, row: number, col: number): CellValue {
  return ws.getRow(row).getCell(col).value
}

function rowTexts(ws: Worksheet, row: number): string[] {
  const values = ws.getRow(row).values as CellValue[]
  return values.filter((v) => v !== undefined && v !== null).map((v) => String(v))
}

describe('MenuExportService (plan 471: house style, Hebrew)', () => {
  let service: MenuExportService
  const fixtureInput = buildFixtureInput()
  const fixturePlan = computeEventPlan(fixtureInput)
  const menu: MenuEvent = fixtureInput.event
  let planSpy: jasmine.SpyObj<EventPlanService>

  beforeEach(() => {
    planSpy = jasmine.createSpyObj<EventPlanService>('EventPlanService', ['planFor'])
    planSpy.planFor.and.returnValue(fixturePlan)
    const translation = { translate: (k: string | undefined) => HE[(k ?? '').trim().toLowerCase()] ?? k ?? '' }

    TestBed.configureTestingModule({
      providers: [
        MenuExportService,
        { provide: KitchenStateService, useValue: { products_: signal(fixtureInput.products) } },
        { provide: EventPlanService, useValue: planSpy },
        { provide: TranslationService, useValue: translation },
        { provide: StationRegistryService, useValue: { stations_: signal(['קר']) } },
        { provide: PermissionService, useValue: { isStaff_: isStaff } }
      ]
    })
    service = TestBed.inject(MenuExportService)
  })

  const isStaff = signal(false)
  afterEach(() => isStaff.set(false))
  const MONEY_HEADERS = ['עלות מזון (₪)', 'עלות למנה', 'מחיר מכירה']
  const headersOf = (payload: ExportPayload): string[] =>
    payload.sections.flatMap((s) => (s.headerRow ?? []).map((h) => String(h)))

  describe('plan 917: staff get no money in the event workbook', () => {
    it('the "all" view: no food cost, cost per portion or sell price for staff; the owner keeps them', () => {
      isStaff.set(true)
      const staff = service.getMenuAllViewPreviewPayload(menu, fixtureInput.recipes)
      for (const header of MONEY_HEADERS) expect(headersOf(staff)).not.toContain(header)
      const dishSections = staff.sections.slice(1)
      expect(dishSections.length).toBeGreaterThan(0)
      for (const s of dishSections) {
        expect(s.headerRow?.length).toBe(2)
        expect(s.rows.every((r) => r.length === 2)).toBeTrue()
      }
      isStaff.set(false)
      const owner = service.getMenuAllViewPreviewPayload(menu, fixtureInput.recipes)
      for (const header of MONEY_HEADERS) expect(headersOf(owner)).toContain(header)
    })

    it('the info view and its workbook: no sell price for staff; the owner keeps it', async () => {
      isStaff.set(true)
      expect(headersOf(service.getMenuInfoPreviewPayload(menu, fixtureInput.recipes))).not.toContain('מחיר מכירה')
      const staffWb = await service.buildMenuInfoWorkbook(menu, fixtureInput.recipes)
      for (const ws of staffWb.worksheets.slice(1)) expect(rowTexts(ws, 3)).not.toContain('מחיר מכירה')
      isStaff.set(false)
      expect(headersOf(service.getMenuInfoPreviewPayload(menu, fixtureInput.recipes))).toContain('מחיר מכירה')
      const ownerWb = await service.buildMenuInfoWorkbook(menu, fixtureInput.recipes)
      expect(rowTexts(ownerWb.worksheets[1], 3)).toContain('מחיר מכירה')
    })

    it('the shopping sheet and preview: no line-total column and no total row for staff', async () => {
      isStaff.set(true)
      const ws = (await service.buildMenuShoppingListWorkbook(menu, [], fixtureInput.products)).worksheets[0]
      expect(rowTexts(ws, 3)).not.toContain('סה״כ שורה')
      const rowNumbers = Array.from({ length: ws.rowCount }, (_, i) => i + 1)
      expect(rowNumbers.some((n) => rowTexts(ws, n).includes('סה״כ'))).toBeFalse()
      const preview = service.getMenuShoppingListPreviewPayload(menu, [], fixtureInput.products)
      expect(preview.sections[0].headerRow).not.toContain('סה״כ שורה')
      expect(preview.sections[0].rows.some((r) => r.includes('סה״כ'))).toBeFalse()
      const all = await service.buildAllTogetherMenuWorkbook(menu, fixtureInput.recipes, fixtureInput.products)
      for (const sheet of all.worksheets) {
        for (const header of [...MONEY_HEADERS, 'סה״כ שורה']) expect(rowTexts(sheet, 3)).not.toContain(header)
      }
    })
  })

  const builders: [string, () => Promise<Workbook>][] = [
    ['buildMenuInfoWorkbook', () => service.buildMenuInfoWorkbook(menu, fixtureInput.recipes)],
    [
      'buildMenuShoppingListWorkbook',
      () => service.buildMenuShoppingListWorkbook(menu, fixtureInput.recipes, fixtureInput.products)
    ],
    ['buildChecklistWorkbook by_dish', () => service.buildChecklistWorkbook(menu, fixtureInput.recipes, 'by_dish')],
    [
      'buildChecklistWorkbook by_category',
      () => service.buildChecklistWorkbook(menu, fixtureInput.recipes, 'by_category')
    ],
    [
      'buildChecklistWorkbook by_station',
      () => service.buildChecklistWorkbook(menu, fixtureInput.recipes, 'by_station')
    ],
    [
      'buildAllTogetherMenuWorkbook',
      () => service.buildAllTogetherMenuWorkbook(menu, fixtureInput.recipes, fixtureInput.products)
    ]
  ]

  for (const [label, build] of builders) {
    it(`${label}: Hebrew sheet names, right to left, rows 1–3 are title / meta / header`, async () => {
      const wb = await build()
      expect(wb.worksheets.length).toBeGreaterThan(0)
      for (const ws of wb.worksheets) {
        expect(LATIN.test(ws.name)).withContext(ws.name).toBeFalse()
        expect(ws.views[0])
          .withContext(ws.name)
          .toEqual(jasmine.objectContaining({ rightToLeft: true, state: 'frozen', ySplit: 3 }))
        expect(String(cell(ws, 1, 1)).length)
          .withContext(`${ws.name} title`)
          .toBeGreaterThan(0)
        expect(String(cell(ws, 2, 1)))
          .withContext(`${ws.name} meta`)
          .toContain('100')
        expect(LATIN.test(String(cell(ws, 2, 1))))
          .withContext(`${ws.name} meta`)
          .toBeFalse()
        const header = rowTexts(ws, 3)
        expect(header.length).withContext(`${ws.name} header`).toBeGreaterThan(0)
        for (const text of header) expect(LATIN.test(text)).withContext(`${ws.name}: ${text}`).toBeFalse()
        expect(ws.pageSetup.paperSize).toBe(9)
        expect(ws.pageSetup.fitToWidth).toBe(1)
      }
    })
  }

  it('the cover shows the event type in Hebrew from the dictionary when there is no snapshot', async () => {
    const wb = await service.buildMenuInfoWorkbook(menu, fixtureInput.recipes)
    const cover = wb.worksheets[0]
    expect(cover.name).toBe('פרטי התפריט')
    expect(cell(cover, 5, 2)).toBe('אירוע ניסיון')
    expect(String(cell(cover, 2, 1))).toContain('אירוע ניסיון')
  })

  it('the cover prefers the stored event-type snapshot name', async () => {
    const withSnapshot: MenuEvent = {
      ...menu,
      eventType: 'wedding',
      eventTypeSnapshot: { key: 'wedding', name: 'חתונה', coefficient: 1 }
    }
    const cover = (await service.buildMenuInfoWorkbook(withSnapshot, fixtureInput.recipes)).worksheets[0]
    expect(cell(cover, 5, 2)).toBe('חתונה')
    const preview = service.getMenuInfoPreviewPayload(withSnapshot, fixtureInput.recipes)
    expect(preview.subtitle).toContain('חתונה')
  })

  it('a section without a name gets the Hebrew fallback; two equal names stay unique', async () => {
    const section = menu.sections[0]
    const twoSections: MenuEvent = {
      ...menu,
      sections: [
        { ...section, _id: 'a', name: '', sortOrder: 0 },
        { ...section, _id: 'b', name: 'עיקריות', sortOrder: 1 },
        { ...section, _id: 'c', name: 'עיקריות', sortOrder: 2 }
      ]
    }
    const names = (await service.buildMenuInfoWorkbook(twoSections, fixtureInput.recipes)).worksheets.map((w) => w.name)
    expect(names).toEqual(['פרטי התפריט', 'מקטע', 'עיקריות', 'עיקריות 2'])
  })

  it('the shopping list keeps its bold total row and the preview title is Hebrew', async () => {
    const ws = (await service.buildMenuShoppingListWorkbook(menu, [], fixtureInput.products)).worksheets[0]
    expect(ws.name).toBe('רשימת קניות')
    const rowNumbers = Array.from({ length: ws.rowCount }, (_, i) => i + 1)
    const totalRow = rowNumbers.find((n) => rowTexts(ws, n).includes('סה״כ')) ?? 0
    expect(totalRow).toBeGreaterThan(3)
    expect(ws.getRow(totalRow).font?.bold).toBeTrue()
    const preview = service.getMenuShoppingListPreviewPayload(menu, [], fixtureInput.products)
    expect(preview.title).toBe('אירוע בדיקה — רשימת קניות')
  })

  describe('plan 922: dish cost, money cells and one date style', () => {
    const SHEKEL = '"₪"#,##0.00'
    const dated: MenuEvent = {
      ...menu,
      eventDate: '2026-12-13',
      sections: [
        {
          _id: 's1',
          name: 'מנות עיקריות',
          sortOrder: 0,
          items: [{ recipeId: 'chicken', recipeType: 'dish', derivedPortions: 330, sellPrice: 0 }]
        }
      ]
    }
    const rowNumbers = (ws: Worksheet): number[] => Array.from({ length: ws.rowCount }, (_, i) => i + 1)
    const allTexts = (wb: Workbook): string =>
      wb.worksheets.flatMap((ws) => rowNumbers(ws).flatMap((n) => rowTexts(ws, n))).join('|')

    beforeEach(() => {
      const rawLines = fixturePlan.rawLines.map((l, i) => ({ ...l, lineCost: [43.2, 1680.4, 15609][i] ?? l.lineCost }))
      planSpy.planFor.and.returnValue({
        ...fixturePlan,
        rawLines,
        dishCosts: [{ ...fixturePlan.dishCosts[0], itemKey: 's1|0', cost: 4728.9 }]
      })
    })

    it('a section sheet states portions, food cost, cost per portion and sell price', async () => {
      const ws = (await service.buildMenuInfoWorkbook(dated, fixtureInput.recipes)).worksheets[1]
      expect(rowTexts(ws, 3).slice(1)).toEqual(['מנות', 'עלות מזון (₪)', 'עלות למנה', 'מחיר מכירה'])
      expect([2, 3, 4, 5].map((c) => cell(ws, 4, c))).toEqual([330, 4728.9, 14.33, 0])
      expect([3, 4, 5].map((c) => ws.getCell(4, c).numFmt)).toEqual([SHEKEL, SHEKEL, SHEKEL])
      const preview = service.getMenuInfoPreviewPayload(dated, fixtureInput.recipes)
      expect(preview.sections[1].rows[0].slice(1)).toEqual([330, 4728.9, 14.33, 0])
    })

    it('the shopping sheet line totals and the total are shekel cells', async () => {
      const ws = (await service.buildMenuShoppingListWorkbook(dated, [], fixtureInput.products)).worksheets[0]
      const moneyRows = rowNumbers(ws).filter((n) => n > 3 && typeof cell(ws, n, 6) === 'number')
      const values = moneyRows.map((n) => cell(ws, n, 6))
      for (const value of [43.2, 1680.4, 15609]) expect(values).toContain(value)
      for (const n of moneyRows) expect(ws.getCell(n, 6).numFmt).withContext(`row ${n}`).toBe(SHEKEL)
    })

    it('every sheet writes the event date as 13.12.2026', async () => {
      const wb = await service.buildAllTogetherMenuWorkbook(dated, fixtureInput.recipes, fixtureInput.products)
      expect(allTexts(wb)).not.toContain('2026-12-13')
      expect(cell(wb.worksheets[0], 6, 2)).toBe('13.12.2026')
      for (const ws of wb.worksheets) {
        expect(String(cell(ws, 2, 1)))
          .withContext(ws.name)
          .toContain('13.12.2026')
      }
    })

    it('staff keep the portions and get no cost, cost per portion or sell price column', async () => {
      isStaff.set(true)
      const ws = (await service.buildMenuInfoWorkbook(dated, fixtureInput.recipes)).worksheets[1]
      expect(rowTexts(ws, 3).slice(1)).toEqual(['מנות'])
      expect(cell(ws, 4, 2)).toBe(330)
      expect(cell(ws, 4, 3)).toBeNull()
    })
  })
})
