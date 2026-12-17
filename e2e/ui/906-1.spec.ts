import { test, expect } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'

// Plan 906: the staff fields fold behind an add-staff button; opened, each box says what it is. An event that has
// staff lines starts closed with the staff total. Both events are throwaway ones, never saved from the page.
test('906-1: staff behind add staff, labelled boxes, closed total', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const empty = await createQaEvent(request, session, { eventDate: '2030-06-15' })
  const staffed = await createQaEvent(request, session, {
    eventDate: '2030-06-16',
    labour: [{ roleKey: 'cook', roleName: 'טבח', count: 2, hours: 5, rate: 80, unit: 'hour' }]
  })
  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/menu-intelligence/' + empty)
    const block = page.locator('.pricing-meter [data-testid="labour-block"]')
    const add = block.getByTestId('labour-add')
    await expect(add).toBeVisible({ timeout: 30_000 })
    await expect(block.locator('[data-testid^="labour-count-"]')).toHaveCount(0)
    await page.screenshot({ path: 'screens/906-1-closed.png' })

    if (await add.isEnabled()) {
      await add.click()
      await expect(block.getByTestId('labour-count-0')).toBeVisible()
      await expect(block.getByTestId('labour-count-0')).toBeFocused()
      const labels = await block.locator('.labour-field__label').allTextContents()
      expect(labels.map((l) => l.trim())).toEqual(expect.arrayContaining(['תפקיד', 'כמות']))
      await page.screenshot({ path: 'screens/906-1-open.png' })
    } else {
      await expect(block.getByTestId('labour-no-roles')).toBeVisible()
    }

    await page.goto('/menu-intelligence/' + staffed)
    const staffedBlock = page.locator('.pricing-meter [data-testid="labour-block"]')
    await expect(staffedBlock.getByTestId('labour-toggle')).toHaveAttribute('aria-expanded', 'false', {
      timeout: 30_000
    })
    await expect(staffedBlock.getByTestId('labour-total')).toContainText('800')
    await expect(staffedBlock.locator('[data-testid^="labour-count-"]')).toHaveCount(0)
    await staffedBlock.getByTestId('labour-toggle').click()
    await expect(staffedBlock.getByTestId('labour-count-0')).toBeVisible()
    await page.screenshot({ path: 'screens/906-1.png' })
  } finally {
    await deleteQaEvent(request, session, empty)
    await deleteQaEvent(request, session, staffed)
  }
})
