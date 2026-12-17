import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

interface Line {
  type?: string
  item_type?: string
  referenceId?: string
}
interface Entity {
  _id: string
  ingredients?: Line[]
}

// Plan 905: the pencil on a preparation row opens that preparation's builder with no question, and back brings the
// dish back with its unsaved change still there.
test('905-1: open a preparation from its row and come back to the dish', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const headers = { authorization: `Bearer ${session.token}` }
  const list = async (path: string): Promise<Entity[]> => {
    const body = await (await request.get(`${API}/api/v1/data/${path}`, { headers })).json()
    return Array.isArray(body) ? body : (body.data ?? body.items ?? [])
  }
  const recipes = await list('recipes')
  const recipeIds = new Set(recipes.map((r) => r._id))
  // Stored lines name their kind in `type` (the form calls it `item_type`).
  const isPrep = (l: Line): boolean => (l.type ?? l.item_type) === 'recipe' && recipeIds.has(l.referenceId ?? '')
  const dish = [...(await list('dishes')), ...recipes].find((d) => d.ingredients?.some(isPrep))
  expect(dish, 'a QA recipe that uses a preparation').toBeTruthy()
  const prepId = dish!.ingredients!.find(isPrep)!.referenceId!

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(`/recipe-builder/${dish!._id}`)
  const name = page.locator('input[formcontrolname="nameHebrew"]').first()
  await expect(name).toBeVisible({ timeout: 30_000 })
  const changed = `${await name.inputValue()} 905`
  await name.fill(changed)

  // The pencil on the preparation's row: no question, the preparation's builder.
  const row = dish!.ingredients!.findIndex(isPrep)
  const pencil = page.locator(`[data-testid="rb-row-edit"][data-row="${row}"]`)
  await pencil.click({ force: true })
  await expect(page).toHaveURL(new RegExp(`/recipe-builder/${prepId}`))
  await expect(page.locator('app-confirm-modal .c-modal-card')).toHaveCount(0)
  await expect(page.getByTestId('rb-chain-back')).toBeVisible()
  await page.screenshot({ path: 'screens/905-1-sub.png' })

  // Back: the dish, with the typed change.
  await page.getByTestId('rb-chain-back').click()
  await expect(page).toHaveURL(new RegExp(`/recipe-builder/${dish!._id}`))
  await expect(name).toHaveValue(changed)
  await page.screenshot({ path: 'screens/905-1.png' })
})
