import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampClip, segments } from '../styleqa/sweep.mjs'

test('clampClip cuts a segment to a page that shrank after measuring', () => {
  const { segments: segs } = segments(2000, 800)
  assert.deepEqual(clampClip(segs[1], 1200, 390), { x: 0, y: 800, width: 390, height: 400 })
  assert.equal(clampClip(segs[2], 1200, 390), null)
})

test('clampClip keeps a segment that still fits and refuses an empty page', () => {
  assert.deepEqual(clampClip({ y: 0, height: 800 }, 2000, 1280), { x: 0, y: 0, width: 1280, height: 800 })
  assert.equal(clampClip({ y: 0, height: 800 }, 0, 1280), null)
})
