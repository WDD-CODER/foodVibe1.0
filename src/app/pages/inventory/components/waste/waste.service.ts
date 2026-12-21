import { inject, Injectable } from '@angular/core'
import { HttpClient, HttpParams } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../../../environments/environment'
import { API } from '@services/http-storage.adapter'
import type { WasteEntry } from '@schemas/entities/waste-entry.schema'
import type { WasteInput } from '@schemas/waste/waste-input.schema'
import { israelDayOf, shiftPrepDay } from '@schemas/entities/prep-sheet.schema'
import { jerusalemEpoch } from '@schemas/front-desk/local-time'

export type WastePeriod = 'today' | 'week' | 'month'

const PERIOD_DAYS: Readonly<Record<WastePeriod, number>> = { today: 1, week: 7, month: 30 }
const TOP_ITEMS = 10

export interface WasteGroup {
  /** The reason, or the station ('' for none). */
  key: string
  count: number
}

export interface WasteItemGroup extends WasteGroup {
  name: string
  topReason: string
}

export interface WasteGroups {
  byReason: WasteGroup[]
  byStation: WasteGroup[]
  topItems: WasteItemGroup[]
}

export interface WasteCost {
  total: number
  /** Entries whose item is gone or has no price. */
  unpriced: number
  byReason: Map<string, number>
  byStation: Map<string, number>
  byItem: Map<string, number>
}

export function wasteItemKey(entry: Pick<WasteEntry, 'kind' | 'itemId'>): string {
  return `${entry.kind}:${entry.itemId}`
}

/** The first and last millisecond of the period, in Israel calendar days ending today. */
export function periodBounds(period: WastePeriod, now: number): { from: number; to: number } {
  const today = israelDayOf(now)
  return {
    from: jerusalemEpoch(shiftPrepDay(today, 1 - PERIOD_DAYS[period]), '00:00'),
    to: jerusalemEpoch(shiftPrepDay(today, 1), '00:00') - 1
  }
}

/** Plan 935 (F-069): the oldest and the newest day a waste entry can be logged for (Israel days, ISO) — the 30-day report's range. */
export function wasteDateBounds(now: number): { min: string; max: string } {
  const today = israelDayOf(now)
  return { min: shiftPrepDay(today, 1 - PERIOD_DAYS.month), max: today }
}

/** True when the day is a real pick inside the allowed range ('' = today). */
export function wasteDateAllowed(day: string, now: number): boolean {
  if (!day) return true
  const { min, max } = wasteDateBounds(now)
  return day >= min && day <= max
}

/** Today (or no day) sends nothing, so the server stamps the real time; another day is noon Israel time of that day. */
export function wastedAtOf(day: string, now: number): number | undefined {
  if (!day || day === israelDayOf(now)) return undefined
  return jerusalemEpoch(day, '12:00')
}

function countBy(keys: readonly string[]): WasteGroup[] {
  const counts = new Map<string, number>()
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1)
  return [...counts].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count)
}

/** Counts only: amounts of different units are never added together. */
export function groupEntries(entries: readonly WasteEntry[]): WasteGroups {
  const items = new Map<string, WasteEntry[]>()
  for (const entry of entries) {
    const key = wasteItemKey(entry)
    items.set(key, [...(items.get(key) ?? []), entry])
  }
  const topItems = [...items]
    .map(([key, own]) => ({
      key,
      count: own.length,
      name: own[0].itemName,
      topReason: countBy(own.map((e) => e.reason))[0].key
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, TOP_ITEMS)
  return {
    byReason: countBy(entries.map((e) => e.reason)),
    byStation: countBy(entries.map((e) => e.station ?? '')),
    topItems
  }
}

/** `costOne` answers null when the entry cannot be priced. */
export function costOfEntries(
  entries: readonly WasteEntry[],
  costOne: (entry: WasteEntry) => number | null
): WasteCost {
  const out: WasteCost = { total: 0, unpriced: 0, byReason: new Map(), byStation: new Map(), byItem: new Map() }
  const add = (map: Map<string, number>, key: string, cost: number): void => {
    map.set(key, (map.get(key) ?? 0) + cost)
  }
  for (const entry of entries) {
    const cost = costOne(entry)
    if (cost === null) {
      out.unpriced++
      continue
    }
    out.total += cost
    add(out.byReason, entry.reason, cost)
    add(out.byStation, entry.station ?? '', cost)
    add(out.byItem, wasteItemKey(entry), cost)
  }
  return out
}

/** Plan 862: the browser's one client of the waste routes. The server computes every base amount. */
@Injectable({ providedIn: 'root' })
export class WasteService {
  private readonly http_ = inject(HttpClient)
  private readonly base_ = environment.apiUrl

  private url_(path?: string): string {
    return `${this.base_}${API.waste(path)}`
  }

  create(input: WasteInput): Promise<WasteEntry> {
    return firstValueFrom(this.http_.post<WasteEntry>(this.url_(), input))
  }

  void(id: string): Promise<WasteEntry> {
    return firstValueFrom(this.http_.post<WasteEntry>(this.url_(`${encodeURIComponent(id)}/void`), {}))
  }

  load(from: number, to: number): Promise<WasteEntry[]> {
    const params = new HttpParams().set('from', String(from)).set('to', String(to))
    return firstValueFrom(this.http_.get<WasteEntry[]>(this.url_(), { params }))
  }
}
