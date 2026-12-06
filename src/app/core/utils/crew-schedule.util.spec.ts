import type { LabourRate } from '@schemas/entities'
import type { CrewMember, LabourLine } from '@models/menu-event.model'
import {
  crewByRole,
  crewScheduleAll,
  crewScheduleLink,
  crewScheduleText,
  feedLabourFromCrew
} from './crew-schedule.util'

const COOK: LabourLine = { roleKey: 'cook', roleName: 'טבח', count: 2, hours: 6, rate: 80, unit: 'hour' }
const WAITER: LabourLine = { roleKey: 'waiter', roleName: 'מלצר', count: 4, hours: 5, rate: 60, unit: 'hour' }
const ROLES: LabourRate[] = [
  { key: 'cook', name: 'טבח', rate: 80, unit: 'hour' },
  { key: 'waiter', name: 'מלצר', rate: 60, unit: 'hour' },
  { key: 'bar', name: 'ברמן', rate: 400, unit: 'event' }
]

let seq = 0
function member(roleKey: string | undefined, extra: Partial<CrewMember> = {}): CrewMember {
  seq += 1
  const role = ROLES.find((r) => r.key === roleKey)
  return {
    id: `m${seq}`,
    name: `איש ${seq}`,
    ...(roleKey && { roleKey, roleName: role?.name ?? roleKey }),
    ...extra
  }
}
const many = (n: number, roleKey: string): CrewMember[] => Array.from({ length: n }, () => member(roleKey))

const T: Record<string, string> = {
  crew_msg_greeting: 'היי {name}, ההזמנה שלך לאירוע:',
  crew_msg_line_event: 'אירוע',
  crew_msg_line_date: 'תאריך',
  crew_msg_line_role: 'תפקיד',
  crew_msg_line_call: 'שעת הגעה',
  crew_msg_line_serve: 'שעת הגשה'
}
const t = (key: string): string => T[key] ?? key
const EVENT = { name: 'חתונת כהן', eventDate: '2026-12-24', startTime: '16:00', serveTime: '19:30' }

describe('crew-schedule.util', () => {
  describe('crewByRole', () => {
    it('counts planned against assigned per role', () => {
      const result = crewByRole([...many(3, 'waiter'), ...many(2, 'cook')], [COOK, WAITER])
      expect(result.roles).toEqual([
        { roleKey: 'cook', roleName: 'טבח', planned: 2, assigned: 2 },
        { roleKey: 'waiter', roleName: 'מלצר', planned: 4, assigned: 3 }
      ])
      expect(result.unplanned).toEqual([])
      expect(result.assignedTotal).toBe(5)
    })

    it('sums several lines of one role', () => {
      const result = crewByRole(many(1, 'cook'), [COOK, { ...COOK, count: 3 }])
      expect(result.roles).toEqual([{ roleKey: 'cook', roleName: 'טבח', planned: 5, assigned: 1 }])
    })

    it('reports a crew role without a labour line as unplanned', () => {
      const result = crewByRole([...many(2, 'bar'), member('cook')], [COOK])
      expect(result.unplanned).toEqual([{ roleKey: 'bar', roleName: 'ברמן', planned: 0, assigned: 2 }])
    })

    it('counts rows without a role in the total only, and nameless rows nowhere', () => {
      const result = crewByRole([member(undefined), member('cook', { name: '  ' })], [COOK])
      expect(result.assignedTotal).toBe(1)
      expect(result.roles[0].assigned).toBe(0)
      expect(result.unplanned).toEqual([])
    })
  })

  describe('feedLabourFromCrew', () => {
    it('lowers a line to the crew size and keeps its hours and rate', () => {
      const next = feedLabourFromCrew(many(3, 'waiter'), [COOK, WAITER], ROLES)
      expect(next[1]).toEqual({ ...WAITER, count: 3 })
    })

    it('raises a line to the crew size', () => {
      const next = feedLabourFromCrew(many(5, 'cook'), [COOK], ROLES)
      expect(next).toEqual([{ ...COOK, count: 5 }])
    })

    it('leaves a role with no crew rows untouched', () => {
      const next = feedLabourFromCrew(many(3, 'waiter'), [COOK, WAITER], ROLES)
      expect(next[0]).toEqual(COOK)
    })

    it('adds a line with the business rate for a role that has none', () => {
      const next = feedLabourFromCrew(many(2, 'bar'), [COOK], ROLES)
      expect(next).toEqual([COOK, { roleKey: 'bar', roleName: 'ברמן', count: 2, rate: 400, unit: 'event' }])
    })

    it('adds a line at rate 0 per hour for a role the business no longer has', () => {
      const next = feedLabourFromCrew([member('gone', { roleName: 'שוטף' })], [], ROLES)
      expect(next).toEqual([{ roleKey: 'gone', roleName: 'שוטף', count: 1, rate: 0, unit: 'hour' }])
    })

    it('never removes a line and never mutates its input', () => {
      const labour = [COOK, WAITER]
      const copy = JSON.parse(JSON.stringify(labour)) as LabourLine[]
      const next = feedLabourFromCrew([], labour, ROLES)
      expect(next).toEqual(copy)
      expect(labour).toEqual(copy)
    })

    it('with several lines of a role, the first takes the crew size less the others', () => {
      const next = feedLabourFromCrew(many(5, 'cook'), [COOK, { ...COOK, count: 1, hours: 3 }], ROLES)
      expect(next.map((line) => line.count)).toEqual([4, 1])
    })
  })

  describe('crewScheduleText', () => {
    it('names the event, the date, the role and the call time', () => {
      const text = crewScheduleText(member('waiter', { name: 'דני', callTime: '17:30' }), EVENT, t)
      expect(text).toContain('היי דני')
      expect(text).toContain('אירוע: חתונת כהן')
      expect(text).toContain('תאריך: 24/12/2026')
      expect(text).toContain('תפקיד: מלצר')
      expect(text).toContain('שעת הגעה: 17:30')
      expect(text).toContain('שעת הגשה: 19:30')
      expect(text).not.toContain('₪')
    })

    it('falls back to the event start time without a call time', () => {
      expect(crewScheduleText(member('cook', { callTime: '' }), EVENT, t)).toContain('שעת הגעה: 16:00')
    })

    it('leaves out lines with nothing to say', () => {
      const text = crewScheduleText(member(undefined), { name: 'אירוע' }, t)
      expect(text).not.toContain('תאריך')
      expect(text).not.toContain('שעת הגעה')
      expect(text).not.toContain('תפקיד')
    })
  })

  describe('crewScheduleLink', () => {
    it('gives a WhatsApp link with the message for a valid phone', () => {
      const link = crewScheduleLink(member('cook', { phone: '050-1234567' }), EVENT, t)
      expect(link).toMatch(/^https:\/\/wa\.me\/972501234567\?text=/)
      expect(decodeURIComponent(link!.split('?text=')[1])).toContain('חתונת כהן')
    })

    it('gives null without a phone or with a short one', () => {
      expect(crewScheduleLink(member('cook'), EVENT, t)).toBeNull()
      expect(crewScheduleLink(member('cook', { phone: '123' }), EVENT, t)).toBeNull()
    })
  })

  it('crewScheduleAll gives one block per named person', () => {
    const text = crewScheduleAll(
      [member('cook', { name: 'אבי' }), member('cook', { name: '' }), member('waiter', { name: 'בני' })],
      EVENT,
      t
    )
    expect(text.split('\n\n').length).toBe(2)
    expect(text).toContain('היי אבי')
    expect(text).toContain('היי בני')
  })
})
