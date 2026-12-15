import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('833-1: typing 1930 in "שעת תחילה" shows 19:30', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const res = await request.get('/api/v1/data/menuEvents', { headers: { authorization: `Bearer ${session.token}` } })
  const body = await res.json()
  const list: { _id: string }[] = Array.isArray(body) ? body : (body.data ?? body.items ?? [])
  await page.goto(`/menu-intelligence/${list[0]._id}`)
  const field = page.getByLabel('שעת תחילה')
  await field.fill('1930')
  await field.blur()
  await expect(field).toHaveValue('19:30')
  await page.screenshot({ path: 'screens/833-1.png' })
})
