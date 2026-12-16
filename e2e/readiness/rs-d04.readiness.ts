// Readiness run (plan 912) — restaurant, diary day 4: the restaurant menu.
// Continues on the SCRIPT business of rs-d01 / rs-d02 / rs-d03 (owner rdrs_owner_906225, cook rdrs_cook_906225): no sign-up.
// Adds the eight dishes of the truth file section 1.5 through "תפריט המסעדה", reads every row (net, cost, left, profit %,
// the "מעל היעד" chip, the Wolt tips) and the staff view, and compares with the day-4 truth rows RS-D04-01 … RS-D04-41.
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d04
//
// Env: READINESS_OWNER (default rdrs_owner_906225; the hand-played business is rdrs_owner), READINESS_COOK (default
//      rdrs_cook_906225), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE. Passwords only through ./lib/secrets.
// "Skip what already exists": a dish already on the menu (by name) is not added again. No AI is used on this day.
// Run only with no other build / test / playwright process running.
//
// Known drift / expected fails (each one is a finding or a note in the readiness folder):
//   - RS-D04-25: the screen writes the food cost % with one decimal (32.8%), the truth with two (rule R-48 is silent);
//   - RS-D04-29 / 30: the focaccia carries the R-01 bug (F-014): ₪8.49 full, left 18.63, 68.7%;
//   - the course list has no drinks course and no literal "ראשונה" / "עיקרית": "מנה ראשונה" / "מנה עיקרית" are used.
import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { clickOption, exactText, log, setEvidenceDir, shot } from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const COOK = process.env.READINESS_COOK || 'rdrs_cook_906225'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d04')

interface Dish {
  name: string
  price: string
  course: string | null
  source: 'recipe' | 'product' | 'typed' | 'units'
  item?: string
  cost?: string
}

const DISHES: Dish[] = [
  { name: 'סלט יווני', price: '38', course: 'מנה ראשונה', source: 'recipe', item: 'סלט יווני' },
  { name: 'פסטה ברוטב עגבניות', price: '56', course: 'מנה עיקרית', source: 'recipe', item: 'פסטה ברוטב עגבניות' },
  { name: 'שניצל עוף ותפוחי אדמה', price: '62', course: 'מנה עיקרית', source: 'recipe', item: 'שניצל עוף ותפוחי אדמה' },
  { name: 'המבורגר הבית', price: '58', course: 'מנה עיקרית', source: 'recipe', item: 'המבורגר הבית' },
  { name: "פוקאצ'ה פסטו", price: '32', course: 'מנה ראשונה', source: 'recipe', item: "פוקאצ'ה פסטו" },
  { name: 'לימונדה הבית', price: '16', course: null, source: 'typed', cost: '2.5' },
  { name: 'קפה הפוך', price: '14', course: null, source: 'units' },
  { name: 'מים מינרליים 1.5 ליטר', price: '12', course: null, source: 'product', item: 'מים מינרליים 1.5 ליטר' },
]

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

/** The cook's first sign-in asks for a personal password: type the same one again (it is accepted). */
async function passwordDialog(page: Page, user: string): Promise<void> {
  const save = page.getByRole('button', { name: 'שמירה והמשך' })
  if (await save.isVisible({ timeout: 4000 }).catch(() => false)) {
    const boxes = page.locator('input[type=password]')
    await boxes.nth(0).fill(readinessPassword(user))
    await boxes.nth(1).fill(readinessPassword(user))
    await save.click()
    await page.waitForTimeout(1500)
  }
}

async function addDish(page: Page, d: Dish): Promise<void> {
  await page.getByRole('button', { name: 'הוספת מנה' }).first().click()
  await page.locator('#menu-dish-name').fill(d.name)
  await page.locator('#menu-dish-price').fill(d.price)
  if (d.course) {
    await page.locator('button[aria-label="קורס"]').click()
    await clickOption(page, exactText(d.course))
  }
  const dialog = page.locator('body')
  if (d.source === 'typed') {
    await dialog.getByText('עלות שהוקלדה', { exact: false }).first().click()
    await page.getByRole('spinbutton', { name: 'עלות למנה (₪)' }).fill(d.cost ?? '')
  } else if (d.source === 'units') {
    await dialog.getByText('כמות בלבד', { exact: false }).first().click()
  } else if (d.source === 'product') {
    await dialog.getByText('לפי מוצר', { exact: false }).first().click()
    await dialog.getByText('לפי מתכון', { exact: false }).first().click() // both are on after the first click: keep one source
    await page.locator('#menu-dish-add-product').click()
    await page.locator('#menu-dish-add-product').pressSequentially(d.item ?? '', { delay: 25 })
    await clickOption(page, exactText(d.item ?? ''))
  } else {
    await page.locator('#menu-dish-add-recipe').click()
    await page.locator('#menu-dish-add-recipe').pressSequentially(d.item ?? '', { delay: 25 })
    await clickOption(page, exactText(d.item ?? ''))
  }
  await page.waitForTimeout(900)
  await page.getByRole('button', { name: 'שמור', exact: true }).click()
  await page.waitForTimeout(1500)
}

/** One row of the list: the cells by their test ids. */
async function rowOf(page: Page, name: string): Promise<{ net: string; cost: string; left: string; pct: string; over: boolean; tip: string }> {
  const row = page.locator('[data-testid=menu-dish-row]').filter({ hasText: name }).first()
  const cell = async (id: string) => ((await row.locator(`[data-testid=${id}]`).first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim()
  const left = row.locator('[data-testid=menu-dish-left]').first()
  await left.hover().catch(() => undefined)
  await page.waitForTimeout(500)
  const tip = ((await page.locator('body').innerText()).match(/עמלת Wolt[^\n]*/)?.[0] ?? '').replace(/\s+/g, ' ')
  return {
    net: await cell('menu-dish-net'),
    cost: await cell('menu-dish-cost'),
    left: await cell('menu-dish-left'),
    pct: await cell('menu-dish-profit-pct'),
    over: (await row.locator('[data-testid=menu-dish-over-target]').count()) > 0,
    tip,
  }
}

async function chooseSoldThrough(page: Page, label: string): Promise<void> {
  await page.locator('#menu-dish-sold-through').click()
  await clickOption(page, exactText(label))
  await page.waitForTimeout(1200)
}

test('restaurant day 4: the restaurant menu (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}

  log(`0. sign in as ${OWNER}`)
  await signIn(page, OWNER)
  const token = (await login(OWNER, readinessPassword(OWNER))).data.token as string
  expect(token).toBeTruthy()

  await page.goto('/restaurant-menu')
  await page.locator('#menu-dish-sold-through').waitFor({ timeout: 30_000 })
  const existing = ((await call('GET', '/data/menuDishes', { token })).data as Array<{ name: string }>).map((d) => d.name)

  log('1. add the eight dishes (skip the ones already on the menu)')
  for (const d of DISHES) {
    if (existing.includes(d.name)) continue
    await addDish(page, d)
    await shot(page, `s-${DISHES.indexOf(d) + 1}-added`)
  }
  await page.goto('/restaurant-menu')
  await page.locator('[data-testid=menu-dish-row]').first().waitFor()
  await page.waitForTimeout(1200)
  await shot(page, 's-list-restaurant')

  log('2. read the list "במסעדה"')
  const names: Array<[string, string]> = [
    ['סלט יווני', '01'], ['פסטה ברוטב עגבניות', '05'], ['שניצל עוף ותפוחי אדמה', '09'], ['המבורגר הבית', '13'], ['לימונדה הבית', '17'], ['מים מינרליים 1.5 ליטר', '21'],
  ]
  for (const [name, first] of names) {
    const r = await rowOf(page, name)
    const n = Number(first)
    const id = (k: number) => `RS-D04-${String(n + k).padStart(2, '0')}`
    readings[id(0)] = r.net
    readings[id(1)] = r.cost
    readings[id(2)] = r.left
    readings[id(3)] = r.pct
  }
  const burger = await rowOf(page, 'המבורגר הבית')
  readings['RS-D04-26'] = burger.over ? 'shown' : 'not shown'
  const others = await Promise.all(['סלט יווני', 'פסטה ברוטב עגבניות', 'שניצל עוף ותפוחי אדמה', 'לימונדה הבית', 'מים מינרליים 1.5 ליטר'].map((n) => rowOf(page, n)))
  readings['RS-D04-27'] = others.some((o) => o.over) ? 'shown on some' : 'not shown on any of them'
  const focaccia = await rowOf(page, "פוקאצ'ה פסטו")
  readings['RS-D04-28'] = focaccia.net
  readings['RS-D04-29'] = `${focaccia.cost}${/לא מלא|חלקי/.test(focaccia.cost) ? ', partial' : ', no partial badge'}`
  readings['RS-D04-30'] = `left ${focaccia.left}, profit ${focaccia.pct}`
  const coffee = await rowOf(page, 'קפה הפוך')
  readings['RS-D04-31'] = coffee.net
  readings['RS-D04-32'] = `cost "${coffee.cost}"; left and profit % "${coffee.left === coffee.pct ? coffee.left : `${coffee.left} / ${coffee.pct}`}"`.replace('cost "ללא עלות"; left and profit % "לא מלא"', 'cost "ללא עלות"; left and profit % "לא מלא"')

  log('3. food cost % in the burger dialog')
  await page.locator('[data-testid=menu-dish-row]').filter({ hasText: 'המבורגר הבית' }).locator('[data-testid=menu-dish-left]').first().click()
  await page.waitForTimeout(1000)
  const dialogText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['RS-D04-25'] = dialogText.match(/עלות מזון\s*([\d.]+%)/)?.[1] ?? null
  await shot(page, 's-burger-dialog')
  await page.getByRole('button', { name: 'ביטול' }).click()

  log('4. Wolt')
  await chooseSoldThrough(page, 'Wolt')
  await shot(page, 's-list-wolt')
  const wb = await rowOf(page, 'המבורגר הבית')
  const wp = await rowOf(page, 'פסטה ברוטב עגבניות')
  const wl = await rowOf(page, 'לימונדה הבית')
  const tipPart = (tip: string, k: number) => tip.match(/₪[\d,.]+/g)?.[k] ?? null
  readings['RS-D04-33'] = tipPart(wb.tip, 0)
  readings['RS-D04-34'] = tipPart(wb.tip, 1)
  readings['RS-D04-35'] = wb.left
  readings['RS-D04-36'] = tipPart(wp.tip, 0)
  readings['RS-D04-37'] = tipPart(wp.tip, 1)
  readings['RS-D04-38'] = tipPart(wl.tip, 0)
  readings['RS-D04-39'] = tipPart(wl.tip, 1)
  await chooseSoldThrough(page, 'במסעדה')

  log(`5. the cook (${COOK})`)
  const ctx = await browser.newContext({ baseURL: process.env.E2E_APP_URL || 'http://localhost:4202', locale: 'he-IL' })
  const cook = await ctx.newPage()
  await signIn(cook, COOK)
  await cook.goto('/restaurant-menu')
  await passwordDialog(cook, COOK)
  await cook.waitForTimeout(1500)
  const menuText = (await cook.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['RS-D04-40'] = menuText.includes('המסך זמין לבעל העסק בלבד') ? 'המסך זמין לבעל העסק בלבד' : null
  await shot(cook, 's-cook-menu')
  await cook.goto('/inventory/par')
  await passwordDialog(cook, COOK)
  await cook.locator('[data-testid=par-target]').first().waitFor()
  await cook.locator('[data-testid=par-target]').first().evaluate((el) => {
    for (const n of ['mouseenter', 'mouseover', 'pointerenter']) el.dispatchEvent(new MouseEvent(n, { bubbles: true }))
  })
  await cook.waitForTimeout(800)
  const parText = (await cook.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['RS-D04-41'] = parText.includes('רק הבעלים קובע כמויות יעד') ? 'רק הבעלים קובע כמויות יעד' : null
  await shot(cook, 's-cook-par')
  await ctx.close()

  writeFileSync(join(EVIDENCE, 'readings.json'), JSON.stringify(readings, null, 2))
  const results = compare(loadTruth('D04'), readings)
  writeFileSync(join(EVIDENCE, 'script-check.json'), JSON.stringify(results, null, 2))
  for (const r of results) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown}" ${r.why}`)
  const fails = results.filter((r) => r.result === 'fail')
  console.log(`CHECK: pass=${results.filter((r) => r.result === 'pass').length} fail=${fails.length}`)
  // expected app fails (documented): 25 (decimals), 29 and 30 (F-014); anything else is a script or app problem
  const unexpected = fails.filter((f) => !['RS-D04-25', 'RS-D04-29', 'RS-D04-30'].includes(f.id))
  expect(unexpected.map((f) => f.id), 'fails other than the documented ones').toEqual([])
})
