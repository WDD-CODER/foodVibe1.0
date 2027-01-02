import {
  OPERATOR_CONFIRM_ERRORS,
  OPERATOR_FIELD_UNITS,
  OPERATOR_UNIT_PAIRS,
  OPERATOR_WEEKDAY_PATHS,
  type OperatorConfirmError,
  type OperatorConfirmFailure,
  type OperatorConfirmResponse,
  type OperatorEditable,
  type OperatorPlan,
  type OperatorProposal,
  type OperatorRecentItem
} from '@schemas/ai-operator.schema'

// Plan 1014: the operator assistant's plan and what became of it, in the member's words. Pure: no component, no HTTP.

/** `TranslationService.translate`: the key itself when the dictionary has none. */
export type Translate = (key: string) => string

export type OperatorValueView = { kind: 'text'; text: string } | { kind: 'chips'; chips: string[] }

export interface OperatorRowView {
  path: string
  label: string
  after: OperatorValueView
  before: OperatorValueView | null
  /** Plan 1059: the fields of this row the member may change; none for a row of text. */
  controls: OperatorControl[]
  /** Plan 1059: how far a changed price is from the old one, "+12%". */
  change: string | null
}

export interface OperatorControl {
  field: string
  label: string
  kind: OperatorEditable['kind']
  /** What stands in the field, as text. */
  value: string
  options: { value: string; label: string }[]
}

/** Plan 1059: what the member typed on the card: step id → field → text. */
export type OperatorEdits = Readonly<Record<string, Readonly<Record<string, string>>>>

export interface OperatorEditProblem {
  stepId: string
  field: string
  key: 'op_edit_empty' | 'op_edit_invalid'
}

export interface OperatorStepView {
  id: string
  /** `null` when the plan has one step. */
  number: number | null
  /** What the step does: "הוספת ספק". */
  title: string
  /** The item it is about; empty when the step has none. */
  name: string
  note: string | null
  rows: OperatorRowView[]
  /** Plan 1059: the note says how the amount was reached, so it stands under the amount. */
  isShareNote?: true
  /** Plan 1017: what a send says and to whom; `null` for any other step. */
  message: OperatorMessageView | null
  /** Plan 1055: the step of an undo card: its title holds the item's name, and it shows without a number. */
  isUndo?: true
}

export interface OperatorMessageView {
  channel: NonNullable<OperatorProposal['preview']>['channel']
  channelLabel: string
  to: string
  subject: string | null
  text: string
}

export interface OperatorResultLine {
  /** The id of the confirmed proposal. */
  id: string
  state: 'ok' | 'failed' | 'skipped'
  /** Which step it was: "2. עדכון לקוח"; `null` when the plan had one step. */
  title: string | null
  name: string
  text: string
  /** Plan 1017: the line of a send, which cannot be taken back. */
  isSend?: true
  /** Plan 1027: a waste entry or a stage move: only its own page takes it back. */
  isRecord?: true
  /** Plan 1055: a waste entry, which the chat can take back although it is a record. */
  isUndoable?: true
}

/** The confirm answer in every shape: done, stopped at a step, or the one-change answer of plan 1007. */
export type OperatorConfirmAnswer = OperatorConfirmResponse | OperatorConfirmFailure | { ok: true; steps?: undefined }

type Values = OperatorProposal['fields']
type Value = Values[string]
type Names = OperatorProposal['names']

/** Fields that hold a key of the app, by the start of the key's word in the dictionary. */
const KEY_PREFIXES: Readonly<Record<string, string>> = {
  clientType: 'client_type_',
  reason: 'waste_reason_',
  kind: 'op_waste_kind_',
  baseUnit: '',
  yieldUnit: '',
  unit: '',
  categories: '',
  allergens: '',
  eventType: '',
  servingType: '',
  stage: 'event_stage_',
  notClosedReason: 'not_closed_reason_'
}

/** What a row inside a list (a menu section, a source of a product) is called. */
const ROW_NAME_FIELDS = ['nameSnapshot', 'nameHebrew', 'name', 'label', 'supplierName'] as const

/** Refusals with no line of their own: they read as "cannot be saved this way". */
const ERRORS_WITHOUT_TEXT: readonly OperatorConfirmError[] = [
  'action_off',
  'money_forbidden',
  'missing_fields',
  'unknown_key',
  'unknown_link',
  'already_used',
  'in_use',
  'not_restorable'
]

const snakeCase = (value: string): string => value.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)

/** The dictionary's text with `{name}` marks filled in. */
function fill(translate: Translate, key: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce(
    (text, [mark, value]) => text.replace(`{${mark}}`, () => String(value)),
    translate(key)
  )
}

/** The dictionary's word, or `fallback` when it has none. */
function wordOr(translate: Translate, key: string, fallback: string): string {
  const word = translate(key)
  return word === key ? fallback : word
}

/** Fields that end in "Id" but hold a value of their own, not a link to another item. */
const NOT_LINKS = new Set(['taxId', 'supplierTaxId', 'phoneNumberId', 'waId'])

const isLink = (path: string): boolean => path.endsWith('Id') && !NOT_LINKS.has(path)

function keyWord(path: string, value: string, translate: Translate): string {
  return Object.hasOwn(KEY_PREFIXES, path) ? wordOr(translate, KEY_PREFIXES[path] + value, value) : value
}

function numberText(path: string, value: number, translate: Translate): string {
  const unit = Object.hasOwn(OPERATOR_FIELD_UNITS, path) ? OPERATOR_FIELD_UNITS[path] : null
  if (!unit) return String(value)
  if (unit === 'days' && value === 1) return translate('op_unit_day_one')
  return fill(translate, `op_unit_${unit}`, { n: value })
}

/** One value that is not a list, as text. */
function plainText(path: string, value: Value, translate: Translate): string {
  if (value === null || value === '') return translate('op_none')
  if (typeof value === 'number') {
    return OPERATOR_WEEKDAY_PATHS.includes(path) ? translate(`op_day_${value}`) : numberText(path, value, translate)
  }
  if (typeof value === 'boolean') return translate(value ? 'yes' : 'no')
  if (typeof value === 'string') return keyWord(path, value, translate)
  if (Array.isArray(value)) return value.map((inner) => plainText(path, inner, translate)).join(', ')
  const name = ROW_NAME_FIELDS.map((field) => value[field]).find((text) => typeof text === 'string' && text !== '')
  if (typeof name === 'string') return name
  // A row with no name of its own (a supplier price, a purchase unit) is told by its plain fields; ids are never shown.
  // Only fields the dictionary has a label for are told, so an unknown shape stays "unknown item".
  const parts = Object.entries(value)
    .filter(([field, inner]) => !isLink(field) && inner !== null && inner !== '' && typeof inner !== 'object')
    .filter(([field]) => fieldLabel(field, translate) !== field)
    .map(([field, inner]) => `${fieldLabel(field, translate)}: ${plainText(field, inner as Value, translate)}`)
  return parts.length > 0 ? parts.join(' · ') : translate('op_unknown_item')
}

/** A value of a card in words; `linkedName` is the name the server gave a linked item. */
export function formatOperatorValue(
  path: string,
  value: Value,
  translate: Translate,
  linkedName?: string
): OperatorValueView {
  if (Array.isArray(value) && value.length > 0) {
    return { kind: 'chips', chips: value.map((inner) => plainText(path, inner, translate)) }
  }
  const isEmpty = value === null || value === '' || Array.isArray(value)
  if (isEmpty) return { kind: 'text', text: translate('op_none') }
  // An id is never shown: without a name the member reads that the item is not known.
  if (isLink(path)) return { kind: 'text', text: linkedName || translate('op_unknown_item') }
  return { kind: 'text', text: plainText(path, value, translate) }
}

function fieldLabel(path: string, translate: Translate): string {
  return wordOr(translate, `op_field_${path === 'nameHebrew' ? 'name' : snakeCase(path)}`, path)
}

/** The value of `path` in one of the step's value sets, with the unit field it is paired with. */
function valueView(path: string, values: Values, names: Names, namePath: string, translate: Translate) {
  const view = formatOperatorValue(path, values[path], translate, names?.[namePath])
  const unit = values[OPERATOR_UNIT_PAIRS[path] ?? '']
  if (view.kind !== 'text' || typeof unit !== 'string' || unit === '') return view
  return { ...view, text: `${view.text} ${keyWord(OPERATOR_UNIT_PAIRS[path], unit, translate)}` }
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const NUMBER = /^-?(\d+(\.\d*)?|\.\d+)$/

/** A number written as the app writes it, with a comma between each three digits: "1,000". */
const THOUSANDS = /^-?[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/

/** A typed number; `null` when the text is none. Any other single comma is a decimal point ("2,5"). */
function typedNumber(text: string): number | null {
  const trimmed = text.trim()
  const plain = THOUSANDS.test(trimmed) ? trimmed.replace(/,/g, '') : trimmed.replace(',', '.')
  return NUMBER.test(plain) ? Number(plain) : null
}

/**
 * Plan 1059: the plan as it would be saved, with what the member typed. A text that is no number stays as it is, so the
 * server refuses it too. Once the amount or its unit of a card made from a percent is another one, the percent goes and
 * the typed amount counts.
 */
export function editedPlan(plan: OperatorPlan, edits: OperatorEdits): OperatorPlan {
  if (!plan.steps.some((step) => edits[step.id])) return plan
  const steps = plan.steps.map((step) => {
    const typed = edits[step.id]
    if (!typed) return step
    const fields = { ...step.fields }
    for (const [name, text] of Object.entries(typed)) {
      fields[name] = step.editable?.[name]?.kind === 'number' ? (typedNumber(text) ?? text) : text
    }
    const next: OperatorProposal = { ...step, fields }
    if (step.share && (fields['quantity'] !== step.fields['quantity'] || fields['unit'] !== step.fields['unit'])) {
      delete next.share
      delete next.shareNote
    }
    return next
  })
  return { ...plan, steps }
}

/** The first typed value that cannot be saved: empty, or not what the field takes. */
export function editProblem(plan: OperatorPlan, edits: OperatorEdits): OperatorEditProblem | null {
  for (const step of plan.steps) {
    for (const [field, text] of Object.entries(edits[step.id] ?? {})) {
      const spec = step.editable?.[field]
      if (!spec) continue
      if (text.trim() === '') return { stepId: step.id, field, key: 'op_edit_empty' }
      const number = spec.kind === 'number' ? typedNumber(text) : null
      const isWrong =
        (spec.kind === 'number' && (number === null || (spec.min !== undefined && number < spec.min))) ||
        (spec.kind === 'date' && !ISO_DAY.test(text))
      if (isWrong) return { stepId: step.id, field, key: 'op_edit_invalid' }
    }
  }
  return null
}

/** The choices by their words; of two with one word the one in the field stays. */
function optionsOf(field: string, spec: OperatorEditable, current: string, translate: Translate) {
  const byLabel = new Map<string, string>()
  for (const value of spec.options ?? []) {
    const label = keyWord(field, value, translate)
    if (!byLabel.has(label) || value === current) byLabel.set(label, value)
  }
  return [...byLabel].map(([label, value]) => ({ value, label }))
}

function controlsOf(
  step: OperatorProposal,
  path: string,
  typed: Readonly<Record<string, string>>,
  translate: Translate
): OperatorControl[] {
  const pair = OPERATOR_UNIT_PAIRS[path]
  return [path, ...(pair ? [pair] : [])].flatMap((field) => {
    const spec = step.editable?.[field]
    if (!spec) return []
    const value = typed[field] ?? String(step.fields[field] ?? '')
    return [
      {
        field,
        label: fieldLabel(field, translate),
        kind: spec.kind,
        value,
        options: optionsOf(field, spec, value, translate)
      }
    ]
  })
}

/** Plan 1059: a price that is another than the old one, in percent of the old one. */
function priceChange(step: OperatorProposal, path: string, translate: Translate): string | null {
  const now = step.fields[path]
  const old = step.before?.[path]
  if (!step.editable?.[path]?.money || typeof now !== 'number' || typeof old !== 'number' || old <= 0) return null
  const percent = Math.round(((now - old) / old) * 100)
  if (percent === 0) return null
  return fill(translate, 'op_price_change', { percent: percent > 0 ? `+${percent}` : percent })
}

function rowsOf(
  step: OperatorProposal,
  translate: Translate,
  typed: Readonly<Record<string, string>>
): OperatorRowView[] {
  // Plan 1055: a cancelled waste entry changes no field: the card shows the stored entry that goes.
  const { fields, before, names } =
    step.action === 'D1.void' ? { fields: step.before ?? {}, before: undefined, names: undefined } : step
  const shownWithNumber = Object.keys(OPERATOR_UNIT_PAIRS)
    .filter((path) => Object.hasOwn(fields, path))
    .map((path) => OPERATOR_UNIT_PAIRS[path])
  return Object.keys(fields)
    .filter((path) => !shownWithNumber.includes(path))
    .map((path) => ({
      path,
      label: fieldLabel(path, translate),
      after: valueView(path, fields, names, path, translate),
      before:
        before && Object.hasOwn(before, path) ? valueView(path, before, names, `before.${path}`, translate) : null,
      controls: controlsOf(step, path, typed, translate),
      change: priceChange(step, path, translate)
    }))
}

const typeWord = (type: string, translate: Translate): string => translate(`op_type_${snakeCase(type)}`)

function stepTitle(step: OperatorProposal, translate: Translate): string {
  if (step.kind === 'special') return step.actionLabel ?? typeWord(step.type, translate)
  return fill(translate, `op_step_${step.kind}`, { type: typeWord(step.type, translate) })
}

function messageOf({ preview }: OperatorProposal, translate: Translate): OperatorMessageView | null {
  if (!preview) return null
  const { channel, to, subject = null, text } = preview
  return { channel, channelLabel: translate(`op_msg_channel_${channel}`), to, subject, text }
}

/**
 * A message that leaves the app says it cannot be called back; a request answer sends nothing. Plan 1057: a waste entry
 * of a percent says how its amount was reached, in the server's sentence.
 */
function noteOf({ kind, preview, shareNote }: OperatorProposal, translate: Translate): string | null {
  if (shareNote) return shareNote
  if (kind === 'trash' || kind === 'restore') return translate(`op_${kind}_note`)
  if (!preview) return null
  const notes = [preview.note, preview.channel === 'request' ? null : translate('op_send_note')]
  return notes.filter(Boolean).join(' ') || null
}

/** The steps of a plan as the card shows them. Plan 1059: `plan` is the edited one, `edits` the typed texts. */
export function buildStepViews(
  plan: OperatorPlan,
  translate: Translate,
  edits: OperatorEdits = {}
): OperatorStepView[] {
  return plan.steps.map((step, index) => {
    const view: OperatorStepView = {
      id: step.id,
      number: plan.steps.length > 1 ? index + 1 : null,
      title: stepTitle(step, translate),
      name: step.label,
      note: noteOf(step, translate),
      // A send shows its message, not the fields it was made from.
      rows: step.preview ? [] : rowsOf(step, translate, edits[step.id] ?? {}),
      message: messageOf(step, translate),
      ...(step.shareNote && { isShareNote: true as const })
    }
    if (step.action !== 'L1') return view
    return { ...view, title: fill(translate, 'op_step_undo', { name: step.label }), name: '', isUndo: true }
  })
}

/** The question on top of the card. */
export function operatorCardTitle(plan: OperatorPlan, translate: Translate): string {
  const [step] = plan.steps
  if (step.action === 'L1') return translate('op_card_title_undo')
  if (plan.steps.length > 1) return fill(translate, 'op_plan_title', { count: plan.steps.length })
  if (step.kind === 'special') return fill(translate, 'op_card_title_action', { action: stepTitle(step, translate) })
  return fill(translate, `op_card_title_${step.kind}`, { type: typeWord(step.type, translate) })
}

/** The dictionary key of a refusal of the confirm step. */
export function operatorConfirmErrorKey(code: unknown): string {
  const known = OPERATOR_CONFIRM_ERRORS.find((error) => error === code)
  return `op_err_${known && ERRORS_WITHOUT_TEXT.includes(known) ? 'invalid' : (known ?? 'unavailable')}`
}

/** A line per step after the confirm: done, failed with the reason, or not run. */
export function toResultLines(
  plan: OperatorPlan,
  answer: OperatorConfirmAnswer,
  translate: Translate
): OperatorResultLine[] {
  const failure = 'error' in answer ? answer : null
  const done = failure ? (failure.done ?? []) : ((answer as OperatorConfirmResponse).steps ?? [])
  const doneCount = failure ? (failure.failedStep ?? done.length) : plan.steps.length
  return buildStepViews(plan, translate).map((view, index) => {
    const name = done[index]?.label || view.name || view.title
    const base = { id: view.id, title: view.number === null ? null : `${view.number}. ${view.title}`, name }
    if (index < doneCount) {
      const { kind, preview } = plan.steps[index]
      // A special step with a message is a send; without one, the app recorded it.
      if (kind === 'special' && preview) {
        return { ...base, state: 'ok', text: fill(translate, 'op_saved_sent', { name }), isSend: true }
      }
      if (kind === 'special') {
        return {
          ...base,
          state: 'ok',
          text: fill(translate, 'op_saved_action', { name }),
          isRecord: true,
          ...(plan.steps[index].action === 'D1' && { isUndoable: true })
        }
      }
      return { ...base, state: 'ok', text: fill(translate, `op_saved_${kind}`, { name }) }
    }
    if (index === doneCount) {
      const reason = translate(operatorConfirmErrorKey(failure?.error))
      return { ...base, state: 'failed', text: fill(translate, 'op_step_failed', { name, reason }) }
    }
    return { ...base, state: 'skipped', text: fill(translate, 'op_step_skipped', { name }) }
  })
}

/** The line the undo button stands on: the last done one, or `null`. Of the special steps only a waste entry is undone. */
export function undoIndexOf(lines: readonly OperatorResultLine[]): number | null {
  const index = lines.map((line) => line.state).lastIndexOf('ok')
  if (index === -1) return null
  const { isSend, isRecord, isUndoable } = lines[index]
  return isSend || (isRecord && !isUndoable) ? null : index
}

/** The one line the conversation gets after the confirm. */
export function operatorResultSummary(lines: readonly OperatorResultLine[], translate: Translate): string {
  const total = lines.length
  const stopped = lines.findIndex((line) => line.state === 'failed')
  if (stopped !== -1) return fill(translate, 'op_result_stopped', { n: stopped + 1, total })
  // One change reads as it always did: "נוסף: …".
  return total === 1 ? lines[0].text : fill(translate, 'op_result_all', { count: total })
}

/** Plan 1058: what a recent action did, in words; never a value of the item. */
export function recentActionText(item: OperatorRecentItem, translate: Translate): string {
  if (item.kind === 'special') {
    const action = item.actionLabel
    return action ? fill(translate, 'op_done_special', { action, name: item.label }) : item.label
  }
  const type = wordOr(translate, `op_type_${snakeCase(item.type)}`, '')
  return type ? fill(translate, `op_done_${item.kind}`, { type, name: item.label }) : item.label
}

/** Plan 1058: the words of the button that opens a recent action's page. */
export function recentOpenLabel(item: OperatorRecentItem, translate: Translate): string {
  if (item.page === '/trash') return translate('op_recent_open_trash')
  const type = wordOr(translate, `op_type_${snakeCase(item.type)}`, '')
  return type ? fill(translate, 'op_recent_open', { type }) : translate('op_recent_open_plain')
}

/** Plan 1058: "today, 10:12", "yesterday, 16:05", else the date with the time. */
export function recentWhen(at: number, now: number, translate: Translate): string {
  const then = new Date(at)
  const two = (value: number): string => String(value).padStart(2, '0')
  const time = `${two(then.getHours())}:${two(then.getMinutes())}`
  const day = new Date(now)
  if (then.toDateString() === day.toDateString()) return `${translate('op_today')}, ${time}`
  day.setDate(day.getDate() - 1)
  if (then.toDateString() === day.toDateString()) return `${translate('op_yesterday')}, ${time}`
  return `${two(then.getDate())}.${two(then.getMonth() + 1)}.${then.getFullYear()}, ${time}`
}
