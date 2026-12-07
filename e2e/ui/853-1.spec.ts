import { test, expect, type Page } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'

const apiBase = () => (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

async function openReturnView(page: Page, id: string): Promise<void> {
  await page.goto('/menu-intelligence/' + id)
  await page.locator('app-event-logistics-panel .logistics-toggle').click()
  await page.getByRole('button', { name: 'רשימת העמסה' }).click()
  await page.locator('app-loading-list').getByRole('button', { name: 'החזרה' }).click()
}

test('853-1: one missing item is saved in the return view and survives a reload', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const id = await createQaEvent(request, session)
  try {
    const saved = await request.put(`${apiBase()}/api/v1/events/${id}/logistics`, {
      headers: { authorization: `Bearer ${session.token}` },
      data: {
        answers: [
          { itemKey: 'adhoc:853', label: 'מנגל פחמים', phase: 'site_visit', section: 'infrastructure', status: 'needed', payer: 'ours', quantity: 2 }
        ]
      }
    })
    expect(saved.ok()).toBeTruthy()
    await openReturnView(page, id)
    const sheet = page.locator('app-loading-list')
    await sheet.getByLabel('חסר מנגל פחמים').fill('1')
    // The save button of the row that was edited, not the first «שמירה» of the page (demo data has many rows).
    await sheet.getByRole('row').filter({ has: page.getByLabel('חסר מנגל פחמים') }).getByRole('button', { name: 'שמירה' }).click()
    await expect(sheet.getByText('חסרים 1')).toBeVisible()
    await page.reload()
    await openReturnView(page, id)
    await expect(page.locator('app-loading-list').getByText('חסרים 1')).toBeVisible()
    await page.screenshot({ path: 'screens/853-1.png' })
  } finally {
    await deleteQaEvent(request, session, id)
  }
})
