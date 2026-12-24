// Plan 996 — the "empty" state answers each request with its real reply shape, and only the requests whose shape it knows.
import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyReply, guardDecision, installGuard } from '../styleqa/sweep.mjs'

const apiOrigin = 'http://localhost:3000'
const url = (path) => `${apiOrigin}/api/v1${path}`
const reply = (path) => emptyReply(url(path), apiOrigin)

test('a count is a count, a list is a list', () => {
  assert.deepEqual(reply('/data/recipes/count'), { count: 0 })
  assert.deepEqual(reply('/data/recipes/count?filter=unapproved'), { count: 0 })
  for (const p of ['/data/recipes', '/data/recipes/search?q=a', '/data/recipes/trash']) assert.deepEqual(reply(p), [], p)
})

const card = { value: 0, monthly: 0, baseline: null, changePct: null }

test('business stats come zeroed, echoing the period', () => {
  assert.deepEqual(reply('/stats/business?period=90'), {
    period: '90',
    periodDays: 90,
    hasBaseline: false,
    cards: {
      inquiries: card,
      closed: { ...card, notClosed: 0, closeRatePct: null },
      revenue: card,
      accuracy: { finishedCount: 0, avgAccuracyPts: null, avgActualProfitPct: null, baselineEstProfitPct: null, vsBaselinePts: null },
      usage: { activeDays: 0, perWeek: 0 },
    },
    funnel: [],
    upcoming: [],
  })
  assert.equal(reply('/stats/business?period=all').periodDays, 0)
  for (const p of ['/stats/business', '/stats/business?period=30', '/stats/business?period=toString']) {
    assert.deepEqual([reply(p).period, reply(p).periodDays], ['month', 30], p)
  }
})

test('a route with no known shape has no stand-in reply', () => {
  for (const p of ['/business', '/business/setup-status', '/stats/report', '/data/DICTIONARY_OVERRIDES/global', '/data/recipes/0123456789abcdef01234567', '/data/recipes/r_42', '/team', '/data']) {
    assert.equal(reply(p), null, p)
  }
  assert.equal(emptyReply('not a url', apiOrigin), null)
})

test('guardDecision answers "empty" only where emptyReply has a body', () => {
  const get = (u, extra = {}) => ({ method: 'GET', url: u, resourceType: 'fetch', ...extra })
  const on = { empty: true, apiOrigin }
  assert.equal(guardDecision(get(url('/data/recipes'), { method: 'POST' }), on), 'abort')
  assert.equal(guardDecision(get(url('/data/recipes')), { empty: false, apiOrigin }), 'continue')
  assert.equal(guardDecision(get('http://localhost:4200/api/v1/data/recipes'), on), 'continue')
  assert.equal(guardDecision(get(url('/data/recipes'), { resourceType: 'document' }), on), 'continue')
  assert.equal(guardDecision(get(url('/data/recipes')), on), 'empty')
  assert.equal(guardDecision(get(url('/data/recipes/count'), { resourceType: 'xhr' }), on), 'empty')
  assert.equal(guardDecision(get(url('/business')), on), 'continue')
})

test('installGuard answers with the shape and lets an unnamed route through', async () => {
  let handler
  await installGuard({ route: async (_pattern, fn) => { handler = fn } }, { empty: true }, apiOrigin)
  const send = async (u) => {
    const done = {}
    await handler({
      request: () => ({ method: () => 'GET', url: () => u, resourceType: () => 'fetch' }),
      fulfill: async (r) => { done.fulfill = r },
      continue: async () => { done.continued = true },
      abort: async () => { done.aborted = true },
    })
    return done
  }
  const count = await send(url('/data/recipes/count'))
  assert.deepEqual([count.fulfill.status, count.fulfill.body], [200, '{"count":0}'])
  assert.equal((await send(url('/data/recipes'))).fulfill.body, '[]')
  assert.deepEqual(await send(url('/business')), { continued: true })
})
