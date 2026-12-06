import type { LabourRate } from '@schemas/entities'
import type { CrewMember, LabourLine, MenuEvent } from '@models/menu-event.model'
import { waLink } from './wa-link.util'

/**
 * Plan 852: the crew roster of an event against its labour lines (plan 830), and the schedule message each person
 * gets. Pure functions: no money is computed here (cost stays in `event-pricing.ts`) and nothing is mutated.
 */

/** A labour line list holds at most this many lines (the event schema's limit). */
const LABOUR_MAX = 20

export interface CrewRoleCount {
  roleKey: string
  roleName: string
  /** Sum of the labour-line head-counts of the role */
  planned: number
  /** Named crew rows with the role */
  assigned: number
}

export interface CrewByRole {
  /** One entry per role that has a labour line, in the order of the lines */
  roles: CrewRoleCount[]
  /** Crew roles without any labour line ("not planned in the labour cost") */
  unplanned: CrewRoleCount[]
  /** All named crew rows */
  assignedTotal: number
}

export type CrewEvent = Pick<MenuEvent, 'name' | 'eventDate' | 'startTime' | 'serveTime'>
export type Translate = (key: string) => string

/** A row counts once it has a name (a nameless row is dropped on save). */
function named(crew: readonly CrewMember[]): CrewMember[] {
  return crew.filter((member) => member.name.trim() !== '')
}

/** Named crew rows per role key, with the first role name seen (rows without a role are not counted). */
function crewCounts(crew: readonly CrewMember[]): Map<string, { roleName: string; count: number }> {
  const counts = new Map<string, { roleName: string; count: number }>()
  for (const member of named(crew)) {
    if (!member.roleKey) continue
    const entry = counts.get(member.roleKey)
    if (entry) entry.count += 1
    else counts.set(member.roleKey, { roleName: member.roleName ?? member.roleKey, count: 1 })
  }
  return counts
}

/** Planned (labour lines) against assigned (crew rows) per role, plus the crew roles no line plans. */
export function crewByRole(crew: readonly CrewMember[], labour: readonly LabourLine[]): CrewByRole {
  const counts = crewCounts(crew)
  const roles: CrewRoleCount[] = []
  for (const line of labour) {
    const known = roles.find((role) => role.roleKey === line.roleKey)
    if (known) known.planned += line.count
    else
      roles.push({
        roleKey: line.roleKey,
        roleName: line.roleName,
        planned: line.count,
        assigned: counts.get(line.roleKey)?.count ?? 0
      })
  }
  const unplanned: CrewRoleCount[] = []
  for (const [roleKey, entry] of counts) {
    if (!roles.some((role) => role.roleKey === roleKey))
      unplanned.push({ roleKey, roleName: entry.roleName, planned: 0, assigned: entry.count })
  }
  return { roles, unplanned, assignedTotal: named(crew).length }
}

/**
 * The labour lines with the crew's head-counts: a role with crew rows gets its crew size (hours, rate and unit
 * stay); when a role has several lines, its first line takes the crew size less the other lines (at least 1).
 * A crew role without a line gets a new line (rate and unit from the business role; rate 0 per hour when the
 * business no longer has the role). A role without crew rows is untouched and no line is ever removed.
 */
export function feedLabourFromCrew(
  crew: readonly CrewMember[],
  labour: readonly LabourLine[],
  roles: readonly LabourRate[]
): LabourLine[] {
  const counts = crewCounts(crew)
  const seen = new Set<string>()
  const next = labour.map((line, index) => {
    const entry = counts.get(line.roleKey)
    if (!entry || seen.has(line.roleKey)) return { ...line }
    seen.add(line.roleKey)
    const others = labour
      .filter((other, i) => i !== index && other.roleKey === line.roleKey)
      .reduce((sum, other) => sum + other.count, 0)
    return { ...line, count: Math.max(1, entry.count - others) }
  })
  for (const [roleKey, entry] of counts) {
    if (seen.has(roleKey) || next.length >= LABOUR_MAX) continue
    const role = roles.find((r) => r.key === roleKey)
    next.push({
      roleKey,
      roleName: role?.name ?? entry.roleName,
      count: entry.count,
      rate: role?.rate ?? 0,
      unit: role?.unit ?? 'hour'
    })
  }
  return next
}

/** 'YYYY-MM-DD' as 'DD/MM/YYYY'; any other text as it is. */
function displayDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : date
}

/** The schedule message of one person: event, date, role, call time (else the event start) and serve time. */
export function crewScheduleText(member: CrewMember, event: CrewEvent, t: Translate): string {
  const lines = [t('crew_msg_greeting').replace('{name}', member.name.trim())]
  lines.push(`${t('crew_msg_line_event')}: ${event.name}`)
  if (event.eventDate) lines.push(`${t('crew_msg_line_date')}: ${displayDate(event.eventDate)}`)
  if (member.roleName) lines.push(`${t('crew_msg_line_role')}: ${member.roleName}`)
  const call = member.callTime || event.startTime
  if (call) lines.push(`${t('crew_msg_line_call')}: ${call}`)
  if (event.serveTime) lines.push(`${t('crew_msg_line_serve')}: ${event.serveTime}`)
  return lines.join('\n')
}

/** The WhatsApp link with the person's schedule; null without a valid phone. */
export function crewScheduleLink(member: CrewMember, event: CrewEvent, t: Translate): string | null {
  return waLink(member.phone, crewScheduleText(member, event, t))
}

/** Every named person's message, one block each, separated by a blank line. */
export function crewScheduleAll(crew: readonly CrewMember[], event: CrewEvent, t: Translate): string {
  return named(crew)
    .map((member) => crewScheduleText(member, event, t))
    .join('\n\n')
}
