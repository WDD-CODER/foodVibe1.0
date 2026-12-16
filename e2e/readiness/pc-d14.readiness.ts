// Readiness run (plan 912) — private chef, diary day 14 (14/12): close E3 ("סיים אירוע"), dashboard "ביצועים", full report,
// accounting export, Excel export + quote of E3, data check, settings usage, sign out and in, staff look.
// Continues on the SCRIPT business of pc-d01 (owner rdpc_noam_43795302, staff rdpc_serve_43795302 in logins.local.md): no sign-up, no AI.
// Compares every number of the day-14 truth table (PC-D14-01 … PC-D14-28).
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d14 --output=<own scratch folder>
//
// Env: READINESS_OWNER, READINESS_STAFF, READINESS_PW_<USER> or the local logins file (lib/secrets.ts), READINESS_TRUTH,
//      READINESS_API, READINESS_EVIDENCE, READINESS_REPORT.
// Skip-what-exists guards: E3 already "finished" is not closed again (the closing dialog is read locked); the opening-details
// banner is skipped only when it is shown. No AI step on this day; no email is sent.
//
// Drift followed on purpose (each is a finding or a note in the readiness folder):
//   - the dashboard hides "ביצועים" behind the opening-details banner until "דלג" is pressed (finding F-078);
//   - the closing dialog's "planned" column is the plan snapshot of the moment E3 went to "הזמנות" (261.20 / 301.20), not the
//     order cards (239.20 / 208.00) the truth uses (F-059 / F-060 / F-073 family);
//   - the accounting export has no preview: the rows 21-25 are read from the downloaded file (saved in the evidence folder);
//   - the diary's "איכות נתונים" is the button "בדיקת נתונים" on the product list;
//   - the diary's "Excel export of E3" is "ייצוא" on the row "הכל" of "צ׳קליסט והדפסות" (one workbook); the file has no dish cost.
import { test, expect, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { log, setEvidenceDir, shot } from './lib/ui'

const OWNER = process.env.READINESS_OWNER || 'rdpc_noam_43795302'
const STAFF = process.env.READINESS_STAFF || 'rdpc_serve_43795302'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-pc-d14')
const APP = process.env.E2E_APP_URL || 'http://localhost:4202'
const E3_NAME = 'ארוחת אירוסין - משפחת מזרחי'
const PAID: Array<[string, string]> = [
  ['ירקות השוק של מוטי', '250'],
  ['סיטונאות אלון', '230'],
  ['הקצב של בן-דוד', '400'],
  ['דגי הנמל', '792'],
]

interface EventDoc { _id: string; name?: string; stage?: string; closing?: { purchases?: Array<{ amount?: number }>; finishedAt?: number } }

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

/** A visible button by its text, clicked through the page (sticky bars cover some buttons for a real mouse click). */
async function clickText(page: Page, text: string, exact = true): Promise<void> {
  const found = await page.evaluate(
    ({ text, exact }) => {
      const all = [...document.querySelectorAll('button')].filter((x) => (x as HTMLElement).offsetParent && (exact ? x.textContent?.trim() === text : x.textContent?.trim().startsWith(text)))
      const b = all[all.length - 1]
      if (!b) return false
      ;(b as HTMLElement).click()
      return true
    },
    { text, exact },
  )
  if (!found) throw new Error(`no visible button "${text}"`)
}

const flat = (s: string): string => s.replace(/\s+/g, ' ').trim()

async function findEvent(token: string, name: string): Promise<EventDoc> {
  const e = ((await call('GET', '/data/menuEvents', { token })).data as EventDoc[]).find((x) => x.name === name)
  if (!e) throw new Error(`event ${name} not found`)
  return e
}
async function getEvent(token: string, id: string): Promise<EventDoc> {
  return (await call('GET', `/data/menuEvents/${id}`, { token })).data as EventDoc
}

async function openEvent(page: Page, id: string): Promise<void> {
  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('textbox', { name: 'שם התפריט...' }).waitFor()
  await page.waitForTimeout(2500)
}

const dialogText = async (page: Page): Promise<string> => flat(await page.locator('[role=dialog], .c-modal').first().innerText())

/** "<supplier> ₪261.20 [-4.3% (₪-11.20)]" of one supplier row of the closing dialog, with the paid box value. */
function supplierRow(dialog: string, name: string, paid: string): string {
  const i = dialog.indexOf(name)
  const rest = dialog.slice(i + name.length)
  const planned = rest.match(/₪[\d,.]+/)?.[0] ?? ''
  const diff = rest.slice(0, 80).match(/-?\d+(?:\.\d+)?% \(₪-?[\d,.]+\)/)?.[0] ?? ''
  return flat(`${name} ${planned} שולם בפועל ${paid} ${diff}`)
}

/** Reads the csv rows of the accounting export file: purchases / input VAT / supplier credit of one document number. */
function journalOf(csv: string, documentNo: string): string | null {
  const rows = csv.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).slice(1).map((l) => l.split(','))
  const mine = rows.filter((c) => c[2] === documentNo)
  if (!mine.length) return null
  const get = (role: string, col: number): string => mine.find((c) => c[5] === role)?.[col] ?? '0.00'
  const money = (n: string): string => `₪${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  return `purchases ${money(get('purchases', 7))} · input VAT ${money(get('input_vat', 7))} · supplier credit ${money(get('supplier', 8))} (from the downloaded file only; no preview on screen)`
}

test('PC day 14: close E3, dashboard, report, exports, data check, usage, sign out/in, staff look (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  mkdirSync(join(EVIDENCE, 'exports'), { recursive: true })
  const readings: Record<string, string | null> = {}
  const extras: Record<string, unknown> = {}
  const traffic: Array<{ method: string; path: string; status?: number; body?: string }> = []
  page.on('dialog', (d) => d.accept().catch(() => undefined))
  page.on('request', (req) => {
    const u = new URL(req.url())
    if (!u.pathname.startsWith('/api/v1/') || u.pathname.startsWith('/api/v1/auth/') || req.method() === 'GET') return
    traffic.push({ method: req.method(), path: u.pathname, body: (req.postData() ?? '').slice(0, 1200) })
  })
  page.on('response', (res) => {
    const u = new URL(res.url())
    if (!u.pathname.startsWith('/api/v1/') || u.pathname.startsWith('/api/v1/auth/') || res.request().method() === 'GET') return
    const hit = [...traffic].reverse().find((t) => t.path === u.pathname && t.status === undefined)
    if (hit) hit.status = res.status()
  })

  log('0. sign in as the owner')
  const token = (await login(OWNER, readinessPassword(OWNER))).data.token as string
  expect(token, `${OWNER} can log in`).toBeTruthy()
  await signIn(page, OWNER)
  const e3 = await findEvent(token, E3_NAME)
  expect(e3.stage, 'E3 comes from day 13 at "ביצוע" (or already finished)').toMatch(/execution|finished/)

  // ------------------------------------------------------------------ close E3
  log('1. E3: "סגירת אירוע", paid 250 / 230 / 400 / 792, extra purchase 60, "סיים אירוע"')
  await openEvent(page, e3._id)
  await clickText(page, 'סגירת אירוע', false)
  await page.waitForTimeout(1500)
  if (e3.stage !== 'finished') {
    const order = ['דגי הנמל', 'הקצב של בן-דוד', 'ירקות השוק של מוטי', 'סיטונאות אלון']
    const text0 = await dialogText(page)
    const sorted = [...PAID].sort((a, b) => text0.indexOf(a[0]) - text0.indexOf(b[0]))
    expect(sorted.map((p) => p[0]), 'supplier rows in the dialog order').toEqual(order)
    const boxes = page.getByRole('spinbutton', { name: 'שולם בפועל' })
    for (let i = 0; i < sorted.length; i++) await boxes.nth(i).fill(sorted[i][1])
    await clickText(page, 'הוסף קנייה')
    await page.waitForTimeout(500)
    await page.getByRole('textbox', { name: 'חנות' }).fill('מכולת השכונה')
    await page.getByRole('spinbutton', { name: 'סכום' }).fill('60')
    await clickText(page, 'הוסף')
    await page.waitForTimeout(800)
    await shot(page, '01-closing-filled')
    await clickText(page, 'סיים אירוע')
    await page.waitForTimeout(2500)
  } else log('   E3 is already finished: the closing dialog is read locked')
  expect((await getEvent(token, e3._id)).stage, 'E3 is finished').toBe('finished')
  const closing = await dialogText(page)
  await shot(page, '02-closing-dialog-after')
  extras['closingDialog'] = closing
  const paidOf = (n: string): string => PAID.find((p) => p[0] === n)?.[1] ?? ''
  readings['PC-D14-01'] = supplierRow(closing, 'ירקות השוק של מוטי', paidOf('ירקות השוק של מוטי'))
  readings['PC-D14-02'] = supplierRow(closing, 'סיטונאות אלון', paidOf('סיטונאות אלון'))
  readings['PC-D14-03'] = supplierRow(closing, 'הקצב של בן-דוד', paidOf('הקצב של בן-דוד'))
  readings['PC-D14-04'] = supplierRow(closing, 'דגי הנמל', paidOf('דגי הנמל'))
  readings['PC-D14-05'] = null // the dialog has no "actual costs" total line
  readings['PC-D14-06'] = closing.match(/רווח מתוכנן ₪[\d,.]+/)?.[0]?.replace('רווח מתוכנן ', '') ?? null
  readings['PC-D14-07'] = closing.match(/רווח בפועל (?:חלקית )?₪[\d,.]+/)?.[0]?.replace(/רווח בפועל (?:חלקית )?/, '') ?? null
  readings['PC-D14-08'] = closing.match(/הפרש ₪-?[\d,.]+/)?.[0]?.replace('הפרש ', '') ?? null
  readings['PC-D14-09'] = closing.match(/\(נקודות אחוז\)\s*(-?[\d.]+%)/)?.[1] ?? closing.match(/(-?[\d.]+%) סגור/)?.[1] ?? null
  const purchases = (await getEvent(token, e3._id)).closing?.purchases ?? []
  extras['extraPurchasesOnServer'] = purchases
  await clickText(page, 'סגור')
  await page.waitForTimeout(500)

  // ------------------------------------------------------------------ dashboard "ביצועים"
  log('2. dashboard "ביצועים" (the opening-details banner hides it until "דלג")')
  await page.goto('/dashboard')
  await page.waitForTimeout(3000)
  const skip = page.locator('[data-testid=opening-banner-skip]')
  if ((await skip.count()) > 0 && (await skip.first().isVisible())) {
    extras['openingBannerShown'] = true
    await shot(page, '03-dashboard-banner')
    await skip.first().click()
    await page.waitForTimeout(3000)
  }
  const perf = page.locator('[data-testid=business-performance]')
  await perf.waitFor({ timeout: 20_000 })
  const tile = async (key: string): Promise<string> => flat(await page.locator(`[data-testid=stat-${key}]`).first().innerText())
  const tiles = { revenue: await tile('revenue'), closed: await tile('closed'), inquiries: await tile('inquiries'), accuracy: await tile('accuracy') }
  await shot(page, '04-dashboard-performance')
  extras['dashboardTiles'] = tiles
  extras['dashboardText'] = flat(await perf.innerText())
  readings['PC-D14-10'] = tiles.revenue.match(/₪[\d,.]+/)?.[0] ?? null
  readings['PC-D14-11'] = tiles.closed.match(/אירועים שנסגרו\s*(\d+)/)?.[1] ?? null
  readings['PC-D14-12'] = tiles.closed.match(/(\d+%)/)?.[1] ?? null
  readings['PC-D14-13'] = tiles.inquiries.match(/פניות\s*(\d+)/)?.[1] ?? null
  readings['PC-D14-14'] = tiles.accuracy.match(/[-−]?\d+(?:\.\d+)?\s*נקודה בממוצע/)?.[0] ?? null

  // ------------------------------------------------------------------ full report
  log('3. full report')
  await page.locator('[data-testid=report-link]').click()
  await page.waitForURL(/\/report/)
  await page.waitForTimeout(3000)
  const report = flat(await page.locator('body').innerText())
  await shot(page, '05-report')
  extras['reportText'] = report.slice(report.indexOf('דוח העסק'), report.indexOf('דוח העסק') + 700)
  const rep = (label: string): string | null => report.match(new RegExp(`${label} (₪?-?[\\d,.]+%?)`))?.[1] ?? null
  readings['PC-D14-15'] = rep('עלות מזון \\(%\\)')
  readings['PC-D14-16'] = rep('רווח \\(%\\)')
  readings['PC-D14-17'] = rep('רווח לסועד')
  readings['PC-D14-18'] = rep('חריגת ספקים \\(%\\)')
  readings['PC-D14-19'] = rep('הכנסה לאירוע')
  readings['PC-D14-20'] = rep('אירועים עם מחירים חסרים \\(%\\)')

  // ------------------------------------------------------------------ accounting export (file)
  log('4. accounting export 01/12/2026-14/12/2026 (file saved to the evidence folder)')
  await page.goto('/inventory/invoices')
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: 'ייצוא לרואה החשבון' }).click()
  await page.locator('#export-from').fill('01/12/2026')
  await page.locator('#export-from').press('Tab')
  await page.locator('#export-to').fill('14/12/2026')
  await page.locator('#export-to').press('Tab')
  await page.locator('#export-code-purchases').fill('6000')
  await page.locator('#export-code-vat').fill('1300')
  await page.locator('#export-code-supplier').fill('2000')
  await page.waitForTimeout(800)
  const exportDialog = await dialogText(page)
  await shot(page, '06-export-dialog')
  extras['exportDialog'] = exportDialog
  const [csvDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'הורדת קובץ' }).click()])
  const csvPath = join(EVIDENCE, 'exports', csvDownload.suggestedFilename())
  await csvDownload.saveAs(csvPath)
  const csv = readFileSync(csvPath, 'utf8')
  extras['accountingFile'] = { name: csvDownload.suggestedFilename(), rows: csv.split(/\r?\n/).filter(Boolean).length - 1 }
  readings['PC-D14-21'] = journalOf(csv, '40517')
  readings['PC-D14-22'] = journalOf(csv, '7731')
  readings['PC-D14-23'] = journalOf(csv, '2209')
  readings['PC-D14-24'] = journalOf(csv, '51822')
  const sumCol = (role: string, col: number): number =>
    csv.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).slice(1).map((l) => l.split(',')).filter((c) => c[5] === role).reduce((s, c) => s + Number(c[col]), 0)
  const money = (n: number): string => `₪${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  readings['PC-D14-25'] = `purchases ${money(sumCol('purchases', 7))} · input VAT ${money(sumCol('input_vat', 7))} · supplier credit ${money(sumCol('supplier', 8))} (sum of the file rows; the screen shows only ${exportDialog.match(/\d+ חשבוניות בקובץ · \d+ הושמטו · \d+ לבדיקה/)?.[0] ?? '?'})`
  await clickText(page, 'ביטול')

  // ------------------------------------------------------------------ Excel export + quote of E3
  log('5. Excel export of E3 ("הכל" > "ייצוא") and the quote link of E3')
  await openEvent(page, e3._id)
  // the lower sections (quote, prep sheets and exports) are drawn when they scroll into view
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.waitForTimeout(1200)
  }
  await page.waitForTimeout(3000) // the export reads the recipes and products the page loads after the menu
  // the prep-sheet panel is drawn but closed (its text is hidden): the buttons are found by their text content
  const exportButtons = (): Promise<number> => page.evaluate(() => [...document.querySelectorAll('button')].filter((x) => x.textContent?.trim() === 'ייצוא').length)
  // order of the "ייצוא" buttons: by dish, by category, by station, shopping list, all
  expect(await exportButtons(), 'five "ייצוא" buttons in the prep-sheet area').toBe(5)
  const [xlsxDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    page.evaluate(() => ([...document.querySelectorAll('button')].filter((x) => x.textContent?.trim() === 'ייצוא')[4] as HTMLElement).click()),
  ])
  const xlsxPath = join(EVIDENCE, 'exports', xlsxDownload.suggestedFilename())
  await xlsxDownload.saveAs(xlsxPath)
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(xlsxPath)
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
  writeFileSync(join(EVIDENCE, 'exports', 'xlsx-text.json'), JSON.stringify(sheets, null, 2))
  extras['xlsx'] = { name: xlsxDownload.suggestedFilename(), sheets: Object.keys(sheets) }
  const dishSheet = sheets['מנות עיקריות'] ?? []
  const chickenRow = dishSheet.find((r) => r.startsWith('חזה עוף ברוטב עגבניות ואורז')) ?? ''
  readings['PC-D14-26'] = chickenRow ? `${chickenRow} (columns: dish | portions | מחיר מכירה; no cost per portion anywhere in the file)` : null
  const quotes = (await call('GET', `/events/${e3._id}/quotes`, { token })).data as Array<{ token?: string }>
  const qtoken = quotes[0]?.token
  if (qtoken) {
    const pdf = await fetch(`${process.env.READINESS_API?.replace('/api/v1', '') ?? 'http://localhost:3002'}/q/${qtoken}/pdf`)
    const buf = Buffer.from(await pdf.arrayBuffer())
    writeFileSync(join(EVIDENCE, 'exports', 'quote-E3.pdf'), buf)
    extras['quotePdf'] = { status: pdf.status, type: pdf.headers.get('content-type'), bytes: buf.length, startsWithPdf: buf.subarray(0, 5).toString() }
  }

  // ------------------------------------------------------------------ data check, settings
  log('6. "בדיקת נתונים" (the diary says "איכות נתונים"), settings usage, sign out and in')
  await page.goto('/inventory')
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: 'בדיקת נתונים' }).click()
  await page.waitForURL(/\/inventory\/quality/)
  await page.waitForTimeout(3500)
  const quality = flat(await page.locator('body').innerText())
  await shot(page, '07-data-check')
  extras['dataCheck'] = quality.match(/בדיקת נתונים \d+ חוסרים בנתונים \([^)]*\)/)?.[0] ?? quality.slice(0, 300)
  await page.goto('/settings?tab=business')
  await page.waitForTimeout(3000)
  const settings = flat(await page.locator('body').innerText())
  await shot(page, '08-settings-business')
  readings['PC-D14-27'] = settings.match(/סריקות חשבוניות החודש: \d+ \([^)]*\)/)?.[0] ?? null
  readings['PC-D14-28'] = settings.match(/נוצלו \d+ מתוך \d+ קריאות AI/)?.[0] ?? null
  await page.goto('/settings?tab=usage')
  await page.waitForTimeout(2500)
  extras['usageTab'] = flat(await page.locator('body').innerText()).match(/קריאות AI \d+ סריקות חשבוניות \d+/)?.[0] ?? null
  // sign out and in: the data is still there
  await page.getByRole('button', { name: /^התנתקות/ }).first().evaluate((el) => (el as HTMLElement).click())
  await page.waitForURL(/\/welcome/, { timeout: 20_000 })
  await signIn(page, OWNER)
  expect((await getEvent(token, e3._id)).stage, 'E3 is still finished after sign out and in').toBe('finished')
  await openEvent(page, e3._id)
  await shot(page, '09-after-relogin-e3')

  // ------------------------------------------------------------------ staff look (observation)
  log('7. staff (rdpc_serve): dashboard, report, settings, invoices (export button), E3 closing dialog')
  const sctx = await browser.newContext({ baseURL: APP, locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const sp = await sctx.newPage()
  await signIn(sp, STAFF)
  const staff: Record<string, unknown> = {}
  const body = async (): Promise<string> => flat(await sp.locator('body').innerText())
  staff['dashboard'] = { shekel: (await body()).match(/₪[\d,.]+/g) ?? [], text: (await body()).slice(0, 200) }
  await shot(sp, '10-staff-dashboard')
  for (const [label, path] of [['report', '/report'], ['settings', '/settings'], ['invoices', '/inventory/invoices']] as const) {
    await sp.goto(path)
    await sp.waitForTimeout(3000)
    const t = await body()
    const buttons = await sp.locator('button').evaluateAll((els) => (els as HTMLElement[]).filter((e) => e.offsetParent).map((e) => e.textContent?.trim() ?? ''))
    staff[label] = { url: sp.url(), shekel: t.match(/₪[\d,.]+/g) ?? [], exportButton: buttons.includes('ייצוא לרואה החשבון'), head: t.slice(150, 330) }
    await shot(sp, `11-staff-${label}`)
  }
  await sp.goto(`/menu-intelligence/${e3._id}`)
  await sp.waitForTimeout(3500)
  await sp.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === 'סגירת אירוע')
    ;(b as HTMLElement | undefined)?.click()
  })
  await sp.waitForTimeout(1500)
  const sdialog = flat(await sp.locator('[role=dialog], .c-modal').first().innerText().catch(() => ''))
  staff['closingDialog'] = { shekel: sdialog.match(/₪[\d,.]+/g) ?? [], reopenButton: /פתח מחדש/.test(sdialog), head: sdialog.slice(0, 200) }
  await shot(sp, '12-staff-closing')
  writeFileSync(join(EVIDENCE, 'staff-look.json'), JSON.stringify(staff, null, 2))
  await sctx.close()

  const results = compare(loadTruth('D14'), readings)
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ owner: OWNER, readings, results, extras }, null, 2))
  writeFileSync(join(EVIDENCE, 'readings.json'), JSON.stringify(readings, null, 2))
  writeFileSync(join(EVIDENCE, 'script-network.json'), JSON.stringify(traffic, null, 2))
  const bad = results.filter((r) => r.result === 'fail' || r.result === 'not-read')
  for (const r of results.filter((x) => x.result !== 'pass')) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS pc-d14: pass=${results.filter((r) => r.result === 'pass').length} fail=${bad.length} rule-missing=${results.filter((r) => r.result === 'rule-missing').length} of ${results.length}`)
  // Known gaps (kept on purpose, see notes/PC-D14.md):
  //  - 01, 02: the dialog's planned column is the plan snapshot (261.20 / 301.20), the truth uses the order cards (239.20 / 208.00);
  //  - 05: no "actual costs" line in the dialog; 13: the expected cell carries the writer's gloss; 14: the dashboard rounds to a whole
  //    point ("-5") while the report shows -4.7%; 16, 17, 18: the report reads the event's last saved pricing (E2 38.70% instead of the
  //    frozen 38.56%) and the supplier overrun uses the snapshot's planned amounts; 26: the Excel file has no dish cost.
  //  - 08: the dialog writes the loss as "₪-51.60"; rule R-D13 wants "-₪51.60" (a format mismatch, the number is right);
  //  - 27: the script business shows 5 scans, not 4: the aborted scan of the day-12 script run counted (as noted for PC-D12 row 22).
  const known = new Set(['PC-D14-01', 'PC-D14-02', 'PC-D14-05', 'PC-D14-08', 'PC-D14-13', 'PC-D14-14', 'PC-D14-16', 'PC-D14-17', 'PC-D14-18', 'PC-D14-26', 'PC-D14-27'])
  expect(bad.filter((r) => !known.has(r.id)), 'every day-14 number except the known screen gaps matches the truth file').toEqual([])
  if (!existsSync(csvPath)) throw new Error('accounting file missing')
})
