'use strict'
/** Plan 887 - the demo files folder and its README stay in step, and the price file really sits above the seeded prices. */

// Runs under `node --test` and under the server's vitest (which defines the globals below).
const nodeTest = globalThis.describe ? null : require('node:test')
const describe = globalThis.describe ?? nodeTest.describe
const it = globalThis.it ?? nodeTest.it
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { buildDemoData } = require('../scripts/lib/demo-data')

const DIR = path.join(__dirname, '..', '..', 'docs', 'demo-files')
const SPEC = path.join(__dirname, '..', '..', 'src', 'app', 'pages', 'inventory', 'components', 'product-import', 'product-import.component.spec.ts')
const OWN = new Set(['make.mjs', 'README.md'])

const readme = () => fs.readFileSync(path.join(DIR, 'README.md'), 'utf8')
const csvLines = name => fs.readFileSync(path.join(DIR, name), 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter(Boolean)

describe('demo files (plan 887)', () => {
  it('every file the README names exists', () => {
    const named = [...readme().matchAll(/`([\w.-]+\.(?:csv|xlsx))`/g)].map(m => m[1])
    assert.ok(named.length > 0)
    for (const name of named) assert.ok(fs.existsSync(path.join(DIR, name)), `${name} is named in the README but missing`)
  })

  it('every file in the folder is named in the README', () => {
    const text = readme()
    for (const name of fs.readdirSync(DIR).filter(n => !OWN.has(n))) assert.ok(text.includes(`\`${name}\``), `${name} is not in the README`)
  })

  it('the price file is above the same supplier\'s seeded price, and the import spec loads its rows', () => {
    const { suppliers, products } = buildDemoData({ now: Date.UTC(2026, 11, 3), ownerId: 'o', businessId: 'b' })
    const [, ...rows] = csvLines('price-list-above-agreed.csv').map(l => l.split(','))
    const rises = rows.filter(([name, , , supplierName, price]) => {
      const product = products.find(p => p.nameHebrew === name)
      const supplier = suppliers.find(s => s.nameHebrew === supplierName)
      assert.ok(product && supplier, `${name} / ${supplierName} is not in the demo data`)
      assert.equal(product.sources.length, 1, `${name} has more than one supplier`)
      assert.equal(product.sources[0].supplierId, supplier._id)
      return Number(price) - product.sources[0].price >= 0.01
    })
    assert.ok(rises.length >= 2)
    const spec = fs.readFileSync(SPEC, 'utf8')
    for (const line of csvLines('price-list-above-agreed.csv').slice(1)) assert.ok(spec.includes(line), `the spec lacks the row ${line}`)
  })

  it('the sales file has 20 rows or more in one month, none on the 15th', () => {
    const [header, ...rows] = csvLines('sales-pos-demo.csv')
    assert.match(header, /^תאריך,/)
    assert.ok(rows.length >= 20)
    const days = rows.map(r => r.split(',')[0])
    assert.equal(new Set(days.map(d => d.slice(3))).size, 1)
    assert.ok(!days.some(d => d.startsWith('15/')))
  })

  it('the restaurant sales file is in the README and names only the restaurant\'s dishes (plan 965)', () => {
    assert.ok(readme().includes('`sales-pos-rdrs.csv`'))
    const [header, ...rows] = csvLines('sales-pos-rdrs.csv')
    assert.equal(header, 'תאריך,שם הפריט,כמות,סכום נטו')
    const dishes = ['המבורגר הבית', 'סלט יווני', 'פוקאצ\'ה פסטו', 'פסטה ברוטב עגבניות', 'שניצל עוף ותפוחי אדמה']
    assert.ok(rows.length >= 20)
    for (const row of rows) {
      const [date, name, quantity, net] = row.split(',')
      assert.match(date, /^0[3-9]\/11\/2026$/)
      assert.ok(dishes.includes(name), `${name} is not a restaurant dish`)
      assert.ok(Number.isInteger(Number(quantity)) && Number(quantity) > 0 && Number(net) > 0, row)
    }
  })
})
