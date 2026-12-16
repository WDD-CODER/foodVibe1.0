// Readiness run (plan 912) — restaurant, diary day 7: receiving goods, the cook ticks the sheet.
// Continues on the SCRIPT business of rs-d01 … rs-d06 (owner rdrs_owner_906225, cook rdrs_cook_906225): no sign-up.
// Replays day 7 through the real screens and compares the day-7 truth rows RS-D07-01 … RS-D07-17.
//
//   READINESS_SKIP_AI=1 npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d07
//
// There is no AI step on day 7 (the flag is accepted and ignored). Passwords only through ./lib/secrets.
// "Skip what already exists": an order that is already "received" is not received again; readings of an earlier run
// are kept in evidence/RS-D07/script-readings.json (outside test-results, which Playwright empties) and merged.
//
// Drift followed on purpose (each one is a finding in the readiness findings folder):
//   - F-037: target levels are not kept after a reload: the six targets are retyped on /inventory/par in the same page
//     session and the order page is opened by its menu link;
//   - F-042: the receiving page shows one credit total only, so the per-line credit RS-D07-02 is read as null;
//   - F-006: the sheet says who ticked by user name, not by display name (RS-D07-14 differs in wording).
import { test, expect, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { log, setEvidenceDir, shot } from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const COOK = process.env.READINESS_COOK || 'rdrs_cook_906225'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d07')
const READINGS_FILE = process.env.READINESS_READINGS || join(READINESS_DIR, 'evidence', 'RS-D07', 'script-readings.json')

const TARGETS: Array<[string, string]> = [
  ['עגבניות', '20'],
  ['תפוחי אדמה', '25'],
  ['מלפפונים', '6'],
  ['חזה עוף טרי', '15'],
  ['בצל יבש', '10'],
  ['בזיליקום טרי', '1'],
]

function norm(t: string): string {
  return t.replace(/\s+/g, ' ').trim()
}

async function signIn(page: Page, user: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'התחברות' }).first().click()
  await page.locator('#auth-name').fill(user)
  await page.locator('#auth-password').fill(readinessPassword(user))
  await page.locator('#auth-password').press('Enter')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
}

function parRow(page: Page, name: string) {
  return page.locator('[data-testid=par-row]').filter({ has: page.locator('[role=cell]').first().getByText(name, { exact: true }) }).first()
}

async function searchPar(page: Page, name: string): Promise<void> {
  await page.getByRole('textbox', { name: 'חיפוש לפי שם' }).fill(name)
  await page.waitForTimeout(1000)
}

test('restaurant day 7: receiving, the cook ticks the sheet (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  const readings: Record<string, string | null> = existsSync(READINGS_FILE) ? JSON.parse(readFileSync(READINGS_FILE, 'utf8')) : {}
  const put = (id: string, v: string | null) => {
    if (v !== null || !(id in readings)) readings[id] = v
    writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  }

  log(`0. sign in as ${OWNER}`)
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await signIn(page, OWNER)

  // ---- step 1: receiving -----------------------------------------------------------------------------------------
  const orders = (await call('GET', '/data/purchaseOrders', { token })).data as Array<{ _id: string; supplierName: string; status: string }>
  const s1 = orders.find((o) => o.supplierName === 'ירקות השרון')
  expect(s1, 'the S1 order of day 6 exists').toBeTruthy()
  const receivingUrl = `/receiving/${s1!._id}`
  if (s1!.status === 'received') {
    log('1. the S1 order is already received: skipped (credit readings come from the first run)')
  } else {
    log('1. receiving the S1 order')
    await page.goto(receivingUrl)
    await page.getByRole('button', { name: 'שמור קבלה' }).waitFor()
    await page.getByRole('textbox', { name: 'התקבל' }).nth(0).fill('0.3') // basil
    // exact: the header button "דיווח על בעיה" also contains the word, and nth(2) then hit the ONION line (first run)
    await page.getByRole('button', { name: 'בעיה', exact: true }).nth(2).click() // cucumbers (third line)
    await page.getByRole('textbox', { name: 'פגום / הוחזר' }).fill('1')
    await page.getByRole('textbox', { name: 'הערה' }).first().fill('פגומים')
    await page.waitForTimeout(600)
    const creditBefore = norm(await page.locator('body').innerText()).match(/זיכוי לקבל:\s*([\d.,]+)/)?.[1] ?? null
    put('RS-D07-01', creditBefore) // only the cucumber line has a problem at this moment
    await shot(page, '01-cucumber-rejected')
    await page.getByText('סגור את ההזמנה עם מה שהגיע', { exact: true }).click()
    await page.waitForTimeout(600)
    put('RS-D07-03', norm(await page.locator('body').innerText()).match(/זיכוי לקבל:\s*([\d.,]+)/)?.[1] ?? null)
    const prices = ['80', '4', '6', '80', '5'] // basil, onion, cucumbers, tomatoes (per crate), potatoes
    for (let i = 0; i < prices.length; i++) await page.getByRole('textbox', { name: 'מחיר בחשבונית' }).nth(i).fill(prices[i])
    await shot(page, '02-before-save')
    await page.getByRole('button', { name: 'שמור קבלה' }).click()
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
  }
  await page.goto(receivingUrl)
  await page.getByText('קבלות קודמות').waitFor()
  await page.waitForTimeout(1500)
  const rec = norm(await page.locator('body').innerText())
  await shot(page, '03-receiving-after')
  if (!('RS-D07-03' in readings) || readings['RS-D07-03'] === null) put('RS-D07-03', rec.match(/זיכוי לקבל:\s*([\d.,]+)/)?.[1] ?? null)
  put('RS-D07-02', null) // F-042: no credit per line on screen
  put('RS-D07-04', rec.includes('התקבלה') ? 'received (התקבלה)' : null)
  const afterBlock = rec.split('קבלות קודמות')[1] ?? ''
  put('RS-D07-15', String((afterBlock.match(/\d+\.\d+\.\d{4}/g) ?? []).length))

  // ---- on hand, below minimum, reorder ----------------------------------------------------------------------------
  await page.goto('/inventory/count')
  await page.getByRole('button', { name: /מתחת למינימום/ }).click()
  await page.waitForTimeout(1500)
  const below = norm(await page.locator('body').innerText())
  const belowTab = below.match(/מתחת למינימום\s*(\d+)/)?.[1] ?? null
  put('RS-D07-11', belowTab)
  await shot(page, '04-below-minimum')

  await page.getByRole('link', { name: 'כמויות יעד' }).click()
  await page.getByRole('button', { name: 'כל הימים' }).click()
  const onHand: Record<string, string> = {}
  for (const [name, target] of TARGETS) {
    await searchPar(page, name)
    const row = parRow(page, name)
    await row.waitFor()
    const text = norm(await row.innerText())
    onHand[name] = text.match(/(\d[\d.]*)\s*ק"ג\s*·\s*נספר/)?.[1] ?? ''
    const box = row.getByTestId('par-target')
    await box.fill(target)
    await box.press('Tab')
    await page.waitForTimeout(900)
  }
  await shot(page, '05-par-on-hand')
  const kg = (n: string) => (onHand[n] ? `${onHand[n]} ק"ג` : null)
  put('RS-D07-05', kg('עגבניות'))
  put('RS-D07-06', kg('תפוחי אדמה'))
  put('RS-D07-07', kg('מלפפונים'))
  put('RS-D07-08', kg('בצל יבש'))
  put('RS-D07-09', kg('בזיליקום טרי'))
  put('RS-D07-10', kg('חזה עוף טרי'))

  await page.getByRole('link', { name: 'הזמנה לפי המלאי' }).click()
  await page.waitForTimeout(2500)
  const reorder = norm(await page.locator('body').innerText())
  await shot(page, '06-reorder')
  const toOrder = (name: string): string | null => {
    const m = reorder.match(new RegExp(`${name}\\s*רמה:[^]*?להזמין\\s*([\\d.]*)\\s*ק"ג`))
    return m ? m[1] : null
  }
  void toOrder
  // every open line has a box "להזמין"; its name is the text before "רמה:" in the line
  const open = await page.locator('input').evaluateAll((els) =>
    els
      .map((e) => {
        let p: HTMLElement | null = e.parentElement
        while (p && !/רמה:/.test(p.textContent ?? '')) p = p.parentElement
        const name = (p?.textContent ?? '').split('רמה:')[0].replace(/\s+/g, ' ').trim().split(' ').slice(-1)[0]
        return { name, value: (e as HTMLInputElement).value }
      })
      .filter((x) => x.value !== ''),
  )
  put('RS-D07-12', open.length ? open.map((x) => `${x.name} ${x.value} ק"ג`).join(', ') : null)

  // ---- step 2: the cook ticks the sheet --------------------------------------------------------------------------------
  const cookCtx = await browser.newContext()
  const cook = await cookCtx.newPage()
  await signIn(cook, COOK)
  await cook.goto('/daily-prep')
  await cook.waitForTimeout(2500)
  // first visit of a staff user: the terms (scroll to the end) and the dialog "בחירת סיסמה אישית" (the same password is refused)
  const agree = cook.getByRole('button', { name: 'אני מסכים/ה' })
  if (await agree.isVisible().catch(() => false)) {
    await cook.evaluate(() => {
      document.querySelectorAll<HTMLElement>('*').forEach((el) => {
        const o = getComputedStyle(el).overflowY
        if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 20) el.scrollTop = el.scrollHeight
      })
    })
    await cook.waitForTimeout(600)
    await agree.click()
    await cook.waitForTimeout(1500)
  }
  const newPw = cook.getByRole('textbox', { name: 'סיסמה חדשה' })
  if (await newPw.isVisible().catch(() => false)) {
    const fresh = `${readinessPassword(COOK)}x`
    log(`cook picks a personal password (${COOK}): the file value plus "x" (record it in logins.local.md)`)
    await newPw.fill(fresh)
    await cook.getByRole('textbox', { name: 'אשר סיסמה' }).fill(fresh)
    await cook.getByRole('button', { name: 'שמירה והמשך' }).click()
    await cook.waitForTimeout(2000)
  }
  const create = cook.getByRole('button', { name: 'יצירת דף להיום' })
  if (await create.isVisible().catch(() => false)) await create.click()
  await cook.waitForTimeout(1500)
  if (!/סומן על ידי/.test(await cook.locator('body').innerText())) {
    await cook.getByText('רוטב עגבניות הבית', { exact: true }).first().click()
    await cook.waitForTimeout(1800)
  }
  const sheet = norm(await cook.locator('body').innerText())
  await shot(cook, '07-cook-ticked')
  put('RS-D07-13', sheet.match(/\d+ מתוך \d+ הוכנו/)?.[0] ?? null)
  put('RS-D07-14', sheet.match(/סומן על ידי [^·]+· \d{1,2}:\d{2}/)?.[0] ?? null)
  await cookCtx.close()

  // ---- step 17: the counters ------------------------------------------------------------------------------------------
  await page.goto('/settings')
  await page.getByText('הגדרות עסק', { exact: true }).first().click()
  await page.waitForTimeout(2000)
  const settings = norm(await page.locator('body').innerText())
  put('RS-D07-16', settings.match(/נוצלו \d+ מתוך \d+/)?.[0] ?? null)
  put('RS-D07-17', settings.match(/סריקות חשבוניות החודש: \d+ \([^)]*\)/)?.[0] ?? null)

  writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  const results = compare(loadTruth('D07'), readings)
  writeFileSync(join(EVIDENCE, 'check-rs-d07.json'), JSON.stringify(results, null, 2))
  const pass = results.filter((r) => r.result === 'pass').length
  const fail = results.filter((r) => r.result === 'fail')
  for (const f of fail) log(`FAIL ${f.id}: expected "${f.expected}" shown "${f.shown ?? ''}" ${f.why}`)
  log(`CHECK: pass=${pass} fail=${fail.length} rule-missing=${results.filter((r) => r.result === 'rule-missing').length} not-read=${results.filter((r) => r.result === 'not-read').length}`)
  expect(results.filter((r) => r.result === 'not-read').length, 'every truth row was read').toBe(0)
})
