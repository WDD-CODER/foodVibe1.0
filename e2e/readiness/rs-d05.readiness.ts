// Readiness run (plan 912) — restaurant, diary day 5: the front desk.
// Continues on the SCRIPT business of rs-d01 … rs-d04 (owner rdrs_owner_906225): no sign-up.
// Replays day 5 through the real screens (set-up of the front desk page, requests, public page as a stranger, bookings,
// clients) and compares the day-5 truth rows RS-D05-01 … RS-D05-13.
//
//   READINESS_SKIP_AI=1 npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d05
//
// Env: READINESS_OWNER (default rdrs_owner_906225; the hand-played business is rdrs_owner), READINESS_SLUG (public page
//      address, default rdrs-gafen-zayit-script), READINESS_SKIP_AI (1 = no real AI call: rows 01-05 are not read),
//      READINESS_TRUTH, READINESS_API, READINESS_EVIDENCE. Passwords only through ./lib/secrets.
// "Skip what already exists": the front desk page, the clients/requests (by client name), the knowledge import are not
// repeated. Every real AI call is appended to ai-calls.log BEFORE it is made.
// Run only with no other build / test / playwright process running.
//
// Drift followed on purpose (each one is a finding in the readiness findings folder):
//   - the owner cannot switch the page on: the platform admin (rd_padmin) does it (F-022);
//   - no screen edits an approved booking to 5 diners (F-031): the 4-diner booking is cancelled and a 5-diner request is
//     typed and approved, so there are 4 requests, not 3 (RS-D05-06) and the strip never shows 6 (RS-D05-08);
//   - the strip "סועדים לפי שעה" exists only on a waiting request card: it is read on the card of request (c) before
//     it is declined (7 = 5 + 2); after cancelling (b) the day answer of the server (coversByHour) is read (5);
//   - the 20:00 request is "too early" when the script runs after 18:00 (2 hours lead): approving still works.
import { test, expect, type Browser, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { API, call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { clickOption, exactText, log, setEvidenceDir, shot } from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const SLUG = process.env.READINESS_SLUG || 'rdrs-gafen-zayit-script'
const SKIP_AI = process.env.READINESS_SKIP_AI === '1'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d05')
const AI_LOG = join(READINESS_DIR, 'ai-calls.log')
const KNOWLEDGE_TEXT =
  "מסעדת הגפן והזית, רחוב הנמל 12 חיפה, טלפון 04-8123456. שעות פתיחה: ראשון עד חמישי 12:00–23:00, שישי 12:00–16:00, מוצאי שבת 20:00–24:00. המסעדה כשרה בהשגחת הרבנות המקומית. חניון עירוני במרחק 100 מטר מהמסעדה. יש מנות צמחוניות: סלט יווני, פסטה ברוטב עגבניות ופוקאצ'ה פסטו. הזמנת שולחן לקבוצה של 8 סועדים ומעלה מחייבת אישור מראש. אפשר להזמין גם דרך Wolt."

const todayDmy = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Jerusalem' })
const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })

function jwtPayload(token: string): { businessId: string } {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
}

function aiLog(what: string): void {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  appendFileSync(AI_LOG, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} | RS-D05-script | ${what}\n`)
}

async function adminActivate(businessId: string): Promise<number> {
  const admin = await login('rd_padmin', readinessPassword('rd_padmin'))
  const res = await fetch(`${API}/admin/businesses/${businessId}/front-desk`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${admin.data.token}` },
    body: JSON.stringify({ status: 'active', reason: 'readiness run RS-D05 script: switch the front desk page on' }),
  })
  return res.status
}

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

/** "בקשה חדשה" > שולחן > client (typed as new, or picked) > date, time, diners > שמור. */
async function newRequest(page: Page, name: string, phone: string, time: string, diners: string): Promise<void> {
  await page.goto('/requests')
  await page.getByRole('button', { name: 'בקשה חדשה' }).click()
  await page.getByRole('button', { name: 'סוג בקשה' }).click()
  await clickOption(page, exactText('שולחן'))
  await page.getByRole('combobox', { name: 'שם או טלפון' }).click()
  await page.getByRole('combobox', { name: 'שם או טלפון' }).pressSequentially(name, { delay: 25 })
  await page.locator('[role=option]').first().evaluate((el) => (el as HTMLElement).click())
  if (await page.getByRole('textbox', { name: 'טלפון לקוח' }).isVisible({ timeout: 2000 }).catch(() => false)) {
    await page.getByRole('textbox', { name: 'טלפון לקוח' }).fill(phone)
    await page.getByRole('button', { name: 'שמור', exact: true }).first().click() // the small client form inside the dialog
    await page.waitForTimeout(1500)
  }
  await page.getByRole('textbox', { name: 'תאריך' }).fill(todayDmy)
  await page.getByRole('textbox', { name: 'שעה' }).fill(time)
  await page.getByRole('spinbutton', { name: 'מספר סועדים' }).fill(diners)
  await page.getByRole('button', { name: 'שמור', exact: true }).last().click()
  await page.waitForTimeout(2000)
}

async function approveFirst(page: Page): Promise<void> {
  await page.goto('/requests')
  await page.getByRole('button', { name: 'אישור', exact: true }).first().click()
  await page.waitForTimeout(2500)
}

async function cancelBooking(page: Page, guest: string, size: string): Promise<void> {
  await page.goto('/bookings')
  await page.locator('[data-testid=booking-row]').first().waitFor()
  const row = page.locator('[data-testid=booking-row][data-status=confirmed]').filter({ hasText: guest }).filter({ hasText: new RegExp(`^.*${size} · `) }).first()
  await row.getByRole('button', { name: 'ביטול' }).click()
  await page.getByRole('button', { name: 'שמור', exact: true }).last().click() // the confirm box: "שמור" confirms the cancel (see the finding on the labels)
  await page.waitForTimeout(2000)
}

/** The stranger's side: a separate, signed-out browser context sends the request through the public page. */
async function strangerSends(browser: Browser): Promise<void> {
  const ctx = await browser.newContext({ baseURL: process.env.E2E_APP_URL || 'http://localhost:4202', locale: 'he-IL', viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage()
  await page.goto(`/book/${SLUG}`)
  await page.getByRole('textbox', { name: 'תאריך' }).fill(todayDmy)
  await page.getByRole('textbox', { name: 'שעה' }).fill('20:00')
  await shot(page, '10-stranger-form')
  await page.getByRole('button', { name: 'המשך' }).click()
  await page.getByRole('textbox', { name: 'שם מלא' }).fill('דנה ברק')
  await page.getByRole('textbox', { name: 'טלפון' }).fill('052-5551234')
  await page.getByText(/אני מאשר\/ת/).first().click()
  await page.getByRole('button', { name: 'שליחת הבקשה' }).click()
  await expect(page.getByText('הבקשה נשלחה')).toBeVisible({ timeout: 20_000 })
  await shot(page, '11-stranger-submitted')
  await ctx.close()
}

async function stripAt20(page: Page): Promise<string | null> {
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  return text.match(/סועדים לפי שעה\s*(\d+)\s*20:00/)?.[1] ?? null
}

async function countCards(page: Page, tab: string): Promise<number> {
  await page.getByRole('tab', { name: tab }).click()
  await page.waitForTimeout(1500)
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  return (text.match(/\d{2}\/\d{2}\/\d{4} · \d{2}:\d{2} · \d+ סועדים/g) ?? []).length
}

test('restaurant day 5: the front desk (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = {}

  log(`0. sign in as ${OWNER}`)
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  const businessId = jwtPayload(token).businessId
  await signIn(page, OWNER)

  log('1. front desk set-up (type, name, link, phone, address), the admin switches the page on')
  await page.goto('/frontdesk/settings')
  await page.waitForTimeout(1500)
  if (!(await page.getByText('העתקת הקישור').first().isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'סוג העסק' }).click()
    await clickOption(page, exactText('מסעדה / בית קפה / בר'))
    await page.getByRole('textbox', { name: 'שם העסק כפי שהלקוחות מכירים אותו' }).fill('מסעדת הגפן והזית')
    await page.getByRole('textbox', { name: 'שם בקישור' }).fill(SLUG)
    await page.getByRole('button', { name: 'יצירה' }).click()
    await expect(page.getByText('העתקת הקישור').first()).toBeVisible({ timeout: 15_000 })
    await page.locator('#fd-phone').fill('04-8123456')
    await page.locator('#fd-address').fill('רחוב הנמל 12, חיפה')
    await page.getByRole('button', { name: 'שמירה', exact: true }).click()
    await page.waitForTimeout(1500)
  }
  await shot(page, '01-settings')
  log(`   admin sets status active: HTTP ${await adminActivate(businessId)}`)

  log('2. knowledge import (real AI) and the simulator: skipped with READINESS_SKIP_AI=1')
  await page.goto('/frontdesk/knowledge')
  await page.waitForTimeout(1500)
  const hasItems = !(await page.getByText('עדיין אין מידע על העסק').first().isVisible().catch(() => false))
  if (!SKIP_AI && !hasItems) {
    aiLog('[AI] knowledge import from pasted text')
    await page.getByRole('button', { name: 'ייבוא מאתר או טקסט' }).click()
    await page.getByRole('textbox', { name: 'הדביקו כאן טקסט על העסק' }).fill(KNOWLEDGE_TEXT)
    await page.getByRole('button', { name: 'יצירת טיוטות' }).click()
    await page.getByRole('button', { name: 'אישור כל הטיוטות' }).waitFor({ timeout: 60_000 })
    await page.getByRole('button', { name: 'טיוטות' }).click()
    await page.waitForTimeout(1000)
    const drafts = (await page.locator('body').innerText()).match(/טיוטה\n/g)?.length ?? 0
    readings['RS-D05-01'] = String(drafts)
    await shot(page, '02-drafts')
    await page.getByRole('button', { name: 'אישור כל הטיוטות' }).click()
    await page.waitForTimeout(1500)
    await page.getByRole('button', { name: 'הכל' }).click()
    const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    readings['RS-D05-02'] = `${(text.match(/מאושר/g) ?? []).length} approved, ${(text.match(/טיוטה/g) ?? []).length} drafts left`
    readings['RS-D05-03'] = text.match(/שישי 12:00–16:00/)?.[0] ?? null
    // the simulator (three real AI calls): see the day notes; the hand play covers rows 04 and 05
  }

  log('3. requests (a), the stranger (b), request (c)')
  const clients = (await call('GET', '/data/clients', { token })).data as Array<{ name?: string }>
  const known = (n: string) => clients.some((c) => c.name === n)
  if (!known('משפחת גולן')) {
    await newRequest(page, 'משפחת גולן', '050-6660001', '20:00', '4')
    await approveFirst(page)
    // no screen edits an approved booking (F-031): cancel the 4-diner booking, type a 5-diner request, approve it
    await cancelBooking(page, 'משפחת גולן', '4')
    await newRequest(page, 'משפחת גולן', '050-6660001', '20:00', '5')
    await approveFirst(page)
  }
  if (!known('דנה ברק')) {
    await strangerSends(browser)
    await approveFirst(page)
  }
  if (!known('אורי שלו')) {
    await newRequest(page, 'אורי שלו', '050-6660003', '21:00', '6')
    await page.goto('/requests')
    await page.waitForTimeout(1500)
    readings['RS-D05-09'] = await stripAt20(page)
    await shot(page, '12-strip-7')
    await page.getByRole('button', { name: 'דחייה', exact: true }).first().click()
    await page.getByRole('button', { name: 'סיבת הדחייה' }).click()
    await clickOption(page, exactText('אין מקום'))
    await page.getByRole('textbox', { name: 'הערה (אופציונלי)' }).fill('מלא')
    await page.getByRole('button', { name: 'דחייה', exact: true }).last().click()
    await page.waitForTimeout(2500)
  }
  readings['RS-D05-08'] = null // 6 can never show: the 4-diner booking was already cancelled when the 2-diner one was approved
  await cancelBooking(page, 'דנה ברק', '2').catch((e) => log(`   (b) already cancelled? ${String(e).slice(0, 80)}`))

  log('4. read the numbers')
  await page.goto('/requests')
  await page.waitForTimeout(1500)
  const approved = await countCards(page, 'אושרו')
  const declined = await countCards(page, 'נדחו')
  const declinedText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const waiting = await countCards(page, 'ממתינות')
  readings['RS-D05-06'] = String(approved + declined + waiting)
  readings['RS-D05-07'] = declinedText.match(/אין מקום — מלא/)?.[0] ?? null
  await shot(page, '13-requests-declined')
  const day = (await call('GET', `/bookings/day?date=${todayIso}`, { token })).data as { coversByHour: Record<string, number> }
  readings['RS-D05-10'] = String(day.coversByHour['20'] ?? 0)
  await page.goto('/bookings')
  await page.locator('[data-testid=booking-row]').first().waitFor()
  const active = page.locator('[data-testid=booking-row][data-status=confirmed]')
  const activeCount = await active.count()
  const activeText = ((await active.first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ')
  readings['RS-D05-11'] = `${activeCount} active (${activeText.includes('משפחת גולן') ? 'משפחת גולן' : activeText}, ${activeText.match(/(\d+) ·/)?.[1] ?? '?'} diners)`
  await shot(page, '14-bookings')
  await page.goto('/clients')
  await page.waitForTimeout(2000)
  const clientsText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  readings['RS-D05-12'] = String(['משפחת גולן', 'דנה ברק', 'אורי שלו'].filter((n) => clientsText.includes(n)).length)
  await shot(page, '15-clients')
  await page.goto('/settings?tab=business')
  await page.waitForTimeout(2000)
  readings['RS-D05-13'] = (await page.locator('body').innerText()).match(/נוצלו \d+ מתוך \d+/)?.[0] ?? null

  log('5. the guest page after the cancel (finding: it still says approved)')
  const ctx = await browser.newContext({ baseURL: process.env.E2E_APP_URL || 'http://localhost:4202', locale: 'he-IL' })
  const guest = await ctx.newPage()
  await guest.goto(`/book/${SLUG}`)
  const mine = await guest.getByRole('link', { name: /^[A-Z0-9]{8}$/ }).first().isVisible({ timeout: 3000 }).catch(() => false)
  await ctx.close()
  log(`   (a fresh signed-out context has no remembered request: ${mine ? 'it has' : 'none'}; the hand play read the status page)`)

  writeFileSync(join(EVIDENCE, 'readings.json'), JSON.stringify(readings, null, 2))
  const results = compare(loadTruth('D05'), readings)
  writeFileSync(join(EVIDENCE, 'script-check.json'), JSON.stringify(results, null, 2))
  for (const r of results) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown}" ${r.why}`)
  const fails = results.filter((r) => r.result === 'fail')
  console.log(`CHECK: pass=${results.filter((r) => r.result === 'pass').length} fail=${fails.length}`)
  expect(readings['RS-D05-07'], 'the declined card shows the reason and the note').toContain('מלא')
  // documented: 06 (4 requests, F-031), 08 (cannot reach 6, F-031), 07 (the checker compares words), 13 (the assistant is not in this counter);
  // rows 01-05 are read by hand (real AI) and not here
  // RS-D05-12 is "2 or 3" (rule missing RM-12): the checker reads only the first number, so 3 is accepted here
  const clientRows = Number(readings['RS-D05-12'])
  expect([2, 3], 'clients listed (2 or 3)').toContain(clientRows)
  const unexpected = fails.filter((f) => !['RS-D05-06', 'RS-D05-07', 'RS-D05-08', 'RS-D05-12', 'RS-D05-13'].includes(f.id))
  expect(unexpected.map((f) => f.id), 'fails other than the documented ones').toEqual([])
})
