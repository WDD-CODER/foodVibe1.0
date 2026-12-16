// Readiness run (plan 912) — restaurant, diary day 13: the POS sales file, the month sales page, the closing stock count, the variance.
// Continues on the SCRIPT business of rs-d01 … rs-d12 (owner rdrs_owner_906225): no sign-up, NO AI call on this day.
// Replays day 13 through the real screens and compares the day-13 truth rows RS-D13-01 … RS-D13-38.
//
//   READINESS_EVIDENCE=<evidence>/RS-D13/script-run-evidence npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d13 --output=<scratch>/pw-out
//
// The sales file is the fixture fixtures/pos-sales-2026-12.csv: 112 rows (8 dishes x days 1-14 of December 2026), columns
// תאריך (DD/MM/YYYY), שם הפריט, כמות, סכום נטו; the pattern, the names printed on the till and the net prices are the truth file's section 1.6
// (net amount = quantity x the dish's net price at day 4: 32.20, 47.46, 52.54, 49.15, 27.12, 13.56, 11.86, 10.17; 1,122 units, 32,198.32 net).
// "Skip what already exists" guards: sales days of this month already saved -> the file is not imported again; the month page
// already holds the returns -> not typed again; a final count dated today already exists -> not counted again.
// Passwords only through ./lib/secrets. Network capture: writes (POST/PUT) only, never /api/v1/auth/ requests.
//
// Drift followed on purpose (each one is a finding or a note in the readiness folder):
//   - the item column is not recognised from the header "שם הפריט" (the app only guesses "שם פריט"): chosen by hand;
//   - the five dishes whose names equal the menu are pre-selected but still listed as "not linked" until "אישור";
//   - the return reasons of the diary (נשרף, הלקוח ביטל, מלוח) are not on the screen: the nearest of the six fixed reasons is used;
//   - the stock variance ignores menu dishes costed by "components" (all eight): its used / expected / theoretical numbers are what the screen shows;
//   - F-037: the target levels are not kept after a reload: the seven targets are retyped on /inventory/par before the reorder page.
import { test, expect, type Browser, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { clickOption, exactText, log, setEvidenceDir, shot } from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const MANAGER = process.env.READINESS_MANAGER || 'rdrs_manager_906225'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d13')
const READINGS_FILE = process.env.READINESS_READINGS || join(READINESS_DIR, 'evidence', 'RS-D13', 'script-readings.json')
const APP = process.env.E2E_APP_URL || 'http://localhost:4202'
const POS_FILE = resolve(__dirname, 'fixtures', 'pos-sales-2026-12.csv')

const TARGETS: Array<[string, string]> = [
  ['חזה עוף טרי', '25'],
  ['בשר בקר טחון', '15'],
  ['מלפפונים', '6'],
  ['עגבניות', '20'],
  ['תפוחי אדמה', '25'],
  ['בצל יבש', '10'],
  ['בזיליקום טרי', '1'],
]

/** The names printed on the till file and the menu dish each one is linked to (factor 1). */
const ODD_NAMES: Array<[string, string]> = [
  ['המבורגר', 'המבורגר הבית'],
  ['מים מינרליים', 'מים מינרליים 1.5 ליטר'],
  ['שניצל', 'שניצל עוף ותפוחי אדמה'],
]
const SAME_NAMES = ['לימונדה הבית', 'סלט יווני', "פוקאצ'ה פסטו", 'פסטה ברוטב עגבניות', 'קפה הפוך']

/** What is counted on day 13 (name, amount typed in the unit the row offers). */
const COUNTS: Array<[string, string]> = [
  ['גבינת פרמזן', '2.5'],
  ['ביצים L', '20'],
  ['לחמניות המבורגר', '12'],
  ['ספגטי יבש', '12'],
]

function norm(t: string): string {
  return t.replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()
}

async function signIn(page: Page, user: string, passwords: string[]): Promise<string> {
  for (const pw of passwords) {
    await page.goto('/')
    await page.getByRole('button', { name: 'התחברות' }).first().click()
    await page.locator('#auth-name').fill(user)
    await page.locator('#auth-password').fill(pw)
    await page.locator('#auth-password').press('Enter')
    try {
      await page.waitForURL(/\/dashboard/, { timeout: 12_000 })
      return pw
    } catch {
      // try the next password
    }
  }
  throw new Error(`cannot sign in as ${user}`)
}

function parRow(page: Page, name: string) {
  return page.locator('[data-testid=par-row]').filter({ has: page.locator('[role=cell]').first().getByText(name, { exact: true }) }).first()
}

async function typeTarget(page: Page, name: string, value: string): Promise<void> {
  await page.getByRole('textbox', { name: 'חיפוש לפי שם' }).fill(name)
  await page.waitForTimeout(1000)
  const box = parRow(page, name).getByTestId('par-target')
  await box.fill(value)
  await box.press('Tab')
  await page.waitForTimeout(900)
}

function counts(line: string): Record<'rows' | 'days' | 'units' | 'unlinked' | 'problems', string> {
  const parts = norm(line).split(' · ')
  const pick = (re: RegExp) => parts.find((p) => re.test(p)) ?? ''
  return {
    rows: pick(/שורות/),
    days: pick(/ימים/),
    units: pick(/יחידות/),
    unlinked: pick(/לא מקושרים/),
    problems: pick(/דורשות בדיקה/),
  }
}

async function countsLine(page: Page): Promise<string> {
  return norm(await page.locator('[data-testid="sales-import-counts"]').innerText())
}

test('restaurant day 13: sales file, month page, closing count, variance (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(1_200_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  mkdirSync(join(READINESS_DIR, 'evidence', 'RS-D13'), { recursive: true })
  const readings: Record<string, string | null> = existsSync(READINGS_FILE) ? JSON.parse(readFileSync(READINGS_FILE, 'utf8')) : {}
  const put = (id: string, v: string | null) => {
    if (v !== null || !(id in readings)) readings[id] = v
    writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  }
  const notes: string[] = []
  const traffic: string[] = []
  page.on('response', (res) => {
    const req = res.request()
    const u = req.url()
    if (!u.includes('/api/v1/') || u.includes('/api/v1/auth/')) return
    if (req.method() === 'GET') return
    traffic.push(`${req.method()} ${u.replace(/^.*\/api\/v1/, '')} -> ${res.status()}`)
  })

  const now = new Date()
  const p2 = (n: number) => String(n).padStart(2, '0')
  const month = `${now.getFullYear()}-${p2(now.getMonth() + 1)}`
  if (month !== '2026-12') notes.push(`the fixture is for 2026-12 but this month is ${month}: the sales days land in December and the variance period (1st to today) may not hold them`)

  log(`0. sign in as ${OWNER}`)
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await signIn(page, OWNER, [readinessPassword(OWNER)])

  const salesDays = async (): Promise<number> => ((await call('GET', `/sales-days?month=2026-12`, { token })).data as { days: unknown[] }).days.length
  const monthRows = async (): Promise<Array<{ nameSnapshot: string; sold: number | null; returned: number | null }>> => {
    const list = (await call('GET', '/data/dishSalesMonths', { token })).data as Array<{ month: string; rows: Array<{ nameSnapshot: string; sold: number | null; returned: number | null }> }>
    return list.find((m) => m.month === '2026-12')?.rows ?? []
  }

  // ---- step 1: the POS file ------------------------------------------------------------------------------------------------------
  if ((await salesDays()) >= 14) {
    log('1. 14 sales days of this month are already saved: the file is not imported again (readings of the first run are kept)')
  } else {
    log('1. import the POS file')
    await page.goto('/restaurant-menu/sales/import')
    await page.locator('[data-testid="sales-import-input"]').setInputFiles(POS_FILE)
    await page.locator('[data-testid="sales-import-col-item"]').waitFor()
    await page.waitForTimeout(1500)
    await shot(page, '01-import-uploaded')
    // the app guesses the columns from "שם פריט", not "שם הפריט": the item column is chosen by hand
    const itemBox = page.locator('[data-testid="sales-import-col-item"]')
    const itemShown = norm(await itemBox.innerText())
    notes.push(`item column box after the upload: "${itemShown}"`)
    if (!/שם הפריט/.test(itemShown)) {
      await itemBox.click()
      await clickOption(page, exactText('שם הפריט'))
      await page.waitForTimeout(1500)
    }
    const first = await countsLine(page)
    notes.push(`counts line right after mapping: ${first}`)
    notes.push(`link panel: ${norm(await page.locator('[data-testid="sales-import-link"]').innerText())}`)
    await shot(page, '02-mapped')
    const row = (name: string) => page.locator('[data-testid="sales-import-link-row"]').filter({ has: page.locator('strong').filter({ hasText: exactText(name) }) })
    for (const name of SAME_NAMES) await row(name).locator('button[data-testid^="sales-import-confirm-"]').click()
    await page.waitForTimeout(1500)
    const afterFive = await countsLine(page)
    notes.push(`counts line after confirming the five same-name dishes: ${afterFive}`)
    await shot(page, '03-five-confirmed')
    for (const [printed, dish] of ODD_NAMES) {
      await row(printed).locator('app-custom-select').first().click()
      await clickOption(page, exactText(dish))
      await page.waitForTimeout(500)
      await row(printed).locator('button[data-testid^="sales-import-confirm-"]').click()
      await page.waitForTimeout(900)
    }
    const all = await countsLine(page)
    notes.push(`counts line after the three links: ${all}`)
    const c = counts(all)
    put('RS-D13-01', c.rows)
    put('RS-D13-02', c.days)
    put('RS-D13-03', c.units)
    put('RS-D13-04', `${counts(afterFive).unlinked} (after the five same-name dishes were confirmed; the first count was ${counts(first).unlinked}; ${c.unlinked} after the three links)`)
    put('RS-D13-05', c.problems)
    const chips = await page.locator('[data-testid="sales-import-chip"]').allInnerTexts()
    put('RS-D13-06', `${chips.length} ${[...new Set(chips.map((t) => t.trim()))].join(' ')} (${chips.length} chips)`)
    await shot(page, '04-all-linked-preview')
    await page.locator('[data-testid="sales-import-save"]').click()
    await page.locator('[data-testid="sales-import-summary"]').waitFor({ timeout: 30_000 })
    put('RS-D13-07', norm(await page.locator('[data-testid="sales-import-summary"]').innerText()).match(/נשמרו \d+ ימים/)?.[0] ?? null)
    await shot(page, '05-saved')
  }

  // ---- step 2: the month page ----------------------------------------------------------------------------------------------------
  log('2. month sales page')
  await page.goto('/restaurant-menu/sales')
  await page.locator('[data-testid="dish-sales-row"]').first().waitFor()
  await page.waitForTimeout(1500)
  const before = await monthRows()
  if (before.some((r) => (r.returned ?? 0) > 0)) {
    log('2. the returns are already saved: not typed again')
  } else {
    await page.locator('[data-testid="dish-sales-fill-days"]').click()
    await page.waitForTimeout(2500)
    const dishRow = (name: string) => page.locator('[data-testid="dish-sales-row"]').filter({ has: page.locator('.col-name').filter({ hasText: exactText(name) }) })
    const reasons = async (name: string, steps: number[]) => {
      await dishRow(name).locator('[data-testid="dish-sales-reasons"]').click()
      const dialog = page.locator('app-return-reasons-dialog')
      await dialog.waitFor()
      for (const i of steps) await dialog.getByRole('button', { name: 'הגדל' }).nth(i).click()
      await shot(page, `06-reasons-${name.slice(0, 4)}`)
      await dialog.getByRole('button', { name: 'אישור' }).click()
      await page.waitForTimeout(600)
    }
    // the diary's reasons are not on the screen: "נשרף" -> "טעות במטבח" (2nd), "הלקוח ביטל" and "מלוח" -> "הוחזר על ידי אורח" (1st)
    await dishRow('המבורגר הבית').locator('[data-testid="dish-sales-returned"]').fill('2')
    await reasons('המבורגר הבית', [1, 0])
    await dishRow('פסטה ברוטב עגבניות').locator('[data-testid="dish-sales-returned"]').fill('1')
    await reasons('פסטה ברוטב עגבניות', [0])
    await page.getByRole('button', { name: 'שמירה', exact: true }).click()
    await page.waitForTimeout(2500)
  }
  await page.goto('/restaurant-menu/sales')
  await page.locator('[data-testid="dish-sales-row"]').first().waitFor()
  await page.waitForTimeout(1800)
  const month_ = norm(await page.locator('body').innerText())
  const sold = async (name: string): Promise<string | null> => {
    const r = page.locator('[data-testid="dish-sales-row"]').filter({ has: page.locator('.col-name').filter({ hasText: exactText(name) }) })
    return (await r.locator('[data-testid="dish-sales-sold"]').inputValue()) || null
  }
  put('RS-D13-08', await sold('סלט יווני'))
  put('RS-D13-09', await sold('פסטה ברוטב עגבניות'))
  put('RS-D13-10', await sold('שניצל עוף ותפוחי אדמה'))
  put('RS-D13-11', await sold('המבורגר הבית'))
  put('RS-D13-12', await sold("פוקאצ'ה פסטו"))
  put('RS-D13-13', await sold('לימונדה הבית'))
  put('RS-D13-14', await sold('קפה הפוך'))
  put('RS-D13-15', await sold('מים מינרליים 1.5 ליטר'))
  put('RS-D13-16', month_.match(/הוזנו \d+ מתוך \d+ מנות · נמכרו [\d,]+ · הוחזרו \d+/)?.[0] ?? null)
  await shot(page, '07-month-page')

  // ---- step 3: the closing count (dated today = the box's default) ------------------------------------------------------------------
  log('3. closing stock count')
  const todayText = `${p2(now.getDate())}/${p2(now.getMonth() + 1)}/${now.getFullYear()}`
  await page.goto('/inventory/count')
  await page.getByRole('button', { name: 'ספירות קודמות' }).click()
  await page.waitForTimeout(1800)
  const previous0 = norm(await page.locator('body').innerText())
  if (new RegExp(`${todayText} כל המטבח \\d+ הסתיימה`).test(previous0)) {
    log('3. a finished count dated today already exists: not counted again')
  } else {
    await page.getByRole('button', { name: 'דף ספירה' }).click()
    notes.push(`count date box: ${await page.getByRole('textbox', { name: 'תאריך הספירה' }).inputValue()}`)
    for (const [name, qty] of COUNTS) {
      await page.getByRole('textbox', { name: 'חיפוש', exact: true }).fill(name)
      await page.waitForTimeout(1500)
      const box = page.getByRole('spinbutton').first()
      await box.fill(qty)
      await box.press('Tab')
      await page.waitForTimeout(900)
    }
    await page.getByRole('button', { name: 'ניקוי חיפוש' }).click()
    await page.waitForTimeout(1200)
    await shot(page, '08-count-filled')
    await page.getByRole('button', { name: 'סיום ספירה' }).click()
    await page.waitForTimeout(2500)
  }
  await page.getByRole('button', { name: /^מתחת למינימום/ }).click()
  await page.waitForTimeout(1500)
  const below = await page.locator('table tbody tr, [role=row]').allInnerTexts()
  const belowRows = below.map(norm).filter((t) => /יחידה/.test(t) && !/^מוצר/.test(t))
  put('RS-D13-35', `${belowRows.length} · ${belowRows.join(' · ')}`)
  await shot(page, '09-below-minimum')
  await page.getByRole('button', { name: 'ספירות קודמות' }).click()
  await page.waitForTimeout(1500)
  const previous = norm(await page.locator('body').innerText())
  put('RS-D13-17', previous.match(new RegExp(`${todayText} כל המטבח \\d+ הסתיימה (₪[\\d,]+\\.\\d\\d)`))?.[1] ?? null)
  await shot(page, '10-previous-counts')

  // ---- step 4: the variance, owner and manager --------------------------------------------------------------------------------------
  log('4. variance')
  await page.goto('/inventory/variance')
  await page.locator('[data-testid="var-period"]').waitFor({ timeout: 30_000 })
  await page.waitForTimeout(2000)
  const varRow = async (p: Page, name: string): Promise<string[]> => {
    const t = await p.locator('[data-testid="var-row"]').filter({ hasText: name }).first().innerText().catch(() => '')
    const cells = norm(t).replace(/(ק"ג|יחידה|ליטר|גרם|מ"ל)/g, '$1|').split('|').map((s) => s.trim()).filter(Boolean)
    return cells // name+opening, received, waste, used, expected, counted, difference, (money)
  }
  const ownerSummary = norm(await page.locator('[data-testid="var-summary"]').innerText())
  const shownRow = async (name: string): Promise<{ cells: string[]; money: string }> => {
    const t = norm(await page.locator('[data-testid="var-row"]').filter({ hasText: name }).first().innerText())
    return { cells: await varRow(page, name), money: t.match(/[−-]?₪[\d,]+\.\d\d$/)?.[0] ?? '' }
  }
  const redOf = async (name: string): Promise<boolean> =>
    (await page.locator('[data-testid="var-row"]').filter({ hasText: name }).first().locator('.stock-variance__loss').count()) > 0
  const parm = await shownRow('גבינת פרמזן')
  const egg = await shownRow('ביצים L')
  const bun = await shownRow('לחמניות המבורגר')
  const spa = await shownRow('ספגטי יבש')
  const mark = async (n: string) => ((await redOf(n)) ? ' (red)' : ' (no mark)')
  put('RS-D13-18', parm.cells[4] ?? null)
  put('RS-D13-19', `${parm.cells[6] ?? ''}${await mark('גבינת פרמזן')}`)
  put('RS-D13-20', parm.money || null)
  put('RS-D13-21', egg.cells[4] ?? null)
  put('RS-D13-22', `${egg.cells[6] ?? ''}${await mark('ביצים L')}`)
  put('RS-D13-23', egg.money || null)
  put('RS-D13-24', bun.cells[4] ?? null)
  put('RS-D13-25', `${bun.cells[6] ?? ''}${await mark('לחמניות המבורגר')}`)
  put('RS-D13-26', spa.cells[4] ?? null)
  put('RS-D13-27', `${spa.cells[6] ?? ''}${await mark('ספגטי יבש')}`)
  put('RS-D13-28', spa.money || null)
  put('RS-D13-29', norm(await page.locator('[data-testid="var-cost-actual"]').innerText()).match(/₪[\d,]+\.\d\d/)?.[0] ?? null)
  put('RS-D13-30', norm(await page.locator('[data-testid="var-cost-theory"]').innerText()).match(/₪[\d,]+\.\d\d/)?.[0] ?? null)
  put('RS-D13-31', `${norm(await page.locator('[data-testid="var-cost-actual"]').innerText()).match(/[\d.]+% מהמכירות/)?.[0] ?? ''} · ${norm(await page.locator('[data-testid="var-cost-theory"]').innerText()).match(/[\d.]+% מהמכירות/)?.[0] ?? ''}`)
  const skippedBox = page.locator('[data-testid="var-skipped"]')
  put('RS-D13-34', norm(await skippedBox.locator('summary').innerText()))
  await skippedBox.locator('summary').click()
  notes.push(`owner variance summary: ${ownerSummary}; no-sales warning: ${norm(await page.locator('[data-testid="var-no-sales"]').innerText().catch(() => '-'))}`)
  notes.push(`not checked, opened: ${norm(await skippedBox.innerText())}`)
  notes.push(`rows (cells): parmesan ${parm.cells.join(' / ')} ${parm.money}; eggs ${egg.cells.join(' / ')} ${egg.money}; buns ${bun.cells.join(' / ')} ${bun.money}; spaghetti ${spa.cells.join(' / ')} ${spa.money}`)
  notes.push(`owner sees the loss / surplus counts: ${(await page.locator('[data-testid="var-losses"]').count()) > 0}`)
  await shot(page, '11-variance-owner')

  const mgr = await browser.newContext({ baseURL: APP, locale: 'he-IL', timezoneId: 'Asia/Jerusalem' })
  const mp = await mgr.newPage()
  const base = readinessPassword(MANAGER)
  await signIn(mp, MANAGER, [base, `${base}x`])
  await mp.goto('/inventory/variance')
  await mp.locator('[data-testid="var-period"]').waitFor({ timeout: 30_000 })
  await mp.waitForTimeout(2000)
  const losses = norm(await mp.locator('[data-testid="var-losses"]').innerText().catch(() => ''))
  const surpluses = norm(await mp.locator('[data-testid="var-surpluses"]').innerText().catch(() => ''))
  notes.push(`manager variance: ${losses} / ${surpluses}; skipped ${norm(await mp.locator('[data-testid="var-skipped"] summary').innerText().catch(() => '-'))}`)
  // the owner's screen has no such chips: the rows are read as null, the manager's chips are kept in the notes
  put('RS-D13-32', null)
  put('RS-D13-33', null)
  await mp.screenshot({ path: join(EVIDENCE, '12-variance-manager.png'), fullPage: true })
  await mgr.close()

  // ---- step 5: dashboard, par page, reorder page ----------------------------------------------------------------------------------------
  log('5. dashboard, par, reorder')
  await page.goto('/dashboard')
  await page.waitForTimeout(2500)
  put('RS-D13-36', norm(await page.locator('body').innerText()).match(/מלאי נמוך (\d+)/)?.[1] ?? null)
  await shot(page, '13-dashboard')
  await page.goto('/inventory/par')
  await page.getByTestId('par-day-all').click()
  await page.waitForTimeout(800)
  await page.getByRole('textbox', { name: 'חיפוש לפי שם' }).fill('ביצים L')
  await page.waitForTimeout(1500)
  put('RS-D13-37', norm(await parRow(page, 'ביצים L').innerText()).match(/(\d+(?:\.\d+)?)\s*יחידה\s*·\s*נספר ב־[\d/]+/)?.[0] ?? null)
  await shot(page, '14-par-eggs')
  for (const [n, v] of TARGETS) await typeTarget(page, n, v)
  await page.getByRole('link', { name: 'הזמנה לפי המלאי' }).click()
  await page.waitForTimeout(4000)
  const reorder = norm(await page.locator('body').innerText())
  put('RS-D13-38', /הכול מכוסה — אין מה להזמין היום/.test(reorder) ? 'הכול מכוסה — אין מה להזמין היום' : (reorder.match(/סה״כ משוער:\s*₪[\d,.]+/)?.[0] ?? 'יש מה להזמין'))
  await shot(page, '15-reorder')

  writeFileSync(join(EVIDENCE, 'network-writes-rs-d13.txt'), traffic.join('\n'))
  writeFileSync(join(EVIDENCE, 'notes-rs-d13.txt'), notes.join('\n'))
  for (const n of notes) log(`NOTE ${n.slice(0, 500)}`)
  writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  const results = compare(loadTruth('D13'), readings)
  writeFileSync(join(EVIDENCE, 'check-rs-d13.json'), JSON.stringify(results, null, 2))
  const pass = results.filter((r) => r.result === 'pass').length
  const fail = results.filter((r) => r.result === 'fail')
  for (const f of fail) log(`FAIL ${f.id}: expected "${f.expected}" shown "${f.shown ?? ''}" ${f.why}`)
  log(`CHECK: pass=${pass} fail=${fail.length} rule-missing=${results.filter((r) => r.result === 'rule-missing').length} not-read=${results.filter((r) => r.result === 'not-read').length}`)
  expect(results.filter((r) => r.result === 'not-read').length, 'every truth row was read').toBe(0)
})
