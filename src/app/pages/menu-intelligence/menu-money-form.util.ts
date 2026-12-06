import {
  FormBuilder,
  Validators,
  type AbstractControl,
  type FormControl,
  type FormGroup,
  type ValidationErrors
} from '@angular/forms'
import type { CrewMember, LabourLine, MenuEvent } from '@models/menu-event.model'

/** Plan 445: the money part of the menu form (owner-only fields; plan 427 decides who may save them). */
export interface MoneyFormValue {
  pricePerGuest: number | null
  extraCostAmount: number | null
  extraCostNote: string
  profitTargetPct: number | null
  safetyMarginPct: number | null
  /** Plan 830: staff by role; the meter edits the whole list */
  labour: LabourLine[]
  /** Plan 852: the people who work the event; the crew panel edits the whole list */
  crew: CrewMember[]
}

/** The money keys of an event the form reads and writes. */
type MoneyEventFields = Pick<MenuEvent, 'pricePerGuest' | 'extraCosts' | 'targetsOverride' | 'labour' | 'crew'>

export type MoneyForm = FormGroup<{ [K in keyof MoneyFormValue]: FormControl<MoneyFormValue[K]> }>

/** A percentage of 100 or more cannot be a profit target or a margin (the price formula divides by 100 − target). */
export function targetTooHigh(control: AbstractControl): ValidationErrors | null {
  const value = control.value
  return typeof value === 'number' && value >= 100 ? { targetTooHigh: true } : null
}

export function createMoneyGroup(fb: FormBuilder): MoneyForm {
  return fb.group({
    pricePerGuest: fb.control<number | null>(null, Validators.min(0)),
    extraCostAmount: fb.control<number | null>(null, Validators.min(0)),
    extraCostNote: fb.control('', Validators.maxLength(200)),
    profitTargetPct: fb.control<number | null>(null, [Validators.min(0), targetTooHigh]),
    safetyMarginPct: fb.control<number | null>(null, [Validators.min(0), targetTooHigh]),
    labour: fb.control<LabourLine[]>([]),
    crew: fb.control<CrewMember[]>([])
  }) as MoneyForm
}

/** The form values of a stored event (missing fields stay empty). */
export function moneyFormFromEvent(event: MoneyEventFields): MoneyFormValue {
  return {
    pricePerGuest: event.pricePerGuest ?? null,
    extraCostAmount: event.extraCosts?.amount ?? null,
    extraCostNote: event.extraCosts?.note ?? '',
    profitTargetPct: event.targetsOverride?.profitTargetPct ?? null,
    safetyMarginPct: event.targetsOverride?.safetyMarginPct ?? null,
    labour: event.labour ?? [],
    crew: event.crew ?? []
  }
}

/**
 * Plan 852: the crew rows to store. A row without a name is dropped; an empty phone, note or role is left out
 * a call time of '' stays, so a cleared time clears the stored one (an update merges).
 */
function crewToStore(crew: readonly CrewMember[]): CrewMember[] {
  return crew
    .map((member) => ({
      member,
      name: (member.name ?? '').trim(),
      phone: (member.phone ?? '').trim(),
      note: (member.note ?? '').trim()
    }))
    .filter(({ name }) => name !== '')
    .map(({ member, name, phone, note }) => ({
      id: member.id,
      name,
      ...(member.roleKey && { roleKey: member.roleKey, roleName: (member.roleName ?? '').trim() }),
      ...(phone && { phone }),
      ...(member.callTime !== undefined && { callTime: member.callTime }),
      ...(note && { note })
    }))
}

function filled(value: unknown): value is number {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
}

/** The event fields of the form; an empty input leaves its key out (an empty price is not 0). */
export function moneyFieldsFromForm(raw: Partial<MoneyFormValue> | null | undefined): MoneyEventFields {
  const form = raw ?? {}
  const note = (form.extraCostNote ?? '').trim()
  const hasExtra = filled(form.extraCostAmount) || note !== ''
  const hasTarget = filled(form.profitTargetPct)
  const hasMargin = filled(form.safetyMarginPct)
  // Always present (an empty array too): an update merges, so an emptied list must clear the stored one.
  const labour = (form.labour ?? [])
    .filter((line) => !!line.roleKey && line.count >= 1 && Number.isFinite(line.rate))
    .map((line) => ({
      roleKey: line.roleKey,
      roleName: line.roleName,
      count: line.count,
      ...(line.unit === 'hour' && line.hours !== undefined && { hours: line.hours }),
      rate: line.rate,
      unit: line.unit
    }))
  return {
    labour,
    // Plan 852: always present too, for the same reason
    crew: crewToStore(form.crew ?? []),
    ...(filled(form.pricePerGuest) && { pricePerGuest: Number(form.pricePerGuest) }),
    ...(hasExtra && {
      extraCosts: { amount: filled(form.extraCostAmount) ? Number(form.extraCostAmount) : 0, ...(note && { note }) }
    }),
    ...((hasTarget || hasMargin) && {
      targetsOverride: {
        ...(hasTarget && { profitTargetPct: Number(form.profitTargetPct) }),
        ...(hasMargin && { safetyMarginPct: Number(form.safetyMarginPct) })
      }
    })
  }
}
