// Plan 996 — a route that lands somewhere else is reported, not measured as the route.
import test from 'node:test'
import assert from 'node:assert/strict'
import { redirectNote } from '../styleqa/sweep.mjs'

const app = 'http://localhost:4200'

test('a redirect names the route and where it landed', () => {
  assert.equal(redirectNote('/menu-design/new', `${app}/dashboard`, app), 'opened /menu-design/new, landed on /dashboard')
})

test('query, hash, a trailing slash and percent-encoding are not a redirect', () => {
  assert.equal(redirectNote('/menu-design/new', `${app}/menu-design/new?tab=a#x`, app), '')
  assert.equal(redirectNote('/menu-design/new', `${app}/menu-design/new/`, app), '')
  assert.equal(redirectNote('/menu-design/new/', `${app}/menu-design/new`, app), '')
  assert.equal(redirectNote('/dashboard?tab=metadata', `${app}/dashboard`, app), '')
  assert.equal(redirectNote('/menu-design/a%20b', `${app}/menu-design/a b`, app), '')
})

test('another origin is named in full; an unreadable URL says nothing', () => {
  assert.equal(redirectNote('/inbox', 'https://example.com/login?x=1', app), 'opened /inbox, landed on https://example.com/login?x=1')
  assert.equal(redirectNote('/inbox', 'not a url', app), '')
})
