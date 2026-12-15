import type { CrewMember, LabourLine } from '@models/menu-event.model'
import { crewByRole, crewScheduleLink, crewScheduleText, feedLabourFromCrew, type CrewRole } from './crew-schedule.util'

const DICT: Record<string, string> = {
  crew_msg_greeting: 'היי {name}, ההזמנה שלך לאירוע:',
  crew_msg_line_event: 'אירוע',
  crew_msg_line_date: 'תאריך',
  crew_msg_line_role: 'תפקיד',
  crew_msg_line_call: 'שעת הגעה',
  crew_msg_line_serve: 'שעת הגשה'
}
const t = (key: string): string => DICT[key] ?? key

const cook = (id: string, extra: Partial<CrewMember> = {}): CrewMember => ({
  id,
  name: 'n' + id,
  roleKey: 'c',
  roleName: 'טבח',
  ...extra
})
const waiter = (id: string): CrewMember => ({ id, name: 'n' + id, roleKey: 'w', roleName: 'מלצר' })
const line = (roleKey: string, count: number, extra: Partial<LabourLine> = {}): LabourLine => ({
  roleKey,
  roleName: roleKey === 'c' ? 'טבח' : 'מלצר',
  count,
  hours: 6,
  rate: 80,
  unit: 'hour',
  ...extra
})
const ROLES: CrewRole[] = [
  { key: 'c', name: 'טבח', rate: 80, unit: 'hour' },
  { key: 'w', name: 'מלצר', rate: 300, unit: 'event' }
]

describe('crewByRole', () => {
  it('counts planned and assigned per role', () => {
    const result = crewByRole([waiter('1'), waiter('2'), waiter('3'), cook('4')], [line('w', 4), line('c', 2)])
    expect(result.roles).toEqual([
      { roleKey: 'w', roleName: 'מלצר', planned: 4, assigned: 3 },
      { roleKey: 'c', roleName: 'טבח', planned: 2, assigned: 1 }
    ])
    expect(result.unplanned).toEqual([])
  })

  it('reports a crew role with no labour line as unplanned', () => {
    const result = crewByRole([cook('1'), cook('2')], [line('w', 1)])
    expect(result.unplanned).toEqual([{ roleKey: 'c', roleName: 'טבח', planned: 0, assigned: 2 }])
    expect(result.roles[0]).toEqual(jasmine.objectContaining({ roleKey: 'w', assigned: 0 }))
  })

  it('ignores a crew row with no role', () => {
    expect(crewByRole([{ id: '1', name: 'x' }], [])).toEqual({ roles: [], unplanned: [] })
  })
})

describe('feedLabourFromCrew', () => {
  it('raises and lowers a line count to the crew size, keeping hours and rate', () => {
    const up = feedLabourFromCrew([cook('1'), cook('2'), cook('3')], [line('c', 2)], ROLES)
    expect(up).toEqual([line('c', 3)])
    const down = feedLabourFromCrew([cook('1')], [line('c', 5)], ROLES)
    expect(down[0]).toEqual(jasmine.objectContaining({ count: 1, hours: 6, rate: 80, unit: 'hour' }))
  })

  it('adds a line with the business rate for a role that has none', () => {
    const result = feedLabourFromCrew([waiter('1'), waiter('2')], [line('c', 2)], ROLES)
    expect(result.length).toBe(2)
    expect(result[1]).toEqual({ roleKey: 'w', roleName: 'מלצר', count: 2, rate: 300, unit: 'event' })
  })

  it('leaves a role with zero crew rows untouched and never removes a line', () => {
    const labour = [line('c', 2), line('w', 4)]
    const result = feedLabourFromCrew([cook('1')], labour, ROLES)
    expect(result[1]).toEqual(line('w', 4))
    expect(result.length).toBe(2)
  })

  it('does not mutate its input', () => {
    const labour = [line('c', 2)]
    feedLabourFromCrew([cook('1')], labour, ROLES)
    expect(labour[0].count).toBe(2)
  })
})

describe('crew schedule text and link', () => {
  const event = { name: 'חתונה', eventDate: '2026-12-20', startTime: '16:00', serveTime: '19:30' }

  it('names the event, date, role, call time and serve time', () => {
    const text = crewScheduleText(cook('1', { name: 'דני', callTime: '17:30', phone: '0501234567' }), event, t)
    expect(text).toContain('היי דני')
    expect(text).toContain('חתונה')
    expect(text).toContain('2026-12-20')
    expect(text).toContain('טבח')
    expect(text).toContain('17:30')
    expect(text).toContain('19:30')
  })

  it('falls back to the event start time when the person has no call time', () => {
    const text = crewScheduleText(cook('1', { callTime: '' }), event, t)
    expect(text).toContain('שעת הגעה: 16:00')
  })

  it('gives a null link with no phone and a wa.me link with one', () => {
    expect(crewScheduleLink(cook('1'), event, t)).toBeNull()
    expect(crewScheduleLink(cook('1', { phone: '050-1234567' }), event, t)).toMatch(
      /^https:\/\/wa\.me\/972501234567\?text=/
    )
  })
})
