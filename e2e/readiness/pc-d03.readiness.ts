// Readiness run (plan 912) — private chef, diary day 3 (03/12): more recipes, a recipe from pasted text, cooking quantities, equipment.
// Continues on the SCRIPT business of pc-d01/pc-d02 (owner rdpc_noam_43795302 in logins.local.md): no sign-up.
// Replays day 3 through the real screens and compares every number of the day-3 truth table (PC-D03-01 … PC-D03-24).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d03
//
// Env: READINESS_OWNER (default rdpc_noam_43795302), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE (screenshot folder),
//      READINESS_AI_LOG (ai-calls.log; every real AI call is logged BEFORE it is made).
// RUN IT ONCE (the day cannot be replayed twice on one business: the recipes and the equipment would exist already, and the
// AI counter would double). Only with no other build / test / playwright process running.
//
// Drift from the diary that this script follows on purpose (each one is a finding in the readiness findings folder):
//   - a ק"ג / ליטר product offers no grams or millilitres on a recipe row (F-003): quantities are typed in kg / liter;
//   - the unit picker has no spoon or pinch (F-015): `כף` is created for the oil through the "add unit" dialog (0.015 liter), and the
//     tahini spoon row and the salt pinch row come through "הדבק מצרכים" (the same product cannot be added twice by search);
//     the paste turns "3 כפות" into "3 יחידה" and costs the pinch as one gram: that is the R-01 bug (F-014), so PC-D03-12 and
//     PC-D03-14 are expected to fail;
//   - the cook view shows no x factor when a dish is scaled by portions (F-017): PC-D03-15 / 18 are expected to fail; amounts
//     come in kg / liter and as fractions (R-22): PC-D03-16 / 22 are expected to fail (unit drift);
//   - the usage card counts every hidden matching call (F-009): PC-D03-24 is expected to fail.
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { login } from './lib/api'
import { compare, loadTruth } from './lib/truth'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { buildRecipe, clickOption, log, money, readRecipe, recipeId, setEvidenceDir, setNumber, shot, typeInto } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdpc_noam_43795302'
const PASSWORD = readinessPassword('rdpc_noam')
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-pc-d03')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')

function logAiCall(what: string): void {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} | PC-D03-script | ${what}\n`)
}

const traffic: Array<{ method: string; path: string; status?: number; body?: string }> = []

/** Save a recipe or dish and accept every confirmation the app asks for ("net quantity", "portions changed"). */
async function saveAndConfirm(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^שמור (מתכון|מנה)$/ }).click()
  for (let i = 0; i < 4; i++) {
    if (/\/recipe-book/.test(page.url())) break
    const confirm = page.getByRole('button', { name: 'אשר', exact: true })
    await confirm.waitFor({ state: 'visible', timeout: 5000 }).then(() => confirm.click()).catch(() => undefined)
    await page.waitForTimeout(800)
  }
  await page.waitForURL(/\/recipe-book/, { timeout: 15_000 })
}

/** Make the lowest empty ingredient row search for `name`, link it, and leave the row's unit box ready. */
async function addEmptyRow(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'הוסף שורה' }).click()
  await page.waitForTimeout(500)
}

/** Day-3 cook view: type a quantity of portions, read the chips and the scaled rows as the screen shows them. */
async function cookRead(page: Page, token: string, name: string, portions: string, shotName: string, names: string[]): Promise<{ chip: string | null; rows: string; text: string }> {
  const id = await recipeId(token, name)
  expect(id, `${name} exists`).not.toBeNull()
  await page.goto(`/cook/${id}`)
  await page.locator('.cv-scale-bar').waitFor()
  await page.waitForTimeout(1500)
  const box = page.locator('.cv-scale-bar input[type=number]').first()
  await box.click()
  await box.fill(portions)
  await box.press('Tab')
  await page.waitForTimeout(900)
  const chip = (await page.locator('.cv-chip.cv-num').allInnerTexts()).map((t) => t.trim()).find((t) => t.startsWith('₪')) ?? null
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const section = text.split('אינדקס מרכיבים')[1]?.split('רשימת הכנות')[0] ?? ''
  const amount = '([\\d.,]+(?: [½¼¾⅓⅔])?|[½¼¾⅓⅔])'
  const rows = names
    .map((n) => {
      const m = section.match(new RegExp(`${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ${amount} (ק"ג|גרם|מ"ל|ליטר|יחידה)`))
      return m ? `${n} ${m[1]} ${m[2]}` : `${n} ?`
    })
    .join(' · ')
  await shot(page, shotName)
  return { chip, rows, text: `${section.trim()} | badge: ${/×\d+\.\d\d/.test(text) ? 'x-factor shown' : 'no x-factor on screen'}` }
}

async function addEquipment(page: Page, name: string, owned: string, per: string, min: string, max: string): Promise<void> {
  await page.goto('/inventory/equipment/add')
  await page.locator('input[type=text]').first().waitFor()
  await page.locator('input[type=text]').first().fill(name)
  await setNumber(page.locator('input[type=number]').nth(0), owned)
  await page.locator('input[type=checkbox]').first().evaluate((el) => (el as HTMLInputElement).click())
  await page.waitForTimeout(500)
  await setNumber(page.locator('input[type=number]').nth(1), per)
  await setNumber(page.locator('input[type=number]').nth(2), min)
  await setNumber(page.locator('input[type=number]').nth(3), max)
  await page.getByRole('button', { name: 'שמור', exact: true }).click()
  await page.waitForURL(/\/inventory\/equipment\?/, { timeout: 15_000 })
}

test('PC day 3: more recipes, a recipe from pasted text, cooking quantities, equipment (script business of day 1)', async ({ page }) => {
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

  log('1. build פילה סלמון עם תפוחי אדמה by hand')
  // a first run stopped after this step (script bug in the AI dialog selector, fixed): the recipe already exists, do not build it twice
  if (!(await recipeId(token, 'פילה סלמון עם תפוחי אדמה'))) {
    await buildRecipe(page, 'פילה סלמון עם תפוחי אדמה', true, '4', 'מנה', [
      { name: 'פילה סלמון', kind: 'מוצר', qty: '0.6', unit: 'ק"ג' },
      { name: 'תפוחי אדמה', kind: 'מוצר', qty: '0.8', unit: 'ק"ג' },
      { name: 'שמן זית', kind: 'מוצר', qty: '0.04', unit: 'ליטר' },
    ])
    await shot(page, '01-salmon-built')
    await saveAndConfirm(page)
  }
  const salmon = await readRecipe(page, token, 'פילה סלמון עם תפוחי אדמה', '02-salmon-reopened')
  ;[readings['PC-D03-01'], readings['PC-D03-02'], readings['PC-D03-03']] = salmon.rows
  readings['PC-D03-04'] = salmon.header

  log('2. [AI] recipe from pasted text')
  // a run that stopped later (equipment checkbox, script bug fixed) leaves this recipe behind: never import it twice
  const pannaExists = Boolean(await recipeId(token, 'פנה קוטה שוקולד'))
  if (!pannaExists) {
  await page.goto('/recipe-book')
  await page.getByRole('button', { name: 'פעולות מהירות' }).click()
  await page.getByText('הוסף מתכון עם AI').first().click()
  await page.locator('button', { hasText: 'הדבקת מתכון שלי' }).first().click()
  await page.locator('textarea').first().fill(
    'פנה קוטה שוקולד ל-4 מנות: 400 מ"ל שמנת מתוקה, 80 גרם סוכר, 80 גרם שוקולד מריר, 3 ביצים. מחממים את השמנת עם הסוכר, מוסיפים שוקולד, מערבבים ביצים, מצננים במקרר 4 שעות.',
  )
  logAiCall('recipe import from pasted text (פנה קוטה שוקולד), "הדבקת מתכון שלי"')
  await page.getByRole('button', { name: 'זהה מתכון' }).click()
  await page.getByRole('button', { name: 'פתח בבונה המתכון' }).waitFor({ timeout: 90_000 })
  await shot(page, '03-ai-recipe-draft')
  await page.getByRole('button', { name: 'פתח בבונה המתכון' }).click()
  await page.waitForURL(/\/recipe-builder/)
  await page.locator('input[placeholder="שם המתכון..."]').waitFor()
  await page.waitForTimeout(1200)
  // the draft is a preparation: one click makes it a dish, the yield falls back to 1 (F-002), the steps become prep rows (F-016)
  await page.locator('button.c-chip--toggle').first().click()
  await page.getByRole('button', { name: 'אשר', exact: true }).click({ timeout: 3000 }).catch(() => undefined)
  await page.waitForTimeout(500)
  await setNumber(page.locator('input[type=number]').first(), '4')
  await shot(page, '04-panna-dish-before-save')
  await saveAndConfirm(page)
  }
  const panna = await readRecipe(page, token, 'פנה קוטה שוקולד', '05-panna-reopened')
  ;[readings['PC-D03-05'], readings['PC-D03-06'], readings['PC-D03-07'], readings['PC-D03-08']] = panna.rows
  readings['PC-D03-09'] = panna.header

  log('3. the standalone recipe ממרח טחינה לדוגמה (jar and oil spoons by hand, tahini spoons and salt pinch by paste)')
  if (!(await recipeId(token, 'ממרח טחינה לדוגמה'))) {
  await buildRecipe(page, 'ממרח טחינה לדוגמה', true, '10', 'מנה', [{ name: 'טחינה גולמית', kind: 'מוצר', qty: '1', unit: 'צנצנת' }])
  await addEmptyRow(page)
  const search = page.locator('input[placeholder="חפש מוצר או מתכון"]').last()
  await typeInto(search, 'שמן זית')
  await clickOption(page, /^\s*שמן זית\s+מוצר\s*$/)
  await page.waitForTimeout(500)
  const oilUnit = page.locator('input[placeholder="יחידה"]').nth(1)
  await oilUnit.click()
  await oilUnit.pressSequentially('כף', { delay: 25 })
  await clickOption(page, /^\s*הוסף/)
  // the unit picker has no spoon (F-015): the dialog asks how many liters one spoon holds
  const sizeBox = page.locator('[role=dialog] input[type=number]').first()
  await sizeBox.fill('0.015')
  await page.getByRole('button', { name: 'אשר ושמור יחידה' }).click()
  await page.waitForTimeout(1500)
  await setNumber(oilUnit.locator('xpath=following::input[1]'), '2')
  await page.getByRole('button', { name: 'הדבק מצרכים' }).click()
  await page.locator('textarea.paste-box').fill('3 כפות טחינה גולמית\n1 קורט מלח')
  logAiCall('(made by the app) hidden POST /ai/match-product-names from "הדבק מצרכים" for the line the local match did not link')
  await page.locator('[role=dialog]').getByRole('button', { name: 'הוסף', exact: true }).click()
  await page.waitForTimeout(4000)
  await shot(page, '06-spread-built')
  await saveAndConfirm(page)
  }
  const spread = await readRecipe(page, token, 'ממרח טחינה לדוגמה', '07-spread-reopened')
  const rowText = (i: number) => spread.rows[i] ?? null
  readings['PC-D03-10'] = rowText(0)
  readings['PC-D03-11'] = rowText(1)
  readings['PC-D03-12'] = rowText(2)
  readings['PC-D03-13'] = rowText(3)
  const partialBadge = /חלקי/.test(await page.locator('body').innerText())
  readings['PC-D03-14'] = `${spread.header}${partialBadge ? ' (חלקי badge)' : ' (no חלקי badge)'}`

  log('4. cook view')
  const salad = await cookRead(page, token, 'סלט עגבניות ובצל', '12', '08-cook-salad-12', ['עגבניות', 'בצל', 'שמן זית'])
  readings['PC-D03-15'] = /×\d+\.\d\d/.test(salad.text) ? 'x-factor shown' : null
  readings['PC-D03-16'] = salad.rows
  readings['PC-D03-17'] = salad.chip
  const pc = await cookRead(page, token, 'פנה קוטה שוקולד', '17', '09-cook-panna-17', ['שמנת מתוקה', 'סוכר', 'שוקולד מריר', 'ביצים'])
  readings['PC-D03-18'] = /×\d+\.\d\d/.test(pc.text) ? 'x-factor shown' : null
  readings['PC-D03-19'] = pc.rows.match(/ביצים ([^·]+?) יחידה/)?.[1] ?? null
  readings['PC-D03-20'] = pc.rows.replace(/ · ביצים.*$/, '')
  readings['PC-D03-21'] = pc.chip
  const chicken = await cookRead(page, token, 'חזה עוף ברוטב עגבניות ואורז', '17', '10-cook-chicken-17', ['חזה עוף', 'רוטב עגבניות', 'אורז בסמטי', 'שמן זית'])
  readings['PC-D03-22'] = `${/×\d+\.\d\d/.test(chicken.text) ? 'x-factor shown' : '(no factor badge)'} · ${chicken.rows}`
  readings['PC-D03-23'] = chicken.chip

  log('5. equipment with scaling rules')
  await addEquipment(page, 'כיסא מתקפל', '8', '1', '4', '40')
  await addEquipment(page, 'גזייה ניידת', '1', '15', '1', '3')
  await addEquipment(page, 'קופסת קירור', '2', '10', '2', '5')
  await shot(page, '11-equipment-list')

  log('6. settings: usage')
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  await page.waitForTimeout(1000)
  const settings = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['PC-D03-24'] = settings.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
  await shot(page, '12-settings-usage')
  void money

  const results = compare(loadTruth('D03'), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results }, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d03: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(bad, 'every day-3 number matches the truth file').toEqual([])
})
