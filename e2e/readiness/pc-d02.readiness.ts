// Readiness run (plan 912) — private chef, diary day 2 (02/12): price lists and the supermarket receipt.
// Continues on the SCRIPT business that pc-d01 made (owner rdpc_noam_43795302 in logins.local.md, day 1 complete): no sign-up.
// Replays day 2 through the real screens (AI price-list pastes, a receipt scan) and compares every number of the day-2
// truth table (PC-D02-01 … PC-D02-30) with the truth file worked out by hand.
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d02
//
// Env: READINESS_OWNER (owner user name, default rdpc_noam_43795302), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE
//      (screenshot folder), READINESS_AI_LOG (ai-calls.log; every real AI call is logged BEFORE it is made).
// RUN IT ONCE (the day cannot be replayed twice on one business: the supplier and the products would exist already,
// and the AI counter would double). Only with no other build / test / playwright process running.
//
// Drift from the diary that this script follows on purpose (each one is a finding in the readiness findings folder):
//   - the price-list import links a pasted name to a starter product (F-010): the name is retyped so the row becomes a new
//     product (sugar cannot: it is always linked, so the starter sugar is edited afterwards by hand-steps);
//   - a new row keeps the printed unit (tahini גרם / 0.025) and changing the unit does not convert the price (F-008):
//     the script switches to ק"ג and types 25 like the chef would; the preview reading PC-D02-03 is taken BEFORE that;
//   - the 2 ק"ג chocolate pack is not saved as a purchase unit (F-011);
//   - each paste costs 2 AI requests (F-009), so PC-D02-30 is expected to fail with 6.
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { login } from './lib/api'
import { compare, loadTruth } from './lib/truth'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import {
  clickOption, exactText, findProductId, log, pickSupplier, readProduct, readRecipe, setEvidenceDir, setNumber, shot, typeInto,
  wasteInput,
} from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdpc_noam_43795302'
const PASSWORD = readinessPassword('rdpc_noam')
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-pc-d02')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const RECEIPT = resolve(__dirname, 'fixtures', 'receipt-40517.png')
const S3 = 'סיטונאות אלון'
const S4 = 'דגי הנמל'
const S1 = 'ירקות השוק של מוטי'
const S5 = 'סופר דיל'

function logAiCall(what: string): void {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} | PC-D02-script | ${what}\n`)
}

const traffic: Array<{ method: string; path: string; status?: number; body?: string }> = []

async function waitPreview(page: Page, rows: number): Promise<void> {
  await expect(page.locator('[data-testid="import-row"]')).toHaveCount(rows, { timeout: 90_000 })
  // the AI name-matching step ("import-matching") must be over before the rows are read or renamed
  await page.locator('[data-testid="import-matching"]').waitFor({ state: 'detached', timeout: 90_000 }).catch(() => undefined)
  await page.waitForTimeout(800)
}

async function openImport(page: Page): Promise<void> {
  await page.goto('/inventory/import')
  await page.locator('[data-testid="import-text"]').waitFor()
}

async function chooseImportSupplier(page: Page, search: string, full: string): Promise<void> {
  await pickSupplier(page, page.locator('[data-testid="import-supplier"] input').first(), search, full)
}

/** The row stays linked to a starter product until its name is edited; retyping the same name unlinks it (F-010). */
async function unlinkByRetyping(page: Page, index: number, name: string): Promise<void> {
  const box = page.locator('[data-testid="import-row"]').nth(index).locator('[data-testid="import-name"]')
  await box.fill(`${name} `)
  await box.fill(name)
  await page.waitForTimeout(1500)
}

async function rowReading(page: Page, index: number): Promise<{ price: string; unit: string; text: string }> {
  const row = page.locator('[data-testid="import-row"]').nth(index)
  const price = await row.locator('[data-testid="import-price"]').inputValue()
  const readonlyUnit = row.locator('.import-readonly').first()
  const unit = (await readonlyUnit.count()) > 0
    ? (await readonlyUnit.innerText()).trim()
    : (await row.locator('[data-testid="import-unit"]').innerText()).trim()
  return { price, unit, text: (await row.innerText()).replace(/\s+/g, ' ').trim() }
}

/** "שמור הכל", then the "שינוי מחיר חריג" confirmation when it appears; retried once a minute when the server was away. */
async function saveAll(page: Page): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.locator('[data-testid="import-save"]').click()
    const confirm = page.getByRole('button', { name: 'לשמור את המחירים' })
    await confirm.waitFor({ state: 'visible', timeout: 4000 }).then(() => confirm.click()).catch(() => undefined)
    try {
      const summary = page.locator('[data-testid="import-summary"]')
      await summary.waitFor({ state: 'visible', timeout: 20_000 })
      return (await summary.innerText()).replace(/\s+/g, ' ').trim()
    } catch {
      log(`   save attempt ${attempt + 1} did not finish (server away?), waiting 60 s`)
      await page.waitForTimeout(60_000)
    }
  }
  throw new Error('price list could not be saved after 3 attempts')
}

async function saveProductForm(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^עדכן מוצר$/ }).click()
  await page.waitForURL(/\/inventory\/list/, { timeout: 15_000 })
}

async function openProductForm(page: Page, id: string): Promise<void> {
  await page.goto(`/inventory/edit/${id}`)
  await page.locator('input[placeholder="למשל: עגבניות מגי"]').waitFor()
  await page.waitForTimeout(1000)
}

async function openYieldTile(page: Page): Promise<void> {
  if (!(await page.locator('input.yield-factor-input').isVisible())) {
    await page.locator('[role=button]:visible').filter({ hasText: /^\s*לוגיקת פחת/ }).first().click()
    await page.waitForTimeout(400)
  }
}

test('PC day 2: price lists and the supermarket receipt (script business of day 1)', async ({ page }) => {
  test.setTimeout(1_500_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}

  page.on('request', (req) => {
    const u = new URL(req.url())
    if (!u.pathname.startsWith('/api/v1/') || u.pathname.startsWith('/api/v1/auth/') || req.method() === 'GET') return
    traffic.push({ method: req.method(), path: u.pathname, body: (req.postData() ?? '').slice(0, 1800) })
  })
  page.on('response', (res) => {
    const u = new URL(res.url())
    if (!u.pathname.startsWith('/api/v1/') || res.request().method() === 'GET') return
    const hit = [...traffic].reverse().find((t) => t.path === u.pathname && t.status === undefined)
    if (hit) hit.status = res.status()
  })

  log('0. sign in as the day-1 script owner')
  const session = await login(OWNER, PASSWORD)
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(OWNER)
  await page.locator('#auth-password').fill(PASSWORD)
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })

  log('1. supplier S5 סופר דיל')
  await page.goto('/suppliers/add')
  await page.getByRole('textbox', { name: 'שם', exact: true }).fill(S5)
  await page.getByRole('textbox', { name: 'טלפון', exact: true }).fill('03-5555555')
  await page.getByRole('button', { name: 'שמור', exact: true }).click()
  await page.waitForURL(/\/suppliers\/list/)
  await shot(page, '01-supplier-s5')

  log('2. [AI] paste 1 — salmon from דגי הנמל')
  await openImport(page)
  await chooseImportSupplier(page, 'דגי', S4)
  await page.locator('[data-testid="import-text"]').fill('מחירון דגי הנמל - שבוע 49\nפילה סלמון - 90 ש"ח לק"ג')
  logAiCall('product price-list paste 1 (supplier דגי הנמל, salmon)')
  logAiCall('(inside paste 1) AI product-name matching call')
  await page.locator('[data-testid="import-parse"]').click()
  await waitPreview(page, 1)
  await shot(page, '02-paste1-linked-to-starter')
  await unlinkByRetyping(page, 0, 'פילה סלמון')
  const salmon = await rowReading(page, 0)
  readings['PC-D02-01'] = `${salmon.price} ${salmon.unit}`
  await shot(page, '03-paste1-new-row')
  log(`   saved: ${await saveAll(page)}`)

  log('3. [AI] paste 2 — potatoes from ירקות השוק של מוטי')
  await openImport(page)
  await chooseImportSupplier(page, 'ירקות', S1)
  await page.locator('[data-testid="import-text"]').fill('תפוחי אדמה - 5 ש"ח לק"ג')
  logAiCall('product price-list paste 2 (supplier ירקות השוק של מוטי, potatoes)')
  logAiCall('(inside paste 2) AI product-name matching call')
  await page.locator('[data-testid="import-parse"]').click()
  await waitPreview(page, 1)
  const potatoes = await rowReading(page, 0)
  await shot(page, '04-paste2-preview')
  log(`   saved: ${await saveAll(page)}`)

  log('4. [AI] paste 3 — sugar, chocolate, tahini from סיטונאות אלון')
  await openImport(page)
  await chooseImportSupplier(page, 'סיטונאות', S3)
  await page.locator('[data-testid="import-text"]').fill('סוכר - 5 ש"ח לק"ג\nשוקולד מריר - מארז 2 ק"ג - 120 ש"ח\nטחינה גולמית - 0.025 ש"ח לגרם')
  logAiCall('product price-list paste 3 (supplier סיטונאות אלון, sugar / chocolate / tahini)')
  logAiCall('(inside paste 3) AI product-name matching call')
  await page.locator('[data-testid="import-parse"]').click()
  await waitPreview(page, 3)
  await shot(page, '05-paste3-linked-to-starter')
  const sugar = await rowReading(page, 0)
  readings['PC-D02-04'] = `${sugar.price} / ${potatoes.price}`
  await unlinkByRetyping(page, 1, 'שוקולד מריר')
  const chocolate = await rowReading(page, 1)
  readings['PC-D02-02'] = `${chocolate.price} ${chocolate.unit}`
  await unlinkByRetyping(page, 2, 'טחינה גולמית')
  const tahini = await rowReading(page, 2)
  readings['PC-D02-03'] = `${tahini.price} ${tahini.unit}`
  await shot(page, '06-paste3-new-rows')
  // the chef corrects the tahini row to the diary's unit; the price does NOT follow (F-008), so he types 25
  const tahiniRow = page.locator('[data-testid="import-row"]').nth(2)
  await tahiniRow.locator('[data-testid="import-unit"] button').first().click()
  await clickOption(page, exactText('ק"ג'))
  await tahiniRow.locator('[data-testid="import-price"]').fill('25')
  await page.keyboard.press('Tab')
  await shot(page, '07-paste3-tahini-corrected')
  log(`   saved: ${await saveAll(page)}`)

  const salmonId = await findProductId(token, 'פילה סלמון')
  const potatoId = await findProductId(token, 'תפוחי אדמה')
  const tahiniId = await findProductId(token, 'טחינה גולמית')
  const sugarId = await findProductId(token, 'סוכר')
  expect(salmonId, 'salmon saved').not.toBeNull()
  expect(potatoId, 'potatoes saved').not.toBeNull()
  expect(tahiniId, 'tahini saved').not.toBeNull()
  expect(sugarId, 'sugar exists').not.toBeNull()

  log('5. salmon yield 0.75, potatoes waste 20, tahini jar, starter sugar to the diary')
  await openProductForm(page, salmonId as string)
  await openYieldTile(page)
  await setNumber(page.locator('input.yield-factor-input'), '0.75')
  readings['PC-D02-05'] = await wasteInput(page).inputValue()
  await saveProductForm(page)

  await openProductForm(page, potatoId as string)
  await openYieldTile(page)
  await setNumber(wasteInput(page), '20')
  readings['PC-D02-06'] = await page.locator('input.yield-factor-input').inputValue()
  await saveProductForm(page)

  // starter sugar: five foreign suppliers, unit גרם
  await openProductForm(page, sugarId as string)
  let guard = 0
  while (guard++ < 10) {
    const foreign = page.locator('.chipe.supplier').filter({ hasNotText: 'סיטונאות' })
    if ((await foreign.count()) === 0) break
    await foreign.first().click()
    await page.waitForTimeout(250)
  }
  const unitInput = page.locator('input[aria-label="בחר יחידה"]').first()
  if ((await unitInput.inputValue()) !== 'ק"ג') {
    await unitInput.click()
    await clickOption(page, exactText('ק"ג'))
    await page.keyboard.press('Escape')
  }
  await page.locator('input[id^="supplier-price-"]').first().fill('5')
  await page.keyboard.press('Tab')
  await saveProductForm(page)

  // tahini: own purchase unit צנצנת = 500 גרם (supplier S3)
  await openProductForm(page, tahiniId as string)
  await page.locator('button').filter({ hasText: 'הוסף יחידת רכש' }).click()
  const unitBoxes = page.locator('input[placeholder="בחר יחידה"]')
  let empty = unitBoxes.last()
  for (let i = 0; i < (await unitBoxes.count()); i++) {
    if ((await unitBoxes.nth(i).inputValue()) === '') empty = unitBoxes.nth(i)
  }
  await empty.click()
  await empty.pressSequentially('צנצנת', { delay: 25 })
  await clickOption(page, /^\s*הוסף/)
  const dialogName = page.locator('input[placeholder="למשל: דלי"]')
  await dialogName.waitFor()
  // the comparison unit of the dialog starts as ק"ג: the diary says 500 גרם
  const quantityBox = dialogName.locator('xpath=following::input[@type="number"][1]')
  await quantityBox.locator('xpath=following::input[1]').click()
  await clickOption(page, exactText('גרם'))
  await quantityBox.fill('500')
  await page.getByRole('button', { name: 'אשר ושמור יחידה' }).click()
  await page.getByText('הזן מפתח אנגלי').waitFor()
  await page.keyboard.type('jar')
  await page.getByRole('button', { name: 'שמור יחידה', exact: true }).click()
  await page.waitForTimeout(1200)
  await page.getByText('ספקים וברקוד', { exact: true }).first().click()
  await page.locator('button:has-text("בחר ספק")').first().click()
  await clickOption(page, exactText(S3))
  await shot(page, '08-tahini-jar')
  await saveProductForm(page)

  const salmonRead = await readProduct(page, salmonId as string, '09-product-salmon')
  readings['PC-D02-07'] = salmonRead.net
  const potatoRead = await readProduct(page, potatoId as string, '10-product-potatoes')
  readings['PC-D02-08'] = potatoRead.net

  log('6. [AI] receipt scan — סופר דיל, receipt 40517')
  await openImport(page)
  await chooseImportSupplier(page, 'סופר', S5)
  logAiCall('invoice/receipt scan (supplier סופר דיל, receipt 40517, image through the camera button)')
  await page.locator('[data-testid="import-photo-camera-input"]').setInputFiles(RECEIPT)
  await waitPreview(page, 2)
  await shot(page, '11-receipt-preview')
  const text = (i: number) => page.locator('[data-testid="import-row"]').nth(i)
  const cell = async (i: number, id: string): Promise<string> => {
    const l = text(i).locator(`[data-testid="${id}"]`)
    return (await l.count()) > 0 ? (await l.first().innerText()).replace(/\s+/g, ' ').trim() : ''
  }
  readings['PC-D02-09'] = await cell(0, 'import-vat-net')
  readings['PC-D02-10'] = `${await cell(0, 'import-change')} ${await cell(0, 'import-flag-rise')}`.trim()
  readings['PC-D02-11'] = `${await text(1).locator('[data-testid="import-price"]').inputValue()} ${await cell(1, 'import-flag-review')}`.trim()
  readings['PC-D02-12'] = await cell(1, 'import-vat-net')
  readings['PC-D02-13'] = `${await cell(1, 'import-change')} ${await cell(1, 'import-flag-rise')}`.trim()
  log(`   saved: ${await saveAll(page)}`)

  log('7. reopen tomatoes and rice, then the three day-1 recipes')
  const tomatoId = await findProductId(token, 'עגבניות')
  const riceId = await findProductId(token, 'אורז בסמטי')
  readings['PC-D02-14'] = (await readProduct(page, tomatoId as string, '12-product-tomatoes')).net
  readings['PC-D02-15'] = (await readProduct(page, riceId as string, '13-product-rice')).net
  const sauce = await readRecipe(page, token, 'רוטב עגבניות', '14-recipe-sauce')
  ;[readings['PC-D02-16'], readings['PC-D02-17'], readings['PC-D02-18']] = sauce.rows
  readings['PC-D02-19'] = sauce.header
  const salad = await readRecipe(page, token, 'סלט עגבניות ובצל', '15-recipe-salad')
  ;[readings['PC-D02-20'], readings['PC-D02-21'], readings['PC-D02-22']] = salad.rows
  readings['PC-D02-23'] = salad.header
  const dish = await readRecipe(page, token, 'חזה עוף ברוטב עגבניות ואורז', '16-recipe-chicken')
  ;[readings['PC-D02-24'], readings['PC-D02-25'], readings['PC-D02-26'], readings['PC-D02-27']] = dish.rows
  readings['PC-D02-28'] = dish.header

  log('8. settings: usage and the scans line')
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await page.waitForTimeout(1000)
  const settings = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D02-29'] = settings.match(/סריקות חשבוניות החודש: \d+ \(ללא הגבלה\)/)?.[0] ?? null
  readings['PC-D02-30'] = settings.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
  await shot(page, '17-settings-usage')

  const results = compare(loadTruth('D02'), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results }, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  copyFileSync(RECEIPT, join(EVIDENCE, 'receipt-40517.png'))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d02: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(bad, 'every day-2 number matches the truth file').toEqual([])
})
