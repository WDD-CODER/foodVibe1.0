import type { CrewMember, LabourLine, MenuEvent } from '@models/menu-event.model'
import { waLink } from './wa-link.util'

/** Plan 852: the business role rates the feed takes a new line's rate and unit from. */
export interface CrewRole {
  key: string
  name: string
  rate: number
  unit: 'hour' | 'event'
}

/** Plan 852: planned (labour lines) versus assigned (crew rows) head-count of one role. */
export interface CrewRoleCount {
  roleKey: string
  roleName: string
  planned: number
  assigned: number
}

export interface CrewByRole {
  /** Roles that have at least one labour line, in line order */
  roles: CrewRoleCount[]
  /** Crew roles with no labour line (planned is 0) */
  unplanned: CrewRoleCount[]
}

const MAX_LABOUR_LINES = 20
const MAX_COUNT = 500

type ScheduleEvent = Pick<MenuEvent, 'name' | 'eventDate' | 'startTime' | 'serveTime'>
type Translate = (key: string) => string

function crewCounts(crew: readonly CrewMember[]): Map<string, { name: string; count: number }> {
  const counts = new Map<string, { name: string; count: number }>()
  for (const member of crew) {
    const key = member.roleKey ?? ''
    if (!key) continue
    const entry = counts.get(key)
    if (entry) entry.count += 1
    else counts.set(key, { name: member.roleName || key, count: 1 })
  }
  return counts
}

/** Planned head-count per labour role against the crew rows of that role; crew roles with no line are listed apart. */
export function crewByRole(crew: readonly CrewMember[], labour: readonly LabourLine[]): CrewByRole {
  const counts = crewCounts(crew)
  const planned = new Map<string, CrewRoleCount>()
  for (const line of labour) {
    const entry = planned.get(line.roleKey)
    if (entry) entry.planned += line.count
    else
      planned.set(line.roleKey, {
        roleKey: line.roleKey,
        roleName: line.roleName,
        planned: line.count,
        assigned: counts.get(line.roleKey)?.count ?? 0
      })
  }
  const unplanned: CrewRoleCount[] = []
  for (const [roleKey, { name, count }] of counts) {
    if (!planned.has(roleKey)) unplanned.push({ roleKey, roleName: name, planned: 0, assigned: count })
  }
  return { roles: [...planned.values()], unplanned }
}

/**
 * The labour lines after copying the crew head-counts into them: a line of a role with crew gets the crew size (hours,
 * rate and unit stay), a crew role with no line gets a new one from the business role. Never removes a line, never
 * mutates its input.
 */
export function feedLabourFromCrew(
  crew: readonly CrewMember[],
  labour: readonly LabourLine[],
  roles: readonly CrewRole[]
): LabourLine[] {
  const counts = crewCounts(crew)
  const seen = new Set<string>()
  const next = labour.map((line) => {
    const wanted = counts.get(line.roleKey)
    if (!wanted) return { ...line }
    if (seen.has(line.roleKey)) return { ...line }
    seen.add(line.roleKey)
    // Several lines of one role: the first takes what the others do not cover.
    const others = labour.reduce((sum, l) => sum + (l !== line && l.roleKey === line.roleKey ? l.count : 0), 0)
    return { ...line, count: Math.min(MAX_COUNT, Math.max(1, wanted.count - others)) }
  })
  for (const [roleKey, { name, count }] of counts) {
    if (next.length >= MAX_LABOUR_LINES) break
    if (labour.some((line) => line.roleKey === roleKey)) continue
    const role = roles.find((r) => r.key === roleKey)
    next.push({
      roleKey,
      roleName: role?.name ?? name,
      count: Math.min(MAX_COUNT, count),
      rate: role?.rate ?? 0,
      unit: role?.unit ?? 'hour'
    })
  }
  return next
}

/** `2026-12-31` -> `31/12/2026`; anything else is shown as it is. */
function showDate(date: string | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '')
  return match ? `${match[3]}/${match[2]}/${match[1]}` : (date ?? '')
}

/** The message one person gets: event, date, role, call time (the event start time when they have none), serve time. */
export function crewScheduleText(member: CrewMember, event: ScheduleEvent, t: Translate): string {
  const call = member.callTime || event.startTime || ''
  const lines = [
    t('crew_msg_greeting').replace('{name}', member.name),
    `${t('crew_msg_line_event')}: ${event.name}`,
    event.eventDate ? `${t('crew_msg_line_date')}: ${showDate(event.eventDate)}` : '',
    member.roleName ? `${t('crew_msg_line_role')}: ${member.roleName}` : '',
    call ? `${t('crew_msg_line_call')}: ${call}` : '',
    event.serveTime ? `${t('crew_msg_line_serve')}: ${event.serveTime}` : ''
  ]
  return lines.filter(Boolean).join('\n')
}

/** The WhatsApp link with the person's message, or null when they have no usable phone. */
export function crewScheduleLink(member: CrewMember, event: ScheduleEvent, t: Translate): string | null {
  return waLink(member.phone, crewScheduleText(member, event, t))
}
