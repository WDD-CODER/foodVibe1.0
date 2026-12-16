// Readiness run (plan 912) — restaurant, diary day 3: recipes and sub-recipes.
// Continues on the SCRIPT business that rs-d01 / rs-d02 made (owner rdrs_owner_906225 in logins.local.md): no sign-up.
// Replays day 3 through the real screens and compares every number of the day-3 truth table (RS-D03-01 … RS-D03-40).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d03
//
// Env: READINESS_OWNER (owner user name, default rdrs_owner_906225; the hand-played business is rdrs_owner),
//      READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE (screenshot folder), READINESS_AI_LOG (ai-calls.log; every real AI
//      call is logged BEFORE it is made), READINESS_STEPS (comma list, default all: 1 sauce, 2 pesto, 3 salad, 4 pasta,
//      5 [AI] schnitzel from text, 6 [AI] burger from pasted text, 7 focaccia, 8 cook view, 9 pages and totals).
// "Skip what already exists" guards: a recipe that exists is not built again and an AI step is not repeated, so a re-run
// neither duplicates nor spends AI. Run it only with no other build / test / playwright process running.
//
// Drift from the diary that this script follows on purpose (each one is a finding or a note in the readiness folder):
//   - a starter business holds 2,113 recipes and dishes (F-001): the count rows RS-D03-38 / 39 differ (drift);
//   - a ק"ג / ליטר product offers no grams or millilitres on a recipe row (F-003): quantities are typed in kg / liter;
//   - the unit picker has no spoon or pinch (F-015): the spoon units are made through the "add unit" dialog and the salt
//     pinch comes through "הדבק מצרכים"; the paste and the dialog size a spoon or a pinch by a built-in weight: the R-01 bug
//     (F-014), so RS-D03-26 / 27 / 28 / 37 are expected to fail;
//   - the AI-made schnitzel is read with the chicken named `חזה עוף טרי` (RS-D02 drift).
import { test, expect, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { login } from './lib/api'
import { compare, loadTruth } from './lib/truth'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { buildRecipe, clickOption, exactText, log, money, readRecipe, recipeId, setEvidenceDir, setNumber, shot, typeInto } from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const PASSWORD = readinessPassword('rdrs_owner')
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d03')
const AI_LOG = process.env.READINESS_AI_LOG || join(READINESS_DIR, 'ai-calls.log')
const STEPS = new Set((process.env.READINESS_STEPS || '1,2,3,4,5,6,7,8,9').split(',').map((s) => s.trim()))
const CHICKEN = 'חזה עוף טרי'

function logAiCall(what: string): void {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} | RS-D03-script | ${what}\n`)
}

const traffic: Array<{ method: string; path: string; status?: number; body?: string }> = []
const outages: string[] = []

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

async function setStation(page: Page, station: string): Promise<void> {
  const box = page.locator('input[placeholder="תחנה"]')
  await box.click()
  await box.pressSequentially(station, { delay: 25 })
  await clickOption(page, exactText(station))
  await page.waitForTimeout(300)
}

/** Amount (as the screen shows it, number + unit) of one ingredient in the cook view's ingredient index. */
function amountOf(rows: string, name: string): string | null {
  const m = rows.split(' · ').find((r) => r.startsWith(`${name} `))
  return m && !m.endsWith('?') ? m.slice(name.length + 1) : null
}

/** Cook view: type a quantity, read the chips, the factor badge and the scaled rows as the screen shows them. */
async function cookRead(page: Page, token: string, name: string, quantity: string, shotName: string, names: string[]): Promise<{ chip: string | null; badge: string | null; partial: boolean; rows: string; section: string }> {
  const id = await recipeId(token, name)
  expect(id, `${name} exists`).not.toBeNull()
  await page.goto(`/cook/${id}`)
  await page.locator('.cv-scale-bar').waitFor()
  await page.waitForTimeout(1500)
  const box = page.locator('.cv-scale-bar input[type=number]').first()
  await box.click()
  await box.fill(quantity)
  await box.press('Tab')
  await page.waitForTimeout(900)
  const chip = (await page.locator('.cv-chip.cv-num').allInnerTexts()).map((t) => t.trim()).find((t) => t.startsWith('₪')) ?? null
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const section = text.split('אינדקס מרכיבים')[1]?.split('רשימת הכנות')[0] ?? ''
  const amount = '([\\d.,]+(?: [½¼¾⅓⅔])?|[½¼¾⅓⅔])'
  const rows = names
    .map((n) => {
      const m = section.match(new RegExp(`${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ${amount} (ק"ג|גרם|מ"ל|ליטר|יחידה|מנה|כף|כפות|קורט)`))
      return m ? `${n} ${m[1]} ${m[2]}` : `${n} ?`
    })
    .join(' · ')
  await shot(page, shotName)
  const badge = text.match(/×\s?\d+(?:\.\d+)?/)?.[0] ?? null
  return { chip, badge, partial: /חלקי/.test(text), rows, section: section.trim() }
}

/** Cost cell of one recipe row in /recipe-book (search by name, read the last ₪ of the row). */
async function bookCost(page: Page, name: string): Promise<string | null> {
  await page.goto('/recipe-book')
  const search = page.getByRole('textbox', { name: 'חיפוש' })
  await search.waitFor()
  await search.fill(name)
  await page.waitForTimeout(1800)
  const rows = await page.locator('body').innerText()
  const line = rows.split('\n').find((l) => l.includes(name) && /₪/.test(l))
  if (line) return line.match(/₪[\d,]+\.\d\d/g)?.pop() ?? null
  const flat = rows.replace(/\s+/g, ' ')
  const at = flat.indexOf(name)
  return at < 0 ? null : (flat.slice(at, at + 120).match(/₪[\d,]+\.\d\d/g)?.[0] ?? null)
}

test('restaurant day 3: recipes and sub-recipes (script business of day 1)', async ({ page }) => {
  test.setTimeout(2_400_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}
  const notes: string[] = []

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

  log(`0. sign in as ${OWNER}`)
  const session = await login(OWNER, PASSWORD)
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(OWNER)
  await page.locator('#auth-password').fill(PASSWORD)
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })

  if (STEPS.has('1')) {
    log('1. רוטב עגבניות הבית (preparation, 1 ק"ג, station חם)')
    if (!(await recipeId(token, 'רוטב עגבניות הבית'))) {
      await buildRecipe(page, 'רוטב עגבניות הבית', false, '1', 'ק"ג', [
        { name: 'עגבניות', kind: 'מוצר', qty: '0.8', unit: 'ק"ג' },
        { name: 'בצל יבש', kind: 'מוצר', qty: '0.18', unit: 'ק"ג' },
        { name: 'שמן זית', kind: 'מוצר', qty: '0.04', unit: 'ליטר' },
      ])
      await setStation(page, 'חם')
      await shot(page, '01-sauce-built')
      await saveAndConfirm(page)
    }
  }

  if (STEPS.has('2')) {
    log('2. פסטו בזיליקום (preparation, 0.25 ק"ג, station קר)')
    if (!(await recipeId(token, 'פסטו בזיליקום'))) {
      await buildRecipe(page, 'פסטו בזיליקום', false, '0.25', 'ק"ג', [
        { name: 'בזיליקום טרי', kind: 'מוצר', qty: '0.1', unit: 'ק"ג' },
        { name: 'שמן זית', kind: 'מוצר', qty: '0.1', unit: 'ליטר' },
        { name: 'גבינת פרמזן', kind: 'מוצר', qty: '0.05', unit: 'ק"ג' },
      ])
      await setStation(page, 'קר')
      await shot(page, '02-pesto-built')
      await saveAndConfirm(page)
    }
  }

  if (STEPS.has('3')) {
    log('3. סלט יווני (dish by hand)')
    if (!(await recipeId(token, 'סלט יווני'))) {
      await buildRecipe(page, 'סלט יווני', true, '1', 'מנה', [
        { name: 'מלפפונים', kind: 'מוצר', qty: '0.12', unit: 'ק"ג' },
        { name: 'עגבניות', kind: 'מוצר', qty: '0.16', unit: 'ק"ג' },
        { name: 'בצל יבש', kind: 'מוצר', qty: '0.045', unit: 'ק"ג' },
        { name: 'גבינת פטה', kind: 'מוצר', qty: '0.04', unit: 'ק"ג' },
        { name: 'שמן זית', kind: 'מוצר', qty: '0.02', unit: 'ליטר' },
      ])
      await shot(page, '03-salad-built')
      await saveAndConfirm(page)
    }
  }

  if (STEPS.has('4')) {
    log('4. פסטה ברוטב עגבניות (dish with the sauce as a sub-recipe)')
    if (!(await recipeId(token, 'פסטה ברוטב עגבניות'))) {
      await buildRecipe(page, 'פסטה ברוטב עגבניות', true, '1', 'מנה', [
        { name: 'ספגטי יבש', kind: 'מוצר', qty: '0.12', unit: 'ק"ג' },
        { name: 'רוטב עגבניות הבית', kind: 'מתכון', qty: '0.2', unit: 'ק"ג' },
        { name: 'גבינת פרמזן', kind: 'מוצר', qty: '0.01', unit: 'ק"ג' },
        { name: 'שמן זית', kind: 'מוצר', qty: '0.01', unit: 'ליטר' },
      ])
      await shot(page, '04-pasta-built')
      await saveAndConfirm(page)
    }
  }

  // ---- reads of the recipes that exist (steps 1-4 and the AI ones when they were played)
  const read = async (name: string, shotName: string) => (await recipeId(token, name)) ? await readRecipe(page, token, name, shotName) : null

  if (STEPS.has('9')) {
    log('9a. read the recipes')
    const sauce = await read('רוטב עגבניות הבית', '10-sauce')
    if (sauce) {
      ;[readings['RS-D03-01'], readings['RS-D03-02'], readings['RS-D03-03']] = sauce.rows
      readings['RS-D03-04'] = sauce.header
      readings['RS-D03-13'] = `${sauce.weight} | ${sauce.volume}`
      readings['RS-D03-05'] = await bookCost(page, 'רוטב עגבניות הבית')
    }
    const pesto = await read('פסטו בזיליקום', '11-pesto')
    if (pesto) {
      ;[readings['RS-D03-06'], readings['RS-D03-07'], readings['RS-D03-08']] = pesto.rows
      readings['RS-D03-09'] = pesto.header
      readings['RS-D03-10'] = pesto.weight
      readings['RS-D03-11'] = pesto.volume
      const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
      const diff = body.match(/[^.]{0,60}(התפוקה|תפוקה מוצעת|שונה מסך)[^.]{0,80}/)?.[0] ?? null
      readings['RS-D03-12'] = diff ?? 'not shown'
    }
    const salad = await read('סלט יווני', '12-salad')
    if (salad) {
      readings['RS-D03-14'] = salad.rows[0]
      readings['RS-D03-15'] = salad.rows[1]
      readings['RS-D03-16'] = salad.header
    }
    const pasta = await read('פסטה ברוטב עגבניות', '13-pasta')
    if (pasta) {
      readings['RS-D03-17'] = pasta.rows[1]
      readings['RS-D03-18'] = pasta.header
    }
  }

  if (STEPS.has('5')) {
    log('5. [AI] schnitzel from text')
    // the AI steps are written after they were first played by hand (see RS-D03.md); guard: never import twice
    if (!(await recipeId(token, 'שניצל עוף ותפוחי אדמה'))) {
      await schnitzelFromAi(page, notes)
      await saveAndConfirm(page)
    }
  }

  if (STEPS.has('6')) {
    log('6. [AI] burger from pasted text')
    if (!(await recipeId(token, 'המבורגר הבית'))) {
      await burgerFromPaste(page, notes)
      await saveAndConfirm(page)
    }
  }

  if (STEPS.has('7')) {
    log('7. פוקאצ\'ה פסטו (spoons and a pinch)')
    if (!(await recipeId(token, "פוקאצ'ה פסטו"))) {
      await focaccia(page, notes)
      await saveAndConfirm(page)
    }
  }

  if (STEPS.has('9')) {
    log('9b. read the AI recipes and the focaccia')
    const schnitzel = await read('שניצל עוף ותפוחי אדמה', '14-schnitzel')
    if (schnitzel) {
      readings['RS-D03-19'] = schnitzel.rows[0]
      readings['RS-D03-20'] = schnitzel.rows[3]
      readings['RS-D03-21'] = schnitzel.header
    }
    const burger = await read('המבורגר הבית', '15-burger')
    if (burger) {
      readings['RS-D03-22'] = burger.rows[0]
      readings['RS-D03-23'] = burger.rows[4]
      readings['RS-D03-24'] = burger.header
    }
    const foc = await read("פוקאצ'ה פסטו", '16-focaccia')
    if (foc) {
      const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
      const partialBadge = /חלקי/.test(body)
      notes.push(`focaccia rows: ${foc.rows.join(' | ')} header ${foc.header} partial badge ${partialBadge}`)
      readings['RS-D03-25'] = foc.rows[2] ?? null
      readings['RS-D03-26'] = `${foc.rows[1] ?? '?'}${partialBadge ? ' (marked)' : ' (not marked)'}`
      readings['RS-D03-27'] = `${foc.rows[3] ?? '?'}${partialBadge ? ' (marked)' : ' (not marked)'}`
      readings['RS-D03-28'] = `${foc.header} ${partialBadge ? 'חלקי' : '(no חלקי badge)'}`
    }
  }

  if (STEPS.has('8')) {
    log('8. cook view')
    if (await recipeId(token, 'רוטב עגבניות הבית')) {
      const sauce = await cookRead(page, token, 'רוטב עגבניות הבית', '1.2', '20-cook-sauce-1.2', ['עגבניות', 'בצל יבש', 'שמן זית'])
      readings['RS-D03-29'] = amountOf(sauce.rows, 'עגבניות')
      readings['RS-D03-30'] = amountOf(sauce.rows, 'בצל יבש')
      readings['RS-D03-31'] = amountOf(sauce.rows, 'שמן זית')
      readings['RS-D03-32'] = sauce.badge
      readings['RS-D03-33'] = sauce.chip
      notes.push(`cook sauce 1.2: ${sauce.rows} chip ${sauce.chip} badge ${sauce.badge}`)
    }
    if (await recipeId(token, "פוקאצ'ה פסטו")) {
      const foc = await cookRead(page, token, "פוקאצ'ה פסטו", '2.5', '21-cook-focaccia-2.5', ["פוקאצ'ה", 'פסטו בזיליקום', 'שמן זית', 'מלח'])
      readings['RS-D03-34'] = amountOf(foc.rows, "פוקאצ'ה")
      readings['RS-D03-35'] = amountOf(foc.rows, 'פסטו בזיליקום')
      readings['RS-D03-36'] = amountOf(foc.rows, 'שמן זית')
      readings['RS-D03-37'] = `${foc.chip ?? '?'}${foc.partial ? ' partial' : ' not marked partial'}`
      notes.push(`cook focaccia 2.5: ${foc.rows} chip ${foc.chip} partial ${foc.partial}`)
    }
  }

  if (STEPS.has('9')) {
    log('9c. recipe book and dashboard totals, usage')
    await page.goto('/recipe-book')
    // the search box remembers the last search (bookCost): clear it before the count is read
    const clear = page.getByRole('textbox', { name: 'חיפוש' })
    await clear.waitFor()
    await clear.fill('')
    await page.waitForTimeout(2500)
    await shot(page, '30-recipe-book')
    const book = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    readings['RS-D03-38'] = book.match(/(?<!\d)(\d{4})(?!\d)/)?.[1] ?? null // the count badge next to "ייבוא מתפריט" (first 4-digit number on the page)
    await page.goto('/dashboard')
    await page.waitForTimeout(3000)
    await shot(page, '31-dashboard')
    const dash = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    readings['RS-D03-39'] = dash.match(/סה"כ מתכונים\/מנות\s+(\d+)/)?.[1] ?? null
    notes.push(`dashboard text around recipes: ${dash.match(/.{0,50}מתכונים.{0,50}/)?.[0] ?? '?'}`)
    await page.goto('/settings')
    await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
    await page.waitForTimeout(1000)
    const settings = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    readings['RS-D03-40'] = settings.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
    await shot(page, '32-settings-usage')
  }

  const rows = loadTruth('D03')
  const results = compare(rows, readings)
  // the numeric compare cannot see "marked as missing / partial": a reading that says "not marked" fails those rows
  for (const r of results) {
    if (['RS-D03-26', 'RS-D03-27', 'RS-D03-28', 'RS-D03-37'].includes(r.id) && /not marked|no חלקי/.test(r.shown ?? '') && r.result === 'pass') {
      r.result = 'fail'
      r.why = 'the line is not marked as missing / the recipe is not marked partial (R-01, F-014)'
    }
  }
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, steps: [...STEPS], readings, results, notes, outages }, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  const bad = results.filter((r) => r.result !== 'pass' && r.result !== 'not-read')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS rs-d03: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} not-read=${results.filter((r) => r.result === 'not-read').length} of ${results.length}`)
  expect(bad, 'every day-3 number matches the truth file').toEqual([])
})

// ---------------------------------------------------------------- the three steps first played by hand (RS-D03.md)
/** The ingredient row (container of its unit box) whose name chip shows `name`. */
function rowOf(page: Page, name: string) {
  return page.locator(`xpath=//div[contains(@class,"selected-item-display")][contains(.,"${name}")]/ancestor::*[.//input[@placeholder="יחידה"]][1]`).first()
}

type Row = ReturnType<typeof rowOf>

/** Re-link a row to an existing product: the row keeps the typed number but resets its unit (F-003), so unit and amount are set again after it. */
async function relink(page: Page, row: Row, search: string, option: RegExp): Promise<void> {
  await row.locator('.item-text').first().click()
  await page.waitForTimeout(500)
  await page.keyboard.type(search, { delay: 25 })
  await clickOption(page, option)
  await page.waitForTimeout(900)
}

async function setUnit(page: Page, row: Row, unit: string): Promise<void> {
  const box = row.locator('input[placeholder="יחידה"]').first()
  if ((await box.inputValue()) === unit) return
  await box.click()
  await clickOption(page, exactText(unit))
  await page.waitForTimeout(500)
}

async function setAmount(row: Row, amount: string): Promise<void> {
  await setNumber(row.locator('input[type=number]').first(), amount)
}

async function removeRow(page: Page, row: Row): Promise<void> {
  await row.locator('button:has(.lucide-trash-2), button:has(.lucide-trash)').first().click()
  await page.waitForTimeout(600)
}

async function openAiDialog(page: Page, tab: string | null): Promise<void> {
  await page.goto('/recipe-book')
  await page.getByRole('button', { name: 'פעולות מהירות' }).click()
  await page.getByText('הוסף מתכון עם AI').first().click()
  if (tab) await page.locator('[role=dialog] button', { hasText: tab }).first().click()
}

async function openDraftInBuilder(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'פתח בבונה המתכון' }).waitFor({ timeout: 90_000 })
  await page.getByRole('button', { name: 'פתח בבונה המתכון' }).click()
  // a quality warning ("מספר שלבים נמוך") asks to continue
  const go = page.getByRole('button', { name: 'המשך בכל זאת' })
  await go.waitFor({ state: 'visible', timeout: 4000 }).then(() => go.click()).catch(() => undefined)
  await page.waitForURL(/\/recipe-builder/)
  await page.locator('input[placeholder^="שם ה"]').first().waitFor()
  await page.waitForTimeout(1500)
}

async function makeDish(page: Page): Promise<void> {
  const chip = page.locator('button.c-chip--toggle').first()
  if (/הכנה/.test(await chip.innerText())) {
    await chip.click()
    await page.getByRole('button', { name: 'אשר', exact: true }).click({ timeout: 3000 }).catch(() => undefined)
    await page.waitForTimeout(500)
  }
}

async function draftRows(page: Page): Promise<string> {
  return (await page.locator('.selected-item-display').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).join(' | ')
}

async function schnitzelFromAi(page: Page, notes: string[]): Promise<void> {
  await openAiDialog(page, null)
  await page.locator('[role=dialog] textarea').first().fill('שניצל עוף ביתי בציפוי פירורי לחם עם תפוחי אדמה בתנור, מנה אחת')
  logAiCall('[AI] recipe from description (schnitzel), recipe-book dialog "צור מתכון"')
  await page.locator('[role=dialog] button', { hasText: 'צור מתכון' }).first().click()
  await openDraftInBuilder(page)
  await makeDish(page)
  notes.push(`schnitzel draft rows: ${await draftRows(page)}`)
  await shot(page, '05-schnitzel-ai-draft')
  // diary: link every line to the existing product, edit every amount to the diary, remove any extra line
  await relink(page, rowOf(page, 'חזה עוף'), CHICKEN, new RegExp(`^\\s*${CHICKEN}\\s+מוצר\\s*$`))
  await setUnit(page, rowOf(page, CHICKEN), 'ק"ג')
  await setAmount(rowOf(page, CHICKEN), '0.2')
  await relink(page, rowOf(page, 'ביצים'), 'ביצים L', /^\s*ביצים L\s+מוצר\s*$/)
  await setUnit(page, rowOf(page, 'ביצים L'), 'יחידה')
  await setAmount(rowOf(page, 'ביצים L'), '1')
  await setAmount(rowOf(page, 'פירורי לחם'), '40')
  await setAmount(rowOf(page, 'תפוחי אדמה'), '160')
  await setUnit(page, rowOf(page, 'שמן זית'), 'ליטר')
  await setAmount(rowOf(page, 'שמן זית'), '0.03')
  for (const extra of ['פלפל שחור', 'מלח']) {
    if ((await rowOf(page, extra).count()) > 0) await removeRow(page, rowOf(page, extra))
  }
  await page.locator('input[placeholder^="שם ה"]').first().fill('שניצל עוף ותפוחי אדמה')
  await shot(page, '06-schnitzel-edited')
}

async function burgerFromPaste(page: Page, notes: string[]): Promise<void> {
  await openAiDialog(page, 'הדבקת מתכון שלי')
  await page.locator('[role=dialog] textarea').first().fill(
    "המבורגר הבית — מנה אחת: 180 גרם בשר בקר טחון, לחמניה אחת, 40 גרם עגבניות, 18 גרם בצל, 320 גרם תפוחי אדמה לצ'יפס, 30 מ״ל שמן זית. מערבבים את הבשר, יוצרים קציצה, צולים במחבת 4 דקות מכל צד, מגישים בלחמניה עם העגבניה והבצל ולצידו צ'יפס.",
  )
  logAiCall('[AI] recipe import from pasted text (המבורגר הבית), tab "הדבקת מתכון שלי"')
  await page.locator('[role=dialog] button', { hasText: 'זהה מתכון' }).first().click()
  await openDraftInBuilder(page)
  await makeDish(page)
  notes.push(`burger draft rows: ${await draftRows(page)}`)
  await shot(page, '07-burger-ai-draft')
  await relink(page, rowOf(page, 'לחמניה'), 'לחמניות המבורגר', /^\s*לחמניות המבורגר\s+מוצר\s*$/)
  await setUnit(page, rowOf(page, 'לחמניות המבורגר'), 'יחידה')
  await setAmount(rowOf(page, 'לחמניות המבורגר'), '1')
  await relink(page, rowOf(page, 'בצל'), 'בצל יבש', /^\s*בצל יבש\s+מוצר\s*$/)
  await setAmount(rowOf(page, 'בצל יבש'), '0.018')
  await relink(page, rowOf(page, 'תפוחי אדמה לצ'), 'תפוחי אדמה', /^\s*תפוחי אדמה\s+מוצר\s*$/)
  await relink(page, rowOf(page, 'שמן זית'), 'שמן זית', /^\s*שמן זית\s+מוצר\s*$/)
  await setUnit(page, rowOf(page, 'שמן זית'), 'ליטר')
  await setAmount(rowOf(page, 'שמן זית'), '0.03')
  await shot(page, '08-burger-edited')
}

async function focaccia(page: Page, notes: string[]): Promise<void> {
  await buildRecipe(page, "פוקאצ'ה פסטו", true, '1', 'מנה', [
    { name: "פוקאצ'ה", kind: 'מוצר', qty: '1', unit: 'יחידה' },
    { name: 'פסטו בזיליקום', kind: 'מתכון', qty: '2', unit: 'ק"ג' },
  ])
  // the unit picker of a preparation offers only ק"ג (F-015): a spoon is defined through "add unit" (כף = 0.015 ק"ג)
  const pesto = page.locator('input[placeholder="יחידה"]').nth(1)
  await pesto.click()
  await pesto.pressSequentially('כף', { delay: 25 })
  await clickOption(page, /^\s*הוסף/)
  await page.locator('[role=dialog] input[placeholder="בחר יחידה"]').click()
  await clickOption(page, exactText('ק"ג'))
  await page.locator('[role=dialog] input[type=number]').first().fill('0.015')
  await page.getByRole('button', { name: 'אשר ושמור יחידה' }).click()
  await page.waitForTimeout(1500)
  // oil: 1 tablespoon = 15 ml (a volume unit of a liter product)
  await page.getByRole('button', { name: 'הוסף שורה' }).click()
  await page.waitForTimeout(500)
  const search = page.locator('input[placeholder="חפש מוצר או מתכון"]').last()
  await typeInto(search, 'שמן זית')
  await clickOption(page, /^\s*שמן זית\s+מוצר\s*$/)
  await page.waitForTimeout(700)
  const oil = page.locator('input[placeholder="יחידה"]').nth(2)
  await oil.click()
  await oil.pressSequentially('כף', { delay: 25 })
  const spoon = page.locator('[role=option]').filter({ hasText: /^\s*כף\s*$/ })
  if ((await spoon.count()) > 0) {
    await clickOption(page, exactText('כף'))
  } else {
    await clickOption(page, /^\s*הוסף/)
    await page.locator('[role=dialog] input[placeholder="בחר יחידה"]').click()
    await clickOption(page, exactText('ליטר'))
    await page.locator('[role=dialog] input[type=number]').first().fill('0.015')
    await page.getByRole('button', { name: 'אשר ושמור יחידה' }).click()
    await page.waitForTimeout(1500)
  }
  await setNumber(oil.locator('xpath=following::input[1]'), '1')
  // the pinch of salt comes through "הדבק מצרכים" (the picker has no pinch either)
  logAiCall('(made by the app, maybe) hidden POST /ai/match-product-names from "הדבק מצרכים" for the pasted salt line')
  await page.getByRole('button', { name: 'הדבק מצרכים' }).click()
  await page.locator('textarea.paste-box').fill('1 קורט מלח')
  await page.locator('[role=dialog]').getByRole('button', { name: 'הוסף', exact: true }).click()
  await page.waitForTimeout(4000)
  notes.push(`focaccia before save: ${(await money(page)).slice(0, 5).join(' ')}`)
  await shot(page, '09-focaccia-built')
}
