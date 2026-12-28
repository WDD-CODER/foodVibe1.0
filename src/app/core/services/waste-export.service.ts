/** The waste report's export (plan 893): one payload for the preview and one workbook for the file. */

import { Injectable, inject } from '@angular/core'
// Type-only (erased): the library is loaded at the point of use (plan 302 M4b).
import type { Workbook } from 'exceljs'
import type { WasteEntry } from '@schemas/entities/waste-entry.schema'
import {
  costOfEntries,
  groupEntries,
  type WasteCost,
  type WastePeriod
} from '../../pages/inventory/components/waste/waste.service'
import { roundExportNumber, type ExportPayload, type ExportSection, type ExportSectionRow } from '../utils/export.util'
import { addStyledTableSheet, downloadWorkbook } from './excel-workbook.util'
import { KitchenStateService } from './kitchen-state.service'
import { PermissionService } from './permission.service'
import { RecipeCostService } from './recipe-cost.service'
import { TranslationService } from './translation.service'

const PERIOD_LABEL_KEYS: Readonly<Record<WastePeriod, string>> = {
  today: 'waste_period_today',
  week: 'waste_period_7',
  month: 'waste_period_30'
}

/** One section of the report; `total` is the owner's cost total of the entries list. */
interface ReportSection {
  title: string
  header: ExportSectionRow
  rows: ExportSectionRow[]
  total?: ExportSectionRow
  /** The cost column (1-based); absent when the caller sees no money. */
  moneyColumns?: number[]
}

@Injectable({ providedIn: 'root' })
export class WasteExportService {
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly recipeCost_ = inject(RecipeCostService)
  private readonly permission_ = inject(PermissionService)
  private readonly translation_ = inject(TranslationService)

  /** Today's price of what was thrown away; null when the item is gone or has no price. */
  costOf(entry: WasteEntry): number | null {
    if (entry.kind === 'product') {
      if (!this.kitchen_.productsById_().has(entry.itemId)) return null
      // A shelf amount: it is thrown away as it was bought, so no trim is added.
      const cost = this.recipeCost_.getCostAsBought(entry.itemId, {
        amount: entry.quantity,
        unit: entry.unit,
        supplierId: entry.supplierId
      })
      return cost > 0 ? cost : null
    }
    if (!this.kitchen_.recipesById_().has(entry.itemId)) return null
    const cost = this.recipeCost_.getCostForIngredient({
      _id: entry._id,
      type: 'recipe',
      referenceId: entry.itemId,
      amount: entry.quantity,
      unit: entry.unit
    })
    return cost > 0 ? cost : null
  }

  getReportPreviewPayload(entries: readonly WasteEntry[], period: WastePeriod): ExportPayload {
    const head = {
      title: this.t_('waste_export_title'),
      subtitle: this.t_(PERIOD_LABEL_KEYS[period]),
      exportedAt: new Date().toISOString()
    }
    if (entries.length === 0) return { ...head, sections: [{ rows: [[this.t_('waste_empty_period')]] }] }

    const cost = this.cost_(entries)
    const sections: ExportSection[] = this.sections_(entries, cost).map((s) => ({
      title: s.title,
      headerRow: s.header,
      rows: s.rows
    }))
    const summary: { label: string; value: string | number }[] = [
      { label: this.t_('waste_export_total_entries'), value: entries.length }
    ]
    if (cost) {
      summary.push({ label: this.t_('waste_cost_total'), value: `₪${cost.total.toFixed(2)}` })
      if (cost.unpriced > 0) {
        summary.push({
          label: this.t_('cost'),
          value: this.t_('waste_unpriced').replace('{n}', String(cost.unpriced))
        })
      }
    }
    return { ...head, sections, summary }
  }

  /** One right-to-left sheet per section; testable without a download. */
  async buildReportWorkbook(entries: readonly WasteEntry[], period: WastePeriod): Promise<Workbook> {
    const ExcelJS = await import('exceljs')
    const wb = new ExcelJS.Workbook()
    const title = this.t_('waste_export_title')
    const meta = this.t_(PERIOD_LABEL_KEYS[period])
    if (entries.length === 0) {
      addStyledTableSheet(wb, { name: title, title, meta, header: [this.t_('waste_empty_period')], rows: [] })
      return wb
    }
    for (const section of this.sections_(entries, this.cost_(entries))) {
      addStyledTableSheet(wb, {
        name: section.title,
        title: `${title} — ${section.title}`,
        meta,
        header: section.header,
        rows: section.rows,
        totalRow: section.total,
        moneyColumns: section.moneyColumns
      })
    }
    return wb
  }

  /** File name: waste-report_{period}.xlsx */
  async exportReport(entries: readonly WasteEntry[], period: WastePeriod): Promise<void> {
    await downloadWorkbook(await this.buildReportWorkbook(entries, period), `waste-report_${period}.xlsx`)
  }

  private cost_(entries: readonly WasteEntry[]): WasteCost | null {
    return this.permission_.isOwner_() ? costOfEntries(entries, (e) => this.costOf(e)) : null
  }

  private sections_(entries: readonly WasteEntry[], cost: WasteCost | null): ReportSection[] {
    const groups = groupEntries(entries)
    const money = (value: number | null | undefined): ExportSectionRow =>
      cost ? [value === null || value === undefined ? '' : roundExportNumber(value)] : []
    const moneyHeader: ExportSectionRow = cost ? [this.t_('cost')] : []
    const count = this.t_('waste_export_total_entries')
    const reason = this.t_('waste_reason')
    const station = this.t_('waste_station')

    const sections: ReportSection[] = [
      {
        title: this.t_('waste_by_reason'),
        header: [reason, count, ...moneyHeader],
        rows: groups.byReason.map((g) => [this.reason_(g.key), g.count, ...money(cost?.byReason.get(g.key))])
      },
      {
        title: this.t_('waste_by_station'),
        header: [station, count, ...moneyHeader],
        rows: groups.byStation.map((g) => [this.station_(g.key), g.count, ...money(cost?.byStation.get(g.key))])
      },
      {
        title: this.t_('waste_top_items'),
        header: [this.t_('waste_item'), count, reason, ...moneyHeader],
        rows: groups.topItems.map((g) => [
          g.name,
          g.count,
          this.reason_(g.topReason),
          ...money(cost?.byItem.get(g.key))
        ])
      },
      {
        title: this.t_('waste_export_entries'),
        header: [
          this.t_('date'),
          this.t_('waste_item'),
          this.t_('quantity'),
          this.t_('unit'),
          reason,
          station,
          this.t_('waste_note'),
          this.t_('waste_export_logged_by'),
          ...moneyHeader
        ],
        rows: entries.map((e) => [
          this.time_(e.wastedAt),
          e.itemName,
          e.quantity,
          this.t_(e.unit),
          this.reason_(e.reason),
          this.station_(e.station ?? ''),
          e.note ?? '',
          e.createdByName,
          ...money(cost ? this.costOf(e) : null)
        ]),
        total: cost
          ? [this.t_('waste_cost_total'), '', '', '', '', '', '', '', roundExportNumber(cost.total)]
          : undefined
      }
    ]
    // The cost is each section's last column.
    return cost ? sections.map((s) => ({ ...s, moneyColumns: [s.header.length] })) : sections
  }

  private time_(at: number): string {
    return new Date(at).toLocaleString('he-IL', {
      timeZone: 'Asia/Jerusalem',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
  }

  private reason_(reason: string): string {
    return this.t_(`waste_reason_${reason}`)
  }

  private station_(station: string): string {
    return this.t_(station || 'waste_station_none')
  }

  private t_(key: string): string {
    return this.translation_.translate(key)
  }
}
