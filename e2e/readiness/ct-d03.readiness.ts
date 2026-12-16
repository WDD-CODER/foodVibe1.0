// Readiness run (plan 912) — catering, diary day 3 (Tue 05/01/2027): more recipes, a recipe from text, scaling far up, equipment.
// Continues on the SCRIPT business that ct-d01 made (suffix 912301, owner rdct_yael_912301, days 1-2 complete): no sign-up.
// Replays day 3 through the real screens (hand-built beef roast and rolls, one [AI] recipe import, the standalone tahini
// sauce, the cook view at x82.5 and more, three equipment items) and compares every number of the day-3 truth table
// (CT-D03-01 ... CT-D03-34) with the truth file worked out by hand.
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts ct-d03
//
// Env: READINESS_OWNER (default rdct_yael_912301), READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE (screenshot folder),
//      READINESS_AI_LOG (ai-calls.log; every real AI call is logged BEFORE it is made),
//      READINESS_SKIP_AI=1 (re-run without any real AI call: the import step is skipped, the rest is replayed),
//      READINESS_ASSIST=1 (the hand-played owner rdct_yael: the AI import was done by hand in the browser, so step 2 is skipped),
//      READINESS_STEPS=1,3,4 (run only these steps; default: all; the readings of earlier runs are kept in partial-readings.json).
// Passwords only through lib/secrets.ts. Every step that creates something first checks whether it exists (skip-if-exists);
// the guard of the [AI] step sits BEFORE the AI call, so a failed try never repeats a real AI call.
// RUN IT ONCE per business, only with no other build / test / playwright process running.
//
// Drift from the diary that this script follows on purpose (each one is a finding in the readiness findings folder):
//   - a ק"ג / ליטר product offers no grams or millilitres on a recipe row (F-003): quantities typed in kg / liter;
//   - the unit picker has no spoon or pinch (F-015): "כף" is created for the oil through the "add unit" dialog, the tahini
//     spoon row and the salt pinch row come through "הדבק מצרכים" (the same product cannot be added twice by search): the
//     paste route is where the R-01 bug shows (F-014), so CT-D03-15, -16 and -17 are expected to fail;
//   - the cook view shows no x factor when a dish is scaled by portions (F-017): the factor rows are expected to fail;
//     amounts come in kg / liter and as fractions (R-22): unit drift.
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, parseTruth } from './lib/truth'
import { buildRecipe, clickOption, log, readRecipe, recipeId, setEvidenceDir, setNumber, shot, typeInto } from './lib/ui'

const TRUTH = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'catering.md')
const ASSIST = process.env.READINESS_ASSIST === '1'
const SKIP_AI = process.env.READINESS_SKIP_AI === '1'
const OWNER = process.env.READINESS_OWNER || (ASSIST ? 'rdct_yael' : 'rdct_yael_912301')
const EVIDENCE = process.env.READINESS_EVIDENCE || join(READINESS_DIR, 'evidence', 'CT-D03', 'script-run-evidence')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const STEPS = (process.env.READINESS_STEPS || '1,2,3,4,5,6,7').split(',').map((s) => s.trim())
const on = (n: number): boolean => STEPS.includes(String(n))

function aiCallsToday(): number {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  return readFileSync(AI_LOG, 'utf8').split(/\r?\n/).filter((l) => l.startsWith(day)).length
}

function logAiCall(what: string): void {
  if (aiCallsToday() >= 650) throw new Error('AI limit: 650 calls logged today, the AI step is skipped')
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} | CT-D03-script | ${what}\n`)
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

async function addEmptyRow(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'הוסף שורה' }).click()
  await page.waitForTimeout(500)
}

/** Day-3 cook view: type a quantity, read the factor badge, the scaled rows and the cost chip as the screen shows them. */
async function cookRead(
  page: Page, token: string, name: string, quantity: string, unitChip: string | null, shotName: string, names: string[],
): Promise<{ chip: string | null; rows: string; badge: string | null; section: string }> {
  const id = await recipeId(token, name)
  expect(id, `${name} exists`).not.toBeNull()
  await page.goto(`/cook/${id}`)
  await page.locator('.cv-scale-bar').waitFor()
  await page.waitForTimeout(1500)
  if (unitChip === 'CLICK') {
    const chip = page.locator('.cv-scale-bar').getByText(unitChip, { exact: true }).first()
    if (await chip.count()) await chip.click().catch(() => undefined)
    await page.waitForTimeout(400)
  }
  const box = page.locator('.cv-scale-bar input[type=number]').first()
  await box.click()
  await box.fill(quantity)
  await box.press('Tab')
  await page.waitForTimeout(900)
  const chip = (await page.locator('.cv-chip.cv-num').allInnerTexts()).map((t) => t.trim()).find((t) => t.startsWith('₪')) ?? null
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const section = text.split('אינדקס מרכיבים')[1]?.split('רשימת הכנות')[0] ?? ''
  const amount = '([\\d.,]+(?: [½¼¾⅓⅔⅛])?|[½¼¾⅓⅔⅛])'
  const rows = names
    .map((n) => {
      const m = section.match(new RegExp(`${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ${amount} (ק"ג|גרם|מ"ל|ליטר|יחידה)`))
      return m ? `${n} ${m[1]} ${m[2]}` : `${n} ?`
    })
    .join(' · ')
  const badge = text.match(/[×x]\s?\d+\.\d\d/)?.[0] ?? null
  await shot(page, shotName)
  return { chip, rows, badge, section: section.trim() }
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

async function equipmentExists(token: string, name: string): Promise<boolean> {
  const res = await call('GET', '/data/equipment', { token })
  return (res.data as Array<{ nameHebrew: string }>).some((e) => e.nameHebrew === name)
}

test('CT day 3: more recipes, a recipe from text, scaling far up, equipment (script business of day 1)', async ({ page }) => {
  test.setTimeout(2_400_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const partialFile = join(EVIDENCE, 'partial-readings.json')
  let readings: Record<string, string | null> = {}
  const notes: string[] = []
  try {
    readings = JSON.parse(readFileSync(partialFile, 'utf8')) as Record<string, string | null>
  } catch {
    // first try
  }
  const keep = (): void => writeFileSync(partialFile, JSON.stringify(readings, null, 2))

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

  log(`0. sign in as ${OWNER} through the real sign-in screen (assist=${ASSIST}, skipAi=${SKIP_AI}, steps=${STEPS.join(',')})`)
  const password = readinessPassword('rdct_yael')
  const session = await login(OWNER, password)
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(OWNER)
  await page.locator('#auth-password').fill(password)
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })

  if (on(1)) {
    log('1. build צלי כתף בקר by hand (skipped when it exists)')
    if (!(await recipeId(token, 'צלי כתף בקר'))) {
      await buildRecipe(page, 'צלי כתף בקר', true, '4', 'מנה', [
        { name: 'כתף בקר', kind: 'מוצר', qty: '1.2', unit: 'ק"ג' },
        { name: 'בצל', kind: 'מוצר', qty: '0.4', unit: 'ק"ג' },
        { name: 'גזר', kind: 'מוצר', qty: '0.4', unit: 'ק"ג' },
        { name: 'שמן זית', kind: 'מוצר', qty: '0.04', unit: 'ליטר' },
        { name: 'מלח', kind: 'מוצר', qty: '0.02', unit: 'ק"ג' },
      ])
      await shot(page, '01-beef-built')
      await saveAndConfirm(page)
    }
    const beef = await readRecipe(page, token, 'צלי כתף בקר', '02-beef-reopened')
    ;[readings['CT-D03-01'], readings['CT-D03-02'], readings['CT-D03-03'], readings['CT-D03-04'], readings['CT-D03-05']] = beef.rows
    readings['CT-D03-06'] = beef.header
    keep()
  }

  if (on(2) && !ASSIST) {
    log('2. [AI] recipe from pasted text — מוס שוקולד (guard first: never imported twice)')
    if (!(await recipeId(token, 'מוס שוקולד')) && !SKIP_AI) {
      await page.goto('/recipe-book')
      await page.getByRole('button', { name: 'פעולות מהירות' }).click()
      await page.getByText('הוסף מתכון עם AI').first().click()
      await page.locator('button', { hasText: 'הדבקת מתכון שלי' }).first().click()
      await page.locator('textarea').first().fill(
        'מוס שוקולד ל-4 מנות: 500 מ"ל שמנת מתוקה, 60 גרם סוכר, 200 גרם שוקולד מריר, 4 ביצים. ממיסים את השוקולד בשמנת חמה, מצננים, מקציפים עם הסוכר ומקפלים, מצננים במקרר 4 שעות.',
      )
      logAiCall('recipe import from pasted text (מוס שוקולד), "הדבקת מתכון שלי"')
      await page.getByRole('button', { name: 'זהה מתכון' }).click()
      await page.getByRole('button', { name: 'פתח בבונה המתכון' }).waitFor({ timeout: 90_000 })
      await shot(page, '03-ai-recipe-draft')
      await page.getByRole('button', { name: 'פתח בבונה המתכון' }).click()
      await page.waitForURL(/\/recipe-builder/)
      await page.locator('input[placeholder="שם המתכון..."]').waitFor()
      await page.waitForTimeout(1200)
      await page.locator('button.c-chip--toggle').first().click()
      await page.getByRole('button', { name: 'אשר', exact: true }).click({ timeout: 3000 }).catch(() => undefined)
      await page.waitForTimeout(500)
      await setNumber(page.locator('input[type=number]').first(), '4')
      await shot(page, '04-mousse-dish-before-save')
      await saveAndConfirm(page)
    }
  }
  if (on(2)) {
    const mousse = await readRecipe(page, token, 'מוס שוקולד', '05-mousse-reopened')
    ;[readings['CT-D03-07'], readings['CT-D03-08'], readings['CT-D03-09'], readings['CT-D03-10']] = mousse.rows
    readings['CT-D03-11'] = mousse.header
    keep()
  }

  if (on(3)) {
    log('3. build לחמניות הבית by hand (yield 10)')
    if (!(await recipeId(token, 'לחמניות הבית'))) {
      await buildRecipe(page, 'לחמניות הבית', true, '10', 'מנה', [
        { name: 'קמח', kind: 'מוצר', qty: '0.5', unit: 'ק"ג' },
        { name: 'שמן זית', kind: 'מוצר', qty: '0.03', unit: 'ליטר' },
        { name: 'מלח', kind: 'מוצר', qty: '0.01', unit: 'ק"ג' },
        { name: 'סוכר', kind: 'מוצר', qty: '0.02', unit: 'ק"ג' },
        { name: 'ביצים', kind: 'מוצר', qty: '1', unit: 'יחידה' },
      ])
      await shot(page, '06-rolls-built')
      await saveAndConfirm(page)
    }
    const rolls = await readRecipe(page, token, 'לחמניות הבית', '07-rolls-reopened')
    readings['CT-D03-12'] = rolls.header
    notes.push(`rolls rows: ${rolls.rows.join(' ')}`)
    keep()
  }

  if (on(4)) {
    log('4. the standalone recipe רוטב טחינה לאירוע (jar by picker, oil spoons by the add-unit dialog, tahini spoons and salt pinch by paste)')
    if (!(await recipeId(token, 'רוטב טחינה לאירוע'))) {
      await buildRecipe(page, 'רוטב טחינה לאירוע', true, '40', 'מנה', [{ name: 'טחינה גולמית', kind: 'מוצר', qty: '1', unit: 'צנצנת' }])
      await addEmptyRow(page)
      const search = page.locator('input[placeholder="חפש מוצר או מתכון"]').last()
      await typeInto(search, 'שמן זית')
      await clickOption(page, /^\s*שמן זית\s+מוצר\s*$/)
      await page.waitForTimeout(500)
      const oilUnit = page.locator('input[placeholder="יחידה"]').nth(1)
      await oilUnit.click()
      // what the unit picker offers for oil (the drift of the day): the option names are written to the notes
      notes.push(`unit options on the oil row before typing: ${(await page.locator('[role=option]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).join(' | ')}`)
      await shot(page, '08-oil-unit-options')
      await oilUnit.pressSequentially('כף', { delay: 25 })
      await clickOption(page, /^\s*הוסף/)
      const sizeBox = page.locator('[role=dialog] input[type=number]').first()
      notes.push(`add-unit dialog for a spoon: ${(await page.locator('[role=dialog]').last().innerText()).replace(/\s+/g, ' ').trim()}`)
      await shot(page, '09-spoon-dialog')
      await sizeBox.fill('0.015')
      await page.getByRole('button', { name: 'אשר ושמור יחידה' }).click()
      await page.waitForTimeout(1500)
      await setNumber(oilUnit.locator('xpath=following::input[1]'), '3')
      logAiCall('(made by the app) hidden POST /ai/match-product-names from "הדבק מצרכים" for the tahini spoon line')
      await page.getByRole('button', { name: 'הדבק מצרכים' }).click()
      await page.locator('textarea.paste-box').fill('4 כפות טחינה גולמית\n2 קורט מלח')
      await page.locator('[role=dialog]').getByRole('button', { name: 'הוסף', exact: true }).click()
      await page.waitForTimeout(4000)
      await shot(page, '10-tahini-built')
      await saveAndConfirm(page)
    }
    const tahini = await readRecipe(page, token, 'רוטב טחינה לאירוע', '11-tahini-reopened')
    ;[readings['CT-D03-13'], readings['CT-D03-14'], readings['CT-D03-15'], readings['CT-D03-16']] = tahini.rows
    const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    const partialBadge = /חלקי/.test(body)
    readings['CT-D03-17'] = `${tahini.header}${partialBadge ? ' (חלקי badge)' : ' (no חלקי badge)'}`
    notes.push(`tahini recipe page rows: ${tahini.rows.join(' · ')}; header ${tahini.header}; badge חלקי ${partialBadge}`)
    keep()
  }

  if (on(5)) {
    log('5. cook view, scaled far up')
    const salad = await cookRead(page, token, 'סלט ירקות קצוץ', '330', 'מנה', '12-cook-salad-330', ['עגבניות', 'בצל', 'שמן זית', 'מלח'])
    readings['CT-D03-18'] = salad.badge
    readings['CT-D03-19'] = salad.rows
    readings['CT-D03-20'] = salad.chip
    const chicken = await cookRead(page, token, 'חזה עוף ברוטב עגבניות', '330', 'מנה', '13-cook-chicken-330', ['חזה עוף', 'רוטב עגבניות ובצל', 'שמן זית'])
    readings['CT-D03-21'] = chicken.badge
    readings['CT-D03-22'] = chicken.rows
    readings['CT-D03-23'] = chicken.chip
    const mousse = await cookRead(page, token, 'מוס שוקולד', '330', 'מנה', '14-cook-mousse-330', ['שמנת מתוקה', 'סוכר', 'שוקולד מריר', 'ביצים'])
    readings['CT-D03-24'] = mousse.badge
    readings['CT-D03-25'] = mousse.rows
    readings['CT-D03-26'] = mousse.chip
    const rolls25 = await cookRead(page, token, 'לחמניות הבית', '25', 'מנה', '15-cook-rolls-25', ['קמח', 'שמן זית', 'מלח', 'סוכר', 'ביצים'])
    readings['CT-D03-27'] = rolls25.badge
    readings['CT-D03-28'] = rolls25.rows
    readings['CT-D03-29'] = rolls25.chip
    const rolls13 = await cookRead(page, token, 'לחמניות הבית', '13', 'מנה', '16-cook-rolls-13', ['קמח', 'שמן זית', 'מלח', 'סוכר', 'ביצים'])
    readings['CT-D03-30'] = rolls13.badge
    readings['CT-D03-31'] = rolls13.rows
    readings['CT-D03-32'] = rolls13.chip
    const sauce = await cookRead(page, token, 'רוטב עגבניות ובצל', '20', 'ק"ג', '17-cook-sauce-20kg', ['עגבניות', 'בצל', 'שמן זית', 'מלח'])
    readings['CT-D03-33'] = `${sauce.badge ?? '(no factor)'} · ${sauce.rows} · chip ${sauce.chip}`
    notes.push(`cook salad section: ${salad.section.slice(0, 400)}`)
    notes.push(`cook sauce section: ${sauce.section.slice(0, 400)}`)
    keep()
  }

  if (on(6)) {
    log('6. equipment with scaling rules (skipped per item when it exists)')
    const items: Array<[string, string, string, string, string]> = [
      ['שפינג דיש', '6', '25', '4', '30'],
      ['שולחן בופה', '4', '50', '2', '12'],
      ['ארגז העמסה', '12', '15', '5', '60'],
    ]
    for (const [name, owned, per, min, max] of items) {
      if (!(await equipmentExists(token, name))) await addEquipment(page, name, owned, per, min, max)
    }
    await page.goto('/inventory/equipment')
    await page.waitForTimeout(1500)
    await shot(page, '18-equipment-list')
    const list = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    notes.push(`equipment list lines: ${['שפינג דיש', 'שולחן בופה', 'ארגז העמסה'].map((n) => list.match(new RegExp(`${n}.{0,60}`))?.[0] ?? `${n} ?`).join(' || ')}`)
  }

  if (on(7)) {
    log('7. settings: usage')
    await page.goto('/settings')
    await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
    await page.waitForTimeout(1000)
    const settings = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    readings['CT-D03-34'] = settings.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
    await shot(page, '19-settings-usage')
    keep()
  }

  const results = compare(parseTruth(readFileSync(TRUTH, 'utf8')).filter((r) => r.id.includes('-D03-')), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, assist: ASSIST, skipAi: SKIP_AI, steps: STEPS, readings, results, notes }, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  for (const n of notes) console.log(`NOTE ${n}`)
  console.log(`READINESS ct-d03: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  expect(bad, 'every day-3 number matches the truth file').toEqual([])
})
