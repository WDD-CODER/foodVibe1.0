// Readiness run (plan 912) — restaurant, diary day 9: the owner checks the menu, waste is logged, the trash test.
// Continues on the SCRIPT business of rs-d01 … rs-d08 (owner rdrs_owner_906225, manager rdrs_manager_906225, cook
// rdrs_cook_906225): no sign-up, no AI call. Replays day 9 through the real screens and compares RS-D09-01 … RS-D09-26.
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d09 --output=<scratch>/pw-out
//
// "Skip what already exists": the hints are read only while a dish row still carries one, the burger is edited only while
// it is not 60.00, waste is logged only while the business has no waste today, the lemon is handled only while it is not in
// the trash. Readings of the first run are kept in evidence/RS-D09/script-readings.json (outside test-results) and merged.
// Passwords only through ./lib/secrets (a staff user that picked a personal password on the first visit: file value + "x").
//
// Drift followed on purpose (each one is a finding or a note in the readiness folder):
//   - the waste screen has no date box: entry W2 (dated the 5th) goes in by a server call with `wastedAt` (F-069);
//   - the waste reasons are a fixed list: "נפל או נשפך" for W2 and W3, "אחר" for W4;
//   - the starter kit has "לימון" (gram, five foreign suppliers, used by many starter recipes): it is edited to the diary's
//     values (ק"ג, S1 10.00) and then deleted/restored/deleted (F-001, F-068); the list therefore ends at 1450, not 17;
//   - the menu row of the focaccia is costed by the app (R-01, F-014) so it carries a hint and an alert too (RS-D09-05/06/07).
import { test, expect, type Browser, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { READINESS_DIR, readinessPassword } from './lib/secrets'
import { compare, loadTruth } from './lib/truth'
import { editExistingProduct, log, setEvidenceDir, shot } from './lib/ui'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const OWNER = process.env.READINESS_OWNER || 'rdrs_owner_906225'
const MANAGER = process.env.READINESS_MANAGER || 'rdrs_manager_906225'
const COOK = process.env.READINESS_COOK || 'rdrs_cook_906225'
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', 'readiness-rs-d09')
const READINGS_FILE = process.env.READINESS_READINGS || join(READINESS_DIR, 'evidence', 'RS-D09', 'script-readings.json')
const APP = process.env.E2E_APP_URL || 'http://localhost:4202'
const DAY = 86_400_000

function norm(t: string): string {
  return t.replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()
}

async function signIn(page: Page, user: string, passwords: string[]): Promise<string> {
  let last = ''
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
      last = pw
    }
  }
  throw new Error(`cannot sign in as ${user} (tried ${passwords.length} passwords, last ${last.length} chars)`)
}

/** First visit of a staff user: the terms (scroll to the end), then "בחירת סיסמה אישית" (file value + "x"). */
async function firstVisit(page: Page, user: string, current: string): Promise<void> {
  const agree = page.getByRole('button', { name: 'אני מסכים/ה' })
  if (await agree.isVisible().catch(() => false)) {
    await page.evaluate(() => {
      document.querySelectorAll<HTMLElement>('*').forEach((el) => {
        const o = getComputedStyle(el).overflowY
        if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 20) el.scrollTop = el.scrollHeight
      })
    })
    await page.waitForTimeout(600)
    await agree.click()
    await page.waitForTimeout(1500)
  }
  const newPw = page.getByRole('textbox', { name: 'סיסמה חדשה' })
  if (await newPw.isVisible().catch(() => false)) {
    const fresh = `${current}x`
    log(`${user} picks a personal password: the current one plus "x" (record it in logins.local.md)`)
    await newPw.fill(fresh)
    await page.getByRole('textbox', { name: 'אשר סיסמה' }).fill(fresh)
    await page.getByRole('button', { name: 'שמירה והמשך' }).click()
    await page.waitForTimeout(2000)
  }
}

async function staffPage(browser: Browser, user: string): Promise<{ page: Page; password: string; close: () => Promise<void> }> {
  const ctx = await browser.newContext({ baseURL: APP, locale: 'he-IL', timezoneId: 'Asia/Jerusalem' })
  const page = await ctx.newPage()
  const base = readinessPassword(user)
  const password = await signIn(page, user, [base, `${base}x`])
  await page.goto('/inventory/waste')
  await page.waitForTimeout(2500)
  await firstVisit(page, user, password)
  await page.goto('/inventory/waste')
  await page.waitForTimeout(2000)
  return { page, password, close: () => ctx.close() }
}

async function pickProduct(page: Page, kind: 'מוצר' | 'הכנה', name: string): Promise<void> {
  await page.getByRole('button', { name: kind, exact: true }).click()
  const box = page.locator('input[aria-haspopup="listbox"]').first()
  await box.click()
  await box.fill('')
  await box.pressSequentially(name, { delay: 20 })
  const option = page.locator('[role=option]').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) }).first()
  await option.waitFor({ state: 'attached', timeout: 10_000 })
  await option.evaluate((el) => (el as HTMLElement).click())
}

async function logWaste(page: Page, kind: 'מוצר' | 'הכנה', name: string, qty: string, reason: string, station: string | null, note: string | null): Promise<void> {
  await pickProduct(page, kind, name)
  const q = page.locator('input[type=number]').first()
  await q.fill(qty)
  await page.getByRole('button', { name: reason, exact: true }).click()
  if (station) await page.getByRole('button', { name: station, exact: true }).click()
  if (note) await page.getByRole('textbox', { name: 'הערה' }).fill(note)
  await page.getByRole('button', { name: 'שמור פסולת' }).click()
  await page.waitForTimeout(1800)
}

async function hintOf(page: Page, name: string): Promise<string | null> {
  const row = page.getByTestId('menu-dish-row').filter({ hasText: name }).first()
  if (!(await row.count()) || !/changed/.test((await row.getAttribute('class')) ?? '')) return null
  await page.mouse.move(0, 0)
  await row.locator('.col-name').hover()
  await page.waitForTimeout(700)
  const tip = (await page.locator('.c-tooltip').allInnerTexts()).map(norm).join(' ')
  await page.mouse.move(0, 0)
  return tip || null
}

test('restaurant day 9: menu hints, the burger at 60, Wolt, waste, trash (script business of day 1)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  mkdirSync(EVIDENCE, { recursive: true })
  mkdirSync(join(READINESS_DIR, 'evidence', 'RS-D09'), { recursive: true })
  const readings: Record<string, string | null> = existsSync(READINGS_FILE) ? JSON.parse(readFileSync(READINGS_FILE, 'utf8')) : {}
  const put = (id: string, v: string | null) => {
    if (v !== null || !(id in readings)) readings[id] = v
    writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  }
  const notes: string[] = []

  log(`0. sign in as ${OWNER}`)
  const session = await login(OWNER, readinessPassword(OWNER))
  const token = session.data.token as string
  expect(token, `${OWNER} can log in through the server`).toBeTruthy()
  await signIn(page, OWNER, [readinessPassword(OWNER)])

  // ---- step 1: the menu hints, the bell, the three confirmations, the burger at 60 ----------------------------------------
  await page.goto('/restaurant-menu')
  await page.getByTestId('menu-dish-row').first().waitFor()
  await page.waitForTimeout(2500)
  const changedBefore = await page.locator('[data-testid=menu-dish-row].c-list-row--changed').count()
  if (changedBefore >= 5) {
    log(`1. ${changedBefore} dish rows carry a cost-change hint`)
    put('RS-D09-01', await hintOf(page, 'סלט יווני'))
    put('RS-D09-02', await hintOf(page, 'פסטה ברוטב עגבניות'))
    put('RS-D09-03', await hintOf(page, 'שניצל עוף ותפוחי אדמה'))
    put('RS-D09-04', await hintOf(page, 'המבורגר הבית'))
    const focaccia = await hintOf(page, 'פוקאצ\'ה פסטו')
    notes.push(`focaccia hint: ${focaccia}`)
    const rows = await page.getByTestId('menu-dish-row').all()
    const plain: string[] = []
    for (const r of rows) {
      if (!/changed/.test((await r.getAttribute('class')) ?? '')) plain.push(norm((await r.innerText()).split('\n')[0] || ''))
    }
    put('RS-D09-05', `${plain.length} (${plain.join(', ')})${focaccia ? `; פוקאצ'ה פסטו also has a hint: ${focaccia}` : ''}`)
    await shot(page, '01-menu-hints')
    await page.locator('[data-testid="notification-bell"]').click()
    await page.waitForTimeout(1200)
    const bell = norm(await page.locator('body').innerText())
    const dishAlerts = (bell.match(/העלות לפורציה ₪[\d.]+ ← ₪[\d.]+/g) ?? []).length
    const priceAlerts = (bell.match(/₪[\d.]+ ← ₪[\d.]+ \([+-][\d.]+%\) אצל/g) ?? []).length
    const badge = norm(await page.locator('[data-testid="notification-bell"]').innerText())
    put('RS-D09-06', `${dishAlerts} התראות חדשות על עלות מנה (בפעמון ${priceAlerts + dishAlerts} רשומות, תג ${badge})`)
    await shot(page, '02-bell')
    await page.keyboard.press('Escape')
  } else {
    log('1. the three dish rows no longer carry a hint: the readings of the first run are kept')
  }
  for (const name of ['סלט יווני', 'פסטה ברוטב עגבניות', 'שניצל עוף ותפוחי אדמה']) {
    const confirm = page.getByTestId('menu-dish-row').filter({ hasText: name }).first().getByRole('button', { name: 'אישור המחיר' })
    if (await confirm.count()) {
      await confirm.evaluate((el) => (el as HTMLElement).click())
      await page.waitForTimeout(1500)
    }
  }

  const burger = page.getByTestId('menu-dish-row').filter({ hasText: 'המבורגר הבית' }).first()
  if (!/₪60\.00/.test(await burger.innerText())) {
    await burger.evaluate((el) => (el as HTMLElement).click())
    const dialog = page.locator('[role=dialog]')
    await dialog.waitFor()
    await page.locator('#menu-dish-price').fill('60')
    await page.waitForTimeout(800)
    notes.push(`burger dialog before saving: ${norm(await dialog.innerText())}`)
    await shot(page, '03-burger-dialog-60')
    await dialog.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForTimeout(2500)
  }
  await burger.evaluate((el) => (el as HTMLElement).click())
  const dlg = page.locator('[role=dialog]')
  await dlg.waitFor()
  const dtext = norm(await dlg.innerText())
  put('RS-D09-11', dtext.match(/עלות מזון\s*([\d.]+%)/)?.[1] ?? null)
  await dlg.getByRole('button', { name: 'ביטול', exact: true }).click()
  await page.waitForTimeout(600)
  put('RS-D09-08', norm(await burger.getByTestId('menu-dish-net').innerText()))
  put('RS-D09-09', norm(await burger.getByTestId('menu-dish-left').innerText()))
  put('RS-D09-10', norm(await burger.getByTestId('menu-dish-profit-pct').innerText()))
  put('RS-D09-12', /מעל היעד/.test(await burger.innerText()) ? 'shown' : 'not shown')
  put('RS-D09-07', String(await page.locator('[data-testid=menu-dish-row].c-list-row--changed').count()))
  await shot(page, '04-menu-after-confirm-and-burger')

  await page.getByRole('button', { name: /נמכר דרך/ }).click()
  await page.getByRole('option', { name: 'Wolt' }).click()
  await page.waitForTimeout(1500)
  put('RS-D09-15', norm(await burger.getByTestId('menu-dish-left').innerText()))
  await page.mouse.move(0, 0)
  await burger.getByTestId('menu-dish-left').hover()
  await page.waitForTimeout(800)
  const tip = norm((await page.locator('.c-tooltip').allInnerTexts()).join(' '))
  put('RS-D09-13', tip.match(/עמלת Wolt\s*(₪[\d.]+)/)?.[1] ?? null)
  put('RS-D09-14', tip.match(/לשמירת הרווח\s*(₪[\d.]+)/)?.[1] ?? null)
  await shot(page, '05-wolt-burger-tip')

  // ---- step 2: waste ---------------------------------------------------------------------------------------------------
  const startOfToday = new Date(new Date().setHours(0, 0, 0, 0)).getTime()
  const wasteList = async (from: number) => ((await call('GET', `/waste?from=${from}&to=${Date.now() + DAY}`, { token })).data as Array<{ itemName: string; voidedAt?: number }>) ?? []
  const todayEntries = await wasteList(startOfToday)
  const since = await wasteList(Date.now() - 30 * DAY)
  const has = (list: Array<{ itemName: string }>, name: string) => list.some((e) => e.itemName === name)
  if (!has(todayEntries, 'עגבניות') || !has(since, 'ביצים L')) {
    log('2. waste W1 (manager screen), W2 (server call, no date box)')
    const mgr = await staffPage(browser, MANAGER)
    if (!has(todayEntries, 'עגבניות')) {
      await logWaste(mgr.page, 'מוצר', 'עגבניות', '2', 'התקלקל', null, null)
      await shot(mgr.page, '06-manager-w1')
    }
    if (!has(since, 'ביצים L')) {
      let mgrToken = ''
      for (const pw of [mgr.password, `${mgr.password}x`]) {
        const t = (await login(MANAGER, pw)).data.token
        if (t) { mgrToken = t; break }
      }
      expect(mgrToken, 'the manager can log in through the server').toBeTruthy()
      const products = (await call('GET', '/data/products', { token })).data as Array<{ _id: string; nameHebrew: string; seeded?: boolean; legacyImport?: boolean }>
      const eggs = products.find((p) => p.nameHebrew === 'ביצים L' && !p.seeded && !p.legacyImport)
      expect(eggs, 'the eggs product exists').toBeTruthy()
      const fifth = new Date(new Date().getFullYear(), new Date().getMonth(), 5, 10, 0, 0).getTime()
      const w2 = await call('POST', '/waste', { token: mgrToken, body: { kind: 'product', itemId: eggs!._id, quantity: 6, unit: 'unit', reason: 'dropped', note: 'נשברו', wastedAt: fifth } })
      notes.push(`W2 by server call (no date box on the screen, F-069): POST /waste ${w2.status}`)
    }
    await mgr.close()
  } else {
    log('2. W1 and W2 already exist: not logged again')
  }
  if (!has(todayEntries, 'רוטב עגבניות הבית')) {
    log('2. waste W3 + W4 (cook screen)')
    const cook = await staffPage(browser, COOK)
    await logWaste(cook.page, 'הכנה', 'רוטב עגבניות הבית', '1', 'נפל או נשפך', 'חם', null)
    await shot(cook.page, '07-cook-w3')
    await cook.page.waitForTimeout(500)
    await logWaste(cook.page, 'מוצר', 'מלפפונים', '0.5', 'אחר', null, 'טעות')
    await shot(cook.page, '08-cook-w4')
    const cancel = cook.page.getByRole('button', { name: 'ביטול', exact: true }).first()
    await cancel.click()
    await cook.page.getByRole('button', { name: 'אשר', exact: true }).click()
    await cook.page.waitForTimeout(1800)
    await shot(cook.page, '09-cook-w4-cancelled')
    await cook.close()
  } else {
    log('2. W3 exists: the cook part is not played again')
  }

  // ---- step 3: the waste report and the stock (owner) -----------------------------------------------------------------------
  await page.goto('/inventory/waste')
  await page.waitForTimeout(2500)
  const todayText = norm(await page.locator('body').innerText())
  put('RS-D09-16', `${(todayText.match(/נרשם על ידי/g) ?? []).length}`)
  await page.getByRole('button', { name: '30 יום', exact: true }).click()
  await page.waitForTimeout(2000)
  const rep = norm(await page.locator('body').innerText())
  const section = rep.split('הנזרקים ביותר')[1] ?? ''
  put('RS-D09-17', section.match(/(?<!רוטב )עגבניות הסיבה הנפוצה: [^₪]*(₪[\d,.]+)/)?.[1] ?? null)
  put('RS-D09-18', section.match(/ביצים L הסיבה הנפוצה: [^₪]*(₪[\d,.]+)/)?.[1] ?? null)
  put('RS-D09-19', section.match(/רוטב עגבניות הבית הסיבה הנפוצה: [^₪]*(₪[\d,.]+)/)?.[1] ?? null)
  put('RS-D09-20', rep.match(/עלות כוללת:\s*(₪[\d,.]+)\s*לפי מחירים של היום/)?.[0] ?? null)
  put('RS-D09-21', `${(rep.match(/ללא מחיר|בלי מחיר|לא תומחרו|אין מחיר/g) ?? []).length} (notes shown)`)
  await shot(page, '10-owner-waste-report-30d')

  await page.goto('/inventory/par')
  await page.waitForTimeout(3000)
  const onHand = async (name: string): Promise<string | null> => {
    await page.getByRole('textbox', { name: 'חיפוש לפי שם' }).fill(name)
    await page.waitForTimeout(1200)
    const txt = norm(await page.locator('[data-testid=par-row]').filter({ has: page.locator('[role=cell]').first().getByText(name, { exact: true }) }).first().innerText())
    const m = txt.match(/(\d+(?:\.\d+)?)\s*(ק"ג|יחידה|ליטר|גרם)\s*·\s*נספר/)
    return m ? `${m[1]} ${m[2]}` : null
  }
  put('RS-D09-22', await onHand('מלפפונים'))
  put('RS-D09-23', await onHand('עגבניות'))
  put('RS-D09-24', await onHand('ביצים L'))
  await shot(page, '11-par-eggs')

  // ---- step 4: the trash test (lemon) -------------------------------------------------------------------------------------
  const trashList = async () => (await call('GET', '/data/products/trash', { token })).data as Array<{ nameHebrew: string }>
  const inTrash = (await trashList()).some((p) => p.nameHebrew === 'לימון')
  if (!inTrash) {
    log('4. trash test: the starter "לימון" is edited to the diary values, deleted, restored, deleted again')
    const products = (await call('GET', '/data/products', { token })).data as Array<{ _id: string; nameHebrew: string; baseUnit?: string; sources?: Array<{ price: number }> }>
    const lemon = products.find((p) => p.nameHebrew === 'לימון')
    expect(lemon, 'the starter lemon exists').toBeTruthy()
    const alreadyEdited = lemon!.baseUnit === 'kg' && lemon!.sources?.length === 1 && lemon!.sources[0].price === 10
    if (!alreadyEdited) await editExistingProduct(page, lemon!._id, { name: 'לימון', price: '10', supplier: 'ירקות השרון', supplierSearch: 'ירקות השרון', unit: 'ק"ג' })
    const deleteLemon = async (): Promise<string> => {
      await page.goto('/inventory/list?q=' + encodeURIComponent('לימון'))
      await page.waitForTimeout(3000)
      const clicked = await page.evaluate(() => {
        const bs = [...document.querySelectorAll<HTMLElement>('button,[role=button]')].filter((b) => b.innerText.trim() === 'מחיקה' || b.getAttribute('aria-label') === 'מחיקה')
        for (const b of bs) {
          let p: HTMLElement | null = b
          for (let i = 0; i < 6 && p; i++) {
            p = p.parentElement
            if (p && p.innerText.length > 20) break
          }
          if (p && /^לימון\s+ירקות/.test(p.innerText.replace(/\s+/g, ' ').trim())) { b.click(); return true }
        }
        return false
      })
      expect(clicked, 'the lemon row has a delete button').toBe(true)
      const dialog = page.locator('[role=dialog]')
      await dialog.waitFor()
      const msg = norm(await dialog.innerText())
      await dialog.locator('button.c-btn-primary--danger').click()
      // a product used by many recipes takes a while to remove from all of them: wait for the dialog, not a fixed pause
      await dialog.waitFor({ state: 'hidden', timeout: 60_000 })
      await page.waitForTimeout(4000)
      return msg
    }
    notes.push(`first delete dialog: ${await deleteLemon()}`)
    await page.goto('/trash')
    await page.waitForTimeout(2500)
    const items = await page.getByRole('button', { name: 'שחזר מהאשפה' }).count()
    put('RS-D09-25', `${items} (${/לימון/.test(await page.locator('body').innerText()) ? 'לימון' : '?'})`)
    await shot(page, '12-trash-after-first-delete')
    await page.getByRole('button', { name: 'שחזר מהאשפה' }).first().click()
    await page.getByRole('button', { name: 'שחזר מהאשפה' }).last().click()
    await page.waitForTimeout(2000)
    notes.push(`second delete dialog (after the restore): ${await deleteLemon()}`)
  } else {
    log('4. the lemon is already in the trash: the trash test is not played again')
    await page.goto('/trash')
    await page.waitForTimeout(2500)
    put('RS-D09-25', `${await page.getByRole('button', { name: 'שחזר מהאשפה' }).count()} (${/לימון/.test(await page.locator('body').innerText()) ? 'לימון' : '?'})`)
  }
  await page.goto('/inventory/list?q=')
  await page.waitForTimeout(3000)
  put('RS-D09-26', norm(await page.locator('body').innerText()).match(/רשימת מוצרים\s*(\d+)/)?.[1] ?? null)
  await shot(page, '13-list-count')

  writeFileSync(join(EVIDENCE, 'notes-rs-d09.txt'), notes.join('\n'))
  for (const n of notes) log(`NOTE ${n}`)
  writeFileSync(READINGS_FILE, JSON.stringify(readings, null, 2))
  const results = compare(loadTruth('D09'), readings)
  writeFileSync(join(EVIDENCE, 'check-rs-d09.json'), JSON.stringify(results, null, 2))
  const pass = results.filter((r) => r.result === 'pass').length
  const fail = results.filter((r) => r.result === 'fail')
  for (const f of fail) log(`FAIL ${f.id}: expected "${f.expected}" shown "${f.shown ?? ''}" ${f.why}`)
  log(`CHECK: pass=${pass} fail=${fail.length} rule-missing=${results.filter((r) => r.result === 'rule-missing').length} not-read=${results.filter((r) => r.result === 'not-read').length}`)
  expect(results.filter((r) => r.result === 'not-read').length, 'every truth row was read').toBe(0)
})
