import type { CrewMember, LabourLine, MenuEvent } from '@models/menu-event.model'
import { waLink } from './wa-link.util'

/** A business role as plan 830 stores it in the settings. */
export interface CrewRole {
  key: string
  name: string
  rate: number
  unit: 'hour' | 'event'
}

export interface CrewRoleCount {
  roleKey: string
  roleName: string
  planned: number
  assigned: number
}

export interface CrewByRole {
  /** Roles that have a labour line: planned head-count against the crew rows of that role */
  roles: CrewRoleCount[]
  /** Roles with crew rows but no labour line (planned is 0) */
  unplanned: CrewRoleCount[]
}

type ScheduleEvent = Pick<MenuEvent, 'name' | 'eventDate' | 'startTime' | 'serveTime'>
type Translate = (key: string) => string

const MAX_LINES = 20
const MAX_COUNT = 500

/** Plan 852: per role, planned (sum of the labour lines) against assigned (crew rows); crew roles with no line apart. */
export function crewByRole(crew: readonly CrewMember[], labour: readonly LabourLine[]): CrewByRole {
  const assigned = new Map<string, { name: string; n: number }>()
  for (const member of crew) {
    if (!member.roleKey) continue
    const held = assigned.get(member.roleKey)
    if (held) held.n += 1
    else assigned.set(member.roleKey, { name: member.roleName ?? '', n: 1 })
  }
  const planned = new Map<string, { name: string; n: number }>()
  for (const line of labour) {
    const held = planned.get(line.roleKey)
    if (held) held.n += line.count
    else planned.set(line.roleKey, { name: line.roleName, n: line.count })
  }
  const roles: CrewRoleCount[] = [...planned].map(([roleKey, p]) => ({
    roleKey,
    roleName: p.name,
    planned: p.n,
    assigned: assigned.get(roleKey)?.n ?? 0
  }))
  const unplanned: CrewRoleCount[] = [...assigned]
    .filter(([roleKey]) => !planned.has(roleKey))
    .map(([roleKey, a]) => ({ roleKey, roleName: a.name, planned: 0, assigned: a.n }))
  return { roles, unplanned }
}

/**
 * The labour lines after copying the crew head-counts into them. A line of a role with crew rows gets the crew size
 * as its count (hours, rate and unit stay); a crew role with no line gets a new line; a line is never removed
 * a role with no crew row is untouched. Never mutates its input.
 */
export function feedLabourFromCrew(
  crew: readonly CrewMember[],
  labour: readonly LabourLine[],
  roles: readonly CrewRole[]
): LabourLine[] {
  const sizes = new Map<string, { name: string; n: number }>()
  for (const member of crew) {
    if (!member.roleKey) continue
    const held = sizes.get(member.roleKey)
    if (held) held.n += 1
    else sizes.set(member.roleKey, { name: member.roleName ?? '', n: 1 })
  }
  const next: LabourLine[] = labour.map((line) => {
    const size = sizes.get(line.roleKey)
    return size ? { ...line, count: Math.min(MAX_COUNT, Math.max(1, size.n)) } : { ...line }
  })
  const present = new Set(labour.map((line) => line.roleKey))
  for (const [roleKey, size] of sizes) {
    if (present.has(roleKey) || next.length >= MAX_LINES) continue
    const role = roles.find((r) => r.key === roleKey)
    next.push({
      roleKey,
      roleName: role?.name ?? size.name,
      count: Math.min(MAX_COUNT, size.n),
      rate: role?.rate ?? 0,
      unit: role?.unit ?? 'hour'
    })
  }
  return next
}

/** The message a person gets: the event, its date, their role, their call time (else the start time) and the serve time. */
export function crewScheduleText(member: CrewMember, event: ScheduleEvent, t: Translate): string {
  const call = member.callTime || event.startTime || ''
  const lines = [
    t('crew_msg_greeting').replace('{name}', member.name.trim()),
    `${t('crew_msg_line_event')}: ${event.name}`,
    ...(event.eventDate ? [`${t('crew_msg_line_date')}: ${event.eventDate}`] : []),
    ...(member.roleName ? [`${t('crew_msg_line_role')}: ${member.roleName}`] : []),
    ...(call ? [`${t('crew_msg_line_call')}: ${call}`] : []),
    ...(event.serveTime ? [`${t('crew_msg_line_serve')}: ${event.serveTime}`] : [])
  ]
  return lines.join('\n')
}

/** The WhatsApp link with the schedule text; null when the person has no valid phone. */
export function crewScheduleLink(member: CrewMember, event: ScheduleEvent, t: Translate): string | null {
  return waLink(member.phone, crewScheduleText(member, event, t))
}
