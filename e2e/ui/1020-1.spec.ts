import { test, expect } from '@playwright/test'
import { signInQa, createQaEvent, deleteQaEvent } from '../helpers/qa-session'

// Plan 1020: with a provider that takes no audio, the record button stays, blurred, and hover says why.
test('1020-1: the record button of a voice note says why the provider cannot do it', async ({
  page,
  context,
  request
}) => {
  const session = await signInQa(context)
  const id = await createQaEvent(request, session)
  try {
    await page.route('**/ai/capabilities', (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ provider: 'claude', images: true, pdf: true, tools: true, audio: false, imageOutput: false })
      })
    )
    await page.goto('/menu-intelligence/' + id)
    const panel = page.locator('app-event-logistics-panel')
    await panel.locator('.logistics-toggle').click()
    await panel.getByRole('button', { name: 'מילוי מהערות' }).click()
    const record = panel.getByRole('button', { name: 'הקלט הודעה' })
    await expect(record).toHaveAttribute('aria-disabled', 'true')
    await record.hover()
    await expect(page.locator('.c-tooltip')).toHaveText('ספק ה-AI הנוכחי לא תומך בפעולה הזו')
    await page.screenshot({ path: 'screens/1020-1.png' })
  } finally {
    await deleteQaEvent(request, session, id)
  }
})
