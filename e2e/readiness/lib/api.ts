// Readiness run (plan 912): minimal server client for the kept scripts (login + reads). The sign-up itself
// always goes through the real sign-up screen.
export const API = process.env.READINESS_API || 'http://localhost:3002/api/v1'

export async function call(method: string, path: string, opts: { token?: string; body?: unknown } = {}): Promise<{ status: number; data: unknown }> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  })
  const text = await res.text()
  try {
    return { status: res.status, data: JSON.parse(text) }
  } catch {
    return { status: res.status, data: text }
  }
}

export async function login(name: string, password: string): Promise<{ status: number; data: { token?: string } }> {
  const res = await call('POST', '/auth/login', { body: { name, password } })
  return { status: res.status, data: res.data as { token?: string } }
}
