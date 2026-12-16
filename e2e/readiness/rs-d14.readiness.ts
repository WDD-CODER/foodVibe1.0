// Readiness run (plan 912) — restaurant, diary day 14 (the last day): the month plan (plan and actual columns, fill from invoices,
// dish price calculator), closing, reopening with a reason and closing again, the accounting export, the waste export, the recipe export,
// the dashboard, the business report, the usage counters, sign out and in, and the staff (manager) look.
// Continues on the SCRIPT business of rs-d01 … rs-d13 (owner rdrs_owner_906225): no sign-up, NO AI call on this day.
// Compares the day-14 truth rows RS-D14-01 … RS-D14-39.
//
//   READINESS_EVIDENCE=<evidence>/RS-D14/script-run-evidence npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d14 --output=<scratch>/pw-out
//
// "Skip what already exists" guards: a month 2026-12 that exists is not created again; a closed month is not typed into again (its figures
// are read locked); the close / reopen / close sequence is driven by the month's history (3 rows = done). Rows 12 and 13 (the "fill from
// invoices" line) exist only while the month is open: a re-run on a closed month keeps their earlier readings from the readings file.
// Files (accounting CSV, waste xlsx, recipe xlsx) are saved through Playwright's download event under <evidence>/exports and read back.
// Passwords only through ./lib/secrets. Network capture: writes only, never /api/v1/auth/ requests. No e-mail is sent.
//
// Drift followed on purpose (each one is a finding or a note in the readiness folder):
//   - the plan column has no in/out-of-range badges (row 11: read as null): the bands appear in the actual column only;
//   - the actual break-even uses the rounded food percent (58,236.15; R-D04 wants 58,225.00);
//   - the closing froze 5 of the 8 menu dishes without a cost when the monthly plan page is opened directly (frozen costs are read through the API);
//   - the recipe export file lists unit prices but no total cost (row 34: null); the dashboard counts the starter kit (row 35: drift);
//   - the AI counter on the settings card is one lower than the real calls (F-009 / F-082).
import { test, expect, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { clickOption, exactText, log, setEvidenceDir, shot } from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const MANAGER = process.env.READINESS_MANAGER || 'rdrs_manager_906225'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d14')
const READINGS_FILE = process.env.READINESS_READINGS || join(READINESS_DIR, 'evidence', 'RS-D14', 'script-readings.json')
const APP = process.env.E2E_APP_URL || 'http://localhost:4202'
const MONTH = '2026-12'

const PLAN_FIXED: Array<[string, string]> = [['rent', '9000'], ['arnona', '1500'], ['electricity', '2500'], ['water', '500'], ['gas', '1000'], ['insurance', '500'], ['marketing', '1000']]
const ACTUAL_FIXED: Array<[string, string]> = [['rent', '9000'], ['arnona', '1500'], ['electricity', '2300'], ['water', '450'], ['gas', '900'], ['insurance', '500'], ['marketing', '800']]

const norm = (t: string): string => t.replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()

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

/** Opens a month-pair chip, types the value and leaves with Enter. */
async function typePair(page: Page, prefix: string, side: 'plan' | 'actual', value: string): Promise<void> {
  await page.getByTestId(`${prefix}-${side}-chip`).click()
  const box = page.getByTestId(`${prefix}-${side}`)
  await box.fill(value)
  await box.press('Enter')
  await page.waitForTimeout(250)
}

/** Saves only when the page has something to save (a re-run finds the values already stored). */
async function saveIfChanged(page: Page): Promise<void> {
  const save = page.getByTestId('mp-save')
  if (await save.isEnabled()) await save.click()
}

interface Cells { plan: string; actual: string }

/** Every row of the figures card: plan and actual cell text (money, percent and chips as one line). */
async function figures(page: Page): Promise<Record<string, Cells>> {
  return page.evaluate(() => {
    const out: Record<string, { plan: string; actual: string }> = {}
    for (const r of document.querySelectorAll('[data-testid^=mf-row-]')) {
      const key = (r as HTMLElement).dataset.testid!.replace('mf-row-', '')
      const cell = (side: string): string => (r.querySelector(`[data-testid^=mf-${side}-]`) as HTMLElement).innerText.replace(/\s+/g, ' ').trim()
      out[key] = { plan: cell('plan'), actual: cell('actual') }
    }
    return out
  })
}

async function monthDoc(token: string): Promise<{ status?: string; history?: Array<{ action: string; reason?: string }> } | null> {
  const res = await call('GET', `/month-plans/${MONTH}`, { token })
  return res.status === 200 ? (res.data as { status?: string; history?: Array<{ action: string; reason?: string }> }) : null
}

/** Reads an xlsx (exceljs) as one text line per row, per sheet. */
async function xlsxText(path: string): Promise<Record<string, string[]>> {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(path)
  const sheets: Record<string, string[]> = {}
  wb.eachSheet((ws) => {
    const rows: string[] = []
    ws.eachRow((row) => {
      const cells: string[] = []
      row.eachCell((c) => cells.push(String(c.value ?? '')))
      rows.push(cells.join(' | '))
    })
    sheets[ws.name] = rows
  })
  return sheets
}

function journalOf(csv: string, documentNo: string): string | null {
  const rows = csv.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).slice(1).map((l) => l.split(','))
  const mine = rows.filter((c) => c[2] === documentNo)
  if (!mine.length) return null
  const get = (role: string, col: number): string => mine.find((c) => c[5] === role)?.[col] ?? '0.00'
  const money = (n: string): string => Number(n).toFixed(2)
  return `purchases ${money(get('purchases', 7))} · input VAT ${money(get('input_vat', 7))} · supplier credit ${money(get('supplier', 8))} (from the downloaded file; the screen shows only counts)`
}

test('restaurant day 14: month plan, closing, exports, dashboard, report, counters, sign out/in, staff look (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(1_200_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(join(EVIDENCE, 'exports'), { recursive: true })
  mkdirSync(join(READINESS_DIR, 'evidence', 'RS-D14'), { recursive: true })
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

  log(`0. sign in as ${OWNER}`)
  const token = (await login(OWNER, readinessPassword(OWNER))).data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await signIn(page, OWNER, [readinessPassword(OWNER)])

  // ---- step 1: open the month ----------------------------------------------------------------------------------------------------
  log('1. month plan: open the month')
  let doc = await monthDoc(token)
  if (!doc) {
    await page.goto('/monthly-plan')
    await page.waitForTimeout(2500)
    await page.locator('[data-testid="mp-new-month"], [data-testid="mp-empty"] button').first().click()
    await page.locator('#mp-new-month-select').click()
    await clickOption(page, exactText('דצמבר 2026'))
    await page.getByTestId('mp-create').click()
    await page.waitForURL(/month=2026-12/, { timeout: 20_000 })
  }
  await page.goto(`/monthly-plan?month=${MONTH}`)
  await page.getByTestId('mp-figures').waitFor({ timeout: 30_000 })
  await page.waitForTimeout(1500)
  doc = await monthDoc(token)
  expect(doc, 'the month exists now').toBeTruthy()
  let closed = doc?.status === 'closed'
  notes.push(`month status at start: ${doc?.status}; history ${JSON.stringify((doc?.history ?? []).map((h) => h.action))}`)
  put('RS-D14-01', norm(await page.getByTestId('mp-vat-line').innerText()))
  const targets = await page.evaluate(() => [...document.querySelectorAll('[data-testid^=mp-target-]')].map((i) => `${i.getAttribute('data-testid')!.replace('mp-target-', '')}=${(i as HTMLInputElement).value}`))
  put('RS-D14-02', `עלות מזון ${targets.find((t) => t.startsWith('foodPct'))?.split('=')[1]}% · עלות צוות ${targets.find((t) => t.startsWith('labourPct'))?.split('=')[1]}% · עלות ראשית (מזון + צוות) ${targets.find((t) => t.startsWith('primePct'))?.split('=')[1]}% · הוצאות קבועות ${targets.find((t) => t.startsWith('fixedPct'))?.split('=')[1]}% · רווח נקי ${targets.find((t) => t.startsWith('profitPct'))?.split('=')[1]}%`)
  await shot(page, '01-month-opened')

  // ---- step 2: the plan column ---------------------------------------------------------------------------------------------------
  log('2. plan column')
  if (!closed) {
    await typePair(page, 'mp-revenue', 'plan', '70000')
    await typePair(page, 'lc', 'plan', '20000')
    for (const [id, v] of PLAN_FIXED) await typePair(page, `fc-${id}`, 'plan', v)
    await page.waitForTimeout(500)
  }
  let fig = await figures(page)
  put('RS-D14-03', fig['revenue'].plan)
  put('RS-D14-04', fig['foodCost'].plan)
  const estimate = norm(await page.getByTestId('mp-flag-estimate').innerText().catch(() => ''))
  put('RS-D14-05', `${fig['labour'].plan} (${estimate})`)
  put('RS-D14-06', fig['primeCost'].plan)
  put('RS-D14-07', fig['fixed'].plan)
  put('RS-D14-08', fig['profit'].plan)
  put('RS-D14-09', fig['breakEven'].plan)
  put('RS-D14-10', fig['roomForTeam'].plan)
  const planBands = Object.values(fig).map((c) => c.plan).filter((t) => /בטווח|מחוץ לטווח/.test(t))
  put('RS-D14-11', planBands.length ? planBands.join(' · ') : null)
  notes.push(`plan column band chips shown: ${planBands.length}`)
  if (!closed) {
    await saveIfChanged(page)
    await page.waitForTimeout(1500)
  }
  await shot(page, '02-plan-column')

  // ---- step 3: the actual column -------------------------------------------------------------------------------------------------
  log('3. actual column: revenue, fill from invoices, purchases, labour, fixed lines')
  if (!closed) {
    await typePair(page, 'mp-revenue', 'actual', '68500')
    await page.getByTestId('mp-from-invoices').click()
    await page.getByTestId('mp-invoices-line').waitFor({ timeout: 20_000 })
    put('RS-D14-12', norm(await page.getByTestId('mp-purchases-actual-chip').innerText()))
    put('RS-D14-13', norm(await page.getByTestId('mp-invoices-line').innerText()))
    await shot(page, '03-from-invoices')
    await typePair(page, 'mp-purchases', 'actual', '21500')
    await typePair(page, 'lc', 'actual', '19600')
    for (const [id, v] of ACTUAL_FIXED) await typePair(page, `fc-${id}`, 'actual', v)
    await page.waitForTimeout(500)
    await saveIfChanged(page)
    await page.waitForTimeout(1500)
  } else {
    notes.push('month already closed: the "fill from invoices" box is not drawn; rows 12 and 13 keep their earlier readings')
  }
  fig = await figures(page)
  put('RS-D14-14', fig['revenue'].actual)
  put('RS-D14-15', fig['foodCost'].actual)
  put('RS-D14-16', `${fig['labour'].actual} (${estimate})`)
  put('RS-D14-17', fig['primeCost'].actual)
  put('RS-D14-18', fig['fixed'].actual)
  put('RS-D14-19', fig['profit'].actual)
  put('RS-D14-20', fig['breakEven'].actual)
  put('RS-D14-21', fig['roomForTeam'].actual)
  const bandOf = (label: string, key: string): string => {
    const t = fig[key].actual
    return `${label} ${t.match(/\d+\.\d%/)?.[0] ?? ''} ${t.match(/מחוץ לטווח|בטווח/)?.[0] ?? ''}`.trim()
  }
  put('RS-D14-22', [bandOf('עלות מזון', 'foodCost'), bandOf('עלות צוות', 'labour'), bandOf('עלות ראשית', 'primeCost'), bandOf('הוצאות קבועות', 'fixed'), bandOf('רווח', 'profit')].join(' · '))
  await shot(page, '04-actual-column')

  // ---- step 4: the dish price calculator -------------------------------------------------------------------------------------------
  log('4. dish price calculator')
  const calc = async (cost: string): Promise<string> => {
    await page.getByTestId('dpc-cost').fill(cost)
    await page.waitForTimeout(400)
    return `${norm(await page.getByTestId('dpc-net').innerText())} · ${norm(await page.getByTestId('dpc-gross').innerText())}`
  }
  put('RS-D14-23', await calc('16.80'))
  await shot(page, '05-calc-1680')
  put('RS-D14-24', await calc('5.38'))
  await shot(page, '06-calc-538')

  // ---- step 5: close, sales page, reopen, close ----------------------------------------------------------------------------------
  log('5. close the month; sales page; reopen with a reason; close again')
  const closeNow = async (): Promise<void> => {
    await page.getByTestId('mp-close').click()
    await page.locator('[role=dialog], [role=alertdialog], .c-modal, .c-dialog').getByRole('button', { name: 'סגירת חודש' }).click()
    await page.getByTestId('mp-closed-on').waitFor({ timeout: 20_000 })
    await page.waitForTimeout(800)
  }
  const actions = async (): Promise<string[]> => ((await monthDoc(token))?.history ?? []).map((h) => h.action)
  let acts = await actions()
  if (!acts.includes('closed')) await closeNow()
  acts = await actions()
  await page.goto(`/restaurant-menu/sales`)
  await page.waitForTimeout(3000)
  put('RS-D14-26', norm(await page.locator('body').innerText()).match(/החודש נסגר ב־[\d.]+; העלויות קפואות/)?.[0] ?? null)
  await shot(page, '07-sales-closed')
  await page.goto(`/monthly-plan?month=${MONTH}`)
  await page.getByTestId('mp-figures').waitFor({ timeout: 30_000 })
  await page.waitForTimeout(1200)
  if (acts.length < 3) {
    if (acts.length === 1) {
      await page.getByTestId('mp-reopen-reason').fill('תיקון עלות צוות')
      await page.getByTestId('mp-reopen').click()
      await page.waitForTimeout(1800)
      await shot(page, '08-reopened')
    }
    await closeNow()
  }
  closed = true
  acts = await actions()
  const hist = (await page.getByTestId('mp-history-row').allInnerTexts()).map(norm)
  put('RS-D14-25', `${norm(await page.getByTestId('mp-closed').innerText().catch(() => ''))} · ${norm(await page.getByTestId('mp-closed-on').innerText())}`)
  put('RS-D14-27', `${hist.length} שורות: ${hist.join(' | ')}`)
  notes.push(`history actions: ${JSON.stringify(acts)}`)
  await shot(page, '09-closed-history')
  const frozen = ((await call('GET', '/data/dishSalesMonths', { token })).data as Array<{ month: string; frozen?: { dishes?: Array<{ name: string; costPerPortion: number | null; costSource: string }> } }>).find((m) => m.month === MONTH)?.frozen?.dishes ?? []
  notes.push(`frozen dishes (cost per portion): ${frozen.map((d) => `${d.name}=${d.costPerPortion}`).join('; ')}; without a cost although built from components: ${frozen.filter((d) => d.costSource === 'components' && d.costPerPortion === null).length}`)

  // ---- step 6: accounting export (file) ------------------------------------------------------------------------------------------
  log('6. accounting export 01/12/2026-31/12/2026')
  await page.goto('/inventory/invoices')
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: 'ייצוא לרואה החשבון' }).click()
  notes.push(`export dialog default period: ${await page.locator('#export-from').inputValue()} - ${await page.locator('#export-to').inputValue()}`)
  await page.locator('#export-from').fill('01/12/2026')
  await page.locator('#export-from').press('Tab')
  await page.locator('#export-to').fill('31/12/2026')
  await page.locator('#export-to').press('Tab')
  await page.locator('#export-code-purchases').fill('6000')
  await page.locator('#export-code-vat').fill('1300')
  await page.locator('#export-code-supplier').fill('2000')
  await page.waitForTimeout(800)
  const dialogLine = norm(await page.locator('[role=dialog]').first().innerText())
  const counts = dialogLine.match(/\d+ חשבוניות בקובץ · \d+ הושמטו · \d+ לבדיקה/)?.[0] ?? ''
  put('RS-D14-32', `${counts.match(/(\d+) הושמטו/)?.[0] ?? ''} · ${counts.replace(/ · \d+ הושמטו/, '')}`)
  await shot(page, '10-export-dialog')
  const [csvDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'הורדת קובץ' }).click()])
  const csvPath = join(EVIDENCE, 'exports', csvDownload.suggestedFilename())
  await csvDownload.saveAs(csvPath)
  const csv = readFileSync(csvPath, 'utf8')
  put('RS-D14-28', journalOf(csv, '40517'))
  put('RS-D14-29', journalOf(csv, '40688'))
  put('RS-D14-30', journalOf(csv, '77310'))
  const csvRows = csv.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).slice(1).map((l) => l.split(','))
  const sumCol = (role: string, col: number): string => (csvRows.filter((c) => c[5] === role).reduce((s, c) => s + Math.round(Number(c[col]) * 100), 0) / 100).toFixed(2)
  put('RS-D14-31', `purchases ${sumCol('purchases', 7)} · input VAT ${sumCol('input_vat', 7)} · supplier credit ${sumCol('supplier', 8)} (sum of the file rows)`)
  notes.push(`accounting file ${csvDownload.suggestedFilename()}: ${csvRows.length} rows`)
  await page.getByRole('button', { name: 'ביטול' }).first().click()

  // ---- step 7: waste export (file) -----------------------------------------------------------------------------------------------
  log('7. waste report, last 30 days, "ייצוא לאקסל"')
  await page.goto('/inventory/waste')
  await page.waitForTimeout(3000)
  await page.getByRole('button', { name: '30 יום' }).click()
  await page.waitForTimeout(1500)
  const wasteScreen = norm(await page.locator('body').innerText()).match(/עלות כוללת: ₪[\d,.]+/)?.[0] ?? ''
  await page.getByRole('button', { name: 'ייצוא', exact: true }).click()
  await page.getByRole('button', { name: 'ייצוא לאקסל' }).waitFor({ timeout: 15_000 })
  await shot(page, '11-waste-preview')
  const [wasteDownload] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'ייצוא לאקסל' }).click()])
  const wastePath = join(EVIDENCE, 'exports', wasteDownload.suggestedFilename())
  await wasteDownload.saveAs(wastePath)
  const wasteSheets = await xlsxText(wastePath)
  const wasteAll = wasteSheets['כל הרישומים'] ?? []
  const totalRow = wasteAll.find((r) => r.startsWith('עלות כוללת')) ?? ''
  put('RS-D14-33', totalRow ? `${totalRow.split(' | ').filter(Boolean).join(' ')} (last row of the downloaded Excel; the screen says ${wasteScreen})` : null)
  notes.push(`waste file ${wasteDownload.suggestedFilename()}: sheets ${Object.keys(wasteSheets).join(', ')}`)

  // ---- step 8: recipe export (file) ----------------------------------------------------------------------------------------------
  log('8. recipe export of "פסטה ברוטב עגבניות"')
  const recipes = (await call('GET', '/data/dishes', { token })).data as Array<{ _id: string; nameHebrew?: string }>
  const pasta = recipes.find((r) => r.nameHebrew === 'פסטה ברוטב עגבניות')
  expect(pasta, 'the pasta dish recipe exists').toBeTruthy()
  await page.goto(`/recipe-builder/${pasta!._id}`)
  await page.waitForTimeout(3500)
  const screenCost = norm(await page.locator('body').innerText()).match(/עלות ₪[\d,.]+/)?.[0] ?? ''
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'ייצוא') as HTMLElement | undefined
    b?.click()
  })
  await page.locator('[role=dialog]').waitFor({ timeout: 15_000 })
  await page.locator('[role=dialog]').getByRole('button', { name: 'תצוגה' }).first().click()
  await page.getByRole('button', { name: 'ייצוא לאקסל' }).waitFor({ timeout: 15_000 })
  await shot(page, '12-recipe-preview')
  const previewText = norm(await page.locator('app-export-preview').innerText())
  const [recipeDownload] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'ייצוא לאקסל' }).click()])
  const recipePath = join(EVIDENCE, 'exports', recipeDownload.suggestedFilename())
  await recipeDownload.saveAs(recipePath)
  const recipeSheets = await xlsxText(recipePath)
  const recipeRows = Object.values(recipeSheets).flat()
  const costRow = recipeRows.find((r) => /5\.26/.test(r) && !/^(ספגטי|רוטב|גבינת|שמן)/.test(r))
  put('RS-D14-34', costRow ?? null)
  notes.push(`recipe file ${recipeDownload.suggestedFilename()}: ${recipeRows.length} rows; screen cost ${screenCost}; preview mentions a total: ${/סה״כ|עלות כוללת|עלות מנה/.test(previewText)}; rows: ${recipeRows.slice(5, 11).join(' / ')}`)

  // ---- step 9: dashboard, report, counters ---------------------------------------------------------------------------------------
  log('9. dashboard, report, usage counters')
  await page.goto('/dashboard')
  await page.waitForTimeout(3500)
  const dash = norm(await page.locator('body').innerText())
  const tile = (label: string): string => dash.match(new RegExp(`${label}\\s*(\\d+)`))?.[1] ?? '?'
  put('RS-D14-35', `${tile('סה"כ מוצרים')} סה"כ מוצרים · ${tile('סה"כ מתכונים/מנות')} סה"כ מתכונים/מנות · ${tile('מלאי נמוך')} מלאי נמוך`)
  const riseCard = dash.match(/מחירים שעלו ב-\d+ הימים האחרונים(.*?)(?:הכנת לקוחות|סה"כ מוצרים)/)?.[1] ?? ''
  const riseRows = (riseCard.match(/[+-]\d+(?:\.\d+)?%/g) ?? []).length
  put('RS-D14-36', `${riseRows} שורות (מחירים שעלו)`)
  await shot(page, '13-dashboard')
  await page.goto('/report')
  await page.waitForTimeout(3000)
  const report = norm(await page.locator('body').innerText())
  put('RS-D14-37', report.match(/עוד אין אירועים[^|]*/)?.[0]?.trim() ?? report.slice(-200))
  notes.push(`report has a percent or average: ${/\d+(\.\d+)?%/.test(report)}`)
  await shot(page, '14-report')
  await page.goto('/settings?tab=business')
  await page.waitForTimeout(3000)
  const settings = norm(await page.locator('body').innerText())
  put('RS-D14-38', `${settings.match(/נוצלו \d+ מתוך \d+ קריאות AI/)?.[0] ?? ''} · ${settings.match(/סריקות חשבוניות החודש: \d+ \([^)]*\)/)?.[0] ?? ''}`)
  await shot(page, '15-settings-usage')
  await page.goto('/settings?tab=usage')
  await page.waitForTimeout(2500)
  notes.push(`usage tab: ${norm(await page.locator('body').innerText()).match(/קריאות AI \d+ סריקות חשבוניות \d+/)?.[0]}`)

  // ---- step 10: sign out, sign in, the same numbers ------------------------------------------------------------------------------
  log('10. sign out and in; the numbers stay')
  const signature = async (p: Page): Promise<string> => {
    await p.goto(`/monthly-plan?month=${MONTH}`)
    await p.getByTestId('mp-figures').waitFor({ timeout: 30_000 })
    await p.waitForTimeout(1500)
    const f = await figures(p)
    const h = (await p.getByTestId('mp-history-row').allInnerTexts()).map(norm).join('|')
    await p.goto('/restaurant-menu/sales')
    await p.waitForTimeout(2500)
    const banner = norm(await p.locator('body').innerText()).match(/החודש נסגר ב־[\d.]+; העלויות קפואות/)?.[0] ?? ''
    return JSON.stringify({ f, h, banner })
  }
  const before = await signature(page)
  await page.evaluate(() => {
    ;([...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'התנתקות' || b.textContent?.trim() === 'התנתקות') as HTMLElement | undefined)?.click()
  })
  await page.waitForURL(/welcome/, { timeout: 20_000 })
  await signIn(page, OWNER, [readinessPassword(OWNER)])
  const after = await signature(page)
  put('RS-D14-39', before === after ? 'same numbers after sign-out and sign-in (figures, closed state, history rows, sales banner)' : `DIFFERENT after sign-in: ${before.slice(0, 200)} vs ${after.slice(0, 200)}`)

  // ---- step 11: staff look (the manager) -----------------------------------------------------------------------------------------
  log('11. staff (manager): pages, export, server refusals')
  const mgr = await browser.newContext({ baseURL: APP, locale: 'he-IL', timezoneId: 'Asia/Jerusalem' })
  const mp = await mgr.newPage()
  const base = readinessPassword(MANAGER)
  const used = await signIn(mp, MANAGER, [base, `${base}x`])
  const staff: Record<string, string> = {}
  for (const path of [`monthly-plan?month=${MONTH}`, 'report', 'settings', 'restaurant-menu', 'restaurant-menu/sales', 'inventory/invoices']) {
    await mp.goto(`/${path}`)
    await mp.waitForTimeout(2500)
    const t = norm(await mp.locator('body').innerText())
    staff[path] = `${new URL(mp.url()).pathname} · shekel signs ${(t.match(/₪/g) ?? []).length} · export buttons: ${await mp.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /ייצוא/.test(`${b.textContent}${b.getAttribute('aria-label')}`)).length)} · ${t.match(/[^|]*(זמין|אין הרשאה)[^|]*/)?.[0]?.slice(-60) ?? ''}`
  }
  await mp.goto('/inventory/waste')
  await mp.waitForTimeout(2500)
  await mp.getByRole('button', { name: '30 יום' }).click()
  await mp.getByRole('button', { name: 'ייצוא', exact: true }).click()
  await mp.getByRole('button', { name: 'ייצוא לאקסל' }).waitFor({ timeout: 15_000 })
  const staffPreview = norm(await mp.locator('app-export-preview').innerText())
  staff['waste export preview'] = `shekel signs ${(staffPreview.match(/₪/g) ?? []).length} · has a cost column: ${/עלות/.test(staffPreview)}`
  await shot(mp, '16-staff-waste-preview')
  const mtoken = (await login(MANAGER, used)).data.token as string
  for (const [m, p, body] of [['GET', `/month-plans/${MONTH}`], ['POST', '/month-plans/2099-01/close', {}], ['POST', '/month-plans/2099-01/reopen', { reason: 'staff probe' }]] as Array<[string, string, unknown?]>) {
    const r = await call(m, p, { token: mtoken, body })
    staff[`${m} ${p}`] = `${r.status} ${JSON.stringify(r.data).slice(0, 80)}`
  }
  notes.push(`staff look: ${JSON.stringify(staff)}`)
  await mgr.close()

  writeFileSync(join(EVIDENCE, 'network-writes-rs-d14.txt'), traffic.join('\n'))
  writeFileSync(join(EVIDENCE, 'notes-rs-d14.txt'), notes.join('\n'))
  for (const n of notes) log(`NOTE ${n.slice(0, 600)}`)
  writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  const results = compare(loadTruth('D14'), readings)
  writeFileSync(join(EVIDENCE, 'check-rs-d14.json'), JSON.stringify(results, null, 2))
  const pass = results.filter((r) => r.result === 'pass').length
  const fail = results.filter((r) => r.result === 'fail')
  for (const f of fail) log(`FAIL ${f.id}: expected "${f.expected}" shown "${f.shown ?? ''}" ${f.why}`)
  log(`CHECK: pass=${pass} fail=${fail.length} rule-missing=${results.filter((r) => r.result === 'rule-missing').length} not-read=${results.filter((r) => r.result === 'not-read').length}`)
  expect(results.filter((r) => r.result === 'not-read').length, 'every truth row was read').toBe(0)
})
