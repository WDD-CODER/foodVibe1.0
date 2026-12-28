import {
  KITCHEN_PACK_FORMAT,
  KITCHEN_PACK_MAX_BYTES,
  kitchenPackSchema,
  type KitchenPack
} from '@schemas/kitchen-pack.schema'

/** One thing to tell the person who chose the file: a dictionary key and the values of its `{…}` places. */
export interface PackMessage {
  key: string
  params?: Record<string, string>
}

export type PackFileResult = { ok: true; pack: KitchenPack } | { ok: false; error: PackMessage; issues: PackMessage[] }

/** A problem in the file, as the schema reports it here and on the server. */
interface PackIssue {
  path: readonly PropertyKey[]
  message: string
}

const ISSUE_KEYS: Record<string, string> = {
  PACK_KEY_TWICE: 'kitchen_load_issue_key_twice',
  PACK_UNKNOWN_PRODUCT: 'kitchen_load_issue_unknown_product',
  PACK_WRONG_UNIT: 'kitchen_load_issue_wrong_unit',
  PACK_COST_DIFFERS: 'kitchen_load_issue_cost'
}

/** The name the file gives a dish or a product the issue is about, else its place in the file. */
function nameAt(raw: unknown, path: readonly PropertyKey[]): string {
  const [list, index] = path
  const row = (raw as Record<string, unknown[]> | null)?.[String(list)]?.[Number(index)]
  const name = (row as { name?: unknown } | undefined)?.name
  return typeof name === 'string' && name.trim() ? name : path.map(String).join('.')
}

function issueMessage(raw: unknown, issue: PackIssue): PackMessage {
  const key = ISSUE_KEYS[issue.message]
  if (key) return { key, params: { name: nameAt(raw, issue.path) } }
  return { key: 'kitchen_load_issue_field', params: { field: issue.path.map(String).join('.') } }
}

/** ADR 0041: reads a kitchen file and checks it by the server's own schema, so a bad file never leaves the browser. */
export async function readKitchenPack(file: File): Promise<PackFileResult> {
  const fail = (key: string, issues: PackMessage[] = []): PackFileResult => ({ ok: false, error: { key }, issues })
  if (file.size > KITCHEN_PACK_MAX_BYTES) return fail('kitchen_load_err_size')
  let raw: unknown
  try {
    raw = JSON.parse(await file.text())
  } catch {
    return fail('kitchen_load_err_format')
  }
  if ((raw as { format?: unknown } | null)?.format !== KITCHEN_PACK_FORMAT) return fail('kitchen_load_err_format')
  const parsed = kitchenPackSchema.safeParse(raw)
  if (parsed.success) return { ok: true, pack: parsed.data }
  return fail(
    'kitchen_load_err_invalid',
    parsed.error.issues.map((issue) => issueMessage(raw, issue))
  )
}
