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

const person = (id: string, roleKey = '', over: Partial<CrewMember> = {}): CrewMember => ({
  id,
  name: `p${id}`,
  ...(roleKey && { roleKey, roleName: roleKey === 'w' ? 'מלצר' : 'טבח' }),
  ...over
})
const line = (roleKey: string, count: number, over: Partial<LabourLine> = {}): LabourLine => ({
  roleKey,
  roleName: roleKey === 'w' ? 'מלצר' : 'טבח',
  count,
  hours: 5,
  rate: 80,
  unit: 'hour',
  ...over
})
const ROLES: CrewRole[] = [
  { key: 'c', name: 'טבח', rate: 90, unit: 'hour' },
  { key: 'w', name: 'מלצר', rate: 300, unit: 'event' }
]

describe('crewByRole', () => {
  it('counts planned from the labour lines and assigned from the crew rows', () => {
    const result = crewByRole([person('1', 'w'), person('2', 'w'), person('3', 'w')], [line('w', 4), line('c', 2)])
    expect(result.roles).toEqual([
      { roleKey: 'w', roleName: 'מלצר', planned: 4, assigned: 3 },
      { roleKey: 'c', roleName: 'טבח', planned: 2, assigned: 0 }
    ])
    expect(result.unplanned).toEqual([])
  })

  it('reports a crew role with no labour line as unplanned', () => {
    const result = crewByRole([person('1', 'c'), person('2'), person('3', 'c')], [line('w', 1)])
    expect(result.unplanned).toEqual([{ roleKey: 'c', roleName: 'טבח', planned: 0, assigned: 2 }])
  })
})

describe('feedLabourFromCrew', () => {
  it('raises or lowers a line to the crew size, keeping hours and rate', () => {
    const labour = [line('w', 4, { rate: 300, unit: 'event' }), line('c', 1)]
    const crew = [person('1', 'w'), person('2', 'w'), person('3', 'c'), person('4', 'c'), person('5', 'c')]
    const next = feedLabourFromCrew(crew, labour, ROLES)
    expect(next[0]).toEqual({ ...labour[0], count: 2 })
    expect(next[1]).toEqual({ ...labour[1], count: 3 })
  })

  it('adds a line with the business rate for a role that has none', () => {
    const next = feedLabourFromCrew([person('1', 'w'), person('2', 'w')], [line('c', 2)], ROLES)
    expect(next.length).toBe(2)
    expect(next[1]).toEqual({ roleKey: 'w', roleName: 'מלצר', count: 2, rate: 300, unit: 'event' })
  })

  it('leaves a role with zero crew rows untouched and never removes a line', () => {
    const labour = [line('w', 4), line('c', 2)]
    const next = feedLabourFromCrew([person('1', 'w')], labour, ROLES)
    expect(next.length).toBe(2)
    expect(next[1]).toEqual(labour[1])
  })

  it('does not mutate its input', () => {
    const labour = [line('w', 4)]
    const copy = JSON.parse(JSON.stringify(labour))
    feedLabourFromCrew([person('1', 'w')], labour, ROLES)
    expect(labour).toEqual(copy)
  })
})

describe('crewScheduleText', () => {
  const event = { name: 'חתונה', eventDate: '2026-12-31', startTime: '16:00', serveTime: '20:00' }

  it('names the event, date, role, call time and serve time', () => {
    const text = crewScheduleText(person('1', 'w', { name: 'דני', callTime: '17:30' }), event, t)
    expect(text).toContain('היי דני')
    expect(text).toContain('אירוע: חתונה')
    expect(text).toContain('תאריך: 31/12/2026')
    expect(text).toContain('תפקיד: מלצר')
    expect(text).toContain('שעת הגעה: 17:30')
    expect(text).toContain('שעת הגשה: 20:00')
  })

  it('falls back to the event start time when the person has no call time', () => {
    expect(crewScheduleText(person('1', 'w', { callTime: '' }), event, t)).toContain('שעת הגעה: 16:00')
  })

  it('gives a null link with no phone and a wa.me link with one', () => {
    expect(crewScheduleLink(person('1', 'w'), event, t)).toBeNull()
    const link = crewScheduleLink(person('1', 'w', { phone: '050-1234567' }), event, t)
    expect(link?.startsWith('https://wa.me/972501234567?text=')).toBe(true)
  })
})
