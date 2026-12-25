import {
  OPERATOR_FIELD_UNITS,
  OPERATOR_UNIT_PAIRS,
  OPERATOR_WEEKDAY_PATHS,
  type OperatorConfirmError,
  type OperatorPlan,
  type OperatorProposal
} from '@schemas/ai-operator.schema'

// Plan 1014: a plan of proposals and the answer of its confirm, as the words the assistant's card shows. Pure.

export type OperatorTranslate = (key: string) => string
export type OperatorCardValue = string | string[]

export interface OperatorCardRow {
  key: string
  label: string
  kind: 'text' | 'chips'
  after: OperatorCardValue
  before: OperatorCardValue | null
}

export interface OperatorStepView {
  id: string
  /** `null` when the plan has one step. */
  number: number | null
  title: string
  name: string
  note: string | null
  rows: OperatorCardRow[]
}

export interface OperatorResultLine {
  id: string
  number: number | null
  state: 'ok' | 'failed' | 'skipped'
  name: string
  text: string
}

interface DoneStep {
  id: string
  kind: OperatorProposal['kind']
  label: string
}

/** What the confirm route answers: every step done, or the steps before the failed one. */
export interface OperatorConfirmAnswer {
  steps?: DoneStep[]
  done?: DoneStep[]
  error?: string
  failedStep?: number
  /** The single shape of plan 1007. */
  action?: string
  label?: string
}

/** Refusals of plan 1011 with no line of their own: they read as "cannot be saved this way". */
const ERRORS_WITHOUT_TEXT: readonly string[] = [
  'action_off',
  'money_forbidden',
  'missing_fields',
  'unknown_key',
  'unknown_link',
  'already_used',
  'in_use',
  'not_restorable',
  'conflict'
] satisfies OperatorConfirmError[]

/** Fields whose value is a key, and what stands before the key in the dictionary. */
const KEY_PREFIXES: Readonly<Record<string, string>> = {
  baseUnit: '',
  unit: '',
  yieldUnit: '',
  categories: '',
  allergens: '',
  eventType: '',
  servingType: '',
  defaultStation: '',
  station: '',
  reason: 'waste_reason_',
  clientType: 'client_type_',
  kind: 'op_waste_kind_'
}

/** Fields that hold the id of another item: the card shows its name, never the id. */
const LINK_PATHS: readonly string[] = ['clientId', 'supplierId', 'itemId']

const UNIT_KEYS = { money: 'op_unit_money', guests: 'op_unit_guests', days: 'op_unit_days' } as const

const snakeCase = (value: string): string => value.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)

/** `translate(key)` with its placeholders filled; a value is never read as a replacement pattern. */
export function fillWords(translate: OperatorTranslate, key: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce(
    (text, [name, value]) => text.replace(`{${name}}`, () => String(value)),
    translate(key)
  )
}

export function operatorErrorTextKey(code: string | undefined): string {
  if (!code) return 'op_err_unavailable'
  return `op_err_${ERRORS_WITHOUT_TEXT.includes(code) ? 'invalid' : code}`
}

function fieldLabel(path: string, translate: OperatorTranslate): string {
  const key = `op_field_${path === 'nameHebrew' ? 'name' : snakeCase(path)}`
  const label = translate(key)
  return label === key ? path : label
}

/** The dictionary word of a key, or the key itself. */
function keyWord(path: string, value: string, translate: OperatorTranslate): string {
  const prefix = KEY_PREFIXES[path]
  if (prefix === undefined) return value
  const word = translate(prefix + value)
  return word === prefix + value ? value : word
}

/** One value of a list or of a row, as text. */
function itemText(path: string, value: unknown, translate: OperatorTranslate, name?: string): string {
  if (value === null || value === undefined || value === '') return translate('op_none')
  if (LINK_PATHS.includes(path)) return name ?? translate('op_unknown_item')
  if ((OPERATOR_WEEKDAY_PATHS as readonly string[]).includes(path) && typeof value === 'number') {
    return translate(`op_day_${value}`)
  }
  if (typeof value === 'boolean') return translate(value ? 'yes' : 'no')
  if (typeof value === 'number') {
    const unit = (OPERATOR_FIELD_UNITS as Record<string, keyof typeof UNIT_KEYS>)[path]
    if (!unit) return String(value)
    if (unit === 'days' && value === 1) return translate('op_unit_day_one')
    return fillWords(translate, UNIT_KEYS[unit], { n: value })
  }
  if (Array.isArray(value)) {
    return value.length ? value.map((v) => itemText(path, v, translate)).join(', ') : translate('op_none')
  }
  if (typeof value === 'object') {
    return Object.entries(value)
      .map(([key, inner]) => `${fieldLabel(key, translate)}: ${itemText(key, inner, translate)}`)
      .join(', ')
  }
  return keyWord(path, String(value), translate)
}

/** A list is chips; everything else is one text. */
export function formatOperatorValue(
  path: string,
  value: unknown,
  translate: OperatorTranslate,
  name?: string
): OperatorCardValue {
  if (Array.isArray(value) && value.length) return value.map((v) => itemText(path, v, translate))
  return itemText(path, value, translate, name)
}

/** One row per field; an amount and its unit make one row. */
function rowsOf(step: OperatorProposal, translate: OperatorTranslate): OperatorCardRow[] {
  const before: Record<string, unknown> = step.before ?? {}
  const fields: Record<string, unknown> = step.fields
  const pairs = Object.entries(OPERATOR_UNIT_PAIRS).filter(
    ([amount, unit]) => typeof fields[amount] === 'number' && typeof fields[unit] === 'string'
  )
  const joined: string[] = pairs.map(([, unit]) => unit)
  const valueOf = (path: string, values: Record<string, unknown>, nameKey: string): OperatorCardValue => {
    const value = values[path]
    const unitPath = pairs.find(([amount]) => amount === path)?.[1]
    if (unitPath && typeof value === 'number') {
      const unit = values[unitPath] ?? fields[unitPath]
      return `${value} ${keyWord(unitPath, String(unit), translate)}`
    }
    return formatOperatorValue(path, value, translate, step.names?.[nameKey])
  }
  return Object.keys(fields)
    .filter((path) => !joined.includes(path))
    .map((path): OperatorCardRow => {
      const after = valueOf(path, fields, path)
      return {
        key: path,
        label: fieldLabel(path, translate),
        kind: Array.isArray(after) ? 'chips' : 'text',
        after,
        before: Object.hasOwn(before, path) ? valueOf(path, before, `before.${path}`) : null
      }
    })
}

const typeWord = (step: OperatorProposal, translate: OperatorTranslate): string =>
  translate(`op_type_${snakeCase(step.type)}`)

function stepTitle(step: OperatorProposal, translate: OperatorTranslate): string {
  if (step.kind === 'special') return step.actionLabel ?? typeWord(step, translate)
  return fillWords(translate, `op_step_${step.kind}`, { type: typeWord(step, translate) })
}

/** The title of the whole card: of its one step, or the number of steps. */
export function cardTitleOf(plan: OperatorPlan, translate: OperatorTranslate): string {
  const [step] = plan.steps
  if (plan.steps.length > 1) return fillWords(translate, 'op_plan_title', { count: plan.steps.length })
  if (step.kind === 'special') {
    return fillWords(translate, 'op_card_title_action', { action: stepTitle(step, translate) })
  }
  return fillWords(translate, `op_card_title_${step.kind}`, { type: typeWord(step, translate) })
}

export function buildStepViews(plan: OperatorPlan, translate: OperatorTranslate): OperatorStepView[] {
  const notes: Partial<Record<OperatorProposal['kind'], string>> = {
    trash: 'op_trash_note',
    restore: 'op_restore_note'
  }
  return plan.steps.map((step, index) => {
    const note = notes[step.kind]
    return {
      id: step.id,
      number: plan.steps.length > 1 ? index + 1 : null,
      title: stepTitle(step, translate),
      name: step.label,
      note: note ? translate(note) : null,
      rows: rowsOf(step, translate)
    }
  })
}

/** The words of a step that was done. */
export function savedText(kind: string, name: string, translate: OperatorTranslate): string {
  const known = ['create', 'update', 'trash', 'restore'].includes(kind)
  return fillWords(translate, `op_saved_${known ? kind : 'action'}`, { name })
}

/** One line per step of the plan: done, failed with its reason, or not run. */
export function toResultLines(
  plan: OperatorPlan,
  answer: OperatorConfirmAnswer,
  translate: OperatorTranslate
): OperatorResultLine[] {
  const done = answer.steps ?? answer.done ?? []
  const failedAt = answer.error ? (answer.failedStep ?? done.length) : plan.steps.length
  return plan.steps.map((step, index): OperatorResultLine => {
    const saved = done[index]
    const name = saved?.label ?? answer.label ?? step.label
    const line = { id: step.id, number: plan.steps.length > 1 ? index + 1 : null, name }
    if (index < failedAt) {
      return { ...line, state: 'ok', text: savedText(saved?.kind ?? answer.action ?? step.kind, name, translate) }
    }
    if (index === failedAt) {
      const reason = translate(operatorErrorTextKey(answer.error))
      return { ...line, state: 'failed', text: fillWords(translate, 'op_step_failed', { name, reason }) }
    }
    return { ...line, state: 'skipped', text: fillWords(translate, 'op_step_skipped', { name }) }
  })
}

/** The last done line, the only one that can be undone; `null` when nothing was done. */
export function lastDoneIndex(lines: readonly OperatorResultLine[]): number | null {
  const index = lines.map((line) => line.state).lastIndexOf('ok')
  return index < 0 ? null : index
}
