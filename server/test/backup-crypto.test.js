'use strict'
/** Plan 793 — backup file lock/unlock round trip; no database. */
const { ObjectId } = require('mongoose').mongo
const { encryptBundle, decryptBundle, summaryLine } = require('../scripts/lib/backup-crypto')

const PASS = 'correct horse battery staple'
const bundle = () => ({
  manifest: { takenAt: '2026-12-02T00:00:00.000Z', totalDocuments: 2 },
  collections: {
    recipes: [{ _id: 'abc12', name: 'שקשוקה חריפה', at: new Date('2026-01-02T03:04:05Z'), ref: new ObjectId('64b7f0a1c2d3e4f5a6b7c8d9') }],
    products: [{ _id: 'p1', name: 'עגבניות' }]
  }
})

describe('backup-crypto', () => {
  it('round-trips Hebrew text, a date and an ObjectId', () => {
    const out = decryptBundle(encryptBundle(bundle(), PASS), PASS)
    const r = out.collections.recipes[0]
    expect(r.name).toBe('שקשוקה חריפה')
    expect(r.at instanceof Date).toBe(true)
    expect(r.at.toISOString()).toBe('2026-01-02T03:04:05.000Z')
    expect(r.ref.toString()).toBe('64b7f0a1c2d3e4f5a6b7c8d9')
    expect(out.manifest.collectionNames).toEqual(['recipes', 'products'])
    expect(out.collections.products).toHaveLength(1)
  })

  it('two encryptions of the same bundle differ', () => {
    expect(encryptBundle(bundle(), PASS).equals(encryptBundle(bundle(), PASS))).toBe(false)
  })

  it('refuses a wrong passphrase', () => {
    const file = encryptBundle(bundle(), PASS)
    expect(() => decryptBundle(file, 'another passphrase here')).toThrow(/cannot be opened/)
  })

  it('refuses one changed byte in the ciphertext and in the header', () => {
    const file = encryptBundle(bundle(), PASS)
    const body = Buffer.from(file)
    body[body.length - 3] ^= 1
    expect(() => decryptBundle(body, PASS)).toThrow()
    const head = Buffer.from(file)
    head[8] ^= 1
    expect(() => decryptBundle(head, PASS)).toThrow()
  })

  it('refuses a truncated file and a wrong magic', () => {
    const file = encryptBundle(bundle(), PASS)
    expect(() => decryptBundle(file.subarray(0, file.length - 10), PASS)).toThrow()
    expect(() => decryptBundle(file.subarray(0, 20), PASS)).toThrow(/truncated/)
    const bad = Buffer.from(file)
    bad[0] = 0x58
    expect(() => decryptBundle(bad, PASS)).toThrow(/magic/)
  })

  it('refuses a short passphrase and never names a passphrase in a message', () => {
    expect(() => encryptBundle(bundle(), 'short')).toThrow(/at least 16/)
    const file = encryptBundle(bundle(), PASS)
    const wrong = 'wrong-passphrase-0123456789'
    let message = ''
    try { decryptBundle(file, wrong) } catch (e) { message = e.message }
    expect(message).not.toContain(wrong)
    expect(message).not.toContain(PASS)
    try { encryptBundle(bundle(), 'tiny') } catch (e) { message = e.message }
    expect(message).not.toContain('tiny')
  })

  it('summaryLine is exactly name, count, bytes', () => {
    expect(summaryLine('recipes', 12, 3456)).toBe('recipes 12 docs 3456 bytes')
  })
})
